import mongoose from 'mongoose';
import request from 'supertest';
import { once } from 'node:events';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { revisionPolicy as policy } from '../src/constants/revisionPolicy.js';
import { Execution, JudgeUsage } from '../src/models/execution.model.js';
import { Problem } from '../src/models/problem.model.js';
import { RevisionReview } from '../src/models/revisionReview.model.js';
import { RevisionSchedule } from '../src/models/revisionSchedule.model.js';
import { User } from '../src/models/user.model.js';
import { initializeJudge } from '../src/services/judge/queue.js';
import { ensureProblemIndexes } from '../src/services/problem.service.js';
import { revisionListPipeline, dueCandidatesPipeline, dueCountPipeline, listRevisionSchedules, revisionOverview, revisionOverviewPipeline, revisionWindow } from '../src/services/revisions/queue.js';
import { dueRevisionCount } from '../src/services/planning/plans.js';
import { revisionHistoryPipeline } from '../src/services/revisions/history.js';
import { ensureReviewIndexes, recordRevisionReview } from '../src/services/revisions/reviews.js';
import { ensureRevisionIndexes, initializeRevisionSchedule } from '../src/services/revisions/schedules.js';
import { revisionDueAt } from '../src/services/revisions/scheduling.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { revisionReviewBody } from '../src/validators/revision.validator.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase63_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test' });
const base = '/api/v1/student/revisions';
const now = new Date('2025-06-15T10:00:00Z');
const old = new Date('2024-12-17T10:00:00Z');
const due = revisionDueAt(old);
const reviewDate = new Date('2025-01-02T10:00:00Z');
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const self = { expectedVersion: 0, outcome: 'good', reviewType: 'self-reported' };
const actors = {};
let app;
let catalog;
let disposable = false;
const oid = () => new mongoose.Types.ObjectId();

function attempt(problem, extra = {}) {
  return {
    _id: oid(), userId: actors.alice._id, problemId: problem._id,
    problemSlug: problem.slug, problemTitle: problem.title, problemNumber: problem.problemNumber,
    difficulty: problem.difficulty, revision: 5, language: 'java',
    type: 'submission', operation: 'submission', provider: 'jdoodle',
    status: 'completed', verdict: 'accepted_output_based', gradingMethod: 'output_based',
    countsForProgress: false, totalCases: 5, executedCases: 5, comparedCases: 5, matchedCases: 5, verifiedCases: 0,
    createdAt: old, completedAt: old, idempotencyKey: String(oid()),
    sourceCode: 'PRIVATE-SOURCE', snapshot: [{ input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }],
    ...extra,
  };
}

async function makeSchedule(problem = catalog[0], actor = 'alice', overrides = {}) {
  const origin = attempt(problem, { userId: actors[actor]._id });
  await Execution.collection.insertOne(origin);
  return RevisionSchedule.create({
    studentId: actors[actor]._id, problemId: problem._id, originatingSubmissionId: origin._id,
    firstCompletedAt: old, nextReviewAt: due, ...overrides,
  });
}

function http(method, suffix, actor = 'alice', target = app) {
  const call = request(target)[method](base + suffix);
  return actor ? call.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : call;
}

const postReview = (schedule, key, payload = self, actor = 'alice') =>
  http('post', `/${schedule._id}/review`, actor).set('Idempotency-Key', key).send(payload);
const readSchedule = (schedule) => RevisionSchedule.findById(schedule._id).lean();
const directReview = (schedule, key, body = self, date = now) =>
  recordRevisionReview(actors.alice.id, schedule.id, key, revisionReviewBody.parse(body), { clock: () => date });
const evidenceBody = (submission, extra = {}) => ({
  expectedVersion: 0, outcome: 'good', reviewType: 'official-practice', submissionId: String(submission._id), ...extra,
});

function metrics(explain) {
  const cursor = explain.stages?.find((entry) => entry.$cursor)?.$cursor ?? explain;
  const stats = cursor.executionStats;
  const indexes = new Set();
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value.indexName) indexes.add(value.indexName);
    Object.values(value).forEach(visit);
  }
  visit(cursor.queryPlanner.winningPlan);
  return { indexes: [...indexes], docs: stats.totalDocsExamined, keys: stats.totalKeysExamined, ms: stats.executionTimeMillis };
}

