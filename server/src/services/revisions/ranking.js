import { revisionPolicy as policy } from '../../constants/revisionPolicy.js';
import { practiceDay } from '../../utils/analyticsDates.js';

const calendarDayMs = 86_400_000;
const { priorityWeights: weights, priorityCaps: caps } = policy;
const bounded = (value) => Math.max(0, Math.min(1, value));
const dayDifference = (later, earlier) => (Date.parse(`${later}T00:00:00Z`) - Date.parse(`${earlier}T00:00:00Z`)) / calendarDayMs;
const byDue = (a, b) => a.nextReviewAt - b.nextReviewAt || String(a._id ?? a.id).localeCompare(String(b._id ?? b.id));

export function rankRevisionCandidates(candidates, topics, now, limit, timezone = policy.timezone, localDate = practiceDay(now, timezone), windowEnd = null) {
  const today = localDate;
  const assessed = new Map(topics.filter(({ score }) => Number.isFinite(score)).map((topic) => [topic.topic, topic]));
  const ranked = candidates.filter(({ problem, nextReviewAt }) => problem && (windowEnd ? nextReviewAt < windowEnd : practiceDay(nextReviewAt, timezone) <= today))
    .sort(byDue).slice(0, policy.rankingCandidateLimit).map((schedule) => {
    const dueDay = practiceDay(schedule.nextReviewAt, timezone);
    const overdueDays = Math.max(0, dayDifference(today, dueDay));
    const reasons = [overdueDays ? `Overdue by ${overdueDays} calendar day(s).` : 'Due today.'];
    let weight = weights.urgency + weights.lapses;
    let points = weights.urgency * bounded(overdueDays / caps.urgencyDays)
      + weights.lapses * bounded(schedule.lapseCount / caps.lapses);
    const weakest = (schedule.problem.topics ?? []).map((tag) => assessed.get(tag)).filter(Boolean)
      .sort((a, b) => a.score - b.score || a.topic.localeCompare(b.topic))[0];
    if (weakest) {
      weight += weights.weakness;
      points += weights.weakness * bounded((100 - weakest.score) / 100);
      reasons.push(`${weakest.label ?? weakest.topic} has an assessed topic score of ${Math.round(weakest.score)}%.`);
    }
    if (schedule.lapseCount) reasons.push(`Recorded ${schedule.lapseCount} previous lapse(s).`);
    if (schedule.lastReviewedAt) {
      const age = Math.max(0, dayDifference(today, practiceDay(schedule.lastReviewedAt, timezone)));
      weight += weights.age;
      points += weights.age * bounded(age / caps.ageDays);
      reasons.push(`Last reviewed ${age} calendar day(s) ago.`);
    } else reasons.push('First scheduled review.');
    return { schedule, dueDay, priorityScore: Math.min(100, 100 * points / weight), reasons };
  });
  ranked.sort((a, b) => a.dueDay.localeCompare(b.dueDay) || b.priorityScore - a.priorityScore || byDue(a.schedule, b.schedule));
  return ranked.slice(0, Math.max(0, limit));
}
