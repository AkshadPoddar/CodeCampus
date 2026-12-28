import { Batch } from '../../models/batch.model.js';
import { BatchMembership } from '../../models/batchMembership.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { institutionPolicy as policy, normalizeInstitutionName } from '../../constants/institutionPolicy.js';
import { aggregate, auditChange, checkVersion, institutionTransaction, lifecycle, literalSearch, lockAccount, lockInstitution, membershipConflict, missing, oid, pageRows, scopedRead, sameId } from './scope.js';
import { batchMembershipPipeline, batchStudentView, batchViews, batchView, userLookup } from './views.js';
import { assessmentTransaction } from '../assessments/lifecycle.js';
import { reconcileInstitutionRosters } from '../assessments/holds.js';

const order = { normalizedName: 1, _id: 1 };
const batchFields = { institutionId: 1, name: 1, description: 1, department: 1, academicYear: 1,
  graduationYear: 1, status: 1, version: 1, createdAt: 1, updatedAt: 1 };
const studentOrder = { 'user.fullName': 1, studentId: 1, _id: 1 };
const activeOnly = { $match: { effectiveStatus: 'active' } };

async function readBatch(institutionId, batchId, session) {
  const batch = await Batch.findOne({ _id: batchId, institutionId }).session(session).lean();
  if (!batch) throw missing();
  return batch;
}

function requireActiveBatch(batch) {
  if (batch.status !== 'active') throw lifecycle('The batch is archived');
}

export function listBatches(actor, institutionId, query) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const match = { institutionId: institution._id,
      ...(query.status && { status: query.status }),
      ...(query.search && { normalizedName: literalSearch(normalizeInstitutionName(query.search)) }),
      ...(query.department && { department: query.department }),
      ...(query.graduationYear && { graduationYear: query.graduationYear }),
    };
    const result = await pageRows(Batch, [{ $match: match }], order, query, session, batchFields);
    return { ...result, items: await batchViews(institution._id, result.items, session) };
  });
}

export function getBatch(actor, institutionId, batchId) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const batch = await readBatch(institution._id, batchId, session);
    return (await batchViews(institution._id, [batch], session))[0];
  });
}

export function createBatch(actor, institutionId, body) {
  return institutionTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const count = await Batch.countDocuments({ institutionId: institution._id, status: 'active' }).session(session);
    if (count >= policy.batchesPerInstitution) throw membershipConflict('The institution has reached its active batch limit');
    const [batch] = await Batch.create([{
      ...body, normalizedName: normalizeInstitutionName(body.name), institutionId: institution._id,
      createdBy: actor.id, updatedBy: actor.id,
    }], { session });
    await auditChange(actor, institution._id, 'batch-created', 'batch', null, batch, session, { changedFields: Object.keys(body) });
    return batchView(batch, 0);
  });
}

export function updateBatch(actor, institutionId, batchId, body) {
  const transaction = body.status === 'archived' ? assessmentTransaction : institutionTransaction;
  return transaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const batch = await readBatch(institution._id, batchId, session);
    checkVersion(batch, body.version);
    requireActiveBatch(batch);
    const { version, reason, ...editable } = body;
    const changed = Object.keys(editable).filter((field) => (batch[field] ?? null) !== editable[field]);
    if (!changed.length) return (await batchViews(institution._id, [batch], session))[0];
    const fields = Object.fromEntries(changed.filter((field) => editable[field] !== null).map((field) => [field, editable[field]]));
    const unset = Object.fromEntries(changed.filter((field) => editable[field] === null).map((field) => [field, 1]));
    if ('name' in fields) fields.normalizedName = normalizeInstitutionName(fields.name);
    if (fields.status === 'archived') Object.assign(fields, { archivedAt: new Date(), archivedBy: actor.id });
    const updated = await Batch.findOneAndUpdate({ _id: batch._id, institutionId: institution._id, version, status: 'active' },
      { $set: { ...fields, updatedBy: actor.id }, $unset: unset, $inc: { version: 1 } },
      { session, returnDocument: 'after', runValidators: true }).lean();
    await auditChange(actor, institution._id, updated.status === 'archived' ? 'batch-archived' : 'batch-updated',
      'batch', batch, updated, session, { reason, changedFields: changed });
    if (updated.status === 'archived') await reconcileInstitutionRosters(institution._id, fields.archivedAt, session);
    return (await batchViews(institution._id, [updated], session))[0];
  });
}

export function listBatchStudents(actor, institutionId, batchId, query) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const batch = await readBatch(institution._id, batchId, session);
    const pipeline = batchMembershipPipeline({ institutionId: institution._id, batchId: batch._id });
    if (query.status) pipeline.push({ $match: { effectiveStatus: query.status } });
    if (query.search) pipeline.push({ $match: { 'user.fullName': literalSearch(query.search) } });
    const result = await pageRows(BatchMembership, pipeline, studentOrder, query, session, {
      studentId: 1, 'user.fullName': 1, effectiveStatus: 1, joinedAt: 1, removedAt: 1, version: 1,
    });
    return { ...result, items: result.items.map((row) => batchStudentView(row)) };
  });
}

export function listOwnBatches(actor, institutionId, query) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const result = await pageRows(BatchMembership, [
      ...batchMembershipPipeline({ institutionId: institution._id, studentId: oid(actor.id), status: 'active' }), activeOnly,
      { $lookup: { from: Batch.collection.name, localField: 'batchId', foreignField: '_id', as: 'record',
        pipeline: [{ $match: { institutionId: institution._id, status: 'active' } }, { $project: { ...batchFields, normalizedName: 1 } }] } },
      { $unwind: '$record' }, { $replaceWith: '$record' },
    ], order, query, session, batchFields);
    return { ...result, items: await batchViews(institution._id, result.items, session) };
  });
}

