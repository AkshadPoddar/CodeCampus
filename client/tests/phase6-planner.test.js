import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { loadOrIssueToday } from '../src/hooks/useTodayPlan.js';
import { preferencePatch, preferenceValues } from '../src/utils/practicePreferences.js';

const preferences = { availableMinutes: 60, newProblems: 2, revisions: 3, preferredDifficulty: null, preferredTopics: [], placementInterests: [], timezone: 'Asia/Kolkata', version: 0,
  primaryEnrollmentId: null, pendingTimezone: null, effectiveAt: null };
const goals = { localDate: '2026-12-21', timezone: 'Asia/Kolkata', windowStartAt: '2026-12-20T18:30:00.000Z', windowEndAt: '2026-12-21T18:30:00.000Z',
  targets: { availableMinutes: 60, newProblems: 2, revisions: 3 }, newProblemsCompleted: 4, revisionsCompleted: 2, officialPracticeReviewed: 1, selfReportedReviewed: 1,
  trackProblemsCompleted: 1, newProblemsPercentage: 100, revisionsPercentage: 66.7 };
const problem = { id: '507f1f77bcf86cd799439012', title: 'Reverse array', slug: 'reverse-an-array', difficulty: 'easy', problemNumber: 4, topics: ['arrays'] };
const item = { problemId: problem.id, problem, activityType: 'new-practice', source: 'primary-track', reasons: ['Part of your primary track'], estimatedMinutes: 15,
  selectedAt: '2026-12-21T10:00:00Z', revisionScheduleId: null, enrollmentId: '507f1f77bcf86cd799439014', status: 'completed' };
const plan = { id: '507f1f77bcf86cd799439013', localDate: goals.localDate, timezone: goals.timezone, windowStartAt: goals.windowStartAt, windowEndAt: goals.windowEndAt,
  targets: goals.targets, primaryEnrollmentId: item.enrollmentId, generatedAt: '2026-12-21T10:00:00Z', lastRefreshedAt: null, refreshCount: 0, planVersion: 0, methodologyVersion: 1,
  items: [item], progress: { plannedCount: 1, completedCount: 1, percentage: 100, estimatedMinutes: 15 } };

test('planner reads today first and issues only an absent plan', async () => {
  const controller = new AbortController(); let count = 0;
  const generate = async () => { count++; return { plan, goals, suggestion: null }; };
  assert.equal((await loadOrIssueToday(controller.signal, async () => ({ plan: null, goals, suggestion: null }), generate)).plan, plan);
  assert.equal((await loadOrIssueToday(controller.signal, async () => ({ plan, goals, suggestion: null }), generate)).plan, plan);
  assert.equal(count, 1);
});
test('a cancelled Strict Mode effect cannot issue an extra plan; errors are propagated', async () => {
  const first = new AbortController(); const second = new AbortController(); let count = 0; let release;
  const oldRead = new Promise((resolve) => { release = resolve; });
  const generate = async () => { count++; return { plan, goals, suggestion: null }; };
  const abandoned = loadOrIssueToday(first.signal, () => oldRead, generate);
  first.abort();
  await loadOrIssueToday(second.signal, async () => ({ plan: null, goals }), generate);
  release({ plan: null, goals }); await abandoned; assert.equal(count, 1);
  await assert.rejects(loadOrIssueToday(second.signal, async () => { throw Error('unavailable'); }, generate), /unavailable/);
  assert.equal(count, 1);
});
test('preferences use approved bounds and patch only changed fields with the current version', () => {
  const values = preferenceValues(preferences);
  assert.equal(preferencePatch(values, preferences).changed, false);
  assert.deepEqual(preferencePatch({ ...values, availableMinutes: '45', preferredTopics: ['arrays'] }, preferences).body, { expectedVersion: 0, availableMinutes: 45, preferredTopics: ['arrays'] });
  assert.match(preferencePatch({ ...values, availableMinutes: '5' }, preferences).errors.availableMinutes, /15 to 240/);
  assert.match(preferencePatch({ ...values, newProblems: '0', revisions: '0' }, preferences).errors.newProblems, /positive/);
  assert.ok(preferencePatch({ ...values, timezone: 'not-a-zone' }, preferences).errors.timezone);
  const pending = { ...preferences, pendingTimezone: 'America/New_York' };
  assert.deepEqual(preferencePatch({ ...preferenceValues(pending), timezone: 'Asia/Kolkata' }, pending).body, { expectedVersion: 0, timezone: 'Asia/Kolkata' });
});

