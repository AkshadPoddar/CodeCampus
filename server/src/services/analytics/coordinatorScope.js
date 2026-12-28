import { institutionPolicy } from '../../constants/institutionPolicy.js';
import { analyticsPolicy } from '../../constants/analyticsPolicy.js';
import { Batch } from '../../models/batch.model.js';
import { BatchMembership } from '../../models/batchMembership.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { aggregate, institutionError, missing, oid } from '../institutions/scope.js';
import { batchMembershipPipeline, userLookup } from '../institutions/views.js';

export const analyticsBounds = Object.freeze({ cohort: institutionPolicy.studentsPerInstitution, chunk: 25,
  catalog: 5000, factsPerChunk: 15000, events: 500 });
export const methodologyVersion = `phase7-v1+${analyticsPolicy.version}`;
export const tooLarge = () => institutionError(409, 'capacity_unavailable', 'Analytics exceeds the supported calculation limits. Narrow the scope or date range.');

export function dateWindow(query, now) {
  const to = query.to ?? now;
  const from = query.from ?? new Date(+to - 30 * 86400000);
  if (!Number.isFinite(+from) || !Number.isFinite(+to) || from >= to || to - from > 90 * 86400000) {
    throw institutionError(400, 'validation_failed', 'Choose an ordered date range of at most 90 days');
  }
  return { from, to };
}

export function metadata(institutionId, query, now, count) {
  return { methodologyVersion, asOf: now, scope: { institutionId: String(institutionId),
    ...(query.batchId && { batchId: query.batchId }) }, cohortCount: count };
}

export async function currentCohort(institutionId, session, { batchId, studentId, allBatches = false, includeInstitutionStudents = false } = {}) {
  const batches = await Batch.find({ institutionId, status: 'active', ...(batchId && { _id: batchId }) })
    .select('name normalizedName').sort({ normalizedName: 1, _id: 1 }).limit(institutionPolicy.batchesPerInstitution + 1)
    .session(session).maxTimeMS(institutionPolicy.queryTimeoutMs).lean();
  if (batchId && !batches.length) throw missing();
  if (batches.length > institutionPolicy.batchesPerInstitution) throw tooLarge();
  let memberships;
  if (batchId || allBatches || studentId) {
    memberships = await aggregate(BatchMembership, [
      ...batchMembershipPipeline({ institutionId, status: 'active', batchId: { $in: batches.map(({ _id }) => _id) },
        ...(studentId && { studentId: oid(studentId) }) }),
      { $match: { effectiveStatus: 'active' } },
      { $project: { studentId: 1, batchId: 1 } },
      { $limit: analyticsBounds.cohort * institutionPolicy.batchesPerStudent + 1 },
    ], session);
    if (memberships.length > analyticsBounds.cohort * institutionPolicy.batchesPerStudent) throw tooLarge();
  }
  const selected = batchId ? [...new Map(memberships.map(({ studentId: id }) => [String(id), id])).values()] : null;
  const authorized = await aggregate(InstitutionMembership, [
    { $match: { institutionId, membershipRole: 'student', status: 'approved',
      ...(studentId ? { userId: oid(studentId) } : selected && !includeInstitutionStudents ? { userId: { $in: selected } } : {}) } },
    userLookup('userId'), { $unwind: '$user' }, { $match: { 'user.role': 'student', 'user.isActive': true } },
    { $project: { userId: 1, approvedAt: 1, displayName: '$user.fullName' } },
    { $limit: analyticsBounds.cohort + 1 },
  ], session);
  if (authorized.length > analyticsBounds.cohort) throw tooLarge();
  const selectedIds = selected && new Set(selected.map(String));
  const students = selectedIds && includeInstitutionStudents ? authorized.filter(({ userId }) => selectedIds.has(String(userId))) : authorized;
  if (studentId && !students.length) throw missing();
  return { students, batches, memberships: memberships ?? [], authorizedStudentIds: new Set(authorized.map(({ userId }) => String(userId))) };
}

export function paginate(items, { page, limit }) {
  const totalItems = items.length, totalPages = Math.ceil(totalItems / limit);
  return { items: items.slice((page - 1) * limit, page * limit), pagination: { page, limit, totalItems, totalPages,
    hasNextPage: page < totalPages, hasPreviousPage: page > 1 } };
}
