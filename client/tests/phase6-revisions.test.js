import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { retryKey } from '../src/services/judgeService.js';
import { reviewBody, submissionCandidate } from '../src/utils/revisionReview.js';

const problemId = '507f1f77bcf86cd799439012';
const schedule = { id: '507f1f77bcf86cd799439011', problemId, problem: { id: problemId, slug: 'reverse-an-array', title: 'Reverse an array', problemNumber: 4, difficulty: 'easy', topics: ['arrays', 'two-pointers'] },
  availability: 'available', firstCompletedAt: '2026-12-17T10:00:00Z', stage: 0, intervalDays: 1, nextReviewAt: '2026-12-18T00:00:00Z', scheduleTimezone: 'Asia/Kolkata',
  lastReviewedAt: null, lastOutcome: null, reviewCount: 0, lapseCount: 0, version: 0, methodologyVersion: 1, reviewable: true };
const submission = { submissionId: '507f1f77bcf86cd799439015', problemId, type: 'submission', status: 'completed', executionMode: 'live', simulated: false,
  verdict: 'accepted_output_based', gradingMethod: 'output_based', revision: 2, createdAt: '2026-12-19T00:00:00Z', completedAt: '2026-12-19T00:01:00Z' };
const review = { id: '507f1f77bcf86cd799439013', revisionScheduleId: schedule.id, problemId, reviewType: 'self-reported', submissionId: null,
  submissionSuccessful: null, outcome: 'good', previousStage: 0, resultingStage: 1, previousDueAt: schedule.nextReviewAt, nextReviewAt: '2026-12-23T00:00:00Z', reviewedAt: '2026-12-20T00:00:00Z', scheduleTimezone: 'Asia/Kolkata', notes: 'Two pointers', methodologyVersion: 1 };
const overview = { overdueCount: 8, dueTodayCount: 2, upcomingCount: 3, unavailableCount: 1, reviewGoal: 3,
  reviewedToday: { total: 1, officialPractice: 0, selfReported: 1, again: 0 }, recommendedQueue: [schedule], upcomingPreview: [], reconciliation: { state: 'in-progress', nextSweepAt: null } };

test('official submission candidates match the current cycle and visible evidence; unsuccessful outcome requires Again', () => {
  assert.equal(submissionCandidate(submission, schedule, 2), true);
  for (const change of [{ simulated: true }, { status: 'running' }, { problemId: 'foreign' }, { revision: 1 }, { createdAt: '2026-12-17T10:00:00Z' }, { verdict: 'judge_error' }]) {
    assert.equal(submissionCandidate({ ...submission, ...change }, schedule, 2), false);
  }
  assert.equal(reviewBody(schedule, { reviewType: 'official-practice', outcome: 'easy', notes: '', submission: { ...submission, verdict: 'wrong_answer' } }), null);
  assert.deepEqual(reviewBody(schedule, { reviewType: 'official-practice', outcome: 'again', notes: '', submission: { ...submission, verdict: 'wrong_answer' } }),
    { expectedVersion: 0, reviewType: 'official-practice', outcome: 'again', notes: '', submissionId: submission.submissionId });
});
test('conceptual review uses exact normalized payload and same attempt idempotency key for retries', () => {
  const body = reviewBody(schedule, { reviewType: 'self-reported', outcome: 'good', notes: '  two pointers  ' });
  assert.deepEqual(body, { expectedVersion: 0, reviewType: 'self-reported', outcome: 'good', notes: 'two pointers' });
  const first = retryKey(null, schedule.id, body, () => 'first');
  assert.equal(retryKey(first, schedule.id, body, () => 'other').key, 'first');
  assert.equal(retryKey(first, schedule.id, { ...body, outcome: 'again' }, () => 'other').key, 'other');
});

