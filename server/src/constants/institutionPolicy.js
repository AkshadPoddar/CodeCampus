export const institutionStatuses = ['active', 'suspended'];
export const membershipRoles = ['student', 'coordinator'];
export const membershipStatuses = ['pending', 'approved', 'rejected', 'revoked'];
export const batchStatuses = ['active', 'archived'];
export const batchMembershipStatuses = ['active', 'removed'];
export const auditActions = [
  'institution-created', 'institution-updated', 'institution-suspended', 'institution-reactivated',
  'coordinator-assigned', 'coordinator-reapproved', 'coordinator-revoked',
  'membership-requested', 'membership-approved', 'membership-rejected', 'membership-revoked',
  'batch-created', 'batch-updated', 'batch-archived',
  'batch-student-assigned', 'batch-student-reactivated', 'batch-student-removed',
  'assessment-created', 'assessment-updated', 'assessment-published', 'assessment-cancelled', 'assessment-archived',
  'assessment-finalized', 'assessment-results-released',
];
export const institutionPolicy = Object.freeze({
  pendingPerStudent: 5, institutionsPerUser: 5, studentsPerInstitution: 200,
  batchesPerInstitution: 20, batchesPerStudent: 10, consentVersion: '1',
  readLimit: 60, writeLimit: 15, queryTimeoutMs: 4000,
});

export function normalizeInstitutionName(value) {
  return value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

export function consecutiveAcademicYear(value) {
  return /^\d{4}-\d{4}$/.test(value) && Number(value.slice(5)) === Number(value.slice(0, 4)) + 1;
}

export const membershipTransitions = {
  student: { pending: ['approved', 'rejected'], approved: ['revoked'], rejected: ['approved'], revoked: ['approved'] },
  coordinator: { approved: ['revoked'], revoked: ['approved'] },
};
