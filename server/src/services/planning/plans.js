import mongoose from 'mongoose';
import { planningPolicy as policy } from '../../constants/planningPolicy.js';
import { DailyStudyPlan } from '../../models/dailyStudyPlan.model.js';
import { RevisionSchedule } from '../../models/revisionSchedule.model.js';
import { User } from '../../models/user.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { readAnalyticsBreakdown } from '../analytics/overview.js';
import { dueCandidatesPipeline } from '../revisions/queue.js';
import { paginated } from '../revisions/dto.js';
import { readStudentPlanningProfile, enrollmentView } from '../tracks/enrollments.js';
import { readWindowActivities, completedItem, goalView } from './activity.js';
import { allocateItems, candidatesForPlan, snapshotFromPreferences, targetsFromPreferences } from './allocation.js';
import { effectivePreferences, publicWindow, resolveCalendar } from './calendar.js';
import { adaptiveSuggestion } from './suggestions.js';
import { loadPlanReferences, planAndGoals, primaryEnrollment } from './views.js';

let indexes;
export function ensurePlanIndexes() {
  indexes ??= DailyStudyPlan.createIndexes().catch((error) => { indexes = undefined; throw error; });
  return indexes;
}
const conflict = () => new ApiError(409, 'The current study plan changed. Reload and try again.');
const transactionOptions = { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, timeoutMS: 10000 };
function limited(message, retryAt) {
  const error = new ApiError(429, message);
  error.retryAt = retryAt;
  return error;
}
const currentPlan = (studentId, window, session = null) => DailyStudyPlan.findOne({ studentId, localDate: window.localDate,
  windowStartAt: window.windowStartAt, windowEndAt: window.windowEndAt }).session(session).lean();
function checkRefresh(plan, expectedVersion, now) {
  if (!plan || plan.planVersion !== expectedVersion || now >= plan.windowEndAt) throw conflict();
  if (plan.refreshCount >= policy.maxRefreshes) throw limited('Daily refresh limit reached', plan.windowEndAt);
  const previous = plan.lastRefreshedAt ?? plan.generatedAt;
  const retryAt = new Date(previous.getTime() + policy.refreshCooldownMs);
  if (now < retryAt) throw limited('Wait before refreshing the study plan', retryAt);
}

export async function dueRevisionCount(studentId, window) {
  const pipeline = dueCandidatesPipeline(new mongoose.Types.ObjectId(studentId), { end: window.windowEndAt });
  const [result] = await RevisionSchedule.collection.aggregate([...pipeline.slice(0, -1), { $count: 'count' }], { maxTimeMS: 4000, allowDiskUse: false }).toArray();
  return result?.count ?? 0;
}
async function readContext(studentId, now) {
  const student = await readStudentPlanningProfile(studentId);
  const window = resolveCalendar(student, now);
  const plan = await currentPlan(studentId, window);
  return { student, window, plan, preferences: effectivePreferences(student, window) };
}
async function currentView(studentId, context, now, { suggestion = true } = {}) {
  const { student, window, plan, preferences } = context;
  const prior = suggestion ? await DailyStudyPlan.find({ studentId, localDate: { $lt: window.localDate }, windowEndAt: { $lte: window.windowStartAt } })
    .sort({ localDate: -1 }).limit(policy.historyLookback).maxTimeMS(4000).lean() : [];
  const [activities, references, count] = await Promise.all([
    readWindowActivities(studentId, [plan ?? window, ...prior], now),
    loadPlanReferences(studentId, [...(plan ? [plan] : []), ...prior]), dueRevisionCount(studentId, window),
  ]);
  const primary = plan ? references.enrollments.get(String(plan.primaryEnrollmentId)) : await primaryEnrollment(studentId, student.primaryEnrollmentId);
  const activity = activities.get(window.localDate);
  const goals = goalView(plan ?? window, plan?.targets ?? targetsFromPreferences(preferences), activity, primary);
  const view = plan ? planAndGoals(plan, activity, references, now).plan : null;
  const priorGoals = prior.map((row) => goalView(row, row.targets, activities.get(row.localDate), references.enrollments.get(String(row.primaryEnrollmentId))));
  const assessedWork = [plan, ...prior].some((row) => row?.items.some(({ source }) => source === 'weak-topic'));
  return { plan: view, goals, suggestion: suggestion ? adaptiveSuggestion(preferences, priorGoals, count, primary?.status === 'active' || assessedWork) : null,
    dueRevisionCount: count, primary };
}
export async function todayPlan(studentId, now = new Date()) {
  const { plan, goals, suggestion } = await currentView(studentId, await readContext(studentId, now), now);
  return { plan, goals, suggestion };
}
async function responseForIssuedWindow(studentId, window, now) {
  const student = await readStudentPlanningProfile(studentId);
  const plan = await currentPlan(studentId, window);
  if (!plan) throw conflict();
  const preferences = effectivePreferences(student, resolveCalendar(student, now));
  const { plan: view, goals, suggestion } = await currentView(studentId, { student, window, plan, preferences }, now);
  return { plan: view, goals, suggestion };
}
export async function dailyGoals(studentId, now = new Date()) {
  const { goals, dueRevisionCount: count, primary } = await currentView(studentId, await readContext(studentId, now), now, { suggestion: false });
  const progress = primary ? (await enrollmentView(studentId, primary, now)).progress : null;
  return { goals, dueRevisionCount: count, primaryTrackProgress: progress };
}
export async function planHistory(studentId, { page, limit }, now = new Date()) {
  const [plans, count] = await Promise.all([
    DailyStudyPlan.find({ studentId }).sort({ localDate: -1 }).skip((page - 1) * limit).limit(limit).maxTimeMS(4000).lean(),
    DailyStudyPlan.countDocuments({ studentId }).maxTimeMS(4000),
  ]);
  const [activities, references] = await Promise.all([readWindowActivities(studentId, plans, now), loadPlanReferences(studentId, plans)]);
  return paginated(plans.map((plan) => planAndGoals(plan, activities.get(plan.localDate), references, now)), count, page, limit);
}