describe.skipIf(!port)('Phase 6.3 isolated transactional review and queue APIs', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a disposable loopback replica set port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, {
      dbName, serverSelectionTimeoutMS: 4000, monitorCommands: true,
    });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('The loopback database must be a replica-set primary');
    disposable = true;
    await Promise.all([User.createIndexes(), ensureProblemIndexes(), initializeJudge(), ensureRevisionIndexes(), ensureReviewIndexes()]);
    for (const [name, role] of Object.entries({ alice: 'student', bob: 'student', admin: 'admin', coordinator: 'coordinator', disabled: 'student' })) {
      actors[name] = await User.create({
        fullName: `Synthetic ${name}`, email: `${name}@example.test`, passwordHash: 'unused-synthetic-hash',
        role, isActive: name !== 'disabled',
      });
    }
    catalog = await Problem.insertMany(Array.from({ length: 35 }, (_, index) => ({
      problemNumber: index + 1, slug: `review-fixture-${index}`, title: `Synthetic Problem ${index}`,
      status: 'published', revision: 5, difficulty: 'easy', topics: [index % 2 ? 'strings' : 'arrays'],
      createdBy: actors.admin._id, updatedBy: actors.admin._id,
    })));
  }, 20000);

  beforeEach(async () => {
    app = createApp({ config, logger });
    vi.clearAllMocks();
    await Promise.all([
      RevisionReview.collection.deleteMany({}), RevisionSchedule.deleteMany({}), Execution.deleteMany({}), JudgeUsage.deleteMany({}),
      User.updateMany({}, { $unset: { revisionReconciliation: 1 } }),
      Problem.collection.updateMany({}, { $set: { status: 'published', supportedLanguages: ['java'], revision: 5 } }),
    ]);
  });
  afterEach(() => vi.restoreAllMocks());
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('commits one history event and transition, preserves immutable fields and replays the event after archive', async () => {
    const schedule = await makeSchedule();
    const first = await postReview(schedule, 'first', { ...self, notes: '  recalled  ' }).expect(201);
    expect(first.body.data.schedule).toMatchObject({ version: 1, stage: 1, intervalDays: 3, reviewCount: 1, lapseCount: 0, reviewable: false });
    expect(first.body.data.review).toMatchObject({
      previousStage: 0, resultingStage: 1, submissionId: null, submissionSuccessful: null, notes: 'recalled',
    });
    const event = await RevisionReview.collection.findOne({ studentId: actors.alice._id });
    expect(event.previousDueAt).toEqual(due);
    expect(event.nextReviewAt).toEqual(revisionDueAt(event.reviewedAt, 1));
    expect(event.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(first.text).not.toMatch(/fingerprint|idempotencyKey|PRIVATE|originatingSubmissionId/);
    expect(await RevisionReview.collection.indexes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: { studentId: 1, idempotencyKey: 1 }, unique: true }),
      expect.objectContaining({ key: { revisionScheduleId: 1, previousVersion: 1 }, unique: true }),
      expect.objectContaining({ key: { submissionId: 1 }, unique: true, partialFilterExpression: { submissionId: { $type: 'objectId' } } }),
      expect.objectContaining({ key: { studentId: 1, reviewedAt: -1, _id: -1 } }),
    ]));
    await expect(RevisionReview.updateOne({ _id: event._id }, { $set: { notes: 'changed' } })).rejects.toThrow('immutable');
    await expect(RevisionReview.deleteOne({ _id: event._id })).rejects.toThrow('immutable');
    await expect(RevisionReview.collection.insertOne({ ...event, _id: oid() })).rejects.toMatchObject({ code: 11000 });
    await Problem.updateOne({ _id: schedule.problemId }, { status: 'archived' });
    const saved = await readSchedule(schedule);
    const replay = await postReview(schedule, 'first', { ...self, notes: 'recalled' }).expect(200);
    expect(replay.body.data.review).toEqual(first.body.data.review);
    expect(replay.body.data.schedule).toMatchObject({ availability: 'unavailable', problem: null, version: 1 });
    expect(await readSchedule(schedule)).toEqual(saved);
    expect(await RevisionReview.countDocuments()).toBe(1);
    await postReview(schedule, 'first', { ...self, outcome: 'easy', notes: 'recalled' }).expect(409);
    const history = await http('get', '/history').expect(200);
    expect(history.body.data.items).toEqual([first.body.data.review]);
  });

  it.each([
    ['again', 0, 1, 2], ['hard', 1, 3, 1], ['good', 3, 14, 1], ['easy', 4, 30, 1],
  ])('updates %s counters and due date on the injected server review date', async (outcome, stage, intervalDays, lapses) => {
    const schedule = await makeSchedule(catalog[0], 'alice', {
      stage: 2, intervalDays: 7, nextReviewAt: revisionDueAt(old, 2),
      reviewCount: 2, lapseCount: 1, version: 2, lastReviewedAt: old, lastOutcome: 'good',
    });
    const result = await directReview(schedule, 'rating', { ...self, outcome, expectedVersion: 2 });
    expect(result.schedule).toMatchObject({ stage, intervalDays, reviewCount: 3, lapseCount: lapses, version: 3, nextReviewAt: revisionDueAt(now, stage) });
    expect(result.review).toMatchObject({ previousStage: 2, resultingStage: stage, previousDueAt: schedule.nextReviewAt, reviewedAt: now });
    expect(await RevisionReview.countDocuments()).toBe(1);
  });

  it('concurrent identical and distinct keys consume each schedule version only once', async () => {
    const a = await makeSchedule(catalog[0]);
    const b = await makeSchedule(catalog[1]);
    const commands = {};
    const client = mongoose.connection.getClient();
    const monitor = (event) => {
      if (event.databaseName === dbName || ['commitTransaction', 'abortTransaction'].includes(event.commandName)) {
        commands[event.commandName] = (commands[event.commandName] ?? 0) + 1;
      }
    };
    client.on('commandStarted', monitor);
    const started = performance.now();
    let identical, divergent;
    try {
      identical = await Promise.all([postReview(a, 'same'), postReview(a, 'same'), postReview(a, 'same')]);
      divergent = await Promise.all([postReview(b, 'a'), postReview(b, 'b')]);
    } finally { client.off('commandStarted', monitor); }
    expect(identical.map(({ status }) => status).sort()).toEqual([200, 200, 201]);
    expect(new Set(identical.map(({ body }) => body.data.review.id)).size).toBe(1);
    expect(divergent.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await RevisionReview.countDocuments()).toBe(2);
    expect((await readSchedule(a)).version).toBe(1);
    expect((await readSchedule(b)).version).toBe(1);
    console.info('[phase6.3 concurrent reviews]', JSON.stringify({ requests: 5, elapsedMs: Math.round(performance.now() - started), committed: 2, commands }));
  });

  it('one owner key cannot commit for two different schedules concurrently', async () => {
    const a = await makeSchedule(catalog[0]);
    const b = await makeSchedule(catalog[1]);
    const responses = await Promise.all([postReview(a, 'one-key'), postReview(b, 'one-key')]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await RevisionReview.countDocuments()).toBe(1);
    expect([(await readSchedule(a)).version, (await readSchedule(b)).version].sort()).toEqual([0, 1]);
  });

  it.each(['before-insert', 'after-insert', 'before-update', 'after-update'])('rolls back on injected failure %s', async (point) => {
    const schedule = await makeSchedule();
    const saved = await readSchedule(schedule);
    const collection = point.includes('insert') ? RevisionReview.collection : RevisionSchedule.collection;
    const method = point.includes('insert') ? 'insertOne' : 'updateOne';
    const actual = collection[method].bind(collection);
    vi.spyOn(collection, method).mockImplementationOnce(async (...args) => {
      if (point.startsWith('after')) await actual(...args);
      throw new Error('PRIVATE simulated transaction failure');
    });
    const response = await postReview(schedule, 'fault').expect(500);
    expect(response.text).not.toContain('PRIVATE');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('PRIVATE');
    expect(await RevisionReview.countDocuments()).toBe(0);
    expect(await readSchedule(schedule)).toEqual(saved);
    await postReview(schedule, 'fault').expect(201);
    expect(await RevisionReview.countDocuments()).toBe(1);
  });

  it('handles a commit failure with neither write persisted and a committed lost response with both writes persisted', async () => {
    const a = await makeSchedule(catalog[0]);
    const b = await makeSchedule(catalog[1]);
    const actual = mongoose.mongo.ClientSession.prototype.commitTransaction;
    const commit = vi.spyOn(mongoose.mongo.ClientSession.prototype, 'commitTransaction');
    commit.mockImplementationOnce(async function () {
      await this.abortTransaction();
      throw new mongoose.mongo.MongoServerError({ message: 'PRIVATE commit failed', code: 2 });
    });
    await postReview(a, 'commit-failure').expect(500);
    expect(await RevisionReview.countDocuments()).toBe(0);
    expect((await readSchedule(a)).version).toBe(0);
    await postReview(a, 'commit-failure').expect(201);
    commit.mockImplementationOnce(async function () {
      await actual.call(this);
      throw new mongoose.mongo.MongoServerError({ message: 'PRIVATE lost response', code: 2 });
    });
    await postReview(b, 'lost-commit-response').expect(500);
    const saved = await RevisionReview.collection.findOne({ revisionScheduleId: b._id });
    expect(saved).toBeTruthy();
    expect((await readSchedule(b)).version).toBe(1);
    const replay = await postReview(b, 'lost-commit-response').expect(200);
    expect(replay.body.data.review.id).toBe(String(saved._id));
    expect(await RevisionReview.countDocuments()).toBe(2);
  });

  it('retries an unknown commit result using the driver transaction helper without repeating the event', async () => {
    const schedule = await makeSchedule();
    const actual = mongoose.mongo.ClientSession.prototype.commitTransaction;
    const commit = vi.spyOn(mongoose.mongo.ClientSession.prototype, 'commitTransaction').mockImplementationOnce(async function () {
      await actual.call(this);
      const error = new mongoose.mongo.MongoServerError({ message: 'Synthetic ambiguous commit' });
      error.addErrorLabel('UnknownTransactionCommitResult');
      throw error;
    });
    await postReview(schedule, 'unknown-commit').expect(201);
    expect(commit.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(await RevisionReview.countDocuments()).toBe(1);
    expect((await readSchedule(schedule)).version).toBe(1);
  });

  it('allows eligible verified and output-based practice successes, and only Again for eligible failure', async () => {
    const a = await makeSchedule(catalog[0]);
    const b = await makeSchedule(catalog[1]);
    const c = await makeSchedule(catalog[2]);
    const successes = [
      attempt(catalog[0], { createdAt: reviewDate, completedAt: reviewDate }),
      attempt(catalog[1], { createdAt: reviewDate, completedAt: reviewDate, verdict: 'accepted', gradingMethod: 'verified_execution',
        countsForProgress: true, verifiedCases: 5 }),
    ];
    const failure = attempt(catalog[2], { createdAt: reviewDate, completedAt: reviewDate, verdict: 'wrong_answer_output_based', matchedCases: 2 });
    await Execution.collection.insertMany([...successes, failure]);
    for (const [index, schedule] of [a, b].entries()) {
      const response = await postReview(schedule, `successful-${index}`, evidenceBody(successes[index], { outcome: 'easy' })).expect(201);
      expect(response.body.data.review).toMatchObject({ reviewType: 'official-practice', submissionSuccessful: true, resultingStage: 2 });
    }
    await postReview(c, 'wrong-good', evidenceBody(failure)).expect(400);
    const result = await postReview(c, 'wrong-again', evidenceBody(failure, { outcome: 'again' })).expect(201);
    expect(result.body.data.review).toMatchObject({ submissionSuccessful: false, outcome: 'again', resultingStage: 0 });
    expect(result.body.data.schedule).toMatchObject({ lapseCount: 1, reviewCount: 1, version: 1 });
    expect(await Execution.collection.findOne({ _id: successes[0]._id })).toEqual(successes[0]);
    expect(await JudgeUsage.countDocuments()).toBe(0);
  });

  it('rejects wrong ownership, problem, execution kind, outcome, old cycles, and edited problem revisions', async () => {
    const schedule = await makeSchedule();
    const valid = { createdAt: reviewDate, completedAt: reviewDate };
    const invalid = [
      [attempt(catalog[0], { ...valid, userId: actors.bob._id }), 404],
      [attempt(catalog[1], valid), 404],
      [attempt(catalog[0], { ...valid, type: 'custom-run', operation: 'run' }), 400],
      [attempt(catalog[0], { ...valid, provider: 'mock' }), 400],
      [attempt(catalog[0], { ...valid, status: 'failed', verdict: 'judge_error', failureReason: 'provider_timeout' }), 400],
      [attempt(catalog[0], { ...valid, status: 'cancelled', verdict: 'cancelled' }), 400],
      [attempt(catalog[0], { ...valid, comparedCases: 4 }), 400],
      [attempt(catalog[0], { ...valid, quotaCode: 'provider_quota' }), 400],
      [attempt(catalog[0], { ...valid, revision: 4 }), 409],
      [attempt(catalog[0]), 409],
    ];
    await Execution.collection.insertMany(invalid.map(([submission]) => submission));
    for (let index = 0; index < invalid.length; index += 1) {
      const [submission, status] = invalid[index];
      await postReview(schedule, `invalid-${index}`, evidenceBody(submission)).expect(status);
    }
    expect(await RevisionReview.countDocuments()).toBe(0);
    expect((await readSchedule(schedule)).version).toBe(0);
  });

  it('prevents a linked execution from funding another event through the actual partial unique index', async () => {
    const schedule = await makeSchedule();
    const submission = attempt(catalog[0], { createdAt: reviewDate, completedAt: reviewDate });
    await Execution.collection.insertOne(submission);
    await directReview(schedule, 'linked', evidenceBody(submission, { outcome: 'again' }));
    const event = await RevisionReview.collection.findOne({ submissionId: submission._id });
    await expect(RevisionReview.collection.insertOne({
      ...event, _id: oid(), previousVersion: 1, idempotencyKey: 'other-submission-review',
    })).rejects.toMatchObject({ code: 11000 });
    // The normal next-cycle endpoint rejects the old evidence even with the current version.
    await expect(directReview(schedule, 'reuse', evidenceBody(submission, { expectedVersion: 1 }), new Date('2025-06-17T10:00:00Z')))
      .rejects.toMatchObject({ statusCode: 409 });
    expect(await RevisionReview.countDocuments()).toBe(1);
  });

  it('rejects future and unavailable schedules and preserves the schedule and existing owner history', async () => {
    const future = await makeSchedule(catalog[0], 'alice', { nextReviewAt: new Date('2090-01-01T00:00:00Z') });
    const unavailable = await makeSchedule(catalog[1]);
    await Problem.updateOne({ _id: catalog[1]._id }, { status: 'draft' });
    await postReview(future, 'future').expect(409);
    await postReview(unavailable, 'draft').expect(409);
    expect(await RevisionReview.countDocuments()).toBe(0);
    expect((await readSchedule(future)).version).toBe(0);
    expect((await readSchedule(unavailable)).version).toBe(0);
  });

  it('classifies available due ranges and unavailable problems, returns stable pages and safe projections', async () => {
    const window = revisionWindow(now);
    const overviewPipeline = revisionOverviewPipeline(actors.alice._id, window);
    expect(overviewPipeline.filter((stage) => '$lookup' in stage)).toHaveLength(1);
    expect(overviewPipeline.at(-1).$facet.candidates.at(-1)).toEqual({ $limit: 100 });
    expect(overviewPipeline.at(-1).$facet.upcoming.at(-1)).toEqual({ $limit: 10 });
    expect(dueCountPipeline(actors.alice._id, window).some((stage) => '$sort' in stage)).toBe(false);
    const overdue = await makeSchedule(catalog[0]);
    const tie = await makeSchedule(catalog[1]);
    const today = await makeSchedule(catalog[2], 'alice', { nextReviewAt: window.start });
    const laterToday = await makeSchedule(catalog[3], 'alice', { nextReviewAt: new Date(now.getTime() + 1000) });
    const upcoming = await makeSchedule(catalog[4], 'alice', { nextReviewAt: window.end });
    await makeSchedule(catalog[5]);
    await makeSchedule(catalog[6]);
    await makeSchedule(catalog[7]);
    await RevisionSchedule.collection.insertOne({
      ...(await readSchedule(overdue)), _id: oid(), problemId: oid(),
    });
    await makeSchedule(catalog[0], 'bob');
    await Problem.updateOne({ _id: catalog[5]._id }, { status: 'archived' });
    await Problem.updateOne({ _id: catalog[6]._id }, { status: 'draft' });
    await Problem.collection.updateOne({ _id: catalog[7]._id }, { $set: { supportedLanguages: [] } });
    const first = await listRevisionSchedules(actors.alice.id, { category: 'overdue', page: 1, limit: 1 }, now);
    const second = await listRevisionSchedules(actors.alice.id, { category: 'overdue', page: 2, limit: 1 }, now);
    expect([first.items[0].id, second.items[0].id]).toEqual([overdue.id, tie.id].sort());
    expect(first.pagination).toMatchObject({ totalItems: 2, totalPages: 2, hasNextPage: true, hasPreviousPage: false });
    expect((await listRevisionSchedules(actors.alice.id, { category: 'overdue', page: 3, limit: 1 }, now)).items).toEqual([]);
    const todayResult = await listRevisionSchedules(actors.alice.id, { category: 'today', page: 1, limit: 20 }, now);
    expect(todayResult.items.map(({ id, reviewable }) => [id, reviewable])).toEqual([[today.id, true], [laterToday.id, false]]);
    const upcomingResult = await listRevisionSchedules(actors.alice.id, { category: 'upcoming', page: 1, limit: 20 }, now);
    expect(upcomingResult.items[0]).toMatchObject({ id: upcoming.id, reviewable: false });
    const unavailable = await listRevisionSchedules(actors.alice.id, { category: 'unavailable', page: 1, limit: 25 }, now);
    expect(unavailable.pagination.totalItems).toBe(4);
    expect(unavailable.items.every((item) => item.problem === null && !item.reviewable)).toBe(true);
    expect(Object.keys(todayResult.items[0].problem).sort()).toEqual(['difficulty', 'id', 'problemNumber', 'slug', 'title', 'topics']);
    const overview = await revisionOverview(actors.alice.id, { now, logger });
    expect(overview).toMatchObject({ overdueCount: 2, dueTodayCount: 2, upcomingCount: 1, unavailableCount: 4, reviewGoal: null });
    expect(overview.recommendedQueue).toHaveLength(3);
    expect(overview.recommendedQueue.slice(0, 2).map(({ id }) => id)).toEqual([overdue.id, tie.id].sort());
  });

  it('counts distinct daily reviewed problems with official precedence and Again overlap, and paginates history privately', async () => {
    const first = await makeSchedule(catalog[0]);
    const second = await makeSchedule(catalog[1]);
    await directReview(first, 'conceptual', { ...self, outcome: 'again' }, now);
    await directReview(second, 'second', self, now);
    // Synthetic additional historical events exercise grouping even when several reviews share a local day.
    const event = await RevisionReview.collection.findOne({ revisionScheduleId: first._id });
    await RevisionReview.collection.insertOne({
      ...event, _id: oid(), reviewType: 'official-practice', submissionId: oid(), submissionSuccessful: true,
      previousVersion: 1, idempotencyKey: 'synthetic-duplicate-day', reviewedAt: new Date(now.getTime() + 1),
    });
    for (let index = 2; index < 15; index += 1) {
      await makeSchedule(catalog[index], 'alice', { nextReviewAt: new Date('2025-06-20T00:00:00Z') });
    }
    for (let index = 15; index < 19; index += 1) await makeSchedule(catalog[index]);
    await User.updateOne({ _id: actors.alice._id }, { $set: { revisionReconciliation: {
      state: 'caught-up', sweepStartedAt: now, upperCreatedAt: now, version: 5,
      nextSweepAt: new Date(now.getTime() + 60_000),
    } } }, { runValidators: true });
    const overview = await revisionOverview(actors.alice.id, { now: new Date(now.getTime() + 2), logger });
    expect(overview.reviewedToday).toEqual({ total: 2, officialPractice: 1, selfReported: 1, again: 1 });
    expect(overview.upcomingPreview).toHaveLength(10);
    expect(overview.recommendedQueue).toHaveLength(1);
    expect(overview.reconciliation).toEqual({ state: 'caught-up', nextSweepAt: new Date(now.getTime() + 60_000) });
    const history = await http('get', '/history?limit=2').expect(200).expect('Cache-Control', 'no-store');
    expect(history.body.data.pagination).toMatchObject({ totalItems: 3, totalPages: 2, hasNextPage: true });
    expect(history.body.data.items[0].reviewType).toBe('official-practice');
    const filter = await http('get', `/history?problemId=${first.problemId}`).expect(200);
    expect(filter.body.data.items).toHaveLength(2);
    expect(filter.text).not.toMatch(/fingerprint|idempotencyKey|studentId|PRIVATE/);
    await directReview(await RevisionSchedule.findOne({ studentId: actors.alice._id, problemId: catalog[15]._id }), 'third-today', self, now);
    expect((await revisionOverview(actors.alice.id, { now, logger })).recommendedQueue).toEqual([]);
    expect((await http('get', '/history', 'bob').expect(200)).body.data.items).toEqual([]);
    await Problem.updateOne({ _id: first.problemId }, { status: 'archived' });
    expect((await http('get', `/history?problemId=${first.problemId}`).expect(200)).body.data.items).toHaveLength(2);
  });

  it('uses one Phase 5 topic assessment for recommendation ranking and omits it when unavailable', async () => {
    const a = await makeSchedule(catalog[0]);
    const b = await makeSchedule(catalog[1]);
    const analytics = await import('../src/services/analytics/overview.js');
    const spy = vi.spyOn(analytics, 'readAnalyticsBreakdown').mockResolvedValueOnce({
      topics: [{ topic: 'arrays', label: 'Arrays', score: 5 }, { topic: 'strings', label: 'Strings', score: 95 }],
    }).mockRejectedValueOnce(new Error('PRIVATE analytics failure'));
    const result = await revisionOverview(actors.alice.id, { now, logger });
    expect(result.recommendedQueue.map(({ id }) => id)).toEqual([a.id, b.id]);
    expect(result.recommendedQueue[0].reasons.join(' ')).toContain('Arrays');
    const fallback = await revisionOverview(actors.alice.id, { now, logger });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(fallback.recommendedQueue.map(({ id }) => id)).toEqual([a.id, b.id].sort());
    expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('PRIVATE');
  });

  it('enforces current roles, ownership, strict input and independent per-student limits', async () => {
    const schedule = await makeSchedule();
    for (const suffix of ['/overview', '', '/history']) {
      await http('get', suffix, null).expect(401).expect('Cache-Control', 'no-store');
      for (const actor of ['admin', 'coordinator']) await http('get', suffix, actor).expect(403);
      await http('get', suffix, 'disabled').expect(401);
    }
    await postReview(schedule, 'foreign', self, 'bob').expect(404);
    await postReview(schedule, 'admin', self, 'admin').expect(403);
    await postReview(schedule, 'coordinator', self, 'coordinator').expect(403);
    await postReview(schedule, 'disabled', self, 'disabled').expect(401);
    await postReview(schedule, 'anonymous', self, null).expect(401);
    for (const suffix of ['?category=bad', '?page=0', '?limit=26', '?limit=1&limit=2', '?studentId=wrong']) {
      await http('get', suffix).expect(400);
    }
    await http('get', '/history?problemId=bad').expect(400);
    await http('get', '/overview?studentId=wrong').expect(400);
    await http('post', `/${schedule.id}/review`).send(self).expect(400);
    await http('post', `/${schedule.id}/review`).set('Idempotency-Key', ['one', 'two']).send(self).expect(400);
    await postReview(schedule, 'bad key', self).expect(400);
    await postReview(schedule, 'override', { ...self, studentId: actors.bob.id }).expect(400);
    await http('post', '/bad/review').set('Idempotency-Key', 'valid').send(self).expect(400);
    await http('post', `/${schedule.id}/review?owner=wrong`).set('Idempotency-Key', 'valid').send(self).expect(400);
    app = createApp({ config, logger });
    for (let index = 0; index < policy.readsPerMinute; index += 1) await http('get', '').expect(200);
    await http('get', '/history').expect(429);
    for (let index = 0; index < policy.reviewsPerMinute; index += 1) {
      await postReview(schedule, `version-${index}`, { ...self, expectedVersion: 99 }).expect(409);
    }
    await postReview(schedule, 'limited').expect(429);
    await http('get', '/history', 'bob').expect(200);
    await http('post', '/reconcile').send({}).expect(200);
    expect(await RevisionReview.countDocuments()).toBe(0);
  });

  it('keeps the 6.2 initializer insert-only after a student completes an explicit review and verifies live HTTP', async () => {
    const schedule = await makeSchedule();
    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const url = `http://127.0.0.1:${server.address().port}`;
      const authorization = `Bearer ${issueAccessToken(config, actors.alice.id)}`;
      expect((await fetch(`${url}/api/v1/health/ready`)).status).toBe(200);
      const response = await fetch(`${url}${base}/${schedule.id}/review`, {
        method: 'POST', headers: { Authorization: authorization, 'Content-Type': 'application/json', 'Idempotency-Key': 'live-review' },
        body: JSON.stringify(self),
      });
      expect(response.status).toBe(201);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect((await response.json()).data.schedule.version).toBe(1);
      for (const suffix of ['/overview', '', '/history']) {
        expect((await fetch(`${url}${base}${suffix}`, { headers: { Authorization: authorization } })).status).toBe(200);
      }
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
    const saved = await readSchedule(schedule);
    const success = attempt(catalog[0], { createdAt: reviewDate, completedAt: reviewDate });
    await Execution.collection.insertOne(success);
    await initializeRevisionSchedule(success._id);
    expect(await readSchedule(schedule)).toEqual(saved);
    expect(await JudgeUsage.countDocuments()).toBe(0);
  });

  it('measures indexed owner-scoped queue/history operations and bounded ranking on a substantial fixture', async () => {
    const problems = Array.from({ length: 1200 }, (_, index) => ({
      _id: oid(), problemNumber: 2000 + index, slug: `review-performance-${index}`, title: `Performance ${index}`,
      difficulty: 'easy', topics: ['arrays'], status: 'published', supportedLanguages: ['java'], revision: 5,
    }));
    await Problem.collection.insertMany(problems);
    const schedules = ['alice', 'bob'].flatMap((actor) => problems.map((problem) => ({
      _id: oid(), studentId: actors[actor]._id, problemId: problem._id,
      originatingSubmissionId: oid(), firstCompletedAt: old, nextReviewAt: due, scheduleTimezone: 'Asia/Kolkata',
      stage: 0, intervalDays: 1, lastReviewedAt: null, lastOutcome: null, reviewCount: 0, lapseCount: 0, version: 0, methodologyVersion: 1,
    })));
    await RevisionSchedule.collection.insertMany(schedules);
    const reviews = schedules.map((schedule) => ({
      _id: oid(), studentId: schedule.studentId, problemId: schedule.problemId, revisionScheduleId: schedule._id,
      reviewType: 'self-reported', outcome: 'again', previousStage: 0, resultingStage: 0, previousDueAt: due,
      nextReviewAt: revisionDueAt(reviewDate), reviewedAt: reviewDate, scheduleTimezone: 'Asia/Kolkata', notes: '',
      submissionSuccessful: null, previousVersion: 0, methodologyVersion: 1, idempotencyKey: String(oid()), fingerprint: 'a'.repeat(64),
    }));
    await RevisionReview.collection.insertMany(reviews);
    const window = revisionWindow(now);
    const candidates = metrics(await RevisionSchedule.collection.aggregate(dueCandidatesPipeline(actors.alice._id, window)).explain('executionStats'));
    const list = metrics(await RevisionSchedule.collection.aggregate(
      revisionListPipeline(actors.alice._id, 'overdue', window, 1, 20),
    ).explain('executionStats'));
    const history = metrics(await RevisionReview.collection.aggregate(
      revisionHistoryPipeline(actors.alice._id, { page: 1, limit: 20 }),
      { allowDiskUse: false },
    ).explain('executionStats'));
    const filteredHistory = metrics(await RevisionReview.collection.aggregate(
      revisionHistoryPipeline(actors.alice._id, { page: 1, limit: 20, problemId: String(problems[0]._id) }),
      { allowDiskUse: false },
    ).explain('executionStats'));
    const commands = [];
    const client = mongoose.connection.getClient();
    const count = (event) => { if (event.databaseName === dbName) commands.push(event.commandName); };
    client.on('commandStarted', count);
    const started = performance.now();
    let overview;
    try {
      overview = await revisionOverview(actors.alice.id, { now, logger });
    } finally { client.off('commandStarted', count); }
    expect(overview.overdueCount).toBe(1200);
    expect(overview.recommendedQueue).toHaveLength(3);
    expect(await dueRevisionCount(actors.alice.id, { windowEndAt: window.end })).toBe(1200);
    for (const result of [candidates, list, history, filteredHistory]) {
      expect(result.indexes.length).toBeGreaterThan(0);
      expect(result.docs).toBeLessThanOrEqual(1200);
    }
    expect(commands.length).toBeLessThanOrEqual(10);
    console.info('[phase6.3 performance]', JSON.stringify({
      schedules: schedules.length, reviews: reviews.length, candidates, list, history, filteredHistory, commands,
      elapsedMs: Math.round(performance.now() - started),
    }));
  }, 20000);
});
