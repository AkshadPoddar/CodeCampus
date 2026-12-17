import { analyticsPolicy as policy } from '../constants/analyticsPolicy.js';

const dateFormat = new Intl.DateTimeFormat('en', {
  timeZone: policy.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function practiceDay(date) {
  const parts = Object.fromEntries(dateFormat.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function shiftCalendarDay(day, offset) {
  // UTC here is a calendar-only representation of an already localized date.
  const calendar = new Date(`${day}T00:00:00Z`);
  calendar.setUTCDate(calendar.getUTCDate() + offset);
  return calendar.toISOString().slice(0, 10);
}

export function calculateStreaks(days, today) {
  let previous = null;
  let currentRun = 0;
  let longestStreak = 0;
  let activeDays = 0;
  for (const day of days) {
    if (day === previous) continue;
    currentRun = previous === shiftCalendarDay(day, -1) ? currentRun + 1 : 1;
    longestStreak = Math.max(longestStreak, currentRun);
    previous = day;
    activeDays += 1;
  }
  return {
    currentStreak: previous === today || previous === shiftCalendarDay(today, -1) ? currentRun : 0,
    longestStreak, activeDays, lastActiveDate: previous,
  };
}
