export const assessmentTypes = ['timed-assessment', 'private-contest'];
export const assessmentStatuses = ['draft', 'published', 'cancelled', 'archived'];
export const assessmentAvailabilities = ['hidden', 'upcoming', 'available', 'closed', 'cancelled', 'archived'];
export const eligibilityPolicies = ['institution', 'batches', 'students'];
export const gradingModes = ['simulated', 'output-based-practice', 'verified'];
export const resultVisibilities = ['after-close', 'manual-release'];
export const leaderboardVisibilities = ['hidden', 'after-close', 'after-release'];
export const withdrawalReasons = ['membership-revoked', 'batch-no-longer-eligible', 'inactive-account', 'institution-suspended', 'event-cancelled'];
export const assessmentPolicy = Object.freeze({
  maxProblems: 5, maxPoints: 1000, maxParticipants: 20, maxBatches: 10, maxOpen: 10,
  minDuration: 5, maxDuration: 180, maxWindowMs: 12 * 3600000,
  maxSnapshotBytes: 1.5 * 1024 * 1024, maxCases: 20, processingGuardMs: 5000,
  scoringPolicy: 'full-problem-v1', capacityVersion: '1',
});

export function assessmentAvailability(record, now) {
  if (record.status === 'draft') return 'hidden';
  if (record.status !== 'published') return record.status;
  return now < record.startAt ? 'upcoming' : now < record.endAt ? 'available' : 'closed';
}

export const resultVisible = (event) => event.resultState === 'finalized' &&
  (event.resultVisibility === 'after-close' || Boolean(event.releasedAt));
export const boardVisible = (event) => resultVisible(event) && event.leaderboardVisibility !== 'hidden' &&
  (event.leaderboardVisibility === 'after-close' || Boolean(event.releasedAt));
