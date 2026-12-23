import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createServer } from 'vite';
import { installAuthInterceptors, protectedApi } from '../src/services/api.js';
import { phase6Actions, phase6Urls, readPhase6 } from '../src/services/phase6Service.js';
import { phase6Error, percentage, nextPage } from '../src/utils/phase6.js';

test('Phase 6 API adapters bound pagination, use exact endpoint paths and parse the standard envelope', async () => {
  const original = protectedApi.defaults.adapter;
  const requests = [];
  protectedApi.defaults.adapter = async (request) => {
    requests.push({ url: request.url, method: request.method, data: request.data && JSON.parse(request.data), key: request.headers.get('Idempotency-Key') });
    return { status: 200, headers: {}, data: { success: true, message: 'ok', data: { id: 'result' } } };
  };
  try {
    assert.equal(phase6Urls.catalog({ page: 1200, limit: 50, recommendations: true, search: 'arrays & strings' }), '/placement-tracks?page=1000&limit=25&recommendations=true&search=arrays+%26+strings');
    assert.equal(phase6Urls.revisions({ category: 'today' }), '/student/revisions?page=1&limit=20&category=today');
    assert.equal(phase6Urls.revisionHistory({ problemId: 'abc' }), '/student/revisions/history?page=1&limit=20&problemId=abc');
    assert.equal(phase6Urls.track('dsa-foundations'), '/placement-tracks/dsa-foundations');
    assert.deepEqual(await readPhase6(phase6Urls.today), { id: 'result' });
    await phase6Actions.review('r', { expectedVersion: 2, outcome: 'good', reviewType: 'self-reported' }, 'review-key');
    await phase6Actions.reconcile(); await phase6Actions.enroll('t', { targetCompletionDate: null });
    await phase6Actions.updateEnrollment('t', { expectedVersion: 0, primary: true });
    await phase6Actions.preferences({ expectedVersion: 0, availableMinutes: 90 });
    await phase6Actions.generate(); await phase6Actions.refresh(2);
    await phase6Actions.createTrack({ title: 'Track', slug: 'track' });
    await phase6Actions.updateTrack('t', { expectedVersion: 1, title: 'Track 2' });
    await phase6Actions.transitionTrack('t', 'publish', 2);
    assert.deepEqual(requests.slice(1).map(({ method, url }) => [method, url]), [
      ['post','/student/revisions/r/review'], ['post','/student/revisions/reconcile'], ['post','/student/placement-tracks/t/enroll'],
      ['patch','/student/placement-tracks/t'], ['patch','/student/practice-preferences'], ['post','/student/study-plan/today/generate'],
      ['post','/student/study-plan/today/refresh'], ['post','/admin/placement-tracks'], ['patch','/admin/placement-tracks/t'], ['post','/admin/placement-tracks/t/publish'],
    ]);
    assert.equal(requests[1].key, 'review-key');
    assert.deepEqual(requests[7].data, { expectedVersion: 2 });
    assert.ok(requests.every(({ url }) => !url.includes('token')));
  } finally { protectedApi.defaults.adapter = original; }
});

test('uses the existing token interceptor, aborts stale account requests and isolates responses', async () => {
  const original = protectedApi.defaults.adapter;
  const old = new AbortController();
  let current = { generation: 1, accessToken: 'old-token' };
  let release, started;
  const ready = new Promise((resolve) => { started = resolve; });
  const delayed = new Promise((resolve) => { release = resolve; });
  const eject = installAuthInterceptors({ getAuth: () => current, refresh: async () => assert.fail('Unexpected refresh') });
  protectedApi.defaults.adapter = async (request) => {
    const oldAccount = request.headers.get('Authorization') === 'Bearer old-token';
    if (oldAccount) { started(); await delayed; }
    return { status: 200, headers: {}, data: { success: true, data: { account: oldAccount ? 'old' : 'current' } } };
  };
  try {
    const pending = readPhase6(phase6Urls.today, old.signal);
    await ready; old.abort(); current = { generation: 2, accessToken: 'new-token' };
    assert.deepEqual(await readPhase6(phase6Urls.today), { account: 'current' });
    release(); await assert.rejects(pending, { code: 'ERR_CANCELED' });
  } finally { eject(); protectedApi.defaults.adapter = original; }
});

