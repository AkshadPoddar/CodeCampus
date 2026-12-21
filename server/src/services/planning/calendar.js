import { defaultPreferences } from '../../constants/planningPolicy.js';
import { practiceDay, shiftCalendarDay, startOfCalendarDay } from '../../utils/analyticsDates.js';

export function windowForDay(timezone, now) {
  const localDate = practiceDay(now, timezone);
  return { timezone, localDate, windowStartAt: startOfCalendarDay(localDate, timezone),
    windowEndAt: startOfCalendarDay(shiftCalendarDay(localDate, 1), timezone), pendingTimezone: null, effectiveAt: null, bridge: false };
}

function transitionAtBoundary(calendar) {
  const cutover = calendar.windowEndAt;
  const timezone = calendar.pendingTimezone;
  const localDate = practiceDay(cutover, timezone);
  if (localDate > calendar.localDate) {
    return { ...windowForDay(timezone, cutover), windowStartAt: cutover };
  }
  // A repeated/backward date uses the next old-zone label until a later new-zone midnight.
  const bridgeDate = shiftCalendarDay(calendar.localDate, 1);
  const end = startOfCalendarDay(shiftCalendarDay(bridgeDate, 1), timezone, cutover);
  return { timezone: calendar.timezone, localDate: bridgeDate, windowStartAt: cutover, windowEndAt: end,
    pendingTimezone: timezone, effectiveAt: end, bridge: true };
}

export function resolveCalendar(student, now) {
  let calendar = student.planningCalendar ? { ...student.planningCalendar } : windowForDay(student.practicePreferences?.timezone ?? defaultPreferences().timezone, now);
  if (now < calendar.windowEndAt) return calendar;
  // At most two cutovers are needed, including a possible bridge. Skip unissued ordinary days directly.
  while (calendar.pendingTimezone && now >= calendar.windowEndAt) calendar = transitionAtBoundary(calendar);
  if (now < calendar.windowEndAt) return calendar;
  const next = windowForDay(calendar.timezone, now);
  // A civil-time rollback near midnight can revisit the date whose window has already closed.
  if (next.localDate <= calendar.localDate) {
    const localDate = shiftCalendarDay(calendar.localDate, 1);
    return { ...next, localDate, windowStartAt: calendar.windowEndAt,
      windowEndAt: startOfCalendarDay(shiftCalendarDay(localDate, 1), calendar.timezone, calendar.windowEndAt) };
  }
  if (next.windowStartAt < calendar.windowEndAt) next.windowStartAt = calendar.windowEndAt;
  return next;
}

export function requestTimezone(calendar, timezone) {
  if (timezone === undefined) return calendar;
  if (timezone === calendar.timezone) return { ...calendar, pendingTimezone: null, effectiveAt: null };
  // Report the actual effective instant, including a predicted bridge, while the current window stays fixed.
  const pending = { ...calendar, pendingTimezone: timezone };
  const next = transitionAtBoundary(pending);
  return { ...pending, effectiveAt: next.bridge ? next.windowEndAt : calendar.windowEndAt };
}

export function effectivePreferences(student, calendar) {
  return { ...defaultPreferences(), ...student.practicePreferences, timezone: calendar.timezone };
}
export function publicWindow(calendar) {
  return { localDate: calendar.localDate, timezone: calendar.timezone, windowStartAt: calendar.windowStartAt, windowEndAt: calendar.windowEndAt };
}
