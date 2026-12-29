import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { draftStorageKey, readDraft, writeDraft } from '../src/hooks/useCodeDraft.js';
import { installAuthInterceptors, protectedApi } from '../src/services/api.js';
import { pollExecution, pollLimitMs } from '../src/services/executionPolling.js';
import { byteSize, requestExecution, retryKey } from '../src/services/judgeService.js';

const starter = 'public class Main {}';

test('drafts are scoped by user, problem and revision and recover gracefully when storage is unavailable', () => {
  const cache = new Map();
  const storage = () => ({ getItem: (key) => cache.get(key), setItem: (key, value) => cache.set(key, value), removeItem: (key) => cache.delete(key) });
  const key = draftStorageKey('alice', 'problem', 1);
  writeDraft(storage, key, 'draft', starter);
  assert.equal(readDraft(storage, key, starter), 'draft');
  assert.equal(readDraft(storage, draftStorageKey('bob', 'problem', 1), starter), starter);
  assert.equal(readDraft(storage, draftStorageKey('alice', 'other', 1), starter), starter);
  assert.equal(readDraft(storage, draftStorageKey('alice', 'problem', 2), starter), starter);
  writeDraft(storage, key, starter, starter);
  assert.equal(cache.size, 0);
  const blocked = () => { throw new Error('storage unavailable'); };
  assert.equal(readDraft(blocked, key, starter), starter);
  assert.doesNotThrow(() => writeDraft(blocked, key, 'unsaved', starter));
});

test('the same ambiguous request reuses its key, while changed source or action gets a fresh key', () => {
  let next = 0;
  const generate = () => String(++next);
  const body = { language: 'java', sourceCode: starter, mode: 'custom', stdin: '1 2' };
  const first = retryKey(null, 'run', body, generate);
  assert.equal(retryKey(first, 'run', { ...body }, generate), first);
  assert.equal(retryKey(first, 'run', { ...body, stdin: '2 3' }, generate).key, '2');
  assert.equal(retryKey(first, 'submit', body, generate).key, '3');
  assert.equal(byteSize('é😃'), 6);
});

test('sample, custom and submit HTTP requests keep their queue timeout and idempotency key through refresh', async () => {
  const initial = protectedApi.defaults.adapter;
  let accessToken = 'expired';
  const uninstall = installAuthInterceptors({
    getAuth: () => ({ generation: 1, accessToken }),
    refresh: async () => { accessToken = 'fresh'; },
  });
  const sent = [];
  protectedApi.defaults.adapter = async (request) => {
    sent.push({
      token: request.headers.get('Authorization'), key: request.headers.get('Idempotency-Key'),
      url: request.url, body: JSON.parse(request.data), timeout: request.timeout,
    });
    if (accessToken === 'expired') throw Object.assign(new Error('expired'), { config: request, response: { status: 401 } });
    return { data: { data: { status: 'queued' } }, status: 202, headers: {} };
  };
  const source = { language: 'java', sourceCode: starter };
  const sample = { ...source, mode: 'sample', sampleCaseId: '123456789012345678901234' };
  const custom = { ...source, mode: 'custom', stdin: '1 2' };
  try {
    assert.deepEqual(await requestExecution('synthetic-test', 'run', sample, 'sample-key'), { status: 'queued' });
    await requestExecution('synthetic-test', 'run', custom, 'custom-key');
    await requestExecution('synthetic-test', 'submit', source, 'submit-key');
    assert.deepEqual(sent.map(({ key, token }) => [key, token]), [
      ['sample-key', 'Bearer expired'], ['sample-key', 'Bearer fresh'], ['custom-key', 'Bearer fresh'], ['submit-key', 'Bearer fresh'],
    ]);
    assert.deepEqual(sent.map(({ url, body }) => [url, body]), [
      ['/problems/synthetic-test/run', sample], ['/problems/synthetic-test/run', sample],
      ['/problems/synthetic-test/run', custom], ['/problems/synthetic-test/submit', source],
    ]);
    assert.ok(sent.every(({ timeout }) => timeout === 15000));
  } finally {
    uninstall();
    protectedApi.defaults.adapter = initial;
  }
});