describe('daily planner UI', () => {
  let vite, page, settings;
  before(async () => {
    vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    page = await vite.ssrLoadModule('/src/pages/StudyPlanPage.jsx'); settings = await vite.ssrLoadModule('/src/components/phase6/PracticePreferences.jsx');
  });
  after(async () => vite?.close());
  const render = (Component, props) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Component, props)));
  test('daily goals show actual counts and backend percentages including disabled targets', () => {
    const markup = render(page.GoalCards, { goals });
    assert.match(markup, /4 of 2 target completed/); assert.match(markup, /66\.7%/); assert.match(markup, /1 official · 1 self-reported/);
    assert.match(render(page.GoalCards, { goals: { ...goals, newProblemsPercentage: null, targets: { ...goals.targets, newProblems: 0 } } }), /Not applicable/);
  });
  test('task list presents server statuses, reasons, estimates, and workspace links', () => {
    const markup = render(page.PlanTaskList, { items: [item, { ...item, problemId: 'other', activityType: 'revision', status: 'pending' }, { ...item, problemId: 'archive', status: 'unavailable' }, { ...item, problemId: 'late', status: 'deferred' }] });
    for (const pattern of [/Completed/, /Pending/, /Unavailable/, /Deferred/, /15 min estimated/, /Part of your primary track/, /href="\/student\/revisions"/, /href="\/problems\/reverse-an-array"/]) assert.match(markup, pattern);
    assert.doesNotMatch(markup, /Mark solved/); assert.match(render(page.PlanTaskList, { items: [] }), /No tasks selected/);
  });
  test('refresh respects cap, cooldown and server 429 retry date', () => {
    const future = '2099-01-01T00:00:00Z';
    const base = { ...plan, windowEndAt: '2099-01-02T00:00:00Z' };
    assert.match(render(page.RefreshAction, { plan: { ...base, refreshCount: 3 }, onRefresh() {} }), /daily refresh limit/);
    assert.match(render(page.RefreshAction, { plan: { ...base, generatedAt: future }, onRefresh() {} }), /Refresh available/);
    assert.match(render(page.RefreshAction, { plan: base, error: { response: { status: 429, data: { retryAt: future } } }, onRefresh() {} }), /Retry available/);
    assert.match(render(page.RefreshAction, { plan: base, error: { response: { status: 409 } }, reload() {} }), /Reload current data/);
  });
  test('timezone notice and preference settings expose effective defaults, pending transition, bounds and interests', () => {
    const markup = render(settings.PreferenceForm, { preferences: { ...preferences, pendingTimezone: 'America/New_York', effectiveAt: '2026-12-22T00:00:00Z' }, topics: { data: { topics: [{ id: 'arrays', label: 'Arrays' }] } },
      catalog: { data: { items: [{ id: 'track', title: 'Foundations', slug: 'foundations' }], pagination: { page: 1, totalPages: 1, totalItems: 1, hasNextPage: false, hasPreviousPage: false } } } });
    assert.match(markup, /Effective timezone: <strong>Asia\/Kolkata/); assert.match(markup, /Pending timezone: <strong>America\/New_York/);
    assert.match(markup, /min="15" max="240"/); assert.match(markup, /Foundations/); assert.match(markup, /Save preferences/);
  });
  test('advisory suggestion requires explicit Apply or Dismiss; history uses saved dates and timezone', () => {
    const suggestion = render(page.SuggestionCard, { suggestion: { reason: 'Recent review activity', proposedChanges: { revisions: 4 } } });
    assert.match(suggestion, /Recent review activity/); assert.match(suggestion, /Revisions: 4/); assert.match(suggestion, /Apply suggestion/); assert.match(suggestion, /Dismiss/);
    const markup = render(page.PlanHistory, { items: [{ plan, goals }] });
    assert.match(markup, /2026-12-21 · Asia\/Kolkata/); assert.match(markup, /1\/1 tasks completed/);
  });
});
