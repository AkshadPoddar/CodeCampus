import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { User } from '../src/models/user.model.js';
import { Institution } from '../src/models/institution.model.js';
import { InstitutionMembership } from '../src/models/institutionMembership.model.js';
import { InstitutionalAudit } from '../src/models/institutionalAudit.model.js';
import { Assessment } from '../src/models/assessment.model.js';
import { AssessmentAttempt } from '../src/models/assessmentAttempt.model.js';
import { AssessmentRoster } from '../src/models/assessmentRoster.model.js';
import { AssessmentProblemSnapshot } from '../src/models/assessmentProblemSnapshot.model.js';
import { AssessmentResult } from '../src/models/assessmentResult.model.js';
import { Problem } from '../src/models/problem.model.js';
import { TestCase } from '../src/models/testCase.model.js';
import { Execution, JudgeUsage } from '../src/models/execution.model.js';
import { ensureAssessmentIndexes } from '../src/services/assessments/authoring.js';
import { ensureInstitutionIndexes, models } from '../src/services/institutions/scope.js';
import { claimExecution, beginCase, enqueue, initializeJudge } from '../src/services/judge/queue.js';
import { judgeExecution } from '../src/workers/judge.worker.js';
import { createMockProvider, executionResult } from '../src/services/judge/providers.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = 'codecampus_phase75_test_' + new mongoose.Types.ObjectId();
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'true',
  JUDGE_REQUEST_TIMEOUT_MS: '500', JUDGE_JOB_TIMEOUT_MS: '60000' });
const logger = { info() {}, error() {}, warn() {} };
let app, disposable, now, startAt, endAt, actors, org, foreignOrg, approvals, problem;
const call = (method, url, actor = 'student') => {
  const req = request(app)[method]('/api/v1' + url);
  return actor ? req.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : req;
};
const staff = (event, role = 'coordinator', institution = org) => '/' + role + '/institutions/' + institution.id + '/assessments/' + event.id;
const student = (attempt) => '/student/assessment-attempts/' + attempt.id;
const board = (event) => '/student/assessments/' + event.id + '/leaderboard';
const action = (event, name, role = 'coordinator', version = event.version) => call('post', staff(event, role) + '/' + name, role).send({ version });
const revoke = (name = 'student') => call('patch', '/admin/institutions/' + org.id + '/memberships/' + approvals[name].id, 'admin')
  .send({ version: 1, status: 'revoked', reason: 'Synthetic revocation' });
async function publish(extra = {}) {
  const draft = (await call('post', '/coordinator/institutions/' + org.id + '/assessments', 'coordinator').send({
    title: 'Synthetic assessment', instructions: 'Submit Java', startAt: startAt.toISOString(), endAt: endAt.toISOString(),
    durationMinutes: 30, eligibility: { policy: 'students', studentIds: [actors.student.id, actors.second.id, actors.third.id] },
    participationLimit: 3, problems: [{ problemId: problem.id, points: 100 }], submissionsPerProblem: 2, sampleRunsPerProblem: 1, ...extra,
  }).expect(201)).body.data.assessment;
  return (await action(draft, 'publish').expect(200)).body.data.assessment;
}
const start = async (event, actor = 'student') => (await call('post', '/student/assessments/' + event.id + '/start', actor).send({}).expect(201)).body.data.attempt;
const finish = (attempt, actor = 'student') => call('post', student(attempt) + '/finish', actor).send({});
const submit = (attempt, actor = 'student', key = 'synthetic-submission') => call('post', student(attempt) + '/submit', actor)
  .set('Idempotency-Key', key).send({ problemId: problem.id, sourceCode: 'class Main {}', language: 'java' });
async function worker(fixture = ({ stdin }) => executionResult('success', { stdout: stdin })) {
  const job = await claimExecution(config.judge, { clock: () => now });
  expect(job).toBeTruthy();
  expect(await judgeExecution(job, config.judge, createMockProvider(fixture), new AbortController().signal, logger, { clock: () => now })).toBe(true);
  return job;
}
async function begin(extra) {
  const event = await publish(extra);
  now = startAt;
  const attempt = await start(event);
  return { event, attempt };
}
const readResults = async (event, role = 'coordinator', query = {}) => (await call('get', staff(event, role) + '/results', role).query(query).expect(200)).body.data;
const finalize = async (event, role = 'coordinator', version = event.version) => (await action(event, 'finalize', role, version).expect(200)).body.data;
const release = async (event, role = 'coordinator', version = event.version + 1) => (await action(event, 'release-results', role, version).expect(200)).body.data;
const ledgers = () => JudgeUsage.find({ _id: /^mock:/ }).sort({ _id: 1 }).lean();

