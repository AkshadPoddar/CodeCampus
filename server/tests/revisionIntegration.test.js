import { once } from 'node:events';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { revisionPolicy as policy } from '../src/constants/revisionPolicy.js';
import { Execution, JudgeUsage } from '../src/models/execution.model.js';
import { Problem } from '../src/models/problem.model.js';
import { RevisionSchedule } from '../src/models/revisionSchedule.model.js';
import { TestCase } from '../src/models/testCase.model.js';
import { User } from '../src/models/user.model.js';
import { budgetWindow } from '../src/services/judge/budget.js';
import { createMockProvider, executionResult } from '../src/services/judge/providers.js';
import { claimExecution, enqueue, initializeJudge } from '../src/services/judge/queue.js';
import { ensureProblemIndexes } from '../src/services/problem.service.js';
import { candidateOrder, candidateProjection, firstCompletionPipeline, reconciliationCandidateFilter } from '../src/services/revisions/completions.js';
import { reconcileRevisionSchedules } from '../src/services/revisions/reconciliation.js';
import { ensureRevisionIndexes, initializeRevisionSchedule } from '../src/services/revisions/schedules.js';
import { revisionDueAt } from '../src/services/revisions/scheduling.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { judgeExecution } from '../src/workers/judge.worker.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase62_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test' });
const endpoint = '/api/v1/student/revisions/reconcile';
const now = new Date('2025-06-15T10:00:00Z');
const old = new Date('2024-12-17T10:00:00Z');
const later = new Date('2025-01-04T10:00:00Z');
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const actors = {};
let catalog;
let app;
let disposable = false;

function attempt(key, problem = catalog[0], extra = {}) {
  return {
    _id: new mongoose.Types.ObjectId(), userId: actors.alice._id, problemId: problem._id,
    type: 'submission', operation: 'submission', provider: 'jdoodle', language: 'java',
    problemSlug: problem.slug, problemTitle: problem.title, difficulty: problem.difficulty, problemNumber: problem.problemNumber,
    status: 'completed', verdict: 'accepted_output_based', gradingMethod: 'output_based',
    countsForProgress: false, totalCases: 5, executedCases: 5, comparedCases: 5, matchedCases: 5, verifiedCases: 0,
    createdAt: old, completedAt: old, idempotencyKey: key,
    sourceCode: 'PRIVATE-SOURCE', snapshot: [{ input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }],
    ...extra,
  };
}

function reconcile(actor = 'alice', target = app) {
  const call = request(target).post(endpoint);
  return actor ? call.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : call;
}

async function marker(actor = 'alice') {
  return (await User.collection.findOne({ _id: actors[actor]._id }, {
    projection: { revisionReconciliation: 1 },
  })).revisionReconciliation;
}

async function seedHistory(size) {
  const records = catalog.slice(0, size).map((problem, index) => attempt(`history-${index}`, problem));
  await Execution.collection.insertMany(records);
  return records;
}

const reconcileAt = (date = now) => reconcileRevisionSchedules(actors.alice.id, { now: date, logger });
const scheduleFor = (problem = catalog[0]) => RevisionSchedule.findOne({ studentId: actors.alice._id, problemId: problem._id }).lean();

function explainMetrics(explanation) {
  const stats = explanation.executionStats ?? explanation.stages?.find((stage) => stage.$cursor)?.$cursor.executionStats;
  expect(stats).toBeDefined();
  const plan = explanation.queryPlanner?.winningPlan ?? explanation.stages.find((stage) => stage.$cursor).$cursor.queryPlanner.winningPlan;
  const indexes = new Set();
  function visit(node) {
    if (!node || typeof node !== 'object') return;
    if (node.indexName) indexes.add(node.indexName);
    for (const value of Object.values(node)) visit(value);
  }
  visit(plan);
  return {
    indexes: [...indexes], docs: stats.totalDocsExamined, keys: stats.totalKeysExamined, ms: stats.executionTimeMillis,
  };
}