test('normalizes error states and only uses server-provided retry timing', () => {
  for (const status of [400, 401, 403, 404, 409, 429, 500, 503]) assert.equal(phase6Error({ response: { status } }).status, status);
  assert.doesNotMatch(phase6Error({ response: { status: 503, data: { message: 'SECRET' } } }).message, /SECRET/);
  assert.equal(phase6Error({ response: { status: 429 } }).retryAt, null);
  assert.equal(phase6Error({ response: { status: 429, headers: { 'retry-after': '30' } } }, 0).retryAt, '1970-01-01T00:00:30.000Z');
  assert.equal(percentage(null), 'Not applicable');
  assert.equal(percentage(66.7), '66.7%');
  assert.equal(nextPage(1000, { hasNextPage: true }, 1), 1000);
});

describe('shared Phase 6 UI and route guards', () => {
  let vite, ui, ProtectedRoute, AuthContext;
  before(async () => {
    vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    ui = await vite.ssrLoadModule('/src/components/phase6/Phase6Ui.jsx');
    ({ ProtectedRoute } = await vite.ssrLoadModule('/src/components/AuthRoutes.jsx'));
    ({ AuthContext } = await vite.ssrLoadModule('/src/context/authContext.js'));
  });
  after(async () => vite?.close());
  const render = (element) => renderToStaticMarkup(createElement(MemoryRouter, null, element));
  test('roadmap exposes Phase 6 preparation while later phases remain planned', async () => {
    const { RoadmapPage } = await vite.ssrLoadModule('/src/pages/RoadmapPage.jsx');
    const markup = render(createElement(RoadmapPage));
    assert.match(markup, /PHASE 6 <span>Available<\/span>/);
    assert.match(markup, /independent placement preparation tracks, daily goals, and personalized study plans/);
    assert.match(markup, /PHASE 7 <span>Planned<\/span>/);
    assert.match(markup, /PHASE 8 <span>Planned<\/span>/);
  });
  test('progress is accessible, clamped, and neutral for disabled targets', () => {
    const markup = render(createElement(ui.ProgressIndicator, { name: 'Required', value: 120, detail: '12 of 10' }));
    assert.match(markup, /aria-label="Required" value="100"/);
    assert.match(markup, /12 of 10/);
    assert.doesNotMatch(render(createElement(ui.ProgressIndicator, { name: 'Disabled', value: null })), /<progress/);
  });
  test('conflicts show reload and rate limits show server retry time; unavailable references cannot navigate', () => {
    assert.match(render(createElement(ui.Phase6Error, { error: { response: { status: 409 } }, reload() {} })), /Reload current data/);
    assert.match(render(createElement(ui.Phase6Error, { error: { response: { status: 429, data: { retryAt: '2026-12-22T00:00:00Z' } } } })), /Retry available/);
    assert.doesNotMatch(render(createElement(ui.ProblemReference, { problem: { title: 'Archived', slug: 'archived' }, availability: 'unavailable' })), /href=/);
  });
  test('role guard withholds private routes after logout or wrong role', () => {
    const markup = (user, role) => render(createElement(AuthContext.Provider, { value: { user, isInitializing: false, isSigningOut: false } },
      createElement(Routes, null, createElement(Route, { element: createElement(ProtectedRoute, { role }) }, createElement(Route, { path: '/', element: createElement('p', null, 'Private route content') })))));
    assert.match(markup({ id: 's', role: 'student' }, 'student'), /Private route content/);
    assert.doesNotMatch(markup({ id: 'a', role: 'admin' }, 'student'), /Private route content/);
    assert.doesNotMatch(markup(undefined, 'student'), /Private route content/);
    assert.doesNotMatch(markup({ id: 's', role: 'student' }, 'admin'), /Private route content/);
  });
});