describe.skipIf(!port)('Milestone 7.5 isolated assessment results', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw Error('Choose a disposable loopback primary');
    await mongoose.connect('mongodb://127.0.0.1:' + port + '/?directConnection=true', { dbName, serverSelectionTimeoutMS: 5000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.isWritablePrimary || !hello.setName || !hello.hosts.every((host) => host === '127.0.0.1:' + port)) throw Error('Require disposable writable loopback replica');
    disposable = true;
    await ensureInstitutionIndexes(); await ensureAssessmentIndexes(); await initializeJudge(); await User.createIndexes(); await Problem.createIndexes(); await TestCase.createIndexes();
  });
  beforeEach(async () => {
    for (const model of [...models, Assessment, AssessmentAttempt, AssessmentRoster, AssessmentProblemSnapshot, AssessmentResult, Problem, TestCase, User, Execution, JudgeUsage]) await model.deleteMany({});
    app = createApp({ config, logger });
    now = new Date(); app.locals.assessmentClock = () => now;
    startAt = new Date(); startAt.setUTCHours(10, 0, 0, 0); startAt.setUTCDate(startAt.getUTCDate() + 1); endAt = new Date(+startAt + 3600000);
    actors = {}; approvals = {};
    for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', other: 'coordinator', student: 'student', second: 'student', third: 'student', foreign: 'student' })) {
      actors[name] = await User.create({ fullName: 'Synthetic ' + name, email: name + '@example.test', passwordHash: 'synthetic', role });
    }
    const adminId = actors.admin.id;
    const institution = (name) => Institution.create({ name, normalizedName: name.toLowerCase(), reference: name.toLowerCase().replaceAll(' ', '-'),
      verifiedBy: adminId, verifiedAt: now, verificationNote: 'Synthetic', createdBy: adminId, updatedBy: adminId });
    org = await institution('Institute A'); foreignOrg = await institution('Institute B');
    for (const [parent, name, role] of [[org, 'coordinator', 'coordinator'], [foreignOrg, 'other', 'coordinator'], [org, 'student', 'student'],
      [org, 'second', 'student'], [org, 'third', 'student'], [foreignOrg, 'foreign', 'student']]) {
      approvals[name] = await InstitutionMembership.create({ institutionId: parent.id, userId: actors[name].id, membershipRole: role,
        status: 'approved', generation: 1, approvedAt: now, approvedBy: adminId, ...(role === 'student' && { consentVersion: '1' }) });
    }
    problem = await Problem.create({ problemNumber: 1, title: 'Frozen problem', slug: 'frozen-problem', description: 'Synthetic statement',
      status: 'published', revision: 2, difficulty: 'easy', topics: ['arrays'], starterCode: { java: 'class Main {}' }, createdBy: adminId, updatedBy: adminId });
    await TestCase.insertMany([{ problemId: problem.id, order: 1, visibility: 'sample', input: '1', expectedOutput: '1' },
      { problemId: problem.id, order: 2, visibility: 'hidden', input: 'SECRET-INPUT', expectedOutput: 'SECRET-INPUT' }]);
  });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  it('7.6-F-03 classifies actual provisional assessment evidence consistently in all coordinator summaries', async () => {
    const prefix = '/coordinator/institutions/' + org.id;
    const batch = (await call('post', prefix + '/batches', 'coordinator').send({ name: 'Evidence batch' }).expect(201)).body.data.batch;
    for (const name of ['student', 'second', 'third']) {
      await call('post', prefix + '/batches/' + batch.id + '/students', 'coordinator').send({ studentId: actors[name].id }).expect(201);
    }
    const event = await publish({ submissionsPerProblem: 1, sampleRunsPerProblem: 0 }); now = startAt;
    const a = await start(event, 'student'); await finish(a, 'student').expect(200);
    const b = await start(event, 'second'); await submit(b, 'second').expect(202);
    await worker(() => executionResult('judge_error', { credit: 'uncertain', errorCode: 'provider_response' })); await finish(b, 'second').expect(200);
    const c = await start(event, 'third'); await submit(c, 'third').expect(202); await finish(c, 'third').expect(200);
    now = new Date(+endAt + 1);
    const facts = async () => Object.fromEntries(await Promise.all([Assessment, AssessmentAttempt, AssessmentRoster, AssessmentResult,
      AssessmentProblemSnapshot, Execution, JudgeUsage, InstitutionalAudit].map(async (model) => [model.collection.name, await model.collection.find({}).sort({ _id: 1 }).toArray()])));
    const before = await facts();
    const authoritative = await readResults(event);
    expect(authoritative.items.map(({ evidenceStatus }) => evidenceStatus).sort()).toEqual(['incomplete', 'no-evidence', 'pending']);
    expect(authoritative.pendingSubmissionCount).toBe(1);
    const get = async (path) => (await call('get', prefix + path, 'coordinator').expect(200)).body.data;
    const item = (await get('/analytics/assessments')).items.find(({ assessmentId }) => assessmentId === event.id);
    console.info('F-03 staff/analytics', JSON.stringify({ staff: authoritative.items.map(({ evidenceStatus }) => evidenceStatus), analytics: [item.pendingCount, item.incompleteCount, item.noEvidenceCount] }));
    const expected = { pendingCount: 1, incompleteCount: 1, noEvidenceCount: 1, rankableCount: 0, unassessedCount: 3 };
    expect(item).toMatchObject({ ...expected, eligibleCount: 3, startedCount: 3, completionRate: 100, meanPercentage: null });
    const simulated = (rows) => rows.find(({ gradingMode }) => gradingMode === 'simulated');
    expect(simulated((await get('/dashboard/overview')).scoreByMode)).toMatchObject(expected);
    expect(simulated((await get('/analytics/batches')).items.find(({ batchId }) => batchId === batch.id).scoreByMode)).toMatchObject(expected);
    for (const [owner, field] of [['student', 'noEvidenceCount'], ['second', 'incompleteCount'], ['third', 'pendingCount']]) {
      const personal = simulated((await get('/students/' + actors[owner].id + '/analytics')).institutionalAssessments);
      expect(personal).toMatchObject({ rankableCount: 0, unassessedCount: 1, [field]: 1 });
      expect(personal.latestResults).toEqual([]);
    }
    expect(await facts()).toEqual(before);
    const completed = await finalize(event);
    expect(completed.resultStatus).toBe('finalized');
    const stored = await readResults(event);
    expect(stored.items.map(({ evidenceStatus }) => evidenceStatus).sort()).toEqual(['incomplete', 'incomplete', 'no-evidence']);
    const afterFinalization = await facts();
    const finalItem = (await get('/analytics/assessments')).items.find(({ assessmentId }) => assessmentId === event.id);
    expect(finalItem).toMatchObject({ pendingCount: 0, incompleteCount: 2, noEvidenceCount: 1, rankableCount: 0, unassessedCount: 3 });
    expect(await facts()).toEqual(afterFinalization);
  });
  it('calculates provisional and finalized results and preserves immutable evidence and exact holds', async () => {
    const { event, attempt } = await begin();
    await action(event, 'finalize').expect(409);
    await action(event, 'release-results').expect(409);
    await submit(attempt).expect(202);
    expect((await readResults(event)).items[0]).toMatchObject({ evidenceStatus: 'pending', totalScore: null, rank: null });
    await worker();
    await Problem.updateOne({ _id: problem.id }, { $set: { title: 'Changed' }, $inc: { revision: 1 } });
    await finish(attempt).expect(200);
    expect((await readResults(event)).items[0]).toMatchObject({ evidenceStatus: 'assessable', totalScore: 100, rank: 1, solvedCount: 1 });
    now = endAt;
    const result = await finalize(event);
    expect(result).toMatchObject({ resultStatus: 'finalized', finalizedAt: now.toISOString(), resultCount: 1, version: event.version + 1 });
    const stored = await AssessmentResult.findOne().lean();
    expect(stored).toMatchObject({ studentId: actors.student._id, assessmentId: new mongoose.Types.ObjectId(event.id), attemptId: new mongoose.Types.ObjectId(attempt.id), totalScore: 100, rank: 1 });
    expect(stored.problems[0]).toMatchObject({ title: 'Frozen problem', revision: 2, earnedPoints: 100, admittedCount: 1, eligibleCount: 1 });
    expect(await AssessmentResult.countDocuments()).toBe(1); expect(await AssessmentRoster.countDocuments()).toBe(3);
    expect(await Execution.countDocuments()).toBe(1);
    expect((await ledgers()).map(({ reserved }) => reserved)).toEqual([0, 0, 0, 0]);
    expect((await ledgers()).reduce((sum, row) => sum + row.consumed, 0)).toBe(4);
    expect(await finalize(event, 'admin')).toEqual(result);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-finalized' })).toBe(1);
    await expect(AssessmentResult.create({ ...stored, _id: new mongoose.Types.ObjectId() })).rejects.toMatchObject({ code: 11000 });
  });
  it('settles expired queued/recovered in-flight jobs without redispatch and finalizes incomplete evidence', async () => {
    const { event, attempt } = await begin();
    await submit(attempt).expect(202);
    const job = await claimExecution(config.judge, { clock: () => now });
    expect(await beginCase(job, config.judge, { clock: () => now })).toBe('ready');
    now = endAt;
    await finalize(event);
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'expired' });
    expect(await Execution.findById(job._id)).toMatchObject({ status: 'failed', verdict: 'judge_error' });
    expect(await AssessmentResult.findOne()).toMatchObject({ evidenceStatus: 'incomplete', totalScore: null, rank: null, infrastructureFailureCount: 1 });
    expect((await ledgers()).every((row) => row.reserved === 0)).toBe(true);
    expect((await ledgers()).reduce((sum, row) => sum + row.uncertain, 0)).toBe(2);
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
  });
  it('rejects pending valid leases after event end and succeeds after actual worker settlement', async () => {
    const event = await publish(); now = new Date(+endAt - 1000); const attempt = await start(event);
    await submit(attempt).expect(202);
    now = endAt;
    expect((await action(event, 'finalize').expect(409)).body.code).toBe('results_pending');
    expect(await AssessmentResult.countDocuments()).toBe(0);
    await worker(); await finalize(event);
    expect(await AssessmentResult.findOne()).toMatchObject({ totalScore: 100, attemptStatus: 'expired' });
  });
  it('serializes concurrent finalization and rolls back result insertion on audit failure', async () => {
    const { event, attempt } = await begin(); await submit(attempt).expect(202); await worker(); now = endAt;
    const before = await ledgers();
    const spy = vi.spyOn(InstitutionalAudit, 'create').mockRejectedValueOnce(Error('Synthetic audit insertion failure'));
    try { await action(event, 'finalize').expect(500); } finally { spy.mockRestore(); }
    expect(await AssessmentResult.countDocuments()).toBe(0); expect(await Assessment.findById(event.id)).toMatchObject({ resultState: 'pending' });
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'in-progress' });
    expect(await ledgers()).toEqual(before);
    const [a, b] = await Promise.all([finalize(event), finalize(event, 'admin')]); expect(a).toEqual(b);
    expect(await AssessmentResult.countDocuments()).toBe(1); expect(await InstitutionalAudit.countDocuments({ action: 'assessment-finalized' })).toBe(1);
  });
  it('retries a transient finalization transaction without duplicating results or audits', async () => {
    const { event } = await begin(); now = endAt;
    const err = new mongoose.mongo.MongoServerError({ message: 'Synthetic retry', code: 112 }); err.addErrorLabel('TransientTransactionError');
    const spy = vi.spyOn(AssessmentResult, 'insertMany').mockRejectedValueOnce(err);
    try { await finalize(event); expect(spy).toHaveBeenCalledTimes(2); } finally { spy.mockRestore(); }
    expect(await AssessmentResult.countDocuments()).toBe(1); expect(await InstitutionalAudit.countDocuments({ action: 'assessment-finalized' })).toBe(1);
  });
  it('ranks shared ties before paging and enforces manual result and leaderboard visibility', async () => {
    const event = await publish(); now = startAt;
    const attempts = {};
    for (const name of ['student', 'second', 'third']) {
      attempts[name] = await start(event, name);
      await submit(attempts[name], name).expect(202);
      await worker(name === 'third' ? () => executionResult('success', { stdout: 'wrong' }) : undefined);
      await finish(attempts[name], name).expect(200);
    }
    const provisional = await readResults(event);
    expect(provisional.items.map(({ rank, totalScore }) => [rank, totalScore])).toEqual([[1, 100], [1, 100], [3, 0]]);
    await call('get', board(event)).expect(409);
    expect((await call('get', student(attempts.student) + '/result').expect(200)).body.data).toMatchObject({ available: false, resultStatus: 'pending' });
    now = endAt;
    const provisionalAnalytics = await call('get', '/coordinator/institutions/' + org.id + '/analytics/assessments', 'coordinator')
      .query({ to: new Date(+endAt + 1).toISOString() }).expect(200);
    expect(provisionalAnalytics.body.data.items[0]).toMatchObject({ eligibleCount: 3, startedCount: 3, pendingCount: 0,
      incompleteCount: 0, noEvidenceCount: 0, rankableCount: 0, unassessedCount: 3, meanPercentage: null });
    await finalize(event);
    expect((await call('get', student(attempts.student) + '/result').expect(200)).body.data).toMatchObject({ available: false, resultStatus: 'unreleased' });
    const [first, replay] = await Promise.all([release(event), release(event, 'admin')]); expect(first).toEqual(replay);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-results-released' })).toBe(1);
    const own = (await call('get', student(attempts.student) + '/result').expect(200)).body.data;
    expect(own).toMatchObject({ available: true, result: { rank: 1, totalScore: 100 } });
    expect(JSON.stringify(own)).not.toMatch(/SECRET-INPUT|sourceCode|budgetKey|studentId/);
    const page = (await call('get', board(event)).query({ page: 3, limit: 1 }).expect(200)).body.data;
    expect(page.items[0]).toMatchObject({ rank: 3, totalScore: 0, isSelf: false }); expect(page.selfPosition).toMatchObject({ rank: 1, isSelf: true });
    expect(JSON.stringify(page)).not.toContain('studentId');
    const adminBoard = (await call('get', staff(event, 'admin') + '/leaderboard', 'admin').expect(200)).body.data;
    expect(adminBoard.items.map(({ rank }) => rank)).toEqual([1, 1, 3]);
    const filtered = await readResults(event, 'admin', { attemptStatus: 'submitted', evidenceStatus: 'assessable', page: 3, limit: 1 });
    expect(filtered.items[0].rank).toBe(3); expect(filtered.pagination.totalItems).toBe(3);
  });
  it('supports automatic own release with hidden leaderboard and forbids redundant explicit release', async () => {
    const { event, attempt } = await begin({ type: 'private-contest', resultVisibility: 'after-close', leaderboardVisibility: 'hidden' });
    await submit(attempt).expect(202); await worker(); now = endAt; await finalize(event);
    expect((await call('get', student(attempt) + '/result').expect(200)).body.data.result).toMatchObject({ totalScore: 100, rank: null });
    expect((await call('get', board(event)).expect(403)).body.code).toBe('leaderboard_hidden');
    await action(event, 'release-results', 'coordinator', event.version + 1).expect(409);
  });
  it('keeps released historical own result after revocation and archive while denying leaderboard', async () => {
    const { event, attempt } = await begin({ resultVisibility: 'after-close', leaderboardVisibility: 'after-close' });
    await submit(attempt).expect(202); await worker(); await finish(attempt).expect(200); now = endAt; await finalize(event);
    const before = await AssessmentResult.findOne().lean();
    await revoke().expect(200);
    await call('get', board(event)).expect(403);
    expect((await call('get', student(attempt) + '/result').expect(200)).body.data.result.totalScore).toBe(100);
    await call('post', staff(event) + '/archive', 'coordinator').send({ version: event.version + 1, reason: 'Synthetic archive' }).expect(200);
    expect(await AssessmentResult.findOne().lean()).toEqual(before);
    expect((await call('get', student(attempt) + '/result').expect(200)).body.data.available).toBe(true);
    expect((await readResults(event)).items[0].rank).toBe(1);
    const participants = (await call('get', staff(event) + '/participants', 'coordinator').expect(200)).body.data.items;
    expect(participants.find((row) => row.studentId === actors.student.id)).toMatchObject({ eligibilityStatus: 'eligible', withdrawnAt: null, attemptStatus: 'submitted' });
    const stale = issueAccessToken(config, actors.student.id);
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await request(app).get('/api/v1' + student(attempt) + '/result').auth(stale, { type: 'bearer' }).expect(401);
    await request(app).get('/api/v1' + board(event)).auth(stale, { type: 'bearer' }).expect(401);
  });
  it('finalizes cancelled events with no awarded points, no nonparticipant rows and no rank', async () => {
    const { event, attempt } = await begin(); await submit(attempt).expect(202); await worker();
    await call('post', staff(event) + '/cancel', 'coordinator').send({ version: event.version, reason: 'Synthetic cancellation' }).expect(200);
    await call('post', staff(event) + '/archive', 'coordinator').send({ version: event.version + 1, reason: 'Too soon' }).expect(409);
    await finalize(event, 'admin', event.version + 1);
    expect(await AssessmentResult.findOne()).toMatchObject({ attemptId: new mongoose.Types.ObjectId(attempt.id), evidenceStatus: 'cancelled', knownPoints: 0, totalScore: null, rank: null });
    expect(await AssessmentResult.countDocuments()).toBe(1);
    expect((await call('get', staff(event, 'admin') + '/leaderboard', 'admin').expect(200)).body.data.items).toEqual([]);
    await call('post', staff(event, 'admin') + '/archive', 'admin').send({ version: event.version + 2, reason: 'Archive cancellation' }).expect(200);
    now = new Date(+endAt + 1);
    const analytics = await call('get', '/coordinator/institutions/' + org.id + '/analytics/assessments', 'coordinator').expect(200);
    expect(analytics.body.data.items[0]).toMatchObject({ cancelled: true, eligibleCount: 3, startedCount: 1, cancelledCount: 1,
      pendingCount: 0, incompleteCount: 0, noEvidenceCount: 0, rankableCount: 0, unassessedCount: 3, meanPercentage: null });
  });
  it('rejects unauthorized routes, foreign IDs, stale coordinator and client scores', async () => {
    const { event, attempt } = await begin(); now = endAt;
    for (const role of ['admin', 'coordinator']) {
      for (const route of ['results', 'leaderboard']) {
        await call('get', staff(event, role) + '/' + route, null).expect(401);
        await call('get', staff(event, role) + '/' + route, 'student').expect(403);
      }
      for (const route of ['finalize', 'release-results']) {
        await call('post', staff(event, role) + '/' + route, 'student').send({ version: event.version }).expect(403);
        await call('post', staff(event, role) + '/' + route, role).send({ version: event.version, totalScore: 100 }).expect(400);
      }
    }
    await call('get', staff(event) + '/results', 'other').expect(404);
    await call('get', staff(event, 'admin', foreignOrg) + '/results', 'admin').expect(404);
    await call('post', staff(event) + '/finalize', 'other').send({ version: event.version }).expect(404);
    await call('get', staff(event) + '/results?evidenceStatus%5B%24ne%5D=cancelled', 'coordinator').expect(400);
    await call('post', staff(event) + '/finalize', 'coordinator').send({ version: { $ne: null } }).expect(400);
    for (const route of [student(attempt) + '/result', board(event)]) {
      await call('get', route, null).expect(401);
      await call('get', route, 'admin').expect(403);
    }
    await call('get', student(attempt) + '/result', 'second').expect(404);
    await call('get', board(event), 'foreign').expect(404);
    await InstitutionMembership.updateOne({ _id: approvals.coordinator.id }, { $set: { status: 'revoked' } });
    await action(event, 'finalize').expect(404);
    await finalize(event, 'admin');
  });
  it('rejects corrupt immutable snapshot and corrupt admission context without partial finalization', async () => {
    const { event, attempt } = await begin(); await submit(attempt).expect(202); await worker(); now = endAt;
    const snapshot = await AssessmentProblemSnapshot.findOne().lean();
    await AssessmentProblemSnapshot.collection.updateOne({ _id: snapshot._id }, { $set: { description: 'Tampered' } });
    await action(event, 'finalize').expect(409);
    await AssessmentProblemSnapshot.collection.updateOne({ _id: snapshot._id }, { $set: { description: snapshot.description } });
    await Execution.collection.updateOne({}, { $set: { 'assessmentContext.assessmentVersion': 99 } });
    await action(event, 'finalize').expect(409);
    expect(await AssessmentResult.countDocuments()).toBe(0);
    expect(await Assessment.findById(event.id)).toMatchObject({ resultState: 'pending' });
  });
  it('excludes sample, ordinary practice and other assessment jobs from the owned result', async () => {
    const event = await publish();
    const otherEvent = await publish({ eligibility: { policy: 'students', studentIds: [actors.second.id] }, participationLimit: 1, submissionsPerProblem: 1, sampleRunsPerProblem: 0 });
    now = startAt; const attempt = await start(event); const sample = await TestCase.findOne({ visibility: 'sample' });
    await call('post', student(attempt) + '/run').set('Idempotency-Key', 'synthetic-sample').send({ problemId: problem.id, sourceCode: 'class Main {}', language: 'java', sampleCaseId: sample.id }).expect(202);
    await worker();
    now = new Date();
    await enqueue({ config: config.judge, userId: actors.student.id, slug: problem.slug, type: 'submission', key: 'synthetic-practice',
      body: { sourceCode: 'class Main {}', language: 'java' } });
    await worker();
    now = startAt;
    const otherAttempt = await start(otherEvent, 'second'); await submit(otherAttempt, 'second').expect(202); await worker();
    now = endAt; await finalize(event); await finalize(otherEvent);
    expect(await AssessmentResult.findOne({ assessmentId: event.id })).toMatchObject({ evidenceStatus: 'no-evidence', totalScore: null, admittedCount: 0, attemptedCount: 0 });
    expect(await AssessmentResult.findOne({ assessmentId: otherEvent.id })).toMatchObject({ totalScore: 100, admittedCount: 1 });
    expect(await Execution.countDocuments()).toBe(3);
  });
  it('serializes archive and release against finalization and retains the finalized state', async () => {
    const { event } = await begin(); now = endAt;
    const [finished, premature] = await Promise.all([action(event, 'finalize'), action(event, 'release-results')]);
    expect(finished.status).toBe(200); expect([409, 200]).toContain(premature.status);
    const current = await Assessment.findById(event.id);
    const [replay, archived] = await Promise.all([action(event, 'finalize'), call('post', staff(event) + '/archive', 'coordinator').send({ version: current.version, reason: 'Synthetic archive' })]);
    expect(replay.status).toBe(200); expect(archived.status).toBe(200);
    expect(await AssessmentResult.countDocuments()).toBe(1); expect(await InstitutionalAudit.countDocuments({ action: 'assessment-finalized' })).toBe(1);
  });
  it('serializes finalization against actual worker expiry recovery without duplicate credit release', async () => {
    const { event, attempt } = await begin(); await submit(attempt).expect(202); now = endAt;
    const [result, claimed] = await Promise.all([finalize(event), claimExecution(config.judge, { clock: () => now })]);
    expect(result.resultCount).toBe(1); expect(claimed).toBeNull();
    expect(await AssessmentResult.findOne()).toMatchObject({ evidenceStatus: 'incomplete', rank: null });
    expect((await ledgers()).every((row) => row.reserved === 0 && row.consumed === 0 && row.uncertain === 0)).toBe(true);
    expect(await Execution.findOne()).toMatchObject({ status: 'failed' });
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-finalized' })).toBe(1);
  });
  it('serializes finalization against live lease settlement without omitting admitted work', async () => {
    const event = await publish(); now = new Date(+endAt - 1000); const attempt = await start(event); await submit(attempt).expect(202);
    const job = await claimExecution(config.judge, { clock: () => now }); now = endAt;
    const [reply, settled] = await Promise.all([action(event, 'finalize'), judgeExecution(job, config.judge,
      createMockProvider(({ stdin }) => executionResult('success', { stdout: stdin })), new AbortController().signal, logger, { clock: () => now })]);
    expect(settled).toBe(true); expect([200, 409]).toContain(reply.status);
    if (reply.status === 409) await finalize(event);
    expect(await AssessmentResult.findOne()).toMatchObject({ totalScore: 100, rank: 1, attemptStatus: 'expired' });
    expect(await AssessmentResult.countDocuments()).toBe(1);
    expect((await ledgers()).every((row) => row.reserved === 0 && row.uncertain === 0)).toBe(true);
  });
  it('serializes end-boundary finalization, cancellation and membership revocation while retaining history', async () => {
    const { event, attempt } = await begin(); await submit(attempt).expect(202); await worker(); now = endAt;
    const [finalized, cancelled, revoked] = await Promise.all([action(event, 'finalize', 'admin'),
      call('post', staff(event) + '/cancel', 'coordinator').send({ version: event.version, reason: 'End boundary' }), revoke()]);
    expect(finalized.status).toBe(200); expect(cancelled.status).toBe(409); expect(revoked.status).toBe(200);
    expect(await AssessmentResult.findOne()).toMatchObject({ attemptId: new mongoose.Types.ObjectId(attempt.id), attemptStatus: 'expired', totalScore: 100 });
    expect(await AssessmentRoster.findOne({ studentId: actors.student.id })).toMatchObject({ withdrawnAt: null, withdrawalReason: null });
  });
  it('serializes institution suspension with admin finalization after end', async () => {
    const { event, attempt } = await begin(); await submit(attempt).expect(202); await worker(); now = endAt;
    const [result, suspended] = await Promise.all([finalize(event, 'admin'), call('patch', '/admin/institutions/' + org.id, 'admin')
      .send({ version: 1, status: 'suspended', reason: 'Synthetic suspension' }).expect(200)]);
    expect(result.resultCount).toBe(1); expect(suspended.body.data.institution.status).toBe('suspended');
    expect(await AssessmentResult.findOne()).toMatchObject({ attemptId: new mongoose.Types.ObjectId(attempt.id), totalScore: 100, attemptStatus: 'expired' });
    await call('get', staff(event) + '/results', 'coordinator').expect(404);
    expect((await readResults(event, 'admin')).items[0].totalScore).toBe(100);
  });
  it('rejects open finalization during active withdrawal and finalizes the cancelled attempt after end', async () => {
    const { event, attempt } = await begin();
    const [finalized, revoked] = await Promise.all([action(event, 'finalize'), revoke()]);
    expect(finalized.status).toBe(409); expect(revoked.status).toBe(200);
    await submit(attempt).expect(409); now = endAt; await finalize(event);
    expect(await AssessmentResult.findOne()).toMatchObject({ attemptStatus: 'cancelled', evidenceStatus: 'cancelled', totalScore: null });
    expect(await AssessmentRoster.findOne({ studentId: actors.student.id })).toMatchObject({ withdrawalReason: 'membership-revoked' });
  });
  it('finalizes a closed event with no starts, releases every hold and retains the frozen roster', async () => {
    const event = await publish(); now = endAt;
    expect(await finalize(event)).toMatchObject({ resultCount: 0 });
    expect(await AssessmentResult.countDocuments()).toBe(0); expect(await AssessmentRoster.countDocuments()).toBe(3);
    expect((await ledgers()).every((row) => row.reserved === 0)).toBe(true);
    const data = (await call('get', staff(event) + '/leaderboard', 'coordinator').expect(200)).body.data;
    expect(data.items).toEqual([]); expect(data.excludedCounts.notStarted).toBe(3);
  });
  it('allows own after-close result while an after-release leaderboard is still gated', async () => {
    const { event, attempt } = await begin({ resultVisibility: 'after-close', leaderboardVisibility: 'after-release' });
    await submit(attempt).expect(202); await worker(); await finish(attempt).expect(200); now = endAt; await finalize(event);
    const before = (await call('get', student(attempt) + '/result').expect(200)).body.data;
    expect(before).toMatchObject({ available: true, result: { totalScore: 100, rank: null } });
    await call('get', board(event)).expect(409); await release(event);
    expect((await call('get', student(attempt) + '/result').expect(200)).body.data.result.rank).toBe(1);
    await call('get', board(event)).expect(200);
  });
  it('7.5-F-01 rejects contradictory accepted evidence without finalizing or releasing', async () => {
    const { event, attempt } = await begin();
    await submit(attempt).expect(202); await worker(); await finish(attempt).expect(200);
    const job = await Execution.findOne({ 'assessmentContext.attemptId': attempt.id }).lean();
    expect(job).toMatchObject({ verdict: 'accepted', passedCases: 2, matchedCases: 2, comparedCases: 2 });
    await Execution.collection.updateOne({ _id: job._id }, { $set: { matchedCases: 1 } });
    now = endAt;
    const before = await Assessment.findById(event.id).lean();
    const roster = await AssessmentRoster.find({}).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean();
    const usage = await ledgers();
    const corrupted = await Execution.findById(job._id).select('+reserved +inFlight').lean();
    for (const role of ['coordinator', 'admin']) {
      const reply = await action(event, 'finalize', role).expect(409);
      expect(reply.body).toMatchObject({ success: false, code: 'invalid_transition', message: 'Assessment evidence is inconsistent.' });
      expect(reply.text).not.toMatch(/SECRET-INPUT|matchedCases|passedCases|budgetKey|sourceCode/);
    }
    await action(event, 'release-results', 'admin').expect(409);
    expect(await Assessment.findById(event.id).lean()).toEqual(before);
    expect(await AssessmentResult.countDocuments()).toBe(0);
    expect(await InstitutionalAudit.countDocuments({ action: { $in: ['assessment-finalized', 'assessment-results-released'] } })).toBe(0);
    expect(await AssessmentRoster.find({}).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean()).toEqual(roster);
    expect(await ledgers()).toEqual(usage);
    expect(await Execution.findById(job._id).select('+reserved +inFlight').lean()).toEqual(corrupted);
    await Execution.collection.updateOne({ _id: job._id }, { $set: { matchedCases: 2 } });
    await finalize(event);
    expect(await AssessmentResult.findOne()).toMatchObject({ evidenceStatus: 'assessable', totalScore: 100, solvedCount: 1 });
  });
  it('7.5-F-02 rejects corrupt terminal reservations and flight flags without repair or accounting changes', async () => {
    const { event, attempt } = await begin();
    await submit(attempt).expect(202); await worker(); await finish(attempt).expect(200); now = endAt;
    const job = await Execution.findOne().select('+reserved +inFlight').lean();
    expect(job).toMatchObject({ status: 'completed', reserved: 0, inFlight: false });
    const before = await Assessment.findById(event.id).lean();
    const roster = await AssessmentRoster.find({}).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean();
    const usage = await ledgers();
    for (const update of [{ $set: { reserved: -1 } }, { $set: { reserved: 1 } }, { $set: { reserved: 0.5 } },
      { $set: { reserved: null } }, { $unset: { reserved: 1 } }, { $set: { reserved: '0' } }, { $set: { reserved: 0, inFlight: true } },
      { $unset: { inFlight: 1 } }]) {
      await Execution.collection.updateOne({ _id: job._id }, update);
      const inconsistent = await Execution.collection.findOne({ _id: job._id });
      expect((await action(event, 'finalize').expect(409)).body).toMatchObject({ code: 'invalid_transition', message: 'Assessment evidence is inconsistent.' });
      expect(await Execution.collection.findOne({ _id: job._id })).toEqual(inconsistent);
      expect(await Assessment.findById(event.id).lean()).toEqual(before);
      expect(await AssessmentResult.countDocuments()).toBe(0);
      expect(await InstitutionalAudit.countDocuments({ action: 'assessment-finalized' })).toBe(0);
      expect(await AssessmentRoster.find({}).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean()).toEqual(roster);
      expect(await ledgers()).toEqual(usage);
    }
    await Execution.collection.updateOne({ _id: job._id }, { $set: { reserved: 0, inFlight: false } });
    await finalize(event);
    expect(await AssessmentResult.findOne()).toMatchObject({ totalScore: 100 });
    expect((await ledgers()).every((row) => row.reserved === 0)).toBe(true);
  });
  it('7.5-F-03 preserves own released rank through revocation and archive without granting board access', async () => {
    const { event, attempt } = await begin();
    await submit(attempt).expect(202); await worker(); await finish(attempt).expect(200); now = endAt;
    const finalized = await finalize(event);
    expect((await call('get', student(attempt) + '/result').expect(200)).body.data).toMatchObject({ resultStatus: 'unreleased', available: false });
    await call('get', board(event)).expect(409);
    const released = await release(event, 'coordinator', finalized.version);
    const before = (await call('get', student(attempt) + '/result').expect(200)).body.data.result;
    expect(before).toMatchObject({ totalScore: 100, rank: 1 });
    const record = await AssessmentResult.findOne().lean();
    const roster = await AssessmentRoster.find({}).select('+budgetKey +holdRemaining').sort({ _id: 1 }).lean();
    const usage = await ledgers();
    now = new Date(+endAt + 1);
    await revoke().expect(200); await revoke('second').expect(200);
    await call('get', board(event)).expect(403);
    await call('get', student(attempt) + '/result', 'second').expect(404);
    for (const role of ['coordinator', 'admin']) {
      expect((await readResults(event, role)).items[0]).toMatchObject({ rank: 1, totalScore: 100 });
      const participants = (await call('get', staff(event, role) + '/participants', role).query({ status: 'not-started' }).expect(200)).body.data;
      expect(participants.pagination.totalItems).toBe(2);
    }
    expect((await call('get', student(attempt) + '/result').expect(200)).body.data.result).toMatchObject({ totalScore: 100, rank: 1 });
    await call('post', staff(event) + '/archive', 'coordinator').send({ version: released.version, reason: 'Synthetic archive' }).expect(200);
    expect((await call('get', student(attempt) + '/result').expect(200)).body.data.result).toMatchObject({ totalScore: 100, rank: 1 });
    await call('get', board(event)).expect(403);
    expect(await AssessmentResult.findOne().lean()).toEqual(record);
    expect(await AssessmentRoster.find({}).select('+budgetKey +holdRemaining').sort({ _id: 1 }).lean()).toEqual(roster);
    expect(await ledgers()).toEqual(usage);
    const stale = issueAccessToken(config, actors.student.id);
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await request(app).get('/api/v1' + student(attempt) + '/result').auth(stale, { type: 'bearer' }).expect(401);
  });
  it('7.5-F-04 returns original committed finalize and release versions after archive', async () => {
    const { event, attempt } = await begin();
    await submit(attempt).expect(202); await worker(); await finish(attempt).expect(200); now = endAt;
    const finalized = await finalize(event);
    expect(finalized.version).toBe(event.version + 1);
    now = new Date(+endAt + 1);
    const released = await release(event, 'coordinator', finalized.version);
    expect(released.version).toBe(finalized.version + 1);
    now = new Date(+endAt + 2);
    const archived = (await call('post', staff(event) + '/archive', 'coordinator').send({ version: released.version, reason: 'Synthetic archive' }).expect(200)).body.data.assessment;
    expect([finalized.version, released.version, archived.version]).toEqual([3, 4, 5]);
    const records = await AssessmentResult.find({}).lean();
    const usage = await ledgers();
    const [replayFinalize, replayRelease] = await Promise.all([finalize(event, 'admin', event.version), release(event, 'admin', finalized.version)]);
    expect(replayFinalize).toEqual(finalized); expect(replayRelease).toEqual(released);
    expect(await Assessment.findById(event.id)).toMatchObject({ version: archived.version, status: 'archived' });
    expect(await AssessmentResult.find({}).lean()).toEqual(records);
    expect(await ledgers()).toEqual(usage);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-finalized' })).toBe(1);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-results-released' })).toBe(1);
    await call('post', staff(event) + '/finalize', 'other').send({ version: event.version }).expect(404);
    await call('post', staff(event) + '/release-results', 'other').send({ version: finalized.version }).expect(404);
  });
});