export async function mutateTodayPlan(studentId, { refresh = false, expectedVersion, clock = () => new Date() } = {}) {
  await ensurePlanIndexes();
  const initial = await readContext(studentId, clock());
  if (!refresh && initial.plan) return { created: false, data: await responseForIssuedWindow(studentId, initial.window, clock()) };
  if (refresh) checkRefresh(initial.plan, expectedVersion, clock());
  // The Phase 5 breakdown is read once outside the transaction. Canonical solve evidence and current
  // availability are rechecked in the transaction for the selected candidate set.
  const breakdown = await readAnalyticsBreakdown(studentId, clock());
  let result;
  try {
    result = await DailyStudyPlan.db.transaction(async (session) => {
      const now = clock();
      const student = await readStudentPlanningProfile(studentId, session);
      const window = resolveCalendar(student, now);
      const plan = await currentPlan(studentId, window, session);
      if (!refresh && plan) return { created: false, window };
      if (refresh) checkRefresh(plan, expectedVersion, now);
      const preferences = effectivePreferences(student, window);
      const targets = targetsFromPreferences(preferences);
      const primaryId = plan ? plan.primaryEnrollmentId : student.primaryEnrollmentId ?? null;
      const primary = await primaryEnrollment(studentId, primaryId, session);
      // Updating the same account document serializes plan issuance with timezone and primary changes.
      const account = await User.updateOne({ _id: studentId, role: 'student', isActive: true }, { $set: { planningCalendar: window } }, { session });
      if (!account.matchedCount) throw conflict();
      const activity = (await readWindowActivities(studentId, [plan ?? window], now, session)).get(window.localDate);
      const retained = (plan?.items ?? []).filter((item) => completedItem(item, activity));
      const candidates = await candidatesForPlan(new mongoose.Types.ObjectId(studentId), window, preferences, primary, breakdown, activity, now, session);
      const earnedDisplacedIds = (plan?.displacedItems ?? []).filter((item) => completedItem(item, activity)).map(({ problemId }) => String(problemId));
      const items = allocateItems(candidates, targets, activity, retained, window.localDate, earnedDisplacedIds);
      const selection = { targets, preferenceSnapshot: snapshotFromPreferences(preferences), items };
      if (clock() >= window.windowEndAt) throw conflict();
      if (!refresh) {
        await DailyStudyPlan.create([{ studentId, ...publicWindow(window), ...selection, primaryEnrollmentId: primaryId,
          generatedAt: now }], { session });
        return { created: true, window };
      }
      const selected = new Map(items.map((item) => [String(item.problemId), item]));
      const displacedItems = [...plan.displacedItems, ...plan.items.filter((item) => {
        const replacement = selected.get(String(item.problemId));
        return !replacement || replacement.activityType !== item.activityType;
      }).map((item) => ({ ...item, displacedAt: now }))];
      const updated = DailyStudyPlan.hydrate(plan);
      updated.set({ ...selection, displacedItems, lastRefreshedAt: now, refreshCount: plan.refreshCount + 1, planVersion: plan.planVersion + 1 });
      await updated.validate();
      const write = await DailyStudyPlan.updateOne({ _id: plan._id, studentId, planVersion: expectedVersion, windowEndAt: { $gt: now } },
        { $set: { ...selection, displacedItems, lastRefreshedAt: now }, $inc: { refreshCount: 1, planVersion: 1 } }, { session });
      if (!write.matchedCount) throw conflict();
      // A completion committing after the snapshot is still represented by the retained displaced reference.
      return { created: false, window };
    }, transactionOptions);
  } catch (error) {
    if (refresh || error.code !== 11000) throw error;
    const winner = await readContext(studentId, clock());
    if (!winner.plan) throw error;
    result = { created: false, window: winner.window };
  }
  return { created: result.created, data: await responseForIssuedWindow(studentId, result.window, clock()) };
}
