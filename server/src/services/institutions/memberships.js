import { Institution } from '../../models/institution.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { User } from '../../models/user.model.js';
import { institutionPolicy as policy, membershipTransitions } from '../../constants/institutionPolicy.js';
import { auditChange, checkVersion, institutionTransaction, lifecycle, literalSearch, lockAccount, lockInstitution, membershipConflict, missing, oid, pageRows, readSnapshot, scopedRead } from './scope.js';
import { batchLabels, effectiveStudentBatches, relationshipPipeline, relationshipView } from './views.js';
import { assessmentTransaction } from '../assessments/lifecycle.js';
import { reconcileInstitutionRosters } from '../assessments/holds.js';

const order = { 'user.fullName': 1, _id: 1 };
const relationshipProjection = { institution: 1, user: 1, userId: 1, membershipRole: 1, status: 1, generation: 1,
  requestedAt: 1, approvedAt: 1, revokedAt: 1, version: 1, reason: 1 };

export function listRelationships(actor, institutionId, role, query) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const match = { institutionId: institution._id, membershipRole: role, ...(query.status && { status: query.status }) };
    const result = await pageRows(InstitutionMembership, relationshipPipeline(match, true, query.search && literalSearch(query.search)),
      order, query, session, relationshipProjection);
    return { ...result, items: result.items.map((row) => relationshipView(row, institution, row.user, true)) };
  });
}

export function listOwnMemberships(actor, query) {
  return readSnapshot(actor, async (session) => {
    const { reason, ...ownProjection } = relationshipProjection;
    const result = await pageRows(InstitutionMembership, relationshipPipeline({
      userId: oid(actor.id), membershipRole: 'student', ...(query.status && { status: query.status }),
    }), { 'institution.name': 1, _id: 1 }, query, session, ownProjection);
    const approvedIds = result.items.filter((row) => row.status === 'approved' && row.institution.status === 'active')
      .map((row) => row.institution._id);
    const batches = await effectiveStudentBatches(actor.id, approvedIds, session);
    return { ...result, items: result.items.map((row) => ({
      ...relationshipView(row, row.institution, row.user), batches: approvedIds.some((id) => String(id) === String(row.institution._id))
        ? batchLabels(batches, row.institution._id) : [],
    })) };
  });
}

async function ensureApprovalCapacity(institutionId, userId, role, session) {
  const approved = await InstitutionMembership.countDocuments({ userId, membershipRole: role, status: 'approved' }).session(session);
  if (approved >= policy.institutionsPerUser) throw membershipConflict('The account has reached its approved institution limit');
  if (role === 'student') {
    const students = await InstitutionMembership.countDocuments({ institutionId, membershipRole: 'student', status: 'approved' }).session(session);
    if (students >= policy.studentsPerInstitution) throw membershipConflict('The institution has reached its approved student limit');
  }
}

export function requestMembership(actor, { reference }) {
  return institutionTransaction(async (session) => {
    const found = await Institution.findOne({ reference, status: 'active' }).select('_id').session(session).lean();
    if (!found) throw missing();
    const institution = await lockInstitution(found._id, actor, session);
    const user = await lockAccount(actor.id, 'student', session);
    const filter = { institutionId: institution._id, userId: user._id, membershipRole: 'student' };
    const existing = await InstitutionMembership.findOne(filter).session(session).lean();
    if (existing) return { membership: relationshipView(existing, institution, user), created: false };
    const pending = await InstitutionMembership.countDocuments({ userId: user._id, membershipRole: 'student', status: 'pending' }).session(session);
    if (pending >= policy.pendingPerStudent) throw membershipConflict('The account has reached its pending membership limit');
    const [membership] = await InstitutionMembership.create([{
      ...filter, status: 'pending', requestedAt: new Date(), consentVersion: policy.consentVersion,
    }], { session });
    await auditChange(actor, institution._id, 'membership-requested', 'institution-membership', null, membership, session);
    return { membership: relationshipView(membership, institution, user), created: true };
  });
}

export function assignCoordinator(actor, institutionId, { email, reason }) {
  return institutionTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const account = await User.findOne({ email, role: 'coordinator', isActive: true }).select('_id').session(session).lean();
    if (!account) throw missing();
    const user = await lockAccount(account._id, 'coordinator', session);
    const filter = { institutionId: institution._id, userId: user._id, membershipRole: 'coordinator' };
    const existing = await InstitutionMembership.findOne(filter).select('+reason').session(session).lean();
    if (existing) {
      if (existing.status !== 'approved') throw lifecycle('Use the assignment status update to reapprove');
      return { assignment: relationshipView(existing, institution, user, true), created: false };
    }
    await ensureApprovalCapacity(institution._id, user._id, 'coordinator', session);
    const [assignment] = await InstitutionMembership.create([{
      ...filter, status: 'approved', generation: 1, approvedAt: new Date(), approvedBy: actor.id, decidedBy: actor.id, reason,
    }], { session });
    await auditChange(actor, institution._id, 'coordinator-assigned', 'institution-membership', null, assignment, session, { reason });
    return { assignment: relationshipView(assignment, institution, user, true), created: true };
  });
}

export function decideRelationship(actor, institutionId, id, role, body, { clock = () => new Date() } = {}) {
  const transaction = role === 'student' && body.status === 'revoked' ? assessmentTransaction : institutionTransaction;
  return transaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session, { active: body.status === 'approved' });
    const filter = { institutionId: institution._id, membershipRole: role, ...(role === 'student' ? { _id: id } : { userId: id }) };
    const record = await InstitutionMembership.findOne(filter).select('+reason').session(session).lean();
    if (!record) throw missing();
    checkVersion(record, body.version);
    if (!membershipTransitions[role][record.status]?.includes(body.status)) throw lifecycle();
    const user = await lockAccount(record.userId, role, session, { active: body.status === 'approved' });
    const now = clock();
    const fields = { status: body.status, reason: body.reason, decidedBy: actor.id };
    if (body.status === 'approved') {
      if (role === 'student' && record.consentVersion !== policy.consentVersion) throw membershipConflict('Current student consent is required');
      await ensureApprovalCapacity(institution._id, user._id, role, session);
      Object.assign(fields, { generation: record.generation + 1, approvedAt: now, approvedBy: actor.id });
    } else if (body.status === 'rejected') {
      fields.rejectedAt = now;
    } else {
      fields.revokedAt = now;
    }
    const updated = await InstitutionMembership.findOneAndUpdate({ ...filter, version: body.version },
      { $set: fields, $inc: { version: 1 } }, { session, returnDocument: 'after', runValidators: true }).select('+reason').lean();
    const action = role === 'student' ? `membership-${body.status}` : body.status === 'approved' ? 'coordinator-reapproved' : 'coordinator-revoked';
    await auditChange(actor, institution._id, action, 'institution-membership', record, updated, session, { reason: body.reason, changedFields: ['status'] });
    if (role === 'student' && body.status === 'revoked') await reconcileInstitutionRosters(institution._id, now, session, user._id);
    return relationshipView(updated, institution, user, true);
  });
}
