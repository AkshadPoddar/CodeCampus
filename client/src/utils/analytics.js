import { executionLabel } from '../services/judgeService.js';
import { displayLabel } from './problems.js';

export const percent = (value) => value == null ? '—' : `${Number(value.toFixed(1))}%`;
export const scoreLabel = (score) => score == null ? '—' : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 1 }).format(score);
export const verdictLabel = (verdict) => verdict === 'accepted' ? 'Accepted (Verified)' : executionLabel(verdict);
export const titleCase = (value) => value.split('-').map(displayLabel).join(' ');
export const topicUrl = (topic) => `/problems?topic=${encodeURIComponent(topic)}`;

const dayFormat = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: 'UTC' });
export const calendarLabel = (day) => dayFormat.format(new Date(`${day}T00:00:00Z`));
export const activityLabel = ({ date, attempts, successes, completedProblems }) =>
  `${calendarLabel(date)} · ${attempts} eligible ${attempts === 1 ? 'submission' : 'submissions'} · ${successes} successful · ${completedProblems} ${completedProblems === 1 ? 'problem' : 'problems'} completed`;

export function summarizeTrend(trends) {
  return trends.reduce((total, day) => ({
    attempts: total.attempts + day.attempts,
    successes: total.successes + day.successes,
    completions: total.completions + day.firstTimeCompletions,
  }), { attempts: 0, successes: 0, completions: 0 });
}
