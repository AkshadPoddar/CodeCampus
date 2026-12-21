import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { defaultPreferences } from '../src/constants/planningPolicy.js';
import { allocateItems } from '../src/services/planning/allocation.js';
import { completedItem, emptyActivity, earnedMinutes, goalView, planItemsWithEvidence } from '../src/services/planning/activity.js';
import { effectivePreferences, requestTimezone, resolveCalendar, windowForDay } from '../src/services/planning/calendar.js';
import { adaptiveSuggestion } from '../src/services/planning/suggestions.js';
import { preferencesBody, preferencesPatch } from '../src/validators/planning.validator.js';
import { DailyStudyPlan } from '../src/models/dailyStudyPlan.model.js';

const date = (value) => new Date(value);
const oid = () => new mongoose.Types.ObjectId();
const hours = (window) => (window.windowEndAt - window.windowStartAt) / 3600000;
const item = (activityType = 'new-practice', estimatedMinutes = 15, problemId = oid()) => ({ problemId, activityType, estimatedMinutes,
  source: activityType === 'revision' ? 'revision' : 'foundation', reasons: ['Practice'], selectedAt: date('2026-12-21T00:00:00Z'),
  ...(activityType === 'revision' && { revisionScheduleId: oid() }) });
const targets = { availableMinutes: 60, newProblems: 2, revisions: 3 };

describe('Planning calendar contract', () => {
  it.each([
    ['Asia/Kolkata', '2026-12-31T18:29:59Z', '2026-12-31', '2026-12-30T18:30:00.000Z', '2026-12-31T18:30:00.000Z'],
    ['Asia/Kolkata', '2026-12-31T18:30:00Z', '2027-01-01', '2026-12-31T18:30:00.000Z', '2027-01-01T18:30:00.000Z'],
    ['Asia/Kolkata', '2028-02-29T18:30:00Z', '2028-03-01', '2028-02-29T18:30:00.000Z', '2028-03-01T18:30:00.000Z'],
    ['America/New_York', '2026-03-08T15:00:00Z', '2026-03-08', '2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z'],
    ['America/New_York', '2026-11-01T15:00:00Z', '2026-11-01', '2026-11-01T04:00:00.000Z', '2026-11-02T05:00:00.000Z'],
  ])('resolves calendar window %#', (timezone, instant, localDate, start, end) => {
    const window = windowForDay(timezone, date(instant));
    expect(window.localDate).toBe(localDate);
    expect(window.windowStartAt.toISOString()).toBe(start);
    expect(window.windowEndAt.toISOString()).toBe(end);
  });
  it('schedules a forward cutover without rewriting the current window', () => {
    const window = windowForDay('Asia/Kolkata', date('2026-12-21T01:00:00Z'));
    const pending = requestTimezone(window, 'Pacific/Kiritimati');
    expect(pending.windowEndAt).toEqual(window.windowEndAt);
    const next = resolveCalendar({ planningCalendar: pending }, window.windowEndAt);
    expect(next.timezone).toBe('Pacific/Kiritimati');
    expect(next.windowStartAt).toEqual(window.windowEndAt);
    expect(next.localDate > window.localDate).toBe(true);
    expect(next.pendingTimezone).toBeNull();
  });
  it('bridges a backward large-offset transition and never repeats a plan date', () => {
    const old = windowForDay('Pacific/Kiritimati', date('2026-12-21T01:00:00Z'));
    const pending = requestTimezone(old, 'Pacific/Pago_Pago');
    const bridge = resolveCalendar({ planningCalendar: pending }, old.windowEndAt);
    expect(bridge).toMatchObject({ bridge: true, localDate: '2026-12-22', timezone: old.timezone, pendingTimezone: 'Pacific/Pago_Pago' });
    expect(bridge.windowStartAt).toEqual(old.windowEndAt);
    expect(bridge.windowEndAt).toEqual(pending.effectiveAt);
    expect(hours(bridge)).toBeGreaterThan(24);
    const next = resolveCalendar({ planningCalendar: bridge }, bridge.windowEndAt);
    expect(next).toMatchObject({ bridge: false, localDate: '2026-12-23', timezone: 'Pacific/Pago_Pago', pendingTimezone: null });
    expect(next.windowStartAt).toEqual(bridge.windowEndAt);
    expect(effectivePreferences({}, bridge).timezone).toBe(old.timezone);
  });
  it('replaces and cancels pending changes without moving fixed boundaries', () => {
    const old = windowForDay('Asia/Kolkata', date('2026-12-21T01:00:00Z'));
    const pending = requestTimezone(old, 'America/New_York');
    const replacement = requestTimezone(pending, 'Europe/London');
    expect(replacement.pendingTimezone).toBe('Europe/London');
    expect(replacement.windowEndAt).toEqual(old.windowEndAt);
    expect(requestTimezone(replacement, old.timezone)).toEqual(old);
    const later = resolveCalendar({ planningCalendar: pending }, date('2027-01-15T10:00:00Z'));
    expect(later.timezone).toBe('America/New_York');
    expect(later.localDate).toBe('2027-01-15');
  });
});