describe('revision UI', () => {
  let vite, page, dialog;
  before(async () => {
    vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    page = await vite.ssrLoadModule('/src/pages/StudentRevisionsPage.jsx');
    dialog = await vite.ssrLoadModule('/src/components/phase6/RevisionReviewDialog.jsx');
  });
  after(async () => vite?.close());
  const render = (Component, props) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Component, props)));
  test('overview uses server counts and queue displays due dates, priority and links', () => {
    const metrics = render(page.RevisionOverview, { data: overview });
    assert.match(metrics, /Overdue<\/dt><dd>8/);
    assert.match(metrics, /Reviewed today<\/dt><dd>1/);
    const list = render(page.RevisionQueue, { items: [{ ...schedule, priorityScore: 80, reasons: ['Overdue by two days'] }], onReview() {} });
    assert.match(list, /href="\/problems\/reverse-an-array"/);
    assert.match(list, /Priority 80 \/ 100/);
    assert.match(list, /Overdue by two days/);
  });
  test('future and unavailable queue rows cannot be reviewed', () => {
    const list = render(page.RevisionQueue, { items: [{ ...schedule, reviewable: false }, { ...schedule, id: 'other', availability: 'unavailable', problem: null, reviewable: false }], onReview() {} });
    assert.equal((list.match(/disabled=""/g) ?? []).length, 2);
    assert.match(list, /Unavailable/);
    assert.match(render(page.RevisionQueue, { items: [], empty: 'No due items' }), /No due items/);
  });
  test('history differentiates conceptual from official evidence and shows stages; empty history is clear', () => {
    const markup = render(page.RevisionHistory, { items: [review, { ...review, id: 'official', reviewType: 'official-practice', submissionId: submission.submissionId, submissionSuccessful: true }], problemNames: new Map([[problemId, schedule.problem.title]]) });
    assert.match(markup, /Conceptual \(self-reported\)/);
    assert.match(markup, /Official practice/);
    assert.match(markup, /Stage 0 → 1/);
    assert.match(markup, /Submission evidence · Successful/);
    assert.match(render(page.RevisionHistory, { items: [] }), /No revision history yet/);
  });
  test('official picker filters visible candidates, shows pagination and needs a valid submission', () => {
    const markup = render(dialog.OfficialSubmissionPicker, { resource: { data: { items: [submission, { ...submission, submissionId: 'mock', simulated: true }], pagination: { page: 1, totalPages: 2, totalItems: 21, hasNextPage: true, hasPreviousPage: false } } },
      problemResource: { data: { revision: 2 } }, schedule, onSelect() {}, onPage() {} });
    assert.match(markup, /Accepted \(Output-based\)/); assert.doesNotMatch(markup, /value="mock"/); assert.match(markup, /Page 1 of 2/);
    assert.match(render(dialog.ReviewForm, { schedule, reviewType: 'official-practice', outcome: 'good', notes: '', pending: false }), /type="submit"[^>]*disabled/);
  });
  test('review form disables duplicate submission and exposes version-conflict reload', () => {
    const markup = render(dialog.ReviewForm, { schedule, reviewType: 'self-reported', outcome: 'good', notes: '', pending: true, error: { response: { status: 409 } }, reload() {} });
    assert.match(markup, /Recording review/); assert.match(markup, /type="submit"[^>]*disabled/); assert.match(markup, /Reload current data/);
  });
  test('reconciliation is manual and displays server progress; partial failure stays local', () => {
    assert.match(render(page.ReconciliationPanel, { reconciliation: overview.reconciliation, result: { scanned: 100, created: 3, state: 'in-progress' }, pending: false, onReconcile() {} }), /Scanned 100 · Created 3/);
    const markup = render(page.ReconciliationPanel, { reconciliation: { state: 'caught-up', nextSweepAt: '2099-01-01T00:00:00Z' }, error: { response: { status: 503 } }, onReconcile() {} });
    assert.match(markup, /disabled=""/); assert.match(markup, /temporarily unavailable/);
  });
});
