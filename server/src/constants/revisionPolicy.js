import { analyticsPolicy } from './analyticsPolicy.js';

export const revisionPolicy = Object.freeze({
  version: 1,
  timezone: analyticsPolicy.timezone,
  intervals: Object.freeze([1, 3, 7, 14, 30, 60, 90]),
  initialStage: 0,
  outcomes: Object.freeze(['again', 'hard', 'good', 'easy']),
  reconciliationBatchLimit: 100,
  reconciliationRequestsPerMinute: 6,
  reconciliationSweepCooldownMs: 5 * 60_000,
  operationTimeoutMs: 4000,
  reviewTransactionTimeoutMs: 10_000,
  readsPerMinute: 30,
  reviewsPerMinute: 10,
  defaultReviewTarget: 3,
  rankingCandidateLimit: 100,
  upcomingPreviewLimit: 10,
  priorityWeights: Object.freeze({ urgency: 40, weakness: 30, lapses: 20, age: 10 }),
  priorityCaps: Object.freeze({ urgencyDays: 14, lapses: 5, ageDays: 90 }),
});

export function intervalForStage(stage) {
  if (!Number.isInteger(stage) || stage < 0 || stage >= revisionPolicy.intervals.length) {
    throw new RangeError('Invalid revision stage');
  }
  return revisionPolicy.intervals[stage];
}

export function stageAfterRating(stage, rating) {
  intervalForStage(stage);
  switch (rating) {
    case 'again': return revisionPolicy.initialStage;
    case 'hard': return Math.max(revisionPolicy.initialStage, stage - 1);
    case 'good': return Math.min(revisionPolicy.intervals.length - 1, stage + 1);
    case 'easy': return Math.min(revisionPolicy.intervals.length - 1, stage + 2);
    case 'skipped': return stage;
    default: throw new RangeError('Invalid revision rating');
  }
}