describe('Study planner policy', () => {
  it('validates preferences, rejects invalid timezone and merged disabled targets', () => {
    expect(preferencesBody.safeParse(defaultPreferences()).success).toBe(true);
    expect(preferencesBody.safeParse({ ...defaultPreferences(), newProblems: 0, revisions: 0 }).success).toBe(false);
    for (const input of [{ timezone: '+05:30' }, { preferredTopics: ['invalid'] }, { preferredTopics: ['arrays', 'arrays'] }, { availableMinutes: 241 }, { newProblems: 11 }, { revisions: 16 }, { placementInterests: ['x', 'x'] }, { studentId: 'x' }]) {
      expect(preferencesPatch.safeParse({ expectedVersion: 0, ...input }).success).toBe(false);
    }
  });
  it('fits three reviews and two Easy problems into 60 minutes without duplicates', () => {
    const newPractice = [item(), item(), item()];
    const revisions = Array.from({ length: 4 }, () => item('revision', 10));
    const selected = allocateItems({ newPractice: [newPractice[0], ...newPractice], revisions }, targets, emptyActivity(), [], '2026-12-21');
    expect(selected).toHaveLength(5);
    expect(selected.reduce((sum, row) => sum + row.estimatedMinutes, 0)).toBe(60);
    expect(new Set(selected.map(({ problemId }) => String(problemId))).size).toBe(5);
  });
  it('uses day parity when only one category fits and can reserve an affordable fallback', () => {
    const newPractice = [item()]; const revisions = [item('revision', 10)];
    const small = { availableMinutes: 15, revisions: 1, newProblems: 1 };
    expect(allocateItems({ newPractice, revisions }, small, emptyActivity(), [], '2026-12-20')[0].activityType).toBe('revision');
    expect(allocateItems({ newPractice, revisions }, small, emptyActivity(), [], '2026-12-21')[0].activityType).toBe('new-practice');
    const result = allocateItems({ newPractice: [item('new-practice', 30), item()], revisions }, { ...small, availableMinutes: 30 }, emptyActivity(), [], '2026-12-21');
    expect(result).toHaveLength(2);
    expect(result.reduce((sum, row) => sum + row.estimatedMinutes, 0)).toBe(25);
  });
  it('counts overlapping earned work once for time and preserves matching displaced evidence', () => {
    const practice = item(); const review = item('revision', 10, practice.problemId);
    const activity = emptyActivity();
    activity.newPractice.set(String(practice.problemId), { difficulty: 'easy' });
    activity.revisions.set(String(practice.problemId), true);
    expect(earnedMinutes(activity)).toBe(15);
    expect(completedItem(review, activity)).toBe(true);
    expect(planItemsWithEvidence({ items: [review], displacedItems: [practice] }, activity)).toEqual([review]);
    const goals = goalView(windowForDay('Asia/Kolkata', date('2026-12-21T00:00:00Z')), { ...targets, revisions: 0 }, activity, null);
    expect(goals).toMatchObject({ newProblemsCompleted: 1, revisionsCompleted: 1, officialPracticeReviewed: 1, selfReportedReviewed: 0, revisionsPercentage: null });
  });
  it('suggests one bounded advisory change based on evidence and ignores missing days', () => {
    const preferences = defaultPreferences();
    const low = Array.from({ length: 5 }, () => ({ targets, newProblemsCompleted: 1, revisionsCompleted: 0 }));
    expect(adaptiveSuggestion(preferences, low.slice(0, 4), 0)).toBeNull();
    expect(adaptiveSuggestion(preferences, low, 0).proposedChanges).toEqual({ revisions: 2 });
    expect(adaptiveSuggestion(preferences, [], 6, true).proposedChanges).toEqual({ revisions: 4, newProblems: 1 });
    const full = Array.from({ length: 5 }, () => ({ targets, newProblemsCompleted: 2, revisionsCompleted: 3 }));
    expect(adaptiveSuggestion({ ...preferences, availableMinutes: 90 }, full, 0).proposedChanges).toEqual({ revisions: 4 });
    expect(adaptiveSuggestion(preferences, full, 0)).toBeNull();
  });
  it('validates plan model bounds and rejects duplicate planned problems', async () => {
    const task = item(); const window = windowForDay('Asia/Kolkata', date('2026-12-21T00:00:00Z'));
    const base = { ...window, studentId: oid(), targets, preferenceSnapshot: {}, generatedAt: window.windowStartAt };
    await expect(new DailyStudyPlan({ ...base, items: [task] }).validate()).resolves.toBeUndefined();
    await expect(new DailyStudyPlan({ ...base, items: [task, task] }).validate()).rejects.toThrow();
    await expect(new DailyStudyPlan({ ...base, refreshCount: 4 }).validate()).rejects.toThrow();
    await expect(new DailyStudyPlan({ ...base, targets: { ...targets, newProblems: 0, revisions: 0 } }).validate()).rejects.toThrow();
    await expect(new DailyStudyPlan({ ...base, items: [item('revision', 10)].map(({ revisionScheduleId, ...row }) => row) }).validate()).rejects.toThrow();
  });
});