export function listInstitutionStudents(actor, institutionId, query) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    if (query.batchId) await readBatch(institution._id, query.batchId, session);
    const pipeline = [
      { $match: { institutionId: institution._id, membershipRole: 'student', status: 'approved' } },
      userLookup('userId'), { $unwind: '$user' }, { $match: { 'user.role': 'student', 'user.isActive': true } },
    ];
    if (query.search) pipeline.push({ $match: { 'user.fullName': literalSearch(query.search) } });
    // Lookup only the already approved student's current-generation batch rows, then the scoped active batch.
    pipeline.push({ $lookup: {
      from: BatchMembership.collection.name, localField: 'userId', foreignField: 'studentId', as: 'batches',
      let: { approval: '$_id', generation: '$generation' },
      pipeline: [
        { $match: { institutionId: institution._id, status: 'active',
          $expr: { $and: [{ $eq: ['$membershipId', '$$approval'] }, { $eq: ['$membershipGeneration', '$$generation'] }] } } },
        { $lookup: { from: Batch.collection.name, localField: 'batchId', foreignField: '_id', as: 'batch',
          pipeline: [{ $match: { institutionId: institution._id, status: 'active' } }, { $project: { name: 1 } }] } },
        { $unwind: '$batch' }, { $sort: { 'batch.name': 1, batchId: 1 } }, { $project: { batchId: 1, name: '$batch.name' } },
      ],
    } });
    if (query.batchId) pipeline.push({ $match: { 'batches.batchId': oid(query.batchId) } });
    const result = await pageRows(InstitutionMembership, pipeline, { 'user.fullName': 1, userId: 1, _id: 1 }, query, session,
      { userId: 1, 'user.fullName': 1, status: 1, approvedAt: 1, batches: 1 });
    return { ...result, items: result.items.map((row) => ({
      studentId: String(row.userId), displayName: row.user.fullName, membershipStatus: row.status, approvedAt: row.approvedAt,
      batches: row.batches.map(({ batchId, name }) => ({ id: String(batchId), name })),
    })) };
  });
}

export function assignBatchStudent(actor, institutionId, batchId, studentId) {
  return institutionTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const batch = await readBatch(institution._id, batchId, session);
    requireActiveBatch(batch);
    const approval = await InstitutionMembership.findOne({
      institutionId: institution._id, userId: studentId, membershipRole: 'student', status: 'approved',
    }).session(session).lean();
    if (!approval) throw missing();
    const user = await lockAccount(studentId, 'student', session);
    const filter = { institutionId: institution._id, batchId: batch._id, studentId: user._id };
    const previous = await BatchMembership.findOne(filter).session(session).lean();
    if (previous?.status === 'active' && sameId(previous.membershipId, approval._id) && previous.membershipGeneration === approval.generation) {
      return { membership: batchStudentView({ ...previous, user }), created: false };
    }
    const [counts] = await aggregate(BatchMembership, [
      ...batchMembershipPipeline({ institutionId: institution._id, studentId: user._id, status: 'active' }),
      activeOnly, { $count: 'total' },
    ], session);
    if ((counts?.total ?? 0) >= policy.batchesPerStudent) throw membershipConflict('The student has reached the active batch limit');
    const fields = { status: 'active', assignedBy: actor.id, joinedAt: new Date(), membershipGeneration: approval.generation };
    let membership;
    if (previous) {
      if (!sameId(previous.membershipId, approval._id)) throw membershipConflict('The institutional membership changed');
      membership = await BatchMembership.findOneAndUpdate({ ...filter, version: previous.version },
        { $set: fields, $inc: { generation: 1, version: 1 } }, { session, returnDocument: 'after', runValidators: true }).lean();
    } else {
      [membership] = await BatchMembership.create([{ ...filter, membershipId: approval._id, ...fields }], { session });
    }
    await auditChange(actor, institution._id, previous ? 'batch-student-reactivated' : 'batch-student-assigned',
      'batch-membership', previous, membership, session, { changedFields: ['status', 'membershipGeneration'] });
    return { membership: batchStudentView({ ...(membership.toObject?.() ?? membership), user }), created: !previous };
  });
}

export function removeBatchStudent(actor, institutionId, batchId, studentId, body) {
  return assessmentTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const batch = await readBatch(institution._id, batchId, session);
    requireActiveBatch(batch);
    const filter = { institutionId: institution._id, batchId: batch._id, studentId };
    const row = await BatchMembership.findOne(filter).session(session).lean();
    if (!row) throw missing();
    checkVersion(row, body.version);
    if (row.status !== 'active') throw lifecycle('The student has already been removed');
    const user = await lockAccount(studentId, 'student', session, { active: false });
    const updated = await BatchMembership.findOneAndUpdate({ ...filter, version: row.version, status: 'active' },
      { $set: { status: 'removed', removedBy: actor.id, removedAt: new Date() }, $inc: { version: 1 } },
      { session, returnDocument: 'after', runValidators: true }).lean();
    await auditChange(actor, institution._id, 'batch-student-removed', 'batch-membership', row, updated, session, { changedFields: ['status'] });
    await reconcileInstitutionRosters(institution._id, updated.removedAt, session, user._id);
    return batchStudentView({ ...updated, user });
  });
}
