import { setTimeout as sleep } from 'node:timers/promises';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { Execution, JudgeGate, JudgeUsage } from '../src/models/execution.model.js';
import { Problem } from '../src/models/problem.model.js';
import { TestCase } from '../src/models/testCase.model.js';
import { createUser } from '../src/services/auth.service.js';
import { budgetWindow } from '../src/services/judge/budget.js';
import { createJDoodleProvider, createMockProvider, executionResult } from '../src/services/judge/providers.js';
import { beginCase, beginProviderSmoke, claimExecution, finishProviderSmoke, initializeJudge, observeProviderUsage, recordCase } from '../src/services/judge/queue.js';
import { ensureProblemIndexes } from '../src/services/problem.service.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { judgeExecution, startJudgeWorker } from '../src/workers/judge.worker.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase4_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', BCRYPT_SALT_ROUNDS: '10', JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'true' });
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const actors = {};
const slug = 'synthetic-judge-test';
const base = '/api/v1';
const path = `${base}/problems/${slug}`;
const source = { language: 'java', sourceCode: 'public class Main { public static void main(String[] args) {} }' };
const custom = { ...source, mode: 'custom', stdin: '5 7' };
const success = (stdout = '12\n', extra = {}) => executionResult('success', { stdout, ...extra });
const silentSignal = new AbortController().signal;
let app;
let problem;
let sampleId;
let hiddenId;

function call(method, url, actor = 'alice', target = app) {
  const operation = request(target)[method](url);
  return actor ? operation.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : operation;
}

function run(body = custom, key = 'run-default-key', actor = 'alice', target = app) {
  return call('post', `${path}/run`, actor, target).set('Idempotency-Key', key).send(body);
}

function submit(key = 'submission-key', actor = 'alice', target = app, body = source) {
  return call('post', `${path}/submit`, actor, target).set('Idempotency-Key', key).send(body);
}

function serverWith(judge) {
  return createApp({ config: { ...config, judge: { ...config.judge, ...judge } }, logger });
}

async function finish(judge = config.judge, result = success, seen = []) {
  const job = await claimExecution(judge);
  expect(job).toBeTruthy();
  const adapter = createMockProvider((args) => { seen.push(args); return result(args); });
  expect(await judgeExecution(job, judge, adapter, silentSignal, logger)).toBe(true);
  return job;
}

function getUsage(provider = 'mock') {
  return JudgeUsage.findById(budgetWindow(provider, new Date()).key).lean();
}

