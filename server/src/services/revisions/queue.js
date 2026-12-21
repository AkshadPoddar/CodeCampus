import mongoose from 'mongoose';
import { revisionPolicy as policy } from '../../constants/revisionPolicy.js';
import { Problem } from '../../models/problem.model.js';
import { RevisionSchedule } from '../../models/revisionSchedule.model.js';
import { User } from '../../models/user.model.js';
import { readAnalyticsBreakdown } from '../analytics/overview.js';
import { practiceDay, shiftCalendarDay, startOfCalendarDay } from '../../utils/analyticsDates.js';
import { readSweepUpperBound, revisionReadOptions } from './completions.js';
import { availableProblemMatch, paginated, publicProblemProjection, scheduleDto, scheduleProjection } from './dto.js';
import { reviewedToday } from './history.js';
import { rankRevisionCandidates } from './ranking.js';
import { resolveCalendar, effectivePreferences } from '../planning/calendar.js';

const dueOrder = { nextReviewAt: 1, _id: 1 };
const aggregateOptions = { ...revisionReadOptions, maxTimeMS: policy.operationTimeoutMs, allowDiskUse: false };

export function revisionWindow(now) {
  const day = practiceDay(now, policy.timezone);
  return { start: startOfCalendarDay(day, policy.timezone), end: startOfCalendarDay(shiftCalendarDay(day, 1), policy.timezone) };
}

function withAvailability() {
  return [
    { $project: scheduleProjection },
    { $lookup: {
      from: Problem.collection.name, localField: 'problemId', foreignField: '_id', as: 'publicProblem',
      pipeline: [{ $match: availableProblemMatch }, { $project: publicProblemProjection }],
    } },
    { $set: { problem: { $ifNull: [{ $first: '$publicProblem' }, null] } } },
    { $unset: 'publicProblem' },
  ];
}

function categoryRange(category, window) {
  switch (category) {
    case 'overdue': return { $lt: window.start };
    case 'today': return { $gte: window.start, $lt: window.end };
    case 'upcoming': return { $gte: window.end };
    default: return undefined;
  }
}

function orderedAvailable(studentId, range, unavailable = false) {
  return [
    { $match: { studentId, ...(range && { nextReviewAt: range }) } },
    { $sort: dueOrder }, ...withAvailability(),
    { $match: { problem: unavailable ? null : { $ne: null } } },
  ];
}

export function revisionListPipeline(studentId, category, window, page, limit) {
  return [
    ...orderedAvailable(studentId, categoryRange(category, window), category === 'unavailable'),
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], count: [{ $count: 'total' }] } },
  ];
}

export function dueCandidatesPipeline(studentId, window) {
  return [...orderedAvailable(studentId, { $lt: window.end }), { $limit: policy.rankingCandidateLimit }];
}

export async function listRevisionSchedules(userId, { category, page, limit }, now = new Date()) {
  const student = await User.collection.findOne({ _id: new mongoose.Types.ObjectId(userId) }, { projection: { practicePreferences: 1, planningCalendar: 1 }, ...revisionReadOptions });
  const calendar = resolveCalendar(student ?? {}, now);
  const [result] = await RevisionSchedule.collection.aggregate(
    revisionListPipeline(new mongoose.Types.ObjectId(userId), category, { start: calendar.windowStartAt, end: calendar.windowEndAt }, page, limit), aggregateOptions,
  ).toArray();
  return paginated((result?.items ?? []).map((item) => scheduleDto(item, item.problem, now)), result?.count[0]?.total ?? 0, page, limit);
}

export async function overviewCounts(studentId, window) {
  const [counts] = await RevisionSchedule.collection.aggregate([
    { $match: { studentId } }, ...withAvailability(),
    { $group: {
      _id: null,
      overdueCount: { $sum: { $cond: [{ $and: [{ $ne: ['$problem', null] }, { $lt: ['$nextReviewAt', window.start] }] }, 1, 0] } },
      dueTodayCount: { $sum: { $cond: [{ $and: [{ $ne: ['$problem', null] },
        { $gte: ['$nextReviewAt', window.start] }, { $lt: ['$nextReviewAt', window.end] }] }, 1, 0] } },
      upcomingCount: { $sum: { $cond: [{ $and: [{ $ne: ['$problem', null] }, { $gte: ['$nextReviewAt', window.end] }] }, 1, 0] } },
      unavailableCount: { $sum: { $cond: [{ $eq: ['$problem', null] }, 1, 0] } },
    } },
    { $project: { _id: 0 } },
  ], aggregateOptions).toArray();
  return counts ?? { overdueCount: 0, dueTodayCount: 0, upcomingCount: 0, unavailableCount: 0 };
}

async function reconciliationStatus(studentId, now) {
  const student = await User.collection.findOne({ _id: studentId }, {
    ...revisionReadOptions, projection: { revisionReconciliation: 1 },
  });
  const marker = student?.revisionReconciliation;
  if (marker) return { state: marker.state, nextSweepAt: marker.nextSweepAt ?? null };
  const upper = await readSweepUpperBound(studentId, now);
  return { state: upper ? 'in-progress' : 'caught-up', nextSweepAt: null };
}

export async function revisionOverview(userId, { now = new Date(), logger = console } = {}) {
  const studentId = new mongoose.Types.ObjectId(userId);
  const student = await User.collection.findOne({ _id: studentId }, { projection: { practicePreferences: 1, planningCalendar: 1 }, ...revisionReadOptions });
  const calendar = resolveCalendar(student ?? {}, now);
  const preferences = effectivePreferences(student ?? {}, calendar);
  const window = { start: calendar.windowStartAt, end: calendar.windowEndAt };
  const [counts, todayReviews, reconciliation, upcoming] = await Promise.all([
    overviewCounts(studentId, window), reviewedToday(studentId, window), reconciliationStatus(studentId, now),
    RevisionSchedule.collection.aggregate([
      ...orderedAvailable(studentId, { $gte: window.end }), { $limit: policy.upcomingPreviewLimit },
    ], aggregateOptions).toArray(),
  ]);
  const remaining = Math.max(0, preferences.revisions - todayReviews.total);
  let recommendedQueue = [];
  if (remaining && counts.overdueCount + counts.dueTodayCount > 0) {
    const candidates = await RevisionSchedule.collection.aggregate(dueCandidatesPipeline(studentId, window), aggregateOptions).toArray();
    if (candidates.length) {
      let topics = [];
      try {
        ({ topics } = await readAnalyticsBreakdown(userId, now));
      } catch {
        logger.warn('[revision] Topic assessment is unavailable; ranking uses review evidence.');
      }
      recommendedQueue = rankRevisionCandidates(candidates, topics, now, remaining, calendar.timezone, calendar.localDate, calendar.windowEndAt).map(({ schedule, priorityScore, reasons }) => ({
        ...scheduleDto(schedule, schedule.problem, now), priorityScore, reasons,
      }));
    }
  }
  return {
    ...counts, reviewGoal: student?.practicePreferences ? preferences.revisions : null, reviewedToday: todayReviews, recommendedQueue,
    upcomingPreview: upcoming.map((item) => scheduleDto(item, item.problem, now)), reconciliation,
  };
}
