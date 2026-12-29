import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { createServer } from 'vite';
import { problemFormValues, testCaseFormValues, validateProblemForm, validateTestCaseForm } from '../src/utils/problemForms.js';
import { accessRedirect, libraryEmptyMessage, libraryQuery, lifecycleActions, updateLibraryQuery } from '../src/utils/problems.js';

const catalog = [{ id: 'arrays', label: 'Arrays' }, { id: 'sorting', label: 'Sorting' }];
const item = { problemNumber: 11, title: 'Campus Practice', slug: 'campus-practice', difficulty: 'medium', topics: ['arrays'] };

test('library search is trimmed, limited, and sent with supported sort and filters', () => {
  const query = libraryQuery(new URLSearchParams('search=%20north%20&difficulty=medium&topic=sorting&sort=title&order=desc&page=2&status=draft&limit=800'), false);
  assert.deepEqual(Object.fromEntries(query), {
    search: 'north', difficulty: 'medium', topic: 'sorting', sort: 'title', order: 'desc', page: '2',
  });
});

test('changing search, difficulty, or topic resets the page and paging preserves filters', () => {
  const query = new URLSearchParams('search=sorting&difficulty=easy&topic=arrays&page=3');
  for (const change of [{ search: 'lecture' }, { difficulty: 'hard' }, { topic: 'hashing' }]) {
    assert.equal(updateLibraryQuery(query, change).has('page'), false);
  }
  assert.equal(updateLibraryQuery(query, { page: 4 }).toString(), 'search=sorting&difficulty=easy&topic=arrays&page=4');
});

test('empty results distinguish an unseeded library, no matches, and an empty page', () => {
  assert.match(libraryEmptyMessage(new URLSearchParams(), false), /No problems have been published/);
  assert.match(libraryEmptyMessage(new URLSearchParams('topic=arrays'), false), /No problems match/);
  assert.match(libraryEmptyMessage(new URLSearchParams('page=2'), false), /no problems on this page/);
  assert.match(libraryEmptyMessage(new URLSearchParams(), true), /Create a draft/);
});

test('only administrators see the status query and lifecycle actions depend on state', () => {
  assert.equal(libraryQuery(new URLSearchParams('status=archived'), false).has('status'), false);
  assert.equal(libraryQuery(new URLSearchParams('status=archived'), true).get('status'), 'archived');
  assert.deepEqual(lifecycleActions('draft'), ['publish', 'archive']);
  assert.deepEqual(lifecycleActions('published'), ['unpublish', 'archive']);
  assert.deepEqual(lifecycleActions('archived'), ['restore']);
});

test('form validation allows a title-only draft but catches malformed limits and content', () => {
  const values = problemFormValues();
  assert.ok(validateProblemForm(values).errors.length);
  const safe = validateProblemForm({ ...values, title: '  Sample draft  ' });
  assert.deepEqual(safe.errors, []);
  assert.equal(safe.payload.title, 'Sample draft');
  assert.equal(safe.payload.starterCode.java, '');
  const invalid = validateProblemForm({ ...values, timeLimitMs: '2.5', constraints: 'a'.repeat(301) });
  assert.ok(invalid.errors.some((message) => message.includes('time limit')));
  assert.ok(invalid.errors.some((message) => message.includes('constraints')));
});

test('test case forms preserve empty and multiline streams and prevent order collisions', () => {
  const values = { ...testCaseFormValues(null, 20), input: ' a\n\nb \n', expectedOutput: '' };
  const result = validateTestCaseForm(values, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.payload.input, values.input);
  assert.equal(result.payload.expectedOutput, '');
  assert.match(validateTestCaseForm(values, [20]).errors[0], /already uses this order/);
});

test('protected request errors distinguish authentication and role failures from retryable errors', () => {
  assert.equal(accessRedirect({ response: { status: 401 } }), '/login');
  assert.equal(accessRedirect({ response: { status: 403 } }), '/unauthorized');
  assert.equal(accessRedirect({ response: { status: 503 } }), null);
});

