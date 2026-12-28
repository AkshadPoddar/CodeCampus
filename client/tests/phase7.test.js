import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { assessmentJobDisplay, attemptPath, assessmentPath, clearAssessmentDrafts, clearTerminalAttemptDraft, clockAnchor, countdown, draftKey, istInput, istInstant, membershipActions, metric, readDraft, remainingAt, saveDraft, scopePath, withQuery } from '../src/utils/phase7.js';

test('membership actions retain approved transitions for both student reapproval states', () => {
  assert.deepEqual(membershipActions('pending'), ['approved', 'rejected']);
  assert.deepEqual(membershipActions('approved'), ['revoked']);
  assert.deepEqual(membershipActions('rejected'), ['approved']);
  assert.deepEqual(membershipActions('revoked'), ['approved']);
  assert.deepEqual(membershipActions('revoked', true), ['approved']);
  assert.deepEqual(membershipActions('rejected', true), []);
});

test('assessment URLs, scope and query parameters preserve the approved contract', () => {
  assert.equal(scopePath('coordinator', 'institution'), '/coordinator/institutions/institution');
  assert.equal(scopePath('admin', 'other'), '/admin/institutions/other');
  assert.equal(assessmentPath('event'), '/student/assessments/event');
  assert.equal(attemptPath('attempt'), '/student/assessment-attempts/attempt');
  assert.equal(withQuery('/results', { search: 'a & b', status: '', page: 2, limit: 20, unavailable: null }), '/results?search=a+%26+b&page=2&limit=20');
});

test('server deadline is anchored to monotonic time and conservatively accounts for request latency', () => {
  const anchor = clockAnchor('2026-12-27T10:05:00Z', '2026-12-27T10:00:00Z', 1000, 1300);
  assert.equal(remainingAt(anchor, 1300), 299700);
  assert.equal(remainingAt(anchor, 31300), 269700);
  assert.equal(remainingAt(anchor, 400000), 0);
  assert.equal(countdown(299700), '00:05:00');
  assert.equal(countdown(0), '00:00:00');
  assert.equal(remainingAt(clockAnchor('invalid', 'invalid', 0, 0), 0), 0);
  assert.equal(remainingAt(clockAnchor('2026-12-27T09:59:00Z', '2026-12-27T10:00:00Z', 0, 1), 1), 0);
});

test('assessment scheduling uses explicit IST independent of browser timezone', () => {
  const instant = '2026-12-27T10:00:00.000Z';
  assert.equal(istInput(instant), '2026-12-27T15:30');
  assert.equal(istInstant(istInput(instant)), instant);
  assert.equal(istInstant(''), null);
});

test('draft ownership includes account, event, attempt, snapshot, revision and language', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const entries = new Map([['practice-draft', 'practice code']]);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    get length() { return entries.size; }, key: (index) => [...entries.keys()][index],
    getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: (key) => entries.delete(key),
  } });
  try {
    const attempt = { assessmentId: 'event', id: 'attempt' };
    const problem = { snapshotId: 'snapshot', revision: 1 };
    const key = draftKey('student', attempt, problem);
    assert.equal(saveDraft(key, 'java code'), true);
    assert.equal(readDraft(key, 'starter'), 'java code');
    assert.equal(readDraft(draftKey('another', attempt, problem), 'starter'), 'starter');
    assert.equal(readDraft(draftKey('student', attempt, { ...problem, revision: 2 }), 'starter'), 'starter');
    assert.equal(readDraft(draftKey('student', { ...attempt, id: 'other' }, problem), 'starter'), 'starter');
    saveDraft(draftKey('another', attempt, problem), 'other code');
    saveDraft(draftKey('student', { ...attempt, id: 'denied-attempt' }, problem), 'denied draft');
    clearAssessmentDrafts({ preserveUserId: 'student' });
    assert.equal(entries.size, 3);
    clearAssessmentDrafts({ userId: 'student', attemptId: 'denied-attempt' });
    assert.equal(entries.size, 2);
    for (const status of ['submitted', 'expired', 'cancelled']) {
      saveDraft(key, 'terminal source');
      clearTerminalAttemptDraft('student', { ...attempt, status: 'in-progress' });
      assert.equal(readDraft(key, 'starter'), 'terminal source');
      clearTerminalAttemptDraft('student', { ...attempt, status });
      assert.equal(readDraft(key, 'starter'), 'starter');
    }
    assert.deepEqual([...entries], [['practice-draft', 'practice code']]);
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});