describe.skipIf(!port)('Phase 6.2 isolated revision scheduling', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a disposable loopback replica set port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, {
      dbName, serverSelectionTimeoutMS: 4000, monitorCommands: true,
    });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('The loopback database must be a replica set primary');
    disposable = true;
    await Promise.all([User.createIndexes(), ensureProblemIndexes(), initializeJudge(), ensureRevisionIndexes()]);
    for (const [name, role] of Object.entries({ alice: 'student', bob: 'student', admin: 'admin', coordinator: 'coordinator', disabled: 'student' })) {
      actors[name] = await User.create({
        fullName: `Synthetic ${name}`, email: `${name}@example.test`, passwordHash: 'unused-synthetic-hash',
        role, isActive: name !== 'disabled',
      });
    }
    catalog = await Problem.insertMany(Array.from({ length: 110 }, (_, index) => ({
      problemNumber: index + 1, slug: `revision-fixture-${index}`, title: `Synthetic Problem ${index}`,
      status: 'published', difficulty: 'easy', topics: ['arrays'],
      createdBy: actors.admin._id, updatedBy: actors.admin._id,
    })));
    await TestCase.insertMany([
      { order: 1, visibility: 'sample', input: '5 7', expectedOutput: '12' },
      { order: 2, visibility: 'hidden', input: 'PRIVATE-HIDDEN', expectedOutput: '12' },
    ].map((fixture) => ({ ...fixture, problemId: catalog[0]._id })));
  }, 20000);

  beforeEach(async () => {
    app = createApp({ config, logger });
    vi.clearAllMocks();
    await Promise.all([
      Execution.deleteMany({}), JudgeUsage.deleteMany({}), RevisionSchedule.deleteMany({}),
      User.updateMany({}, { $unset: { revisionReconciliation: 1 } }),
      Problem.updateMany({}, { $set: { status: 'published', supportedLanguages: ['java'] } }),
    ]);
  });

  afterEach(() => vi.restoreAllMocks());

  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('initializes the earliest terminal success with the stage-zero calendar due date and real indexes', async () => {
    const first = attempt('first-terminal');
    const createdFirst = attempt('created-first', catalog[0], {
      createdAt: new Date('2024-12-16T10:00:00Z'), completedAt: later,
    });
    await Execution.collection.insertMany([createdFirst, first]);
    const result = await initializeRevisionSchedule(createdFirst._id, { now, logger });
    expect(result).toMatchObject({
      studentId: actors.alice._id, problemId: catalog[0]._id, originatingSubmissionId: first._id,
      firstCompletedAt: old, nextReviewAt: new Date('2024-12-17T18:30:00Z'),
      scheduleTimezone: 'Asia/Kolkata', stage: 0, intervalDays: 1, reviewCount: 0, lapseCount: 0,
      version: 0, methodologyVersion: 1, lastOutcome: null, lastReviewedAt: null,
    });
    expect(await RevisionSchedule.collection.indexes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: { studentId: 1, problemId: 1 }, unique: true }),
      expect.objectContaining({ key: { studentId: 1, nextReviewAt: 1, _id: 1 } }),
    ]));
    await expect(RevisionSchedule.collection.insertOne({ ...result, _id: new mongoose.Types.ObjectId() }))
      .rejects.toMatchObject({ code: 11000 });
    await RevisionSchedule.updateOne({ _id: result._id }, { $set: {
      studentId: actors.bob._id, problemId: catalog[1]._id, originatingSubmissionId: createdFirst._id, firstCompletedAt: later,
    } }, { timestamps: false, runValidators: true });
    expect(await RevisionSchedule.collection.findOne({ _id: result._id })).toEqual(result);
    expect(await RevisionSchedule.countDocuments()).toBe(1);
  });

  it('accepts verified and output-based evidence and excludes non-successes, runs, mocks and malformed timestamps', async () => {
    const verified = attempt('verified', catalog[1], { verdict: 'accepted', countsForProgress: true, gradingMethod: 'verified_execution' });
    const cases = [
      { verdict: 'wrong_answer_output_based', matchedCases: 4 },
      { verdict: 'wrong_answer', countsForProgress: true },
      { verdict: 'runtime_error', countsForProgress: true },
      { verdict: 'compilation_error', countsForProgress: true },
      { provider: 'mock' }, { type: 'custom-run', operation: 'run' }, { type: 'sample-run', operation: 'run' },
      { operation: 'run' }, { status: 'queued' }, { status: 'running' }, { status: 'cancelled', verdict: 'cancelled' },
      { status: 'failed', verdict: 'judge_error', failureReason: 'provider_timeout' },
      { failureReason: 'provider_response' }, { quotaCode: 'provider_quota' },
      { verdict: 'quota_exceeded' }, { comparedCases: 4 }, { matchedCases: 4 }, { executedCases: 4 },
      { verdict: 'accepted', countsForProgress: false }, { verdict: 'all_outputs_matched_unverified' },
      { completedAt: null }, { createdAt: null }, { completedAt: '2024-12-17' },
      { completedAt: new Date('2026-12-17') }, { createdAt: new Date('2026-12-17') },
      { completedAt: new Date('2024-01-01') }, { problemId: 'bad-reference' },
    ];
    const rejected = cases.map((extra, index) => attempt(`ineligible-${index}`, catalog[index + 2], extra));
    delete rejected[20].completedAt;
    const output = attempt('output');
    await Execution.collection.insertMany([output, verified, ...rejected]);
    for (const item of rejected) expect(await initializeRevisionSchedule(item._id, { now, logger })).toBeNull();
    expect(await reconcileAt()).toMatchObject({ scanned: 2, created: 2, state: 'caught-up' });
    expect(await RevisionSchedule.countDocuments()).toBe(2);
    expect((await scheduleFor(catalog[1])).originatingSubmissionId).toEqual(verified._id);
    expect((await Execution.collection.findOne({ _id: output._id })).countsForProgress).toBe(false);
  });

  it('breaks equal completion timestamps by ID and never resets an advanced schedule during retries', async () => {
    const first = attempt('tie-first', catalog[0], { _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439011') });
    const second = attempt('tie-second', catalog[0], { _id: new mongoose.Types.ObjectId('507f1f77bcf86cd799439012') });
    await Execution.collection.insertMany([second, first]);
    const results = await Promise.all(Array.from({ length: 8 }, () => initializeRevisionSchedule(second._id, { now, logger })));
    expect(results.every((item) => item.originatingSubmissionId.equals(first._id))).toBe(true);
    expect(await RevisionSchedule.countDocuments()).toBe(1);
    // Synthetic preexisting later-cycle state: initialization must never overwrite any field.
    await RevisionSchedule.collection.updateOne({ _id: results[0]._id }, { $set: {
      stage: 2, intervalDays: 7, version: 3, reviewCount: 3, lapseCount: 1,
      lastReviewedAt: later, lastOutcome: 'good', nextReviewAt: revisionDueAt(later, 2),
    } });
    const saved = await scheduleFor();
    await initializeRevisionSchedule(first._id, { now: new Date(now.getTime() + 1000), logger });
    await reconcileAt();
    expect(await scheduleFor()).toEqual(saved);
  });

  it('preserves a prior origin when a backdated eligible completion appears and logs only a schedule identifier', async () => {
    const recent = attempt('recent-origin', catalog[0], { createdAt: later, completedAt: later });
    await Execution.collection.insertOne(recent);
    const saved = await initializeRevisionSchedule(recent._id, { now, logger });
    await Execution.collection.insertOne(attempt('backdated'));
    expect(await reconcileAt()).toMatchObject({ scanned: 2, created: 0, state: 'caught-up' });
    expect(await RevisionSchedule.collection.findOne({ _id: saved._id })).toEqual(saved);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Earlier eligible completion'), { scheduleId: String(saved._id) });
  });

  it('reads exactly 100 candidates per batch, resumes timestamp ties, and records the caught-up cooldown', async () => {
    const records = await seedHistory(101);
    const first = await reconcileAt();
    expect(first).toEqual({ scanned: 100, created: 100, state: 'in-progress', nextSweepAt: null });
    const firstMarker = await marker();
    expect(firstMarker).toMatchObject({ cursorId: records[99]._id, upperId: records[100]._id, state: 'in-progress' });
    const second = await reconcileAt();
    expect(second).toMatchObject({ scanned: 1, created: 1, state: 'caught-up' });
    expect(second.nextSweepAt).toEqual(new Date(now.getTime() + policy.reconciliationSweepCooldownMs));
    expect((await marker()).cursorId).toEqual(records[100]._id);
    expect(await reconcileAt()).toMatchObject({ scanned: 0, created: 0, state: 'caught-up' });
    expect(await RevisionSchedule.countDocuments()).toBe(101);
    expect(await RevisionSchedule.countDocuments({ reviewCount: 0, lapseCount: 0, lastReviewedAt: null })).toBe(101);
    expect(await mongoose.connection.db.listCollections({ name: 'revisionReviews' }).toArray()).toHaveLength(0);
  });

  it('does not skip records or duplicate schedules under concurrent HTTP reconciliation', async () => {
    await seedHistory(101);
    const responses = await Promise.all([reconcile().send({}), reconcile().send({}), reconcile().send({})]);
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(response.body.data.scanned).toBeLessThanOrEqual(100);
      expect(response.body.data.created).toBeLessThanOrEqual(response.body.data.scanned);
    }
    const final = await reconcile().send({}).expect(200);
    expect(final.body.data.state).toBe('caught-up');
    expect(await RevisionSchedule.countDocuments({ studentId: actors.alice._id })).toBe(101);
    expect(await RevisionSchedule.distinct('problemId')).toHaveLength(101);
    expect((await marker()).state).toBe('caught-up');
  });

  it('retries a partially written batch without advancing its failed checkpoint', async () => {
    await seedHistory(102);
    await reconcileAt();
    const checkpoint = await marker();
    const bulkWrite = RevisionSchedule.collection.bulkWrite.bind(RevisionSchedule.collection);
    vi.spyOn(RevisionSchedule.collection, 'bulkWrite').mockImplementationOnce(async (operations, options) => {
      await bulkWrite(operations.slice(0, 1), options);
      throw new Error('PRIVATE simulated database failure');
    });
    await expect(reconcileAt()).rejects.toThrow('simulated database failure');
    expect(await marker()).toEqual(checkpoint);
    expect(await RevisionSchedule.countDocuments()).toBe(101);
    expect(await reconcileAt()).toMatchObject({ scanned: 2, created: 1, state: 'caught-up' });
    expect(await RevisionSchedule.countDocuments()).toBe(102);
  });

  it('skips unavailable new schedules, retains existing schedules and recovers republished or late completions on a later sweep', async () => {
    const published = attempt('available');
    const draft = attempt('draft', catalog[1]);
    const archived = attempt('archived', catalog[2]);
    const missing = attempt('missing', catalog[3], { problemId: new mongoose.Types.ObjectId() });
    const unsupported = attempt('unsupported', catalog[4]);
    const pending = attempt('pending', catalog[5], { status: 'running', completedAt: null, verdict: null });
    await Problem.updateOne({ _id: catalog[1]._id }, { status: 'draft' });
    await Problem.updateOne({ _id: catalog[2]._id }, { status: 'archived' });
    await Problem.collection.updateOne({ _id: catalog[4]._id }, { $set: { supportedLanguages: [] } });
    await Execution.collection.insertMany([published, draft, archived, missing, unsupported, pending]);
    const original = await initializeRevisionSchedule(published._id, { now, logger });
    for (const unavailable of [draft, archived, missing, unsupported]) {
      expect(await initializeRevisionSchedule(unavailable._id, { now, logger })).toBeNull();
    }
    expect(await reconcileAt()).toMatchObject({ scanned: 5, created: 0, state: 'caught-up' });
    await Problem.updateOne({ _id: catalog[0]._id }, { status: 'archived' });
    await Problem.updateOne({ _id: catalog[1]._id }, { status: 'published' });
    await Execution.collection.updateOne({ _id: pending._id }, { $set: {
      status: 'completed', verdict: 'accepted_output_based', completedAt: now,
    } });
    expect(await reconcileAt()).toMatchObject({ scanned: 0, created: 0 });
    const nextSweep = new Date(now.getTime() + policy.reconciliationSweepCooldownMs);
    expect(await reconcileAt(nextSweep)).toMatchObject({ scanned: 6, created: 2, state: 'caught-up' });
    expect(await RevisionSchedule.collection.findOne({ _id: original._id })).toEqual(original);
    expect(await RevisionSchedule.distinct('problemId')).toHaveLength(3);
  });

  it('authenticates the current student role, rejects overrides and protects private fields and other owners', async () => {
    await Execution.collection.insertMany([
      attempt('alice'), attempt('bob', catalog[1], { userId: actors.bob._id }),
    ]);
    await reconcile(null).send({}).expect(401).expect('Cache-Control', 'no-store');
    await reconcile('disabled').send({}).expect(401);
    await reconcile('coordinator').send({}).expect(403);
    await reconcile('admin').send({}).expect(403);
    for (const payload of [{ studentId: actors.bob.id }, { cursor: 'any' }, { batchSize: 1000 }, { database: 'wrong' }, []]) {
      await reconcile().send(payload).expect(400);
    }
    await reconcile().query({ studentId: actors.bob.id }).send({}).expect(400);
    await reconcile().expect(400);
    const response = await reconcile().send({}).expect(200).expect('Cache-Control', 'no-store');
    expect(response.body.data).toMatchObject({ scanned: 1, created: 1, state: 'caught-up' });
    expect(Object.keys(response.body.data).sort()).toEqual(['created', 'nextSweepAt', 'scanned', 'state']);
    expect(response.text).not.toMatch(/PRIVATE|originatingSubmissionId|cursorId|studentId|passwordHash/);
    expect(await RevisionSchedule.countDocuments({ studentId: actors.bob._id })).toBe(0);
    expect(await marker('bob')).toBeUndefined();
    const profile = await request(app).get('/api/v1/auth/me').auth(issueAccessToken(config, actors.alice.id), { type: 'bearer' }).expect(200);
    expect(profile.text).not.toContain('revisionReconciliation');
    await reconcile('bob').send({}).expect(200);
    expect(await RevisionSchedule.countDocuments({ studentId: actors.bob._id })).toBe(1);
    await request(app).get('/api/v1/student/revisions/overview').expect(401);
  });

  it('bounds per-student requests and returns sanitized database and operation errors', async () => {
    const unavailable = createApp({ config, databaseReady: () => false, logger });
    await reconcile('alice', unavailable).send({}).expect(503);
    await seedHistory(1);
    vi.spyOn(RevisionSchedule.collection, 'bulkWrite').mockRejectedValueOnce(new Error('PRIVATE-FAILURE'));
    const failed = await reconcile().send({}).expect(500);
    expect(failed.body.message).toBe('Internal server error');
    expect(failed.text).not.toContain('PRIVATE');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('PRIVATE');
    expect(await marker()).toBeUndefined();
    for (let index = 0; index < policy.reconciliationRequestsPerMinute - 1; index += 1) {
      await reconcile().send({}).expect(200);
    }
    await reconcile().send({}).expect(429);
    await reconcile('bob').send({}).expect(200);
    expect(await RevisionSchedule.countDocuments()).toBe(1);
  });

  it('runs initialization only after the real simulated judge commits the verdict and releases credits, and recovers an injected failure', async () => {
    const live = { ...config.judge, provider: 'jdoodle', userCredits: 20 };
    const job = await enqueue({
      config: live, userId: actors.alice.id, slug: catalog[0].slug, type: 'submission', key: 'worker-revision-failure',
      body: { language: 'java', sourceCode: 'public class Main {}' },
    });
    const claimed = await claimExecution(live);
    const usageKey = budgetWindow(live.provider, job.createdAt).key;
    const provider = createMockProvider(() => executionResult('unverified', { stdout: '12', credit: 'consumed' }));
    let persistedAtInitialization;
    let creditsAtInitialization;
    const insert = vi.spyOn(RevisionSchedule.collection, 'bulkWrite').mockImplementationOnce(async () => {
      persistedAtInitialization = await Execution.findById(job._id).lean();
      creditsAtInitialization = await JudgeUsage.findById(usageKey).lean();
      throw new Error('PRIVATE database failure');
    });
    expect(await judgeExecution(claimed, live, provider, new AbortController().signal, logger)).toBe(true);
    expect(insert).toHaveBeenCalledOnce();
    expect(persistedAtInitialization).toMatchObject({ status: 'completed', verdict: 'accepted_output_based', matchedCases: 2 });
    expect(creditsAtInitialization).toMatchObject({ consumed: 2, reserved: 0, uncertain: 0 });
    expect(await Execution.findById(job._id).lean()).toMatchObject({ status: 'completed', verdict: 'accepted_output_based', countsForProgress: false });
    const credits = await JudgeUsage.findById(usageKey).lean();
    expect(credits).toMatchObject({ consumed: 2, reserved: 0, uncertain: 0 });
    expect(await RevisionSchedule.countDocuments()).toBe(0);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('Schedule initialization failed'), { id: String(job._id) });
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('PRIVATE');
    const recovered = await reconcile().send({}).expect(200);
    expect(recovered.body.data).toMatchObject({ scanned: 1, created: 1 });
    expect((await scheduleFor()).originatingSubmissionId).toEqual(job._id);
    expect(await JudgeUsage.findById(usageKey).lean()).toEqual(credits);
  });

  it('keeps mock acceptances and failed official submissions out of worker schedule initialization', async () => {
    for (const [caseProvider, output] of [['mock', executionResult('success', { stdout: '12' })],
      ['jdoodle', executionResult('unverified', { stdout: 'wrong' })]]) {
      const judge = { ...config.judge, provider: caseProvider, userCredits: 20 };
      await enqueue({
        config: judge, userId: actors.alice.id, slug: catalog[0].slug, type: 'submission', key: `excluded-worker-${caseProvider}`,
        body: { language: 'java', sourceCode: 'public class Main {}' },
      });
      expect(await judgeExecution(await claimExecution(judge), judge, createMockProvider(() => output),
        new AbortController().signal, logger)).toBe(true);
    }
    expect(await RevisionSchedule.countDocuments()).toBe(0);
    expect(await Execution.countDocuments({ status: 'completed' })).toBe(2);
  });

  it('serves the real HTTP reconciliation endpoint and readiness with an isolated database and disabled judge', async () => {
    await seedHistory(1);
    expect(config.judge.provider).toBe('disabled');
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const base = `http://127.0.0.1:${server.address().port}`;
      expect((await fetch(`${base}/api/v1/health/ready`)).status).toBe(200);
      const response = await fetch(`${base}${endpoint}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${issueAccessToken(config, actors.alice.id)}`, 'Content-Type': 'application/json' },
        body: '{}',
      });
      expect(response.status).toBe(200);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect((await response.json()).data).toMatchObject({ scanned: 1, created: 1, state: 'caught-up' });
      expect(await JudgeUsage.countDocuments()).toBe(0);
      expect(await Execution.countDocuments()).toBe(1);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('creates one schedule from successful worker finalization and leaves it intact on repeated acceptance', async () => {
    const live = { ...config.judge, provider: 'jdoodle', userCredits: 20 };
    let first;
    for (const key of ['worker-first', 'worker-second']) {
      const job = await enqueue({
        config: live, userId: actors.alice.id, slug: catalog[0].slug, type: 'submission', key,
        body: { language: 'java', sourceCode: 'public class Main {}' },
      });
      const provider = createMockProvider(() => executionResult('unverified', { stdout: '12', credit: 'consumed' }));
      expect(await judgeExecution(await claimExecution(live), live, provider, new AbortController().signal, logger)).toBe(true);
      const schedule = await scheduleFor();
      if (!first) {
        first = schedule;
        const execution = await Execution.findById(job._id).lean();
        expect(first.originatingSubmissionId).toEqual(job._id);
        expect(first.firstCompletedAt).toEqual(execution.completedAt);
        expect(first.nextReviewAt).toEqual(revisionDueAt(execution.completedAt));
      } else expect(schedule).toEqual(first);
    }
    expect(await RevisionSchedule.countDocuments()).toBe(1);
  });

  it('uses owner-scoped query plans and a fixed number of round trips for a substantial history', async () => {
    const own = Array.from({ length: 2000 }, (_, index) => attempt(`perf-own-${index}`, catalog[index % 110]));
    const foreign = Array.from({ length: 3000 }, (_, index) => attempt(`perf-foreign-${index}`, catalog[index % 110], {
      userId: actors.bob._id,
    }));
    await Execution.collection.insertMany([...own, ...foreign]);
    const sweep = { sweepStartedAt: now, upperCreatedAt: old, upperId: own.at(-1)._id };
    const candidate = explainMetrics(await Execution.collection.find(reconciliationCandidateFilter(actors.alice._id, sweep), {
      projection: candidateProjection, sort: candidateOrder, limit: policy.reconciliationBatchLimit,
    }).explain('executionStats'));
    const canonical = explainMetrics(await Execution.collection.aggregate(
      firstCompletionPipeline(actors.alice._id, catalog.slice(0, 100).map((problem) => problem._id), now),
      { allowDiskUse: false },
    ).explain('executionStats'));
    const commands = [];
    const client = mongoose.connection.getClient();
    const count = (event) => { if (event.databaseName === dbName) commands.push(event.commandName); };
    client.on('commandStarted', count);
    const started = performance.now();
    let result;
    try {
      result = await reconcileAt();
    } finally {
      client.off('commandStarted', count);
    }
    const elapsedMs = Math.round(performance.now() - started);
    expect(result).toMatchObject({ scanned: 100, created: 100, state: 'in-progress' });
    expect(candidate.indexes.length).toBeGreaterThan(0);
    expect(canonical.indexes.length).toBeGreaterThan(0);
    expect(candidate.docs).toBeLessThanOrEqual(2000);
    expect(canonical.docs).toBeLessThanOrEqual(2000);
    expect(commands.length).toBeLessThanOrEqual(12);
    console.info('[phase6.2 performance]', JSON.stringify({ own: own.length, foreign: foreign.length, candidate, canonical, commands, elapsedMs }));
  }, 20000);
});
