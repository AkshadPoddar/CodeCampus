import { analyticsPolicy as policy } from '../constants/analyticsPolicy.js';

const dateFormat = new Intl.DateTimeFormat('en', {
  timeZone: policy.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
});

function localDateFormat(timezone) {
  if (typeof timezone !== 'string' || /^[+-]/.test(timezone)) throw new RangeError('Invalid IANA timezone');
  return timezone === policy.timezone ? dateFormat : new Intl.DateTimeFormat('en', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  });
}

export function validTimezone(timezone) {
  try {
    localDateFormat(timezone);
    return true;
  } catch {
    return false;
  }
}

function localDay(date, formatter) {
  const parts = Object.fromEntries(formatter.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year.padStart(4, '0')}-${parts.month}-${parts.day}`;
}

export function practiceDay(date, timezone = policy.timezone) {
  return localDay(date, localDateFormat(timezone));
}

export function shiftCalendarDay(day, offset) {
  // UTC here is a calendar-only representation of an already localized date.
  const calendar = new Date(`${day}T00:00:00Z`);
  calendar.setUTCDate(calendar.getUTCDate() + offset);
  return calendar.toISOString().slice(0, 10);
}

export function validCalendarDate(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

const dayMs = 86_400_000;

function offsetAt(instant, formatter) {
  const name = formatter.formatToParts(instant).find(({ type }) => type === 'timeZoneName').value;
  if (name === 'GMT') return 0;
  const [, sign, hours, minutes, seconds = '0'] = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(name);
  return (sign === '-' ? -1 : 1) * (Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds)) * 1000;
}

export function startOfCalendarDay(day, timezone = policy.timezone, after = null) {
  const utcMidnight = new Date(`${day}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(utcMidnight.getTime())
    || utcMidnight.toISOString().slice(0, 10) !== day) throw new RangeError('Invalid calendar date');
  const formatter = localDateFormat(timezone);
  const offsets = new Intl.DateTimeFormat('en', { timeZone: timezone, timeZoneName: 'longOffset' });
  const anchor = utcMidnight.getTime();
  const afterMs = after === null ? -Infinity : after.getTime();

  // Check both offsets around midnight. A repeated midnight uses its earliest occurrence.
  const nearbyOffsets = new Set([-2, 0, 2].map((days) => offsetAt(anchor + days * dayMs, offsets)));
  const midnights = [...nearbyOffsets].map((offset) => anchor - offset)
    .filter((instant) => instant > afterMs && instant + offsetAt(instant, offsets) === anchor);
  if (midnights.length) return new Date(Math.min(...midnights));

  // A midnight gap (or a skipped local date) starts at the first valid instant after the gap.
  let lower = Math.max(anchor - 2 * dayMs, afterMs);
  let upper = anchor + 2 * dayMs;
  while (upper - lower > 1) {
    const middle = Math.floor((lower + upper) / 2);
    if (localDay(middle, formatter) < day) lower = middle;
    else upper = middle;
  }
  return new Date(upper);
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
