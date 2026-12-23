import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';

const revisionOverview = { dueTodayCount: 2, overdueCount: 3, upcomingCount: 1, unavailableCount: 0, reviewGoal: null,
  reviewedToday: { total: 1, officialPractice: 1, selfReported: 0, again: 0 }, recommendedQueue: [], upcomingPreview: [], reconciliation: { state: 'caught-up', nextSweepAt: null } };
const goals = { goals: { targets: { availableMinutes: 60, newProblems: 2, revisions: 3 }, localDate: '2026-12-21', timezone: 'Asia/Kolkata',
  newProblemsCompleted: 2, newProblemsPercentage: 100, revisionsCompleted: 1, revisionsPercentage: 33.3, officialPracticeReviewed: 1, selfReportedReviewed: 0, trackProblemsCompleted: 1 }, dueRevisionCount: 5, primaryTrackProgress: null };
const enrollment = { id: 'e', status: 'active', isPrimary: true, curriculum: { title: 'DSA Foundations' }, progress: { requiredTotal: 3, requiredCompleted: 2, requiredPercentage: 66.7, optionalCompleted: 0, optionalTotal: 1 } };
const enrollments = { items: [enrollment], pagination: { page: 1, totalItems: 1, totalPages: 1, hasNextPage: false, hasPreviousPage: false } };

describe('Phase 6 dashboard and navigation', () => {
  let vite, summary, AppLayout, AuthContext;
  before(async () => {
    vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    ({ DashboardPhase6: summary } = await vite.ssrLoadModule('/src/components/phase6/DashboardPhase6.jsx'));
    ({ AppLayout } = await vite.ssrLoadModule('/src/layouts/AppLayout.jsx'));
    ({ AuthContext } = await vite.ssrLoadModule('/src/context/authContext.js'));
  });
  after(async () => vite?.close());
  const render = (Component, props) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Component, props)));
  test('renders actual due, goals and primary curriculum summary with navigation links', () => {
    const markup = render(summary, { revisions: { data: revisionOverview }, goals: { data: goals }, enrollments: { data: enrollments } });
    for (const pattern of [/2 due today/, /3 overdue/, /1 reviewed today/, /33\.3%/, /DSA Foundations/, /66\.7%/, /href="\/student\/revisions"/, /href="\/student\/study-plan"/, /href="\/student\/placement-tracks"/]) assert.match(markup, pattern);
  });
  test('localized errors preserve other summaries and independent retry; loading has status semantics', () => {
    const markup = render(summary, { revisions: { error: { response: { status: 503, data: { message: 'PRIVATE' } } }, retry() {} }, goals: { data: goals }, enrollments: {} });
    assert.match(markup, /temporarily unavailable/); assert.match(markup, /Retry/); assert.match(markup, /33\.3%/); assert.match(markup, /Loading placement tracks/); assert.match(markup, /aria-busy="true"/); assert.doesNotMatch(markup, /PRIVATE/);
  });
  test('student navigation has all three active destinations and mobile disclosure', () => {
    const text = navigation('student', '/student/revisions');
    assert.match(text, /href="\/student\/revisions"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/student\/revisions"/);
    assert.match(text, /href="\/student\/placement-tracks"/); assert.match(text, /href="\/student\/study-plan"/); assert.match(text, /aria-controls="main-navigation"/);
    assert.doesNotMatch(text, /href="\/admin\/placement-tracks"/);
  });
  test('admin navigation contains placement management; coordinator and signed-out users have no private Phase 6 links', () => {
    const admin = navigation('admin', '/admin/placement-tracks');
    assert.match(admin, /href="\/admin\/placement-tracks"/); assert.doesNotMatch(admin, /href="\/student\/study-plan"/);
    for (const role of ['coordinator', null]) assert.doesNotMatch(navigation(role, '/'), /href="\/(admin|student)\/(placement-tracks|study-plan|revisions)"/);
  });
  function navigation(role, path) {
    return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(AuthContext.Provider, { value: {
      user: role ? { id: role, role, fullName: 'Synthetic account' } : null, isInitializing: false, isSigningOut: false, logout() {},
    } }, createElement(AppLayout))));
  }
});
