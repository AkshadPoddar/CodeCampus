import { intervalForStage, revisionPolicy, stageAfterRating } from '../../constants/revisionPolicy.js';
import { practiceDay, shiftCalendarDay, startOfCalendarDay } from '../../utils/analyticsDates.js';

export function revisionDueAt(completedAt, stage = revisionPolicy.initialStage, timezone = revisionPolicy.timezone) {
  if (!(completedAt instanceof Date) || !Number.isFinite(completedAt.getTime())) {
    throw new RangeError('Invalid completion date');
  }
  const dueDay = shiftCalendarDay(practiceDay(completedAt, timezone), intervalForStage(stage));
  // Some historic fall-back transitions revisit the previous date after midnight.
  // Choose a future occurrence of the target calendar boundary.
  return startOfCalendarDay(dueDay, timezone, completedAt);
}

export function reviewTransition(schedule, outcome, reviewedAt, timezone = schedule.scheduleTimezone) {
  const stage = stageAfterRating(schedule.stage, outcome);
  if (outcome === 'skipped') return null;
  return {
    stage, intervalDays: intervalForStage(stage),
    nextReviewAt: revisionDueAt(reviewedAt, stage, timezone),
    lastReviewedAt: reviewedAt, lastOutcome: outcome,
    reviewCount: schedule.reviewCount + 1,
    lapseCount: schedule.lapseCount + Number(outcome === 'again'),
    version: schedule.version + 1,
  };
}
