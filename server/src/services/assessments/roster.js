import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { BatchMembership } from '../../models/batchMembership.model.js';
import { institutionPolicy } from '../../constants/institutionPolicy.js';
import { aggregate, lockAccount, sameId } from '../institutions/scope.js';
import { batchMembershipPipeline, userLookup } from '../institutions/views.js';
import { invalidConfiguration } from './authoring.js';

const invalidRoster = (message) => invalidConfiguration([{ field: 'eligibility', message }], 409);
export async function resolveRoster(assessment, session, { lock = false } = {}) {
  const { institutionId, eligibility } = assessment;
  const match = { institutionId, membershipRole: 'student', status: 'approved',
    ...(eligibility.policy === 'students' && { userId: { $in: eligibility.studentIds } }) };
  const memberships = await aggregate(InstitutionMembership, [
    { $match: match }, userLookup('userId'), { $unwind: '$user' },
    { $match: { 'user.role': 'student', 'user.isActive': true } }, { $sort: { userId: 1 } },
    { $limit: institutionPolicy.studentsPerInstitution + 1 },
    { $project: { userId: 1, generation: 1, 'user.fullName': 1 } },
  ], session);
  if (memberships.length > institutionPolicy.studentsPerInstitution) throw invalidRoster('Institution student limit exceeded');
  if (eligibility.policy === 'students' && memberships.length !== eligibility.studentIds.length) throw invalidRoster('A selected student is no longer eligible');
  const rows = await aggregate(BatchMembership, [
    ...batchMembershipPipeline({ institutionId, studentId: { $in: memberships.map(({ userId }) => userId) }, status: 'active' }),
    { $match: { effectiveStatus: 'active' } }, { $sort: { studentId: 1, batchId: 1 } },
    { $limit: institutionPolicy.studentsPerInstitution * institutionPolicy.batchesPerStudent + 1 },
    { $project: { studentId: 1, batchId: 1, generation: 1 } },
  ], session);
  const byStudent = new Map();
  for (const row of rows) {
    const key = String(row.studentId);
    const current = byStudent.get(key) ?? [];
    current.push(row);
    if (current.length > institutionPolicy.batchesPerStudent) throw invalidRoster('Batch membership limit exceeded');
    byStudent.set(key, current);
  }
  const frozen = [];
  for (const membership of memberships) {
    const all = byStudent.get(String(membership.userId)) ?? [];
    const qualifyingBatches = eligibility.policy === 'batches' ? all.filter(({ batchId }) =>
      eligibility.batchIds.some((id) => sameId(id, batchId))).map(({ _id, batchId, generation }) => ({ batchId, batchMembershipId: _id, generation })) : [];
    if (eligibility.policy === 'batches' && !qualifyingBatches.length) continue;
    frozen.push({
      institutionId, assessmentId: assessment._id, studentId: membership.userId, membershipId: membership._id,
      membershipGeneration: membership.generation, displayName: membership.user.fullName, eligibilityPolicy: eligibility.policy,
      qualifyingBatches, analyticsBatchIds: all.map(({ batchId }) => batchId),
    });
  }
  if (!frozen.length || frozen.length > assessment.participationLimit) throw invalidRoster('Eligible roster is empty or exceeds the participant limit');
  // Institution changes contend on the parent; account writes fence concurrent account changes in stable ID order.
  if (lock) {
    for (const row of frozen) {
      const account = await lockAccount(row.studentId, 'student', session);
      row.displayName = account.fullName;
    }
  }
  return frozen;
}
