import { analyticsPolicy as policy, infrastructureVerdicts, pendingOrCancelledStatuses, successfulVerdicts } from '../../constants/analyticsPolicy.js';
import { calculateStreaks, practiceDay, shiftCalendarDay } from '../../utils/analyticsDates.js';
import { readActivityDays, readFirstCompletions, readRecentSubmissions, readSubmissionActivity } from './queries.js';
import { percentage } from './scoring.js';

export function buildActivity(days, completions, today, period) {
  const dayTotals = new Map(days.map((row) => [row._id, row]));
  const firstCompletions = new Map(completions.map(({ _id, count }) => [_id, count]));
  const heatmap = Array.from({ length: policy.heatmapDays }, (_, index) => {
    const date = shiftCalendarDay(today, index + 1 - policy.heatmapDays);
    const { attempts = 0, successes = 0, completedProblems = 0 } = dayTotals.get(date) ?? {};
    return { date, attempts, successes, completedProblems, level: policy.heatmapThresholds.filter((minimum) => attempts >= minimum).length };
  });
  let cumulativeCompletions = firstCompletions.get('earlier') ?? 0;
  const trends = heatmap.slice(-period).map(({ date, attempts, successes }) => {
    const firstTimeCompletions = firstCompletions.get(date) ?? 0;
    cumulativeCompletions += firstTimeCompletions;
    return {
      date, attempts, successes, unsuccessful: attempts - successes, firstTimeCompletions, cumulativeCompletions,
      accuracy: percentage(successes, attempts),
    };
  });
  return { heatmap, trends, streaks: calculateStreaks(days.map(({ _id }) => _id), today) };
}

function safeMetric(value) {
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function summarizeVerdicts({ eligible, official }) {
  const total = eligible.reduce((sum, row) => sum + row.count, 0);
  const distribution = eligible.map(({ _id, count }) => ({ verdict: _id, count, percentage: percentage(count, total) }));
  const excluded = { infrastructure: 0, queued: 0, running: 0, cancelled: 0, other: 0 };
  for (const { _id: { status, verdict }, count } of official) {
    if (pendingOrCancelledStatuses.includes(status)) excluded[status] += count;
    else if (infrastructureVerdicts.includes(verdict)) excluded.infrastructure += count;
    else excluded.other += count;
  }
  excluded.other -= total;
  return { total, distribution, excluded };
}

function serializeRecentSubmissions({ recent, eligibleRecent }) {
  const eligibleIds = new Set(eligibleRecent.map(({ _id }) => String(_id)));
  return recent.map((job) => {
    const submissionId = String(job._id);
    const eligibleForAnalytics = eligibleIds.has(submissionId);
    return {
      submissionId, problemTitle: job.problemTitle, problemSlug: job.problemSlug, difficulty: job.difficulty,
      createdAt: job.createdAt, verdict: job.verdict ?? null, status: job.status, gradingMethod: job.gradingMethod ?? null,
      eligibleForAnalytics, practiceCompleted: eligibleForAnalytics && successfulVerdicts.includes(job.verdict),
      reportedMetrics: { cpuTime: safeMetric(job.reportedMetrics?.cpuTime), memory: safeMetric(job.reportedMetrics?.memory) },
    };
  });
}

export async function studentAnalyticsActivity(userId, period, now = new Date()) {
  const today = practiceDay(now);
  const trendStart = shiftCalendarDay(today, 1 - period);
  const [days, completions, submissions] = await Promise.all([
    readActivityDays(userId, now), readFirstCompletions(userId, now, trendStart), readSubmissionActivity(userId, now),
  ]);
  return {
    computedAt: now, timezone: policy.timezone, period, heatmapThresholds: policy.heatmapThresholds,
    ...buildActivity(days, completions, today, period),
    verdicts: summarizeVerdicts(submissions), recentActivity: serializeRecentSubmissions(submissions),
  };
}

export async function studentAnalyticsRecentActivity(userId, limit, now = new Date()) {
  const submissions = await readRecentSubmissions(userId, now, limit);
  return { computedAt: now, timezone: policy.timezone, recentActivity: serializeRecentSubmissions(submissions) };
}
