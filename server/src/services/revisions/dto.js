import { summaryFields } from '../../utils/problemSerializer.js';
import { java } from '../../config/judge.js';

export const publicProblemProjection = Object.fromEntries(summaryFields.map((field) => [field, 1]));
export const availableProblemMatch = { status: 'published', supportedLanguages: java.id };

export const scheduleProjection = {
  problemId: 1, firstCompletedAt: 1, stage: 1, intervalDays: 1, nextReviewAt: 1, scheduleTimezone: 1,
  lastReviewedAt: 1, lastOutcome: 1, reviewCount: 1, lapseCount: 1, version: 1, methodologyVersion: 1,
};

export const reviewProjection = {
  revisionScheduleId: 1, problemId: 1, reviewType: 1, submissionId: 1, submissionSuccessful: 1,
  outcome: 1, previousStage: 1, resultingStage: 1, previousDueAt: 1, nextReviewAt: 1,
  reviewedAt: 1, scheduleTimezone: 1, notes: 1, methodologyVersion: 1,
};

function pick(document, projection) {
  return Object.fromEntries(Object.keys(projection).map((field) => [field, document[field]]));
}

export function scheduleDto(schedule, problem, now) {
  return {
    id: String(schedule._id), ...pick(schedule, scheduleProjection), problemId: String(schedule.problemId),
    problem: problem ? { id: String(problem._id), ...pick(problem, publicProblemProjection) } : null,
    availability: problem ? 'available' : 'unavailable',
    reviewable: Boolean(problem) && schedule.nextReviewAt <= now,
  };
}

export function reviewDto(review) {
  return {
    id: String(review._id), ...pick(review, reviewProjection),
    problemId: String(review.problemId), revisionScheduleId: String(review.revisionScheduleId),
    submissionId: review.submissionId == null ? null : String(review.submissionId),
  };
}

export function paginated(items, totalItems, page, limit) {
  const totalPages = Math.ceil(totalItems / limit);
  return { items, pagination: { page, limit, totalItems, totalPages, hasPreviousPage: page > 1, hasNextPage: page < totalPages } };
}