describe('problem interface rendering', () => {
  let vite;
  let components;

  before(async () => {
    // Load JSX with the same Vite configuration as the app while keeping the Node test runner.
    vite = await createServer({
      root: fileURLToPath(new URL('../', import.meta.url)),
      appType: 'custom',
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    });
    const modules = [
      '/src/components/problems/ProblemUi.jsx', '/src/components/problems/ProblemContent.jsx',
      '/src/components/problems/AdminProblemForms.jsx', '/src/components/problems/ProblemFilters.jsx',
      '/src/pages/ProblemsPage.jsx', '/src/components/problems/Pagination.jsx', '/src/components/AuthRoutes.jsx', '/src/context/authContext.js',
    ];
    components = Object.assign({}, ...await Promise.all(modules.map((path) => vite.ssrLoadModule(path))));
  });

  after(async () => vite?.close());

  test('renders readable problem summaries and keeps the return query on links', () => {
    const rendered = renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: ['/problems?topic=arrays'] },
      createElement(components.ProblemTable, { items: [item], topics: catalog })));
    assert.match(rendered, /Campus Practice/);
    assert.match(rendered, /href="\/problems\/campus-practice"/);
    assert.match(rendered, /Medium/);
    assert.match(rendered, /Arrays/);
    assert.doesNotMatch(rendered, /Manage test cases|Acceptance|Solved/);
  });

  test('renders current filter values, loading status, and retry affordances', () => {
    const controls = renderToStaticMarkup(createElement(components.ProblemFilters, {
      query: new URLSearchParams('search=north&difficulty=medium&topic=sorting'), topics: catalog,
    }));
    assert.match(controls, /value="north"/);
    assert.match(controls, /value="medium" selected/);
    assert.match(controls, /value="sorting" selected/);
    assert.match(renderToStaticMarkup(createElement(components.ProblemRequestState, { resource: {}, loading: 'Loading problems…' })),
      /role="status">Loading problems/);
    const error = renderToStaticMarkup(createElement(components.ProblemRequestState, {
      resource: { retry() {}, error: { response: { status: 503, data: { message: 'Database is unavailable' } } } },
    }));
    assert.match(error, /role="alert"/);
    assert.match(error, /Database is unavailable/);
    assert.match(error, /Retry/);
  });

  test('renders backend pagination metadata and disables unavailable controls', () => {
    const rendered = renderToStaticMarkup(createElement(components.Pagination, {
      metadata: { page: 2, totalPages: 2, hasPreviousPage: true, hasNextPage: false },
    }));
    assert.match(rendered, /Page 2 of 2/);
    assert.match(rendered, /disabled=""><svg|disabled="">Next/);
  });

  test('renders problem details and escaped sample content with copy controls', () => {
    const rendered = renderToStaticMarkup(createElement(components.ProblemContent, {
      topics: catalog,
      problem: {
        ...item, description: '<script>sample</script>', inputFormat: 'Read an integer.', outputFormat: 'Print an integer.',
        constraints: ['1 <= n'], hints: ['Use a counter'], supportedLanguages: ['java'], timeLimitMs: 1000, memoryLimitMb: 256,
        starterCode: { java: 'public class Main {}' },
        sampleTestCases: [{ order: 1, input: '12\n', expectedOutput: ' 12 ', explanation: 'The same value.' }],
      },
    }));
    assert.match(rendered, /&lt;script&gt;sample&lt;\/script&gt;/);
    assert.match(rendered, /Sample test cases/);
    assert.match(rendered, /Copy Expected output/);
    assert.match(rendered, /Java starter code/);
    assert.match(rendered, /The same value/);
  });

  test('publication checklist reflects the server readiness and per-field state', () => {
    const ready = { checks: [{ field: 'description', message: 'Write a description', complete: true }], ready: true };
    assert.match(renderToStaticMarkup(createElement(components.PublicationChecklist, { publication: ready })), /Ready to publish/);
    const incomplete = { checks: [{ field: 'hiddenTestCases', message: 'Add two more cases', complete: false }], ready: false };
    const html = renderToStaticMarkup(createElement(components.PublicationChecklist, { publication: incomplete }));
    assert.match(html, /Incomplete:/);
    assert.match(html, /Add two more cases/);
  });

  test('administrator routes withhold private content from other roles and after logout', () => {
    function view(user, isSigningOut = false) {
      return renderToStaticMarkup(createElement(components.AuthContext.Provider, { value: { user, isSigningOut } },
        createElement(MemoryRouter, null,
          createElement(Routes, null,
            createElement(Route, { element: createElement(components.ProtectedRoute, { role: 'admin' }) },
              createElement(Route, { index: true, element: createElement('p', null, 'PRIVATE CASE') }))))));
    }
    assert.match(view({ role: 'admin', id: 'first' }), /PRIVATE CASE/);
    assert.doesNotMatch(view({ role: 'student', id: 'second' }), /PRIVATE CASE/);
    assert.doesNotMatch(view({ role: 'coordinator', id: 'third' }), /PRIVATE CASE/);
    assert.doesNotMatch(view(null, true), /PRIVATE CASE/);
    assert.doesNotMatch(view(null), /PRIVATE CASE/);
  });
});