describe.skipIf(!port)('Phase 4 with an isolated MongoDB replica set', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a loopback replica set port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 4000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('The loopback database must be a replica set primary');
    await Promise.all([ensureProblemIndexes(), initializeJudge()]);
    app = serverWith({});
    for (const role of ['alice', 'bob', 'carol', 'admin', 'coordinator']) {
      actors[role] = await createUser({
        fullName: `Synthetic ${role}`, email: `${role}@example.test`, password: 'synthetic integration password',
      }, ['admin', 'coordinator'].includes(role) ? role : 'student', 10);
    }
    problem = await Problem.create({
      slug, title: 'Synthetic Judge Test', problemNumber: 1, difficulty: 'medium', status: 'published', revision: 4,
      createdBy: actors.admin.id, updatedBy: actors.admin.id,
      starterCode: { java: source.sourceCode }, topics: ['arrays'],
    });
    const fixtures = await TestCase.insertMany([
      { order: 1, input: 'HIDDEN_A', expectedOutput: '12', visibility: 'hidden' },
      { order: 2, input: '5 7', expectedOutput: '12', visibility: 'sample' },
      { order: 3, input: '6 6', expectedOutput: '12', visibility: 'sample' },
      { order: 4, input: 'HIDDEN_B', expectedOutput: '12', visibility: 'hidden' },
      { order: 5, input: 'HIDDEN_C', expectedOutput: '12', visibility: 'hidden' },
    ].map((item) => ({ ...item, problemId: problem._id })));
    hiddenId = String(fixtures[0]._id);
    sampleId = String(fixtures[1]._id);
  }, 15000);

  beforeEach(async () => {
    await Promise.all([
      Execution.deleteMany({}), JudgeUsage.deleteMany({}),
      JudgeGate.updateOne({ _id: 'queue' }, { $unset: { smokeToken: 1, smokeUntil: 1 } }),
      Problem.updateOne({ _id: problem._id }, { $set: { status: 'published', revision: 4, difficulty: 'medium' } }),
    ]);
  });

  afterAll(async () => {
    if (mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('validates requests and restricts execution, history, and usage to their roles', async () => {
    await run(custom, 'anonymous-test', null).expect(401);
    await run(custom, 'coordinator-test', 'coordinator').expect(403);
    await submit('admin-submit-key', 'admin').expect(403);
    await call('get', `${base}/admin/judge/usage`).expect(403);
    await call('get', `${base}/admin/judge/usage`, 'admin').expect(200);
    await call('get', `${base}/judge/status`).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ available: true, executionMode: 'mock' });
    });
    for (const overrides of [{ provider: 'disabled' }, { worker: false }]) {
      const target = serverWith(overrides);
      await call('get', `${base}/judge/status`, 'alice', target).expect(200).expect(({ body }) => {
        expect(body.data.available).toBe(false);
      });
      await run(custom, 'unavailable-test', 'alice', target).expect(503);
    }
    await run({ ...custom, language: 'python' }).expect(400);
    await run({ ...custom, sourceCode: ' ' }).expect(400);
    await run({ ...custom, sourceCode: 'é'.repeat(16385) }).expect(413);
    await run({ ...custom, stdin: 'é'.repeat(8193) }).expect(413);
    await run({ ...custom, provider: 'mock' }).expect(400);
    await submit('submission-key', 'alice', app, { ...source, verdict: 'accepted' }).expect(400);
    await run({ ...source, mode: 'sample', sampleCaseId: hiddenId }).expect(404);
    await Problem.updateOne({ _id: problem._id }, { status: 'draft' });
    await run().expect(404);
    expect(await Execution.countDocuments()).toBe(0);
  });

  it('runs samples and custom stdin and removes terminal run source, private snapshot, and lease', async () => {
    const first = await run({ ...source, mode: 'sample', sampleCaseId: sampleId }).expect(202);
    const path = `${base}/runs/${first.body.data.runId}`;
    expect(first.headers.location).toBe(path);
    await call('get', path).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ status: 'queued', simulated: true, cases: [] });
    });
    await call('get', path, 'bob').expect(404);
    await finish(config.judge, () => success('12\n', { runtimeMs: 3, memoryKb: 7 }));
    await call('get', path).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({
        status: 'completed', verdict: 'accepted', totalCases: 1, passedCases: 1,
        cases: [{ input: '5 7', expectedOutput: '12', output: '12\n', runtimeMs: 3, memoryKb: 7 }],
      });
      expect(body.data).not.toHaveProperty('sourceCode');
    });
    const finished = await Execution.collection.findOne({ _id: new mongoose.Types.ObjectId(first.body.data.runId) });
    for (const field of ['snapshot', 'leaseToken', 'sourceCode']) expect(finished).not.toHaveProperty(field);
    expect(finished.expiresAt - finished.completedAt).toBe(86400000);
    expect(await Execution.collection.indexes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ expireAfterSeconds: 0, key: { expiresAt: 1 } }),
    ]));
    const next = await run({ ...custom, stdin: '' }, 'custom-second-key').expect(202);
    const seen = [];
    await finish(config.judge, () => success('custom'), seen);
    expect(seen[0].stdin).toBe('');
    await call('get', `${base}/runs/${next.body.data.runId}`).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ verdict: 'execution_completed', passedCases: 0, cases: [{ input: '', output: 'custom' }] });
      expect(body.data.cases[0]).not.toHaveProperty('expectedOutput');
    });
  });

  it('processes all public samples with ambiguous outputs but never grants an unverified pass', async () => {
    const { body } = await run({ ...source, mode: 'all_samples' }).expect(202);
    const seen = [];
    await finish(config.judge, () => executionResult('unverified', { stdout: '12\n' }), seen);
    expect(seen.map(({ stdin }) => stdin)).toEqual(['5 7', '6 6']);
    const details = await call('get', `${base}/runs/${body.data.runId}`).expect(200);
    expect(details.body.data).toMatchObject({
      verdict: 'output_matched', matchedCases: 2, comparedCases: 2, passedCases: 0, verifiedCases: 0, executedCases: 2,
    });
    expect(details.body.data.cases).toHaveLength(2);
  });

  it('processes Java samples and custom input through the JDoodle adapter with simulated HTTPS', async () => {
    const live = { ...config.judge, provider: 'jdoodle', version: '4' };
    const target = serverWith(live);
    const fetchResponse = vi.fn(async (_url, requestOptions) => {
      const { stdin, script } = JSON.parse(requestOptions.body);
      expect(script).toBe(source.sourceCode);
      return Response.json({ statusCode: 200, output: stdin === '10 20' ? '30\n' : '10\n', cpuTime: '0.11', memory: '33912' });
    });
    const adapter = createJDoodleProvider(live, fetchResponse);
    for (const [payload, verdict, output] of [
      [{ ...source, mode: 'sample', sampleCaseId: sampleId }, 'output_differs', '10\n'],
      [{ ...custom, stdin: '10 20' }, 'output_received_unverified', '30\n'],
    ]) {
      const { body } = await run(payload, `adapter-${verdict}`, 'alice', target).expect(202);
      const url = `${base}/runs/${body.data.runId}`;
      await call('get', url, 'alice', target).expect(200);
      await judgeExecution(await claimExecution(live), live, adapter, silentSignal, logger);
      const { body: details } = await call('get', url, 'alice', target).expect(200);
      expect(details.data).toMatchObject({
        status: 'completed', verdict, passedCases: 0, verifiedCases: 0, runtimeMs: null, memoryKb: null,
        reportedMetrics: { cpuTime: 0.11, memory: 33912 },
        cases: [{ output, executionVerified: false, reportedMetrics: { cpuTime: 0.11, memory: 33912 } }],
      });
      if (payload.mode === 'custom') expect(details.data.cases[0]).not.toHaveProperty('expectedOutput');
    }
    expect(fetchResponse).toHaveBeenCalledTimes(2);
    expect(await getUsage('jdoodle')).toMatchObject({ consumed: 2, reserved: 0, uncertain: 0 });
    await call('get', `${base}/student/progress/summary`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data.practiceSolvedProblems).toBe(0);
    });
  });

  it('returns public Java diagnostics as inferred errors with one credit per run', async () => {
    const live = { ...config.judge, provider: 'jdoodle', version: '4' };
    const target = serverWith(live);
    const arithmetic = 'Exception in thread "main" java.lang.ArithmeticException: / by zero\nat Main.main(Main.java:10)';
    const compiler = "Main.java:3: error: ';' expected\n    int value = 2\n                 ^\n1 error";
    const fetchResponse = vi.fn()
      .mockImplementationOnce(async () => Response.json({ statusCode: 200, output: arithmetic }))
      .mockImplementationOnce(async () => Response.json({ statusCode: 200, output: compiler }));
    const adapter = createJDoodleProvider(live, fetchResponse);
    for (const [payload, verdict, output] of [
      [{ ...source, mode: 'sample', sampleCaseId: sampleId }, 'inferred_runtime_error', arithmetic],
      [custom, 'inferred_compilation_error', compiler],
    ]) {
      const { body } = await run(payload, 'diagnostic-' + verdict, 'alice', target).expect(202);
      expect(await judgeExecution(await claimExecution(live), live, adapter, silentSignal, logger)).toBe(true);
      const detail = await call('get', base + '/runs/' + body.data.runId, 'alice', target).expect(200);
      expect(detail.body.data).toMatchObject({
        status: 'completed', verdict, executionVerification: 'unavailable', verifiedCases: 0, comparedCases: 0,
        cases: [{ verdict, output, executionVerified: false }],
      });
      expect(detail.body.data.publicMessage).toContain('Inferred from JDoodle');
    }
    expect(fetchResponse).toHaveBeenCalledTimes(2);
    expect(await getUsage('jdoodle')).toMatchObject({ consumed: 2, reserved: 0, uncertain: 0 });
  });

  it('stops on a hidden inferred error, releases unused credits, and keeps diagnostic text private', async () => {
    const live = { ...config.judge, provider: 'jdoodle', version: '4' };
    const target = serverWith(live);
    const fetchResponse = vi.fn(async (_url, options) => {
      const { stdin } = JSON.parse(options.body);
      const output = stdin.startsWith('HIDDEN_')
        ? 'Exception in thread "main" java.lang.NumberFormatException: ' + stdin + '\n\tat Main.main(Main.java:10)'
        : '12\n';
      return Response.json({ statusCode: 200, output });
    });
    const { body } = await submit('hidden-runtime-diagnostic', 'alice', target).expect(202);
    const adapter = createJDoodleProvider(live, fetchResponse);
    expect(await judgeExecution(await claimExecution(live), live, adapter, silentSignal, logger)).toBe(true);
    const detail = base + '/submissions/' + body.data.submissionId;
    const own = await call('get', detail, 'alice', target).expect(200);
    expect(own.body.data).toMatchObject({
      verdict: 'inferred_runtime_error', executedCases: 3, matchedCases: 2, gradingMethod: null,
      gradingVerified: false, executionVerification: 'unavailable',
    });
    expect(own.text).not.toMatch(/HIDDEN_|NumberFormatException|"cases"/);
    await call('get', detail, 'bob', target).expect(404);
    const history = await call('get', base + '/submissions?verdict=inferred_runtime_error', 'alice', target).expect(200);
    expect(history.body.data.items[0].verdict).toBe('inferred_runtime_error');
    expect(history.text).not.toMatch(/HIDDEN_|NumberFormatException|"cases"/);
    await call('get', base + '/student/progress/summary', 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ practiceSolvedProblems: 0, solvedProblems: 0, judgedSubmissions: 0 });
    });
    expect(fetchResponse).toHaveBeenCalledTimes(3);
    expect(await getUsage('jdoodle')).toMatchObject({ consumed: 3, reserved: 0, uncertain: 0 });
  });

  it('persists both practice verdicts, accepts full matches only, and keeps hidden results private', async () => {
    const live = { ...config.judge, provider: 'jdoodle', userCredits: 20 };
    const target = serverWith(live);
    for (const [key, verdict, matchedCases] of [
      ['hidden-output-mismatch', 'wrong_answer_output_based', 4],
      ['all-match-output', 'accepted_output_based', 5],
    ]) {
      const { body } = await submit(key, 'alice', target).expect(202);
      const seen = [];
      await finish(live, ({ stdin }) => executionResult('unverified', {
        stdout: key === 'hidden-output-mismatch' && stdin === 'HIDDEN_A' ? stdin : '12',
        reportedMetrics: { cpuTime: stdin === 'HIDDEN_B' ? 0.2 : 0.1, memory: 33912 },
      }), seen);
      expect(seen.map(({ stdin }) => stdin)).toEqual(['5 7', '6 6', 'HIDDEN_A', 'HIDDEN_B', 'HIDDEN_C']);
      const url = `${base}/submissions/${body.data.submissionId}`;
      const own = await call('get', url, 'alice', target).expect(200);
      expect(own.body.data).toMatchObject({
        sourceCode: source.sourceCode, verdict, executedCases: 5, comparedCases: 5, matchedCases,
        verifiedCases: 0, passedCases: 0, gradingVerified: false, executionVerification: 'unavailable',
        gradingMethod: 'output_based', runtimeMs: null, memoryKb: null, reportedMetrics: { cpuTime: 0.2, memory: 33912 },
      });
      expect(own.text).not.toMatch(/HIDDEN_|snapshot|expectedOutput|stdout|stderr|"cases"/);
      await call('get', url, 'bob', target).expect(404);
      const history = await call('get', `${base}/submissions?verdict=${verdict}`, 'alice', target).expect(200);
      expect(history.body.data.items[0]).toMatchObject({
        verdict, matchedCases, gradingVerified: false, gradingMethod: 'output_based', executionVerification: 'unavailable',
      });
      expect(history.text).not.toMatch(/sourceCode|HIDDEN_|"cases"/);
      await call('get', `${base}/student/progress/summary`, 'alice', target).expect(200).expect(({ body }) => {
        expect(body.data).toMatchObject({
          attemptedProblems: 0, solvedProblems: 0, judgedSubmissions: 0,
          practiceSolvedProblems: verdict === 'accepted_output_based' ? 1 : 0,
        });
      });
    }
    expect(await getUsage('jdoodle')).toMatchObject({ consumed: 10, reserved: 0 });
    await call('get', `${base}/student/progress/summary`, 'bob', target).expect(200).expect(({ body }) => {
      expect(body.data.practiceSolvedProblems).toBe(0);
    });
  });

  it('counts one practice solve across replays and repeated accepts and preserves independent verified totals', async () => {
    const live = { ...config.judge, provider: 'jdoodle', userCredits: 20, submissionsPerMinute: 10 };
    const target = serverWith(live);
    const paths = { summary: `${base}/student/progress/summary`, problems: `${base}/student/progress/problems` };
    for (const [key, revision] of [['practice-first-accept', 4], ['practice-second-accept', 5]]) {
      await Problem.updateOne({ _id: problem._id }, { revision });
      const { body } = await submit(key, 'alice', target).expect(202);
      await finish(live, () => executionResult('unverified', { stdout: '12\r\n' }));
      const replay = await submit(key, 'alice', target).expect(202);
      expect(replay.body.data).toMatchObject({ submissionId: body.data.submissionId, verdict: 'accepted_output_based' });
      await call('get', paths.summary, 'alice', target).expect(200).expect(({ body }) => {
        expect(body.data).toMatchObject({ practiceSolvedProblems: 1, solvedProblems: 0, acceptedSubmissions: 0 });
      });
    }
    expect(await getUsage('jdoodle')).toMatchObject({ consumed: 10, reserved: 0 });
    await call('get', paths.problems, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data.items).toMatchObject([{
        status: 'practice_solved', lastPracticeAccepted: { revision: 5 }, lastAccepted: null, judgedAttempts: 0,
      }]);
    });
    await call('get', `${base}/problems`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data.items[0].progress).toBe('practice_solved');
    });
    const verified = await submit('verified-after-practice', 'alice', target).expect(202);
    await finish(live, () => success());
    await call('get', `${base}/submissions/${verified.body.data.submissionId}`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({
        verdict: 'accepted', gradingMethod: 'verified_execution', executionVerification: 'verified', gradingVerified: true,
      });
    });
    await call('get', paths.summary, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ practiceSolvedProblems: 1, solvedProblems: 1, acceptedSubmissions: 1 });
    });
    await call('get', `${base}/problems`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data.items[0].progress).toBe('solved');
    });
  });

  it.each([
    ['compilation_error', {}, 'compilation_error'],
    ['runtime_error', {}, 'runtime_error'],
    ['time_limit_exceeded', {}, 'time_limit_exceeded'],
    ['unverified', { stdout: '12', truncated: true }, 'output_limit_exceeded'],
    ['judge_error', { errorCode: 'provider_timeout', credit: 'uncertain' }, 'judge_error'],
    ['judge_error', { errorCode: 'provider_credentials', credit: 'none' }, 'judge_error'],
    ['quota_exceeded', { credit: 'none' }, 'quota_exceeded'],
  ])('preserves %s after partial comparisons and awards no practice credit', async (status, fields, verdict) => {
    const live = { ...config.judge, provider: 'jdoodle' };
    const target = serverWith(live);
    const { body } = await submit('incomplete-practice', 'alice', target).expect(202);
    const seen = [];
    await finish(live, ({ stdin }) => {
      if (stdin === '5 7') return executionResult('unverified', { stdout: '12' });
      if (stdin === '6 6') return executionResult('unverified', { stdout: '10' });
      return executionResult(status, fields);
    }, seen);
    const { body: detail } = await call('get', `${base}/submissions/${body.data.submissionId}`, 'alice', target).expect(200);
    expect(detail.data).toMatchObject({ verdict, comparedCases: 2, matchedCases: 1 });
    expect(detail.data.gradingMethod).not.toBe('output_based');
    expect(seen).toHaveLength(3);
    expect(await getUsage('jdoodle')).toMatchObject({ reserved: 0 });
    await call('get', `${base}/student/progress/summary`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data.practiceSolvedProblems).toBe(0);
    });
  });

  it('rejects an incomplete case snapshot without dispatching a provider call', async () => {
    const live = { ...config.judge, provider: 'jdoodle' };
    const target = serverWith(live);
    const { body } = await submit('incomplete-snapshot', 'alice', target).expect(202);
    await Execution.updateOne({ _id: body.data.submissionId }, { $inc: { totalCases: 1 } });
    const seen = [];
    await finish(live, () => executionResult('unverified', { stdout: '12' }), seen);
    expect(seen).toHaveLength(0);
    expect(await getUsage('jdoodle')).toMatchObject({ reserved: 0, consumed: 0 });
    const { body: detail } = await call('get', `${base}/submissions/${body.data.submissionId}`, 'alice', target).expect(200);
    expect(detail.data).toMatchObject({ status: 'failed', verdict: 'judge_error', gradingMethod: null, executedCases: 0 });
  });

  it('keeps historical full matches in history without backfilling practice credit', async () => {
    const live = { ...config.judge, provider: 'jdoodle' };
    const target = serverWith(live);
    const { body } = await submit('historical-full-match', 'alice', target).expect(202);
    await finish(live, () => executionResult('unverified', { stdout: '12' }));
    await Execution.updateOne({ _id: body.data.submissionId }, {
      $set: { verdict: 'all_outputs_matched_unverified' }, $unset: { gradingMethod: 1 },
    });
    const history = await call('get', `${base}/submissions?verdict=all_outputs_matched_unverified`, 'alice', target).expect(200);
    expect(history.body.data.items).toMatchObject([{
      verdict: 'all_outputs_matched_unverified', matchedCases: 5, gradingMethod: null, gradingVerified: false,
    }]);
    await call('get', `${base}/student/progress/summary`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data.practiceSolvedProblems).toBe(0);
    });
  });

  it('preserves legacy verdicts and source with missing assessment fields and protects verified progress', async () => {
    const live = { ...config.judge, provider: 'jdoodle' };
    const target = serverWith(live);
    for (const [verdict, countsForProgress] of [['execution_error', false], ['output_limit_exceeded', true]]) {
      const { body } = await submit(`legacy-${verdict}`, 'alice', target).expect(202);
      await finish(live, () => executionResult(verdict));
      await Execution.updateOne({ _id: body.data.submissionId }, {
        $set: { countsForProgress },
        $unset: { matchedCases: 1, comparedCases: 1, verifiedCases: 1, reportedMetrics: 1 },
      });
      const { body: details } = await call('get', `${base}/submissions/${body.data.submissionId}`, 'alice', target).expect(200);
      expect(details.data).toMatchObject({
        verdict, sourceCode: source.sourceCode, matchedCases: null, verifiedCases: null,
        gradingVerified: null, reportedMetrics: { cpuTime: null, memory: null },
      });
    }
    await call('get', `${base}/student/progress/summary`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ attemptedProblems: 0, solvedProblems: 0, judgedSubmissions: 0 });
    });
  });

  it('reserves once for concurrent idempotent requests and detects input changes', async () => {
    const responses = await Promise.all(Array.from({ length: 4 }, () => submit().expect(202)));
    expect(new Set(responses.map(({ body }) => body.data.submissionId)).size).toBe(1);
    expect(await Execution.countDocuments()).toBe(1);
    expect(await getUsage()).toMatchObject({ reserved: 5, consumed: 0 });
    await submit('submission-key', 'alice', app, { ...source, sourceCode: 'class Main {}' }).expect(409)
      .expect(({ body }) => { expect(body.code).toBe('idempotency_conflict'); });
    await submit('submission-key', 'bob').expect(202);
    expect(await getUsage()).toMatchObject({ reserved: 10 });
  });

  it('atomically enforces global budget, user budget, queue capacity, active jobs, and rate limits', async ({ onTestFinished }) => {
    // Keep both requests in one minute and its TTL bucket ahead of the real database clock.
    vi.setSystemTime(new Date(Date.now() + 60_000));
    onTestFinished(() => { vi.useRealTimers(); });
    const capped = serverWith({ dailyCredits: 5 });
    const results = await Promise.all([submit('alice-budget', 'alice', capped), submit('bob-budget-test', 'bob', capped)]);
    expect(results.map(({ status }) => status).sort()).toEqual([202, 429]);
    expect(results.find(({ status }) => status === 429).body.code).toBe('global_daily_credits');
    expect(await getUsage()).toMatchObject({ reserved: 5 });
    const actor = results[0].status === 202 ? 'alice' : 'bob';
    await run(custom, 'active-test', actor).expect(409).expect(({ body }) => { expect(body.code).toBe('active_execution'); });
    await run(custom, 'queue-test', 'carol', serverWith({ pending: 1 })).expect(429)
      .expect(({ body }) => { expect(body.code).toBe('execution_queue_full'); });
    await submit('user-capacity', 'carol', serverWith({ userCredits: 4 })).expect(429)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          code: 'submission_credits_insufficient',
          credits: { scope: 'user_daily_credits', required: 5, studentRemaining: 4 },
        });
        expect(body).not.toHaveProperty('retryAt');
      });
    const worker = await claimExecution(config.judge);
    expect(worker).toBeTruthy();
    expect(await judgeExecution(worker, config.judge, createMockProvider(() => success('no')), silentSignal, logger)).toBe(true);
    expect(await getUsage()).toMatchObject({ reserved: 0, consumed: 1 });
    await submit('minute-limit', actor, serverWith({ submissionsPerMinute: 1 })).expect(429)
      .expect(({ body, headers }) => { expect(body.code).toBe('execution_rate_limit'); expect(Number(headers['retry-after'])).toBeGreaterThan(0); });
  });

  it('distinguishes a student cap from provider and shared balances and resumes within the higher local cap', async () => {
    const live = { ...config.judge, provider: 'jdoodle' };
    const target = serverWith(live);
    const window = budgetWindow('jdoodle', new Date());
    await JudgeUsage.create([
      { _id: window.key, consumed: 10 },
      { _id: `${window.key}:${actors.alice.id}`, consumed: 10 },
    ]);
    await observeProviderUsage('jdoodle', { getUsage: async () => 10 });
    const statusPath = `${base}/judge/status?slug=${slug}`;
    await call('get', statusPath, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({
        submissionCredits: 5, credits: { studentRemaining: 0, applicationRemaining: 10, providerRemaining: 10 },
      });
    });
    await call('get', statusPath, 'bob', target).expect(200).expect(({ body }) => {
      expect(body.data.credits.studentRemaining).toBe(10);
    });
    await run(custom, 'remaining-student-cap', 'alice', target).expect(429).expect(({ body }) => {
      expect(body).toMatchObject({
        code: 'user_daily_credits',
        credits: { required: 1, scope: 'user_daily_credits', studentRemaining: 0, applicationRemaining: 10, providerRemaining: 10 },
        retryAt: window.end.toISOString(),
      });
    });
    expect(await Execution.countDocuments()).toBe(0);
    const raised = { ...live, userCredits: 20 };
    const raisedTarget = serverWith(raised);
    for (const [key, payload] of [
      ['sample-one-credit', { ...source, mode: 'sample', sampleCaseId: sampleId }],
      ['custom-one-credit', custom],
    ]) {
      await run(payload, key, 'alice', raisedTarget).expect(202);
      expect(await getUsage('jdoodle')).toMatchObject({ reserved: 1 });
      const seen = [];
      await finish(raised, () => success(), seen);
      expect(seen).toHaveLength(1);
    }
    await submit('only-required-credits', 'alice', raisedTarget).expect(202);
    expect(await getUsage('jdoodle')).toMatchObject({ consumed: 12, reserved: 5, uncertain: 0 });
    await finish(raised, () => success('wrong'));
    expect(await getUsage('jdoodle')).toMatchObject({ consumed: 13, reserved: 0, uncertain: 0 });
  });

  it('rejects a full suite when some shared credits remain and still allows a one-credit run', async () => {
    const configWithFour = { ...config.judge, dailyCredits: 4 };
    const target = serverWith(configWithFour);
    await submit('shared-suite-too-large', 'alice', target).expect(429).expect(({ body }) => {
      expect(body).toMatchObject({
        code: 'submission_credits_insufficient',
        credits: { scope: 'global_daily_credits', required: 5, applicationRemaining: 4, studentRemaining: 10 },
      });
    });
    await run(custom, 'shared-run-fits', 'alice', target).expect(202);
    expect(await getUsage()).toMatchObject({ reserved: 1, consumed: 0 });
  });

  it('halts admission and releases queued reservations when the provider reports all credits used', async () => {
    const live = { ...config.judge, provider: 'jdoodle' };
    const target = serverWith(live);
    const { body } = await submit('await-provider-lookup', 'alice', target).expect(202);
    await observeProviderUsage('jdoodle', { getUsage: async () => 20 });
    expect(await claimExecution(live)).toBeNull();
    expect(await getUsage('jdoodle')).toMatchObject({ reported: 20, reserved: 0, consumed: 0 });
    await call('get', `${base}/submissions/${body.data.submissionId}`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ verdict: 'quota_exceeded', quotaCode: 'provider_quota', executedCases: 0 });
      expect(body.data.publicMessage).toMatch(/JDoodle/);
    });
    await run(custom, 'provider-reported-exhausted', 'alice', target).expect(429).expect(({ body }) => {
      expect(body).toMatchObject({ code: 'provider_quota', credits: { required: 1, providerRemaining: 0, studentRemaining: 10 } });
    });
  });

  it('permits one worker claim and rejects stale finalization after recovering an ambiguous dispatch', async () => {
    await run(custom, 'first-run-key').expect(202);
    await run(custom, 'second-run-key', 'bob').expect(202);
    const claims = await Promise.all([claimExecution(config.judge), claimExecution(config.judge), claimExecution(config.judge)]);
    const [job] = claims.filter(Boolean);
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await beginCase(job, config.judge)).toBe('ready');
    expect(await getUsage()).toMatchObject({ reserved: 1, uncertain: 1 });
    await Execution.updateOne({ _id: job._id }, { leaseExpiresAt: new Date(0) });
    const recovered = await claimExecution(config.judge);
    expect(recovered._id).not.toEqual(job._id);
    expect(await recordCase(job, success(), { verdict: 'accepted' }, true)).toBe(false);
    expect(await Execution.findById(job._id).lean()).toMatchObject({ status: 'failed', verdict: 'judge_error' });
    expect(await getUsage()).toMatchObject({ uncertain: 1, reserved: 1, consumed: 0 });
  });

  it('expires queued work at the reset boundary and never consumes the next window from an old reservation', async () => {
    const { body } = await run().expect(202);
    await Execution.updateOne({ _id: body.data.runId }, { queueDeadline: new Date(0), windowEnd: new Date(0) });
    expect(await claimExecution(config.judge)).toBeNull();
    expect(await getUsage()).toMatchObject({ reserved: 0, uncertain: 0, consumed: 0 });
    await call('get', `${base}/runs/${body.data.runId}`).expect(200).expect(({ body }) => {
      expect(body.data.verdict).toBe('judge_error');
    });
  });

  it('honors provider quota rejection and releases reservations without counting the denied call', async () => {
    const { body } = await submit().expect(202);
    await finish(config.judge, () => executionResult('quota_exceeded', { credit: 'none' }));
    expect(await getUsage()).toMatchObject({ consumed: 0, reserved: 0, uncertain: 0, blocked: true });
    await call('get', `${base}/submissions/${body.data.submissionId}`).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ verdict: 'quota_exceeded', status: 'failed', executedCases: 0 });
      expect(body.data.retryAt).toBeTruthy();
    });
    await run().expect(429).expect(({ body }) => { expect(body.code).toBe('provider_quota'); });
  });

  it('uses one published revision despite concurrent unpublishing and keeps official case data private', async () => {
    const [submission, edit] = await Promise.all([
      submit(), Problem.findOneAndUpdate({ _id: problem._id }, { $set: { status: 'draft' }, $inc: { revision: 1 } }),
    ]);
    expect(edit).toBeTruthy();
    expect([202, 404]).toContain(submission.status);
    if (submission.status === 202) {
      expect(submission.body.data.revision).toBe(4);
      expect((await claimExecution(config.judge)).snapshot).toHaveLength(5);
      await Execution.updateOne({ _id: submission.body.data.submissionId }, { leaseExpiresAt: new Date(0) });
      await claimExecution(config.judge);
    }
    await Problem.updateOne({ _id: problem._id }, { status: 'published', revision: 6 });
    const { body } = await submit('stable-revision-key').expect(202);
    await Problem.updateOne({ _id: problem._id }, { status: 'draft', revision: 7 });
    const seen = [];
    await finish(config.judge, ({ stdin }) => success(stdin.startsWith('HIDDEN') ? stdin : '12', {
      stderr: 'HIDDEN_STDERR', compileOutput: 'HIDDEN_COMPILE',
    }), seen);
    expect(seen.map(({ stdin }) => stdin)).toEqual(['5 7', '6 6', 'HIDDEN_A']);
    const detail = `${base}/submissions/${body.data.submissionId}`;
    await call('get', detail, 'bob').expect(404);
    const own = await call('get', detail).expect(200);
    expect(own.body.data).toMatchObject({
      revision: 6, verdict: 'wrong_answer', executedCases: 3, passedCases: 2, sourceCode: source.sourceCode,
    });
    expect(own.text).not.toMatch(/HIDDEN_|snapshot|fingerprint|expectedOutput|stdout|stderr|budgetKey/);
    const history = await call('get', `${path}/submissions?verdict=wrong_answer&limit=1`).expect(200);
    expect(history.body.data.items[0]).not.toHaveProperty('sourceCode');
    expect(history.body.data.items[0].submissionId).toBe(body.data.submissionId);
    const stored = await Execution.collection.findOne({ _id: new mongoose.Types.ObjectId(body.data.submissionId) });
    expect(stored).not.toHaveProperty('expiresAt');
    expect(stored).not.toHaveProperty('snapshot');
    expect(stored).not.toHaveProperty('publicCases');
  });

  it('derives genuine progress once per problem, with difficulty from the latest accepted revision', async () => {
    await submit().expect(202);
    await finish(config.judge, () => success());
    const liveConfig = { ...config.judge, provider: 'jdoodle', userCredits: 20, submissionsPerMinute: 10 };
    const target = serverWith(liveConfig);
    const summary = `${base}/student/progress/summary`;
    await call('get', summary).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({ attemptedProblems: 0, solvedProblems: 0, practiceSolvedProblems: 0 });
    });
    await run(custom, 'genuine-run-key', 'alice', target).expect(202);
    await finish(liveConfig, () => success());
    for (const [key, result] of [
      ['timeout-attempt', executionResult('judge_error', { credit: 'uncertain' })],
      ['wrong-first-attempt', success('miss')],
      ['pass-first-attempt', success()], ['pass-second-attempt', success()], ['wrong-after-pass', success('miss')],
    ]) {
      if (key === 'pass-second-attempt') {
        await Problem.updateOne({ _id: problem._id }, { difficulty: 'hard', revision: 5 });
      }
      await submit(key, 'alice', target).expect(202);
      const job = await finish(liveConfig, () => result);
      expect(await recordCase(job, result, {}, true)).toBe(false);
    }
    await call('get', summary).expect(200).expect(({ body }) => {
      expect(body.data).toMatchObject({
        attemptedProblems: 1, solvedProblems: 1, mediumSolved: 0, hardSolved: 1, judgedSubmissions: 4, acceptedSubmissions: 2,
      });
    });
    await call('get', `${base}/student/progress/problems?limit=1`).expect(200).expect(({ body }) => {
      expect(body.data.items[0]).toMatchObject({ status: 'solved', judgedAttempts: 4, lastAccepted: { revision: 5, difficulty: 'hard' } });
    });
    await call('get', `${base}/problems`).expect(200).expect(({ body }) => {
      expect(body.data.items[0].progress).toBe('solved');
    });
    await call('get', summary, 'bob').expect(200).expect(({ body }) => { expect(body.data.solvedProblems).toBe(0); });
  });

  it.each(['compilation_error', 'runtime_error', 'time_limit_exceeded', 'memory_limit_exceeded'])(
    'does not pass partial evaluation after %s', async (verdict) => {
      const { body } = await submit().expect(202);
      let calls = 0;
      await finish(config.judge, () => ++calls === 1 ? success() : executionResult(verdict));
      const details = await call('get', `${base}/submissions/${body.data.submissionId}`).expect(200);
      expect(details.body.data).toMatchObject({ verdict, totalCases: 5, passedCases: 1, executedCases: 2 });
      expect(calls).toBe(2);
      expect(await getUsage()).toMatchObject({ reserved: 0, consumed: 2 });
    },
  );

  it('gates smoke usage and counts subsequent local work against the last provider observation', async () => {
    const liveConfig = { ...config.judge, provider: 'jdoodle', dailyCredits: 5 };
    const target = serverWith(liveConfig);
    await observeProviderUsage('jdoodle', { getUsage: async () => 3 });
    const smoke = await beginProviderSmoke(liveConfig);
    await run(custom, 'smoke-concurrency', 'alice', target).expect(202);
    expect(await claimExecution(liveConfig)).toBeNull();
    await finishProviderSmoke(smoke, success());
    await finish(liveConfig, () => success());
    expect(await getUsage('jdoodle')).toMatchObject({ externalEstimate: 3, reported: 3, consumed: 2, uncertain: 0 });
    await run(custom, 'smoke-exhaustion', 'alice', target).expect(429);
  });

  it('does not count a locally settled call again when it appears in an overlapping JDoodle lookup', async () => {
    const live = { ...config.judge, provider: 'jdoodle', dailyCredits: 2 };
    const target = serverWith(live);
    await run(custom, 'overlapping-provider-lookup', 'alice', target).expect(202);
    const job = await claimExecution(live);
    expect(await beginCase(job, live)).toBe('ready');
    await observeProviderUsage('jdoodle', {
      async getUsage() {
        expect(await recordCase(job, success(), { status: 'completed', verdict: 'execution_completed' }, true)).toBe(true);
        return 1;
      },
    });
    expect(await getUsage('jdoodle')).toMatchObject({ reported: 1, consumed: 1, uncertain: 0, externalEstimate: 0 });
    await run(custom, 'credit-after-overlap', 'alice', target).expect(202);
    expect(await getUsage('jdoodle')).toMatchObject({ reserved: 1 });
  });

  it('repairs an inflated external estimate during a quiet lookup and retains reservations and uncertainty', async () => {
    const live = { ...config.judge, provider: 'jdoodle' };
    const target = serverWith(live);
    const { key } = budgetWindow('jdoodle', new Date());
    await JudgeUsage.create({ _id: key, consumed: 10, uncertain: 1, reported: 10, externalEstimate: 5 });
    await run(custom, 'existing-active-reservation', 'alice', target).expect(202);
    await observeProviderUsage('jdoodle', { getUsage: async () => 10 });
    await observeProviderUsage('jdoodle', { getUsage: async () => 9 });
    expect(await getUsage('jdoodle')).toMatchObject({
      consumed: 10, reserved: 1, uncertain: 1, reported: 10, externalEstimate: 0,
    });
    await call('get', `${base}/judge/status`, 'alice', target).expect(200).expect(({ body }) => {
      expect(body.data.credits).toMatchObject({ applicationRemaining: 8, providerRemaining: 10, studentRemaining: 9 });
    });
  });

  it('stops claiming on shutdown and preserves an in-flight ambiguous attempt without retrying it', async () => {
    const { body } = await run().expect(202);
    let entered;
    const started = new Promise((resolve) => { entered = resolve; });
    const provider = createMockProvider(({ signal }) => new Promise((resolve) => {
      signal.addEventListener('abort', () => resolve(executionResult('judge_error', { credit: 'uncertain' })), { once: true });
      entered();
    }));
    const stop = startJudgeWorker(config.judge, { databaseReady: () => true, provider, logger });
    try {
      await Promise.race([started, sleep(3000, null, { ref: false }).then(() => { throw new Error('worker did not claim'); })]);
      await run(custom, 'queued-at-shutdown', 'bob').expect(202);
    } finally {
      await stop();
    }
    expect(await Execution.findById(body.data.runId).lean()).toMatchObject({ status: 'failed', verdict: 'judge_error' });
    expect(await Execution.countDocuments({ status: 'queued' })).toBe(1);
    expect(await getUsage()).toMatchObject({ uncertain: 1, reserved: 1, consumed: 0 });
    expect(await claimExecution(config.judge)).toBeTruthy();
  });

  it('claims the next queued execution after settlement without waiting for the idle poll', async () => {
    await run(custom, 'wake-first', 'alice').expect(202);
    await run(custom, 'wake-second', 'bob').expect(202);
    let notifyCompleted;
    const completed = new Promise((resolve) => { notifyCompleted = resolve; });
    let finished = 0;
    const workerLogger = { ...logger, info: () => { if (++finished === 2) notifyCompleted(); } };
    // The timeout verifies a settlement-triggered wake rather than a latency target.
    const judge = { ...config.judge, pollMs: 60000 };
    const stop = startJudgeWorker(judge, { databaseReady: () => true, provider: createMockProvider(() => success()), logger: workerLogger });
    try {
      await Promise.race([completed, sleep(5000, null, { ref: false }).then(() => { throw new Error('Queued execution did not wake after settlement'); })]);
    } finally {
      await stop();
    }
    expect(await Execution.countDocuments({ status: 'completed' })).toBe(2);
    expect(await Execution.countDocuments({ status: { $in: ['queued', 'running'] } })).toBe(0);
    expect(await getUsage()).toMatchObject({ consumed: 2, reserved: 0, uncertain: 0 });
  }, 12000);
});