function fakeClock() {
  let current = 0;
  let task;
  let delay;
  return {
    now: () => current,
    setTimeout(callback, timeout) { assert.equal(task, undefined); task = callback; delay = timeout; return 1; },
    clearTimeout() { task = undefined; },
    delay: () => delay,
    pending: () => Boolean(task),
    run(time = current + delay) {
      current = time;
      const callback = task;
      task = undefined;
      return callback();
    },
  };
}

test('polls queued and running once per interval, backs off on a transient error, and stops on terminal state', async () => {
  const clock = fakeClock();
  const observed = [];
  const results = [{ status: 'running' }, new Error('offline'), { status: 'completed', verdict: 'accepted' }];
  const stop = pollExecution(async () => {
    const result = results.shift();
    if (result instanceof Error) throw result;
    return result;
  }, (event) => observed.push(event), { clock, now: clock.now, pending: true });
  assert.equal(clock.delay(), 1600);
  await clock.run();
  assert.equal(observed[0].data.status, 'running');
  await clock.run();
  assert.equal(observed[1].paused, false);
  assert.equal(clock.delay(), 3200);
  await clock.run();
  assert.equal(observed[2].data.verdict, 'accepted');
  assert.equal(clock.pending(), false);
  stop();
});

test('polling times out and pauses without converting a pending submission to a failed verdict', async () => {
  const clock = fakeClock();
  const observed = [];
  const stop = pollExecution(async () => ({ status: 'queued' }), (event) => observed.push(event), { clock, now: clock.now });
  await clock.run();
  await clock.run(pollLimitMs);
  assert.deepEqual(observed.at(-1), { paused: true, error: null });
  assert.equal(clock.pending(), false);
  stop();
});

test('a stalled status request is aborted at the polling deadline', async () => {
  const clock = fakeClock();
  const observed = [];
  let signal;
  const stop = pollExecution((incoming) => {
    signal = incoming;
    return new Promise((_resolve, reject) => incoming.addEventListener('abort', () => reject(incoming.reason)));
  }, (event) => observed.push(event), { clock, now: clock.now });
  const pending = clock.run();
  await clock.run(pollLimitMs);
  await pending;
  assert.equal(signal.aborted, true);
  assert.deepEqual(observed, [{ paused: true, error: null }]);
  assert.equal(clock.pending(), false);
  stop();
});

test('leaving the page aborts an in-flight status request and suppresses late results', async () => {
  const clock = fakeClock();
  const observed = [];
  let deliver;
  let signal;
  const stop = pollExecution((incoming) => {
    signal = incoming;
    return new Promise((resolve) => { deliver = resolve; });
  }, (event) => observed.push(event), { clock, now: clock.now });
  const pending = clock.run();
  stop();
  assert.equal(signal.aborted, true);
  deliver({ status: 'running' });
  await pending;
  assert.deepEqual(observed, []);
  assert.equal(clock.pending(), false);
});

test('an authorization failure pauses immediately and exposes the original error to the view', async () => {
  const clock = fakeClock();
  const forbidden = { response: { status: 403 } };
  const observed = [];
  const stop = pollExecution(async () => { throw forbidden; }, (event) => observed.push(event), { clock, now: clock.now });
  await clock.run();
  assert.deepEqual(observed, [{ error: forbidden, paused: true }]);
  assert.equal(clock.pending(), false);
  stop();
});

