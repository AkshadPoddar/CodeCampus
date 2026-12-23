import { Problem } from '../../models/problem.model.js';
import { StudentTrackEnrollment } from '../../models/studentTrackEnrollment.model.js';
import { publicProblemProjection } from '../revisions/dto.js';
import { available, publicMetadata } from '../tracks/admin.js';
import { completedItem, goalView, planItemsWithEvidence, remainingCapacity } from './activity.js';
import { publicWindow } from './calendar.js';

export async function primaryEnrollment(studentId, enrollmentId, session = null) {
  if (!enrollmentId) return null;
  return StudentTrackEnrollment.findOne({ _id: enrollmentId, studentId }).session(session).lean();
}
export async function loadPlanReferences(studentId, plans) {
  const enrollmentIds = [...new Set(plans.map(({ primaryEnrollmentId }) => primaryEnrollmentId && String(primaryEnrollmentId)).filter(Boolean))];
  const problems = [...new Set(plans.flatMap(({ items, displacedItems }) => [...items, ...displacedItems]).map(({ problemId }) => String(problemId)))];
  const [enrollments, catalog] = await Promise.all([
    enrollmentIds.length ? StudentTrackEnrollment.find({ studentId, _id: { $in: enrollmentIds } }).maxTimeMS(4000).lean() : [],
    problems.length ? Problem.find({ _id: { $in: problems } }).select({ ...publicProblemProjection, status: 1, supportedLanguages: 1 }).maxTimeMS(4000).lean() : [],
  ]);
  return { enrollments: new Map(enrollments.map((row) => [String(row._id), row])), problems: new Map(catalog.map((row) => [String(row._id), row])) };
}
export function planView(plan, activity, problems, now) {
  const remaining = remainingCapacity(plan.targets, activity);
  const items = planItemsWithEvidence(plan, activity).map((item) => {
    const problem = problems.get(String(item.problemId));
    const category = item.activityType === 'revision' ? 'revisions' : 'newProblems';
    let status;
    if (completedItem(item, activity)) status = 'completed';
    else if (!available(problem)) status = 'unavailable';
    else if (now >= plan.windowEndAt || remaining[category] <= 0 || remaining.minutes < item.estimatedMinutes) status = 'deferred';
    else {
      status = 'pending';
      remaining[category]--;
      remaining.minutes -= item.estimatedMinutes;
    }
    return { problemId: String(item.problemId), problem: publicMetadata(problem),
      activityType: item.activityType, source: item.source, reasons: item.reasons, estimatedMinutes: item.estimatedMinutes, selectedAt: item.selectedAt,
      revisionScheduleId: item.revisionScheduleId ?? null, enrollmentId: item.enrollmentId ?? null, status };
  });
  const completedCount = items.filter(({ status }) => status === 'completed').length;
  const estimatedMinutes = items.reduce((sum, item) => sum + item.estimatedMinutes, 0);
  return { id: String(plan._id), ...publicWindow(plan), targets: plan.targets, primaryEnrollmentId: plan.primaryEnrollmentId ?? null,
    generatedAt: plan.generatedAt, lastRefreshedAt: plan.lastRefreshedAt, refreshCount: plan.refreshCount, planVersion: plan.planVersion,
    methodologyVersion: plan.methodologyVersion, items, progress: { plannedCount: items.length, completedCount,
      percentage: items.length ? Math.round(1000 * completedCount / items.length) / 10 : null, estimatedMinutes } };
}
export function planAndGoals(plan, activity, references, now) {
  const primary = references.enrollments.get(String(plan.primaryEnrollmentId));
  return { plan: planView(plan, activity, references.problems, now), goals: goalView(plan, plan.targets, activity, primary) };
}