test('job polling retains public status and active sample output only', () => {
  const common = { id: 'job', status: 'completed', verdict: 'accepted', simulated: true, publicMessage: 'Completed',
    sourceCode: 'PRIVATE_SOURCE', snapshot: 'PRIVATE_SNAPSHOT', cases: [{ caseId: 's', order: 1, output: 'sample output', verdict: 'accepted', input: 'PRIVATE_INPUT' }] };
  const sample = assessmentJobDisplay({ ...common, type: 'sample-run' }, true);
  assert.deepEqual(sample.cases, [{ caseId: 's', order: 1, output: 'sample output', verdict: 'accepted' }]);
  assert.doesNotMatch(JSON.stringify(sample), /PRIVATE/);
  assert.equal(assessmentJobDisplay({ ...common, type: 'submission' }, true).cases, undefined);
  assert.equal(assessmentJobDisplay({ ...common, type: 'sample-run' }, false).cases, undefined);
});

test('suppression, missing evidence and measured zero remain distinct', () => {
  assert.equal(metric(0, false, '%'), '0%');
  assert.equal(metric(null, false, '%'), 'Insufficient evidence');
  assert.equal(metric(null, true, '%'), 'Suppressed for privacy');
  assert.equal(metric(42, true), 'Suppressed for privacy');
});

describe('Phase 7 presentation', () => {
  let vite, ui;
  before(async () => {
    vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    ui = await vite.ssrLoadModule('/src/components/phase7/Phase7Ui.jsx');
  });
  after(async () => vite?.close());
  const render = (element) => renderToStaticMarkup(createElement(MemoryRouter, null, element));
  test('loading and authorization errors do not render cached scoped content', () => {
    const secret = () => createElement('p', null, 'Old cohort data');
    const loading = render(createElement(ui.DataState, { resource: {} }, secret));
    assert.match(loading, /aria-busy="true"/);
    assert.doesNotMatch(loading, /Old cohort data/);
    const denied = render(createElement(ui.DataState, { resource: { error: { response: { status: 403 } }, data: { id: 'old' } } }, secret));
    assert.match(denied, /permission/);
    assert.doesNotMatch(denied, /Old cohort data/);
  });
  test('result display preserves missing evidence and avoids rendering unexpected private properties', () => {
    const markup = render(createElement(ui.ResultSummary, { result: {
      attemptStatus: 'expired', evidenceStatus: 'incomplete', gradingMode: 'simulated', resultStatus: 'finalized',
      maximumScore: 100, knownPoints: 0, totalScore: null, percentage: null, rank: null, solvedCount: 0, attemptedCount: 1,
      problems: [{ problemId: 'p', title: 'Example', points: 100, earnedPoints: null, evidenceStatus: 'incomplete', sourceCode: 'PRIVATE_SOURCE', hiddenCases: 'PRIVATE_CASE' }],
    } }));
    assert.match(markup, /Insufficient evidence/);
    assert.match(markup, /Unavailable or unranked/);
    assert.match(markup, /<dd>0<\/dd>/);
    assert.doesNotMatch(markup, /PRIVATE_SOURCE|PRIVATE_CASE/);
  });
  test('leaderboard highlights self, preserves ties and provides an accessible tabular summary', () => {
    const data = { resultStatus: 'finalized', items: [
      { rank: 1, totalScore: 100, maximumScore: 100, displayName: 'First', gradingMode: 'simulated', isSelf: true },
      { rank: 1, totalScore: 100, maximumScore: 100, displayName: 'Second', gradingMode: 'simulated' },
    ], selfPosition: { rank: 1 }, excludedCounts: { pending: 0, noEvidence: 2 } };
    const markup = render(createElement(ui.Leaderboard, { data }));
    assert.match(markup, /First \(you\)/);
    assert.equal((markup.match(/<td>1<\/td>/g) ?? []).length, 2);
    assert.match(markup, /<caption>Ranked participants<\/caption>/);
    assert.match(markup, /Your position: 1/);
  });
});
