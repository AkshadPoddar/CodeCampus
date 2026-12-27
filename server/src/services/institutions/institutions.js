import { Institution } from '../../models/institution.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { InstitutionalAudit } from '../../models/institutionalAudit.model.js';
import { Batch } from '../../models/batch.model.js';
import { Assessment } from '../../models/assessment.model.js';
import { normalizeInstitutionName } from '../../constants/institutionPolicy.js';
import { aggregate, auditChange, checkVersion, currentAccount, institutionTransaction, literalSearch, lockInstitution, oid, pageRows, readSnapshot, scopedRead } from './scope.js';
import { institutionView, userLookup } from './views.js';
import { assessmentTransaction, cancelInstitutionAssessments } from '../assessments/lifecycle.js';

const order = { normalizedName: 1, _id: 1 };
const institutionFields = { _id: 1, name: 1, normalizedName: 1, reference: 1, description: 1, aisheCode: 1, status: 1,
  version: 1, verifiedAt: 1, createdAt: 1, updatedAt: 1 };
function institutionFilter({ status, search }) {
  return { ...(status && { status }), ...(search && { $or: [
    { normalizedName: literalSearch(normalizeInstitutionName(search)) }, { reference: literalSearch(search) }, { aisheCode: literalSearch(search) },
  ] }) };
}

export function listInstitutions(actor, query) {
  return readSnapshot(actor, async (session) => {
    const result = await pageRows(Institution, [{ $match: institutionFilter(query) }], order, query, session,
      { ...institutionFields, verifiedBy: 1, verificationNote: 1, suspendedAt: 1 });
    return { ...result, items: result.items.map((row) => institutionView(row, true)) };
  });
}

export function listCoordinatorInstitutions(actor, query) {
  return readSnapshot(actor, async (session) => {
    const result = await pageRows(InstitutionMembership, [
      { $match: { userId: oid(actor.id), membershipRole: 'coordinator', status: 'approved' } },
      { $lookup: { from: Institution.collection.name, localField: 'institutionId', foreignField: '_id', as: 'institution',
        pipeline: [{ $match: { status: 'active', ...institutionFilter(query) } }, { $project: institutionFields }] } },
      { $unwind: '$institution' }, { $replaceWith: '$institution' },
    ], order, query, session);
    return { ...result, items: result.items.map((row) => institutionView(row)) };
  });
}

export function getInstitution(actor, institutionId) {
  return scopedRead(actor, institutionId, (institution) => institutionView(institution, true));
}

export function createInstitution(actor, body) {
  return institutionTransaction(async (session) => {
    await currentAccount(actor, session);
    const [institution] = await Institution.create([{
      ...body, normalizedName: normalizeInstitutionName(body.name), createdBy: actor.id, updatedBy: actor.id,
      verifiedBy: actor.id, verifiedAt: new Date(),
    }], { session });
    await auditChange(actor, institution._id, 'institution-created', 'institution', null, institution, session,
      { changedFields: Object.keys(body) });
    return institutionView(institution, true);
  });
}

export function updateInstitution(actor, institutionId, body, { clock = () => new Date() } = {}) {
  const transaction = body.status === 'suspended' ? assessmentTransaction : institutionTransaction;
  return transaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session, { active: false });
    checkVersion(institution, body.version);
    const { version, reason, ...editable } = body;
    const changed = Object.keys(editable).filter((field) => (institution[field] ?? null) !== editable[field]);
    if (!changed.length) return institutionView(institution, true);
    const fields = Object.fromEntries(changed.map((field) => [field, editable[field]]));
    if ('name' in fields) fields.normalizedName = normalizeInstitutionName(fields.name);
    if ('aisheCode' in fields || 'verificationNote' in fields) {
      fields.verifiedBy = actor.id;
      fields.verifiedAt = new Date();
    }
    if (fields.status === 'suspended') {
      fields.suspendedAt = clock();
      fields.suspendedBy = actor.id;
    }
    const unset = fields.aisheCode === null ? { aisheCode: 1 } : {};
    if (fields.aisheCode === null) delete fields.aisheCode;
    const updated = await Institution.findOneAndUpdate({ _id: institution._id, version },
      { $set: { ...fields, updatedBy: actor.id }, $inc: { version: 1 }, $unset: unset },
      { session, returnDocument: 'after', runValidators: true }).select('+verificationNote').lean();
    const action = fields.status === 'suspended' ? 'institution-suspended'
      : fields.status === 'active' ? 'institution-reactivated' : 'institution-updated';
    await auditChange(actor, institution._id, action, 'institution', institution, updated, session, { reason, changedFields: changed });
    if (fields.status === 'suspended') await cancelInstitutionAssessments(actor, institution._id, reason, fields.suspendedAt, session);
    return institutionView(updated, true);
  });
}

export function listAudit(actor, institutionId, query) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const to = query.to ?? (query.from ? new Date(query.from.getTime() + 90 * 86400000) : new Date());
    const from = query.from ?? new Date(to.getTime() - 90 * 86400000);
    const result = await pageRows(InstitutionalAudit, [{ $match: { institutionId: institution._id,
      ...(query.action && { action: query.action }), createdAt: { $gte: from, $lt: to } } }],
    { createdAt: -1, _id: -1 }, query, session, {
      institutionId: 1, actorId: 1, actorRole: 1, action: 1, resourceType: 1, resourceId: 1,
      beforeStatus: 1, afterStatus: 1, beforeVersion: 1, afterVersion: 1, changedFields: 1, createdAt: 1,
    });
    return { ...result, items: result.items.map(({ _id, institutionId: scopeId, actorId, resourceId, ...metadata }) =>
      ({ id: String(_id), institutionId: String(scopeId), actorId: String(actorId), resourceId: String(resourceId), ...metadata })) };
  });
}

export function institutionActivity(actor, institutionId, query = {}) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const rows = await aggregate(InstitutionMembership, [
      { $match: { institutionId: institution._id, status: 'approved' } }, userLookup('userId'), { $unwind: '$user' },
      { $match: { 'user.isActive': true, $expr: { $eq: ['$membershipRole', '$user.role'] } } },
      { $group: { _id: '$membershipRole', count: { $sum: 1 } } },
    ], session);
    const counts = Object.fromEntries(rows.map(({ _id, count }) => [_id, count]));
    const activeBatchCount = await Batch.countDocuments({ institutionId: institution._id, status: 'active' }).session(session);
    const assessmentRows = await aggregate(Assessment, [
      { $match: { institutionId: institution._id, ...(query.from || query.to ? { endAt: {
        ...(query.from && { $gte: query.from }), ...(query.to && { $lt: query.to }),
      } } : {}) } }, { $group: { _id: '$status', count: { $sum: 1 } } },
    ], session);
    const assessmentCounts = { draft: 0, published: 0, cancelled: 0, archived: 0, ...Object.fromEntries(assessmentRows.map(({ _id, count }) => [_id, count])) };
    return { approvedStudentCount: counts.student ?? 0, coordinatorCount: counts.coordinator ?? 0, activeBatchCount, assessmentCounts, serverTime: new Date() };
  });
}
