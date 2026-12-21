import mongoose from 'mongoose';
import { Execution } from '../../models/execution.model.js';
import { RevisionReview } from '../../models/revisionReview.model.js';
import { planningPolicy as policy } from '../../constants/planningPolicy.js';
import { firstCompletionPipeline, revisionReadOptions } from '../revisions/completions.js';
import { trackProblems } from '../tracks/admin.js';
import { publicWindow } from './calendar.js';

const oid = (value) => new mongoose.Types.ObjectId(value);
const options = (session) => ({ ...(session ? { session } : revisionReadOptions), allowDiskUse: false, maxTimeMS: 4000 });
const windowMatch = (windows, field) => ({ $or: windows.map(({ windowStartAt, windowEndAt }) => ({ [field]: { $gte: windowStartAt, $lt: windowEndAt } })) });
const inside = (instant, window) => instant >= window.windowStartAt && instant < window.windowEndAt;
export const emptyActivity = () => ({ newPractice: new Map(), revisions: new Map() });

export async function readWindowActivities(studentId, windows, now, session = null) {
  const activities = new Map(windows.map((window) => [window.localDate, emptyActivity()]));
  if (!windows.length) return activities;
  const completionsPipeline = [
    ...firstCompletionPipeline(studentId, null, now), { $match: windowMatch(windows, 'first.completedAt') },
    { $lookup: { from: Execution.collection.name, localField: 'first.submissionId', foreignField: '_id', as: 'execution', pipeline: [{ $project: { difficulty: 1 } }] } },
    { $project: { completedAt: '$first.completedAt', difficulty: { $first: '$execution.difficulty' } } },
  ];
  const reviewsPipeline = [
    { $match: { studentId: oid(studentId), reviewedAt: { $lte: now }, ...windowMatch(windows, 'reviewedAt') } },
    { $project: { problemId: 1, official: { $eq: ['$reviewType', 'official-practice'] }, localDate: { $switch: {
      branches: windows.map(({ localDate, windowStartAt, windowEndAt }) => ({ case: { $and: [{ $gte: ['$reviewedAt', windowStartAt] }, { $lt: ['$reviewedAt', windowEndAt] }] }, then: localDate })), default: null,
    } } } },
    { $group: { _id: { localDate: '$localDate', problemId: '$problemId' }, official: { $max: '$official' } } },
  ];
  // The driver requires operations within a MongoDB transaction to run sequentially.
  const readCompletions = () => Execution.collection.aggregate(completionsPipeline, options(session)).toArray();
  const readReviews = () => RevisionReview.collection.aggregate(reviewsPipeline, options(session)).toArray();
  const [completions, reviews] = session ? [await readCompletions(), await readReviews()] : await Promise.all([readCompletions(), readReviews()]);
  for (const completion of completions) {
    const window = windows.find((candidate) => inside(completion.completedAt, candidate));
    if (window) activities.get(window.localDate).newPractice.set(String(completion._id), completion);
  }
  for (const { _id, official } of reviews) activities.get(_id.localDate)?.revisions.set(String(_id.problemId), official);
  return activities;
}

export function completedItem(item, activity) {
  const id = String(item.problemId);
  return item.activityType === 'revision' ? activity.revisions.has(id) : activity.newPractice.has(id);
}
export function earnedMinutes(activity) {
  let total = 0;
  for (const { difficulty } of activity.newPractice.values()) total += policy.estimates[difficulty] ?? policy.estimates.easy;
  for (const id of activity.revisions.keys()) if (!activity.newPractice.has(id)) total += policy.estimates.revision;
  return total;
}
export function remainingCapacity(targets, activity) {
  return { minutes: Math.max(0, targets.availableMinutes - earnedMinutes(activity)),
    newProblems: Math.max(0, targets.newProblems - activity.newPractice.size), revisions: Math.max(0, targets.revisions - activity.revisions.size) };
}
const percent = (actual, target) => target > 0 ? Math.min(100, Math.round(actual * 1000 / target) / 10) : null;
export function goalView(window, targets, activity, primary) {
  const official = [...activity.revisions.values()].filter(Boolean).length;
  const trackIds = primary ? new Set(trackProblems(primary.curriculum).map(({ problemId }) => String(problemId))) : new Set();
  const trackProblemsCompleted = [...activity.newPractice.keys()].filter((key) => trackIds.has(key)).length;
  return { ...publicWindow(window), targets, newProblemsCompleted: activity.newPractice.size,
    revisionsCompleted: activity.revisions.size, officialPracticeReviewed: official, selfReportedReviewed: activity.revisions.size - official,
    trackProblemsCompleted, newProblemsPercentage: percent(activity.newPractice.size, targets.newProblems),
    revisionsPercentage: percent(activity.revisions.size, targets.revisions) };
}

export function planItemsWithEvidence(plan, activity) {
  const items = new Map(plan.items.map((item) => [String(item.problemId), item]));
  for (const item of plan.displacedItems) {
    if (!completedItem(item, activity)) continue;
    const present = items.get(String(item.problemId));
    if (!present || !completedItem(present, activity)) items.set(String(item.problemId), item);
  }
  return [...items.values()];
}