describe('judge interface rendering', () => {
  let vite;
  let components;

  before(async () => {
    vite = await createServer({
      root: fileURLToPath(new URL('../', import.meta.url)), appType: 'custom',
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    });
    components = Object.assign({}, ...await Promise.all([
      '/src/components/judge/CodingWorkspace.jsx', '/src/components/judge/ExecutionResult.jsx',
      '/src/pages/JudgePages.jsx', '/src/pages/JudgeUsagePage.jsx', '/src/pages/ProblemsPage.jsx',
    ].map((path) => vite.ssrLoadModule(path))));
  });

  after(async () => vite?.close());

  function render(component, props) {
    return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(components[component], props)));
  }

  test('workspace renders its controls, loading editor and disabled actions before availability is known', () => {
    const html = render('CodingWorkspace', {
      draftKey: 'alice:problem:java:1', problem: { slug: 'example', starterCode: { java: starter }, sampleTestCases: [] },
    });
    assert.match(html, /Loading Java editor/);
    assert.match(html, /Coding workspace/);
    assert.match(html, /Java/);
    assert.match(html, /Sample Test Cases/);
    assert.match(html, /Custom Input/);
    assert.match(html, /disabled=""><svg[^>]*>[\s\S]*?Run Code/);
    assert.match(html, /disabled=""><svg[^>]*>[\s\S]*?Submit Code/);
  });

  test('shows distinct provider, shared and student balances with the cost of each action', () => {
    const html = render('JudgeCredits', {
      credits: { providerRemaining: 10, applicationRemaining: 8, studentRemaining: 0 },
      live: true, runCost: 1, submissionCost: 7,
    });
    assert.match(html, /JDoodle remaining \(reported\)<\/dt><dd>10/);
    assert.match(html, /CodeCampus available<\/dt><dd>8/);
    assert.match(html, /Your student credits<\/dt><dd>0/);
    assert.match(html, /Run Code uses up to 1 credit/);
    assert.match(html, /Submit Code reserves 7 credits/);
    assert.match(render('JudgeCredits', {
      credits: { providerRemaining: null, applicationRemaining: 12, studentRemaining: 10 },
      live: true, runCost: 2,
    }), /Awaiting usage check/);
  });

  for (const [verdict, label] of [
    ['queued', 'Queued'], ['running', 'Running'], ['accepted', 'Accepted'], ['wrong_answer', 'Wrong Answer'],
    ['compilation_error', 'Compilation Error'], ['runtime_error', 'Runtime Error'],
    ['judge_error', 'Infrastructure Error'], ['quota_exceeded', 'Quota Exceeded'],
  ]) {
    test(`renders ${label} and the simulated marker`, () => {
      const html = render('ExecutionResult', {
        workspace: true,
        polling: { job: {
          submissionId: 'abcd', status: ['queued', 'running'].includes(verdict) ? verdict : 'completed',
          verdict: ['queued', 'running'].includes(verdict) ? null : verdict, totalCases: 5, executedCases: 1,
          passedCases: 1, simulated: true,
        } },
      });
      assert.match(html, new RegExp(label));
      assert.match(html, /Simulated/);
      assert.match(html, /1 of 5 evaluated/);
      assert.match(html, /\/submissions\/abcd/);
    });
  }

  for (const [type, verdict, label, actual] of [
    ['sample-run', 'output_matched', 'Output Matched', '12'],
    ['sample-run', 'output_differs', 'Output Differs', '<script>10</script>'],
    ['custom-run', 'output_received_unverified', 'Output Received — Execution Unverified', '30'],
    ['submission', 'all_outputs_matched_unverified', 'All Outputs Matched — Unverified', null],
  ]) {
    test(`displays ${label} without implying verified grading`, () => {
      const sample = type === 'sample-run';
      const html = render('ExecutionResult', {
        polling: { job: {
          type, verdict, status: 'completed', executionMode: 'live', totalCases: 1,
          passedCases: 0, verifiedCases: 0, comparedCases: type === 'custom-run' ? 0 : 1,
          matchedCases: verdict === 'output_differs' ? 0 : 1, executedCases: 1, durationMs: 600,
          reportedMetrics: { cpuTime: 0.11, memory: 33912 },
          ...(actual !== null && { cases: [{ order: 1, input: '5 7', output: actual, ...(sample && { expectedOutput: '12' }) }] }),
        } },
      });
      assert.match(html, new RegExp(label));
      assert.match(html, /Execution verification<\/dt><dd>Unavailable/);
      assert.match(html, /Provider-reported CPU time<\/dt><dd>0\.11/);
      assert.match(html, /Provider-reported memory<\/dt><dd>33912/);
      assert.match(html, /Judging time<\/dt><dd>600 ms/);
      assert.doesNotMatch(html, /Accepted|Execution Error|<script>/);
      assert.equal(html.includes('Expected output'), sample);
      assert.equal(html.includes('Actual output'), actual !== null);
      if (verdict === 'output_differs') assert.match(html, /&lt;script&gt;10&lt;\/script&gt;/);
    });
  }

  test('history, details, progress and usage render loading states', () => {
    assert.match(render('SubmissionsPage'), /Loading submissions/);
    assert.match(render('SubmissionDetailsPage'), /Loading submission/);
    assert.match(render('StudentJudgeProgress'), /Loading coding progress/);
    assert.match(render('JudgeUsagePage'), /Loading judge usage/);
  });

  for (const [verdict, label, diagnostic] of [
    ['inferred_runtime_error', 'Runtime Error (Inferred)', 'java.lang.ArithmeticException: / by zero'],
    ['inferred_compilation_error', 'Compilation Error (Inferred)', "Main.java:3: error: ';' expected"],
  ]) {
    test('labels ' + label + ' and displays the public provider diagnostic without verification', () => {
      const html = render('ExecutionResult', {
        polling: { job: {
          type: 'sample-run', status: 'completed', verdict, executionMode: 'live',
          executionVerification: 'unavailable', publicMessage: 'Inferred from JDoodle’s Java diagnostics.',
          totalCases: 1, executedCases: 1, comparedCases: 0, verifiedCases: 0, passedCases: 0,
          cases: [{ order: 1, input: '5 7', expectedOutput: '12', output: diagnostic, verdict }],
        } },
      });
      assert.ok(html.includes(label));
      assert.match(html, /Inferred from JDoodle/);
      assert.match(html, /Execution verification<\/dt><dd>Unavailable/);
      assert.match(html, /Provider diagnostic/);
      assert.doesNotMatch(html, /Actual output|Output Differs|verified passed/);
      assert.ok(render('SubmissionsPage').includes('value="' + verdict + '">' + label));
    });
  }

  for (const [verdict, label, matchedCases] of [
    ['accepted_output_based', 'Accepted (Output-based)', 7],
    ['wrong_answer_output_based', 'Wrong Answer (Output-based)', 6],
  ]) {
    test(`renders ${label} in the result and history with separate execution verification`, () => {
      const job = {
        submissionId: 'practice-example', problemTitle: 'Practice example', problemSlug: 'practice-example',
        problemNumber: 1, type: 'submission', status: 'completed', verdict, executionMode: 'live',
        totalCases: 7, executedCases: 7, comparedCases: 7, matchedCases, verifiedCases: 0, passedCases: 0,
        gradingMethod: 'output_based', executionVerification: 'unavailable', gradingVerified: false,
        reportedMetrics: { cpuTime: 0.11, memory: 33912 }, createdAt: '2026-12-14T10:00:00.000Z',
      };
      const result = render('ExecutionResult', { polling: { job } });
      assert.ok(result.includes(label));
      assert.ok(result.includes(`${matchedCases} of 7 outputs matched`));
      assert.match(result, /Grading method<\/dt><dd>Output-based practice/);
      assert.match(result, /Execution verification<\/dt><dd>Unavailable/);
      assert.doesNotMatch(result, /verified passed|Actual output|Expected output|0\.11 ms|33912 KB/);
      const table = render('SubmissionTable', { items: [job] });
      assert.ok(table.includes(label));
      assert.match(table, /Execution verification · Unavailable/);
      assert.match(table, /Output-based practice/);
      assert.ok(table.includes(`${matchedCases} / 7 outputs matched`));
      assert.doesNotMatch(table, /Actual output|Expected output|0\.11 ms|33912 KB/);
      assert.ok(render('SubmissionsPage').includes(`value="${verdict}">${label}`));
    });
  }

  test('dashboard stats and problem library distinguish practice solved from verified solved', () => {
    const stats = render('CodingProgressStats', { stats: { practiceSolvedProblems: 3, solvedProblems: 1 } });
    assert.match(stats, /Practice solved \(output-based\)<\/dt><dd>3/);
    assert.match(stats, /Verified solved<\/dt><dd>1/);
    const practice = { problemNumber: 1, title: 'Practice example', slug: 'practice-example', difficulty: 'easy', topics: [], progress: 'practice_solved' };
    const verified = { ...practice, problemNumber: 2, slug: 'verified-example', progress: 'solved' };
    const table = render('ProblemTable', { items: [practice, verified], topics: [] });
    assert.match(table, /Solved \(Practice\)/);
    assert.match(table, /Solved \(Verified\)/);
  });
});
