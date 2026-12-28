import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { User } from '../src/models/user.model.js';
import { Institution } from '../src/models/institution.model.js';
import { InstitutionMembership } from '../src/models/institutionMembership.model.js';
import { Batch } from '../src/models/batch.model.js';
import { BatchMembership } from '../src/models/batchMembership.model.js';
import { Assessment } from '../src/models/assessment.model.js';
import { AssessmentAttempt } from '../src/models/assessmentAttempt.model.js';
import { AssessmentRoster } from '../src/models/assessmentRoster.model.js';
import { AssessmentProblemSnapshot } from '../src/models/assessmentProblemSnapshot.model.js';
import { Problem } from '../src/models/problem.model.js';
import { TestCase } from '../src/models/testCase.model.js';
import { Execution, JudgeUsage } from '../src/models/execution.model.js';
import { ensureAssessmentIndexes } from '../src/services/assessments/authoring.js';
import { models, ensureInstitutionIndexes } from '../src/services/institutions/scope.js';
import { beginCase, claimExecution, enqueue, initializeJudge, stopExecution } from '../src/services/judge/queue.js';
import { createMockProvider, executionResult } from '../src/services/judge/providers.js';
import { judgeExecution } from '../src/workers/judge.worker.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { authEnvironment } from './helpers/authConfig.js';
import { readFirstCompletions } from '../src/services/revisions/completions.js';
import { budgetWindow } from '../src/services/judge/budget.js';
import { admitAssessmentJob } from '../src/services/assessments/execution.js';
import { progressSummary } from '../src/services/judge/read.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = 'codecampus_phase74_test_' + new mongoose.Types.ObjectId();
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'true',
  JUDGE_REQUEST_TIMEOUT_MS: '500', JUDGE_JOB_TIMEOUT_MS: '60000' });
const logger = { info() {}, warn() {}, error() {} };
let app, disposable, actors, org, otherOrg, batch, approval, problem, sample, hidden, now, startAt, endAt;
const path = (attemptId) => '/student/assessment-attempts/' + attemptId;
const discover = '/student/assessments';
const base = () => '/coordinator/institutions/' + org.id + '/assessments';
const call = (method, url, actor = 'student') => {
  const req = request(app)[method]('/api/v1' + url);
  return actor ? req.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : req;
};
const source = () => ({ problemId: problem.id, language: 'java', sourceCode: 'class Main {}' });
async function publish(extra = {}) {
  const draft = (await call('post', base(), 'coordinator').send({ title: 'Synthetic event', instructions: 'Submit Java',
    startAt: startAt.toISOString(), endAt: endAt.toISOString(), durationMinutes: 30,
    problems: [{ problemId: problem.id, points: 100 }], eligibility: { policy: 'batches', batchIds: [batch.id] },
    submissionsPerProblem: 2, sampleRunsPerProblem: 1, ...extra }).expect(201)).body.data.assessment;
  return (await call('post', base() + '/' + draft.id + '/publish', 'coordinator').send({ version: draft.version }).expect(200)).body.data.assessment;
}
const start = (event, actor = 'student') => call('post', discover + '/' + event.id + '/start', actor).send({});
const finish = (attempt) => call('post', path(attempt.id) + '/finish').send({});
const submit = (attempt, key = 'synthetic-submit-1', body = source(), actor = 'student') =>
  call('post', path(attempt.id) + '/submit', actor).set('Idempotency-Key', key).send(body);
const cancel = (event) => call('post', base() + '/' + event.id + '/cancel', 'coordinator').send({ version: event.version, reason: 'Synthetic cancellation' });
const participants = (event, role, query = {}) => call('get', '/' + role + '/institutions/' + org.id + '/assessments/' + event.id + '/participants', role).query(query);
const revoke = (version = 1) => call('patch', '/admin/institutions/' + org.id + '/memberships/' + approval.id, 'admin')
  .send({ version, status: 'revoked', reason: 'Synthetic revocation' });
const rosterRecord = (event) => AssessmentRoster.findOne({ assessmentId: event.id, studentId: actors.student.id })
  .select('+budgetKey +holdInitial +holdRemaining').lean();
async function expectParticipantViews(event, expected, status) {
  for (const role of ['admin', 'coordinator']) {
    const all = (await participants(event, role).expect(200)).body.data;
    expect(all.items).toHaveLength(1);
    expect(all.items[0]).toMatchObject({ studentId: actors.student.id, ...expected });
    expect(all.pagination.totalItems).toBe(1);
    for (const filter of new Set(['not-started', 'withdrawn', status])) {
      const matching = filter === status || (filter === 'withdrawn' && expected.eligibilityStatus === 'withdrawn');
      const filtered = (await participants(event, role, { status: filter, limit: 1 }).expect(200)).body.data;
      expect(filtered.items).toEqual(matching ? all.items : []);
      expect(filtered.pagination).toMatchObject({ totalItems: matching ? 1 : 0, totalPages: matching ? 1 : 0, hasNextPage: false });
    }
    const page = (await participants(event, role, { status, limit: 1, page: 2 }).expect(200)).body.data;
    expect(page.items).toEqual([]);
    expect(page.pagination).toMatchObject({ totalItems: 1, totalPages: 1, hasPreviousPage: true });
  }
}
async function begin(extra) {
  const event = await publish(extra);
  now = startAt;
  const attempt = (await start(event).expect(201)).body.data.attempt;
  return { event, attempt };
}
async function worker(fixture = ({ stdin }) => executionResult('success', { stdout: stdin === 'SECRET-INPUT' ? 'SECRET-OUTPUT' : '1' })) {
  const job = await claimExecution(config.judge, { clock: () => now });
  expect(job).toBeTruthy();
  expect(await judgeExecution(job, config.judge, createMockProvider(fixture), new AbortController().signal, logger, { clock: () => now })).toBe(true);
  return job;
}
async function checkBalances(reserved, consumed, uncertain = 0) {
  const key = budgetWindow('mock', startAt).key;
  for (const ledger of [key, key + ':' + actors.student.id]) {
    expect(await JudgeUsage.findById(ledger)).toMatchObject({ reserved, consumed, uncertain });
  }
}

describe.skipIf(!port)('Milestone 7.4 isolated student participation and execution', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw Error('Choose a disposable loopback primary');
    await mongoose.connect('mongodb://127.0.0.1:' + port + '/?directConnection=true', { dbName, serverSelectionTimeoutMS: 5000 });
    const h = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!h.setName || !h.isWritablePrimary) throw Error('Require a writable replica-set primary');
    disposable = true;
    await Promise.all([ensureInstitutionIndexes(), ensureAssessmentIndexes(), initializeJudge(), User.createIndexes(), Problem.createIndexes(), TestCase.createIndexes()]);
  });
  beforeEach(async () => {
    for (const model of [...models, Assessment, AssessmentAttempt, AssessmentRoster, AssessmentProblemSnapshot, Problem, TestCase, User, Execution, JudgeUsage]) await model.deleteMany({});
    app = createApp({ config, logger });
    now = new Date();
    app.locals.assessmentClock = () => now;
    startAt = new Date(); startAt.setUTCHours(10, 0, 0, 0); startAt.setUTCDate(startAt.getUTCDate() + 1);
    endAt = new Date(+startAt + 3600000);
    actors = {};
    for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', other: 'coordinator', student: 'student', foreign: 'student' })) {
      actors[name] = await User.create({ fullName: 'Synthetic ' + name, role, email: name + '@example.test', passwordHash: 'synthetic' });
    }
    const adminId = actors.admin.id;
    const institution = (name) => Institution.create({ name, normalizedName: name.toLowerCase(), reference: name.toLowerCase().replaceAll(' ', '-'),
      verifiedBy: adminId, verifiedAt: new Date(), verificationNote: 'Synthetic', createdBy: adminId, updatedBy: adminId });
    org = await institution('Institute A'); otherOrg = await institution('Institute B');
    for (const [parent, name, role] of [[org, 'coordinator', 'coordinator'], [org, 'student', 'student'], [otherOrg, 'other', 'coordinator'], [otherOrg, 'foreign', 'student']]) {
      const member = await InstitutionMembership.create({ institutionId: parent.id, userId: actors[name].id, membershipRole: role,
        status: 'approved', generation: 1, approvedAt: new Date(), approvedBy: adminId, ...(role === 'student' && { consentVersion: '1' }) });
      if (name === 'student') approval = member;
    }
    batch = await Batch.create({ institutionId: org.id, name: 'Batch A', normalizedName: 'batch a', createdBy: actors.coordinator.id, updatedBy: actors.coordinator.id });
    await BatchMembership.create({ institutionId: org.id, batchId: batch.id, studentId: actors.student.id, membershipId: approval.id,
      membershipGeneration: 1, assignedBy: actors.coordinator.id, joinedAt: new Date() });
    problem = await Problem.create({ problemNumber: 1, title: 'Synthetic problem', slug: 'synthetic-problem', description: 'Synthetic statement',
      status: 'published', revision: 2, difficulty: 'easy', topics: ['arrays'], starterCode: { java: 'class Main {}' }, createdBy: adminId, updatedBy: adminId });
    [sample, hidden] = await TestCase.insertMany([{ problemId: problem.id, order: 1, visibility: 'sample', input: '1', expectedOutput: '1' },
      { problemId: problem.id, order: 2, visibility: 'hidden', input: 'SECRET-INPUT', expectedOutput: 'SECRET-OUTPUT' }]);
  });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  it('discovers only frozen events, withholds content before start and scopes staff participants', async () => {
    const event = await publish();
    const list = await call('get', discover + '?availability=upcoming').expect(200);
    expect(list.body.data.items).toHaveLength(1);
    expect((await call('get', discover, 'foreign').expect(200)).body.data.items).toHaveLength(0);
    await call('get', discover + '/' + event.id, 'foreign').expect(404);
    await call('get', discover, 'admin').expect(403);
    const detail = await call('get', discover + '/' + event.id).expect(200);
    expect(detail.text).not.toContain(problem.id);
    expect(detail.text).not.toMatch(/SECRET-INPUT|SECRET-OUTPUT|budgetKey/);
    const participants = await call('get', base() + '/' + event.id + '/participants', 'coordinator').expect(200);
    expect(participants.body.data.items[0]).toMatchObject({ studentId: actors.student.id, eligibilityStatus: 'eligible' });
    await call('get', base() + '/' + event.id + '/participants', 'other').expect(404);
    await call('get', '/admin/institutions/' + org.id + '/assessments/' + event.id + '/participants', 'admin').expect(200);
  });
  it.each([1, 0])('preserves historical not-started classification when membership is revoked %i ms after event end', async (offset) => {
    const event = await publish();
    now = new Date(+endAt + offset);
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    const before = await rosterRecord(event);
    const ledgers = await JudgeUsage.find({}).sort({ _id: 1 }).lean();
    const expected = { eligibilityStatus: 'eligible', withdrawnAt: null };
    await expectParticipantViews(event, expected, 'not-started');
    expect(before).toMatchObject({ withdrawnAt: null, withdrawalReason: null, holdInitial: 5, holdRemaining: 0 });
    await checkBalances(0, 0);
    const [revoked, admin, coordinator] = await Promise.all([
      revoke().expect(200), participants(event, 'admin', { status: 'not-started' }).expect(200),
      participants(event, 'coordinator', { status: 'not-started' }).expect(200),
    ]);
    expect(revoked.body.data.membership.status).toBe('revoked');
    for (const reply of [admin, coordinator]) {
      expect(reply.body.data.items).toHaveLength(1);
      expect(reply.body.data.items[0]).toMatchObject(expected);
    }
    await expectParticipantViews(event, expected, 'not-started');
    expect(await rosterRecord(event)).toEqual(before);
    expect(await JudgeUsage.find({}).sort({ _id: 1 }).lean()).toEqual(ledgers);
    expect(await Assessment.findById(event.id)).toMatchObject({ eligibleCount: 1 });
    expect(await AssessmentAttempt.countDocuments()).toBe(0);
    expect(await Execution.countDocuments()).toBe(0);
    await start(event).expect(409);
  });
  it.each(['submitted', 'expired'])('preserves historical %s attempts and executions after membership revocation', async (status) => {
    const { event, attempt } = await begin();
    await submit(attempt).expect(202);
    await worker();
    if (status === 'submitted') await finish(attempt).expect(200);
    now = new Date(+endAt + 1);
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    const before = await rosterRecord(event);
    const attemptBefore = await AssessmentAttempt.findById(attempt.id).lean();
    const jobs = await Execution.find({}).select('+sourceCode').lean();
    const ledgers = await JudgeUsage.find({}).sort({ _id: 1 }).lean();
    const expected = { eligibilityStatus: 'eligible', withdrawnAt: null, attemptId: attempt.id, attemptStatus: status };
    expect(attemptBefore.status).toBe(status);
    await expectParticipantViews(event, expected, status);
    await revoke().expect(200);
    await expectParticipantViews(event, expected, status);
    expect(await rosterRecord(event)).toEqual(before);
    expect(await AssessmentAttempt.findById(attempt.id).lean()).toEqual(attemptBefore);
    expect(await Execution.find({}).select('+sourceCode').lean()).toEqual(jobs);
    expect(await JudgeUsage.find({}).sort({ _id: 1 }).lean()).toEqual(ledgers);
    await checkBalances(0, 2);
    await submit(attempt, 'historical-new-job').expect(409);
  });
  it('retains genuine upcoming withdrawal through repeated revocation, reapproval and event end', async () => {
    const event = await publish();
    const withdrawalTime = now.toISOString();
    await revoke().expect(200);
    const before = await rosterRecord(event);
    expect(before).toMatchObject({ withdrawnAt: now, withdrawalReason: 'membership-revoked', holdInitial: 5, holdRemaining: 0 });
    await expectParticipantViews(event, { eligibilityStatus: 'withdrawn', withdrawnAt: withdrawalTime }, 'withdrawn');
    await revoke().expect(409);
    now = startAt;
    expect((await start(event).expect(409)).body.code).toBe('eligibility_changed');
    await call('patch', '/admin/institutions/' + org.id + '/memberships/' + approval.id, 'admin')
      .send({ version: 2, status: 'approved', reason: 'Synthetic reapproval' }).expect(200);
    expect((await start(event).expect(409)).body.code).toBe('eligibility_changed');
    now = endAt;
    await expectParticipantViews(event, { eligibilityStatus: 'withdrawn', withdrawnAt: withdrawalTime }, 'withdrawn');
    expect(await rosterRecord(event)).toEqual(before);
    expect(await AssessmentAttempt.countDocuments()).toBe(0);
    await checkBalances(0, 0);
  });
  it('retains genuine active withdrawal and cancelled attempt while denying new execution', async () => {
    const { event, attempt } = await begin();
    await submit(attempt).expect(202);
    await revoke().expect(200);
    const before = await rosterRecord(event);
    const expected = { eligibilityStatus: 'withdrawn', withdrawnAt: now.toISOString(), attemptId: attempt.id, attemptStatus: 'cancelled' };
    expect(before).toMatchObject({ withdrawnAt: now, withdrawalReason: 'membership-revoked', holdRemaining: 0 });
    await expectParticipantViews(event, expected, 'cancelled');
    await call('get', path(attempt.id) + '/problems/' + problem.id).expect(409);
    await submit(attempt, 'revoked-new-job').expect(409);
    await checkBalances(2, 0);
    await worker();
    await checkBalances(0, 2);
    now = endAt;
    await expectParticipantViews(event, expected, 'cancelled');
    expect(await rosterRecord(event)).toEqual(before);
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'cancelled', closureReason: 'membership-revoked' });
    expect(await Execution.countDocuments()).toBe(1);
  });
  it('keeps historical participant classification after post-end account deactivation', async () => {
    const event = await publish();
    now = endAt;
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    const before = await rosterRecord(event);
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await expectParticipantViews(event, { eligibilityStatus: 'eligible', withdrawnAt: null }, 'not-started');
    await start(event).expect(401);
    expect(await rosterRecord(event)).toEqual(before);
    await checkBalances(0, 0);
  });
  it('keeps historical participant classification after post-end institution suspension', async () => {
    const event = await publish();
    now = endAt;
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    const before = await rosterRecord(event);
    const institutionPath = '/admin/institutions/' + org.id;
    await call('patch', institutionPath, 'admin').send({ version: 1, status: 'suspended', reason: 'Synthetic review' }).expect(200);
    const data = (await participants(event, 'admin', { status: 'not-started' }).expect(200)).body.data;
    expect(data.items).toHaveLength(1);
    expect(data.items[0]).toMatchObject({ eligibilityStatus: 'eligible', withdrawnAt: null });
    expect(data.pagination.totalItems).toBe(1);
    await participants(event, 'coordinator').expect(404);
    await start(event).expect(409);
    await call('patch', institutionPath, 'admin').send({ version: 2, status: 'active' }).expect(200);
    await expectParticipantViews(event, { eligibilityStatus: 'eligible', withdrawnAt: null }, 'not-started');
    expect(await rosterRecord(event)).toEqual(before);
    expect(await Assessment.findById(event.id)).toMatchObject({ status: 'published', eligibleCount: 1 });
    await checkBalances(0, 0);
  });
  it('keeps filtered historical pagination consistent for genuine and post-end withdrawals', async () => {
    const second = await User.create({ fullName: 'Synthetic second student', role: 'student', email: 'second@example.test', passwordHash: 'synthetic' });
    const secondApproval = await InstitutionMembership.create({ institutionId: org.id, userId: second.id, membershipRole: 'student',
      status: 'approved', generation: 1, approvedAt: now, approvedBy: actors.admin.id, consentVersion: '1' });
    await BatchMembership.create({ institutionId: org.id, batchId: batch.id, studentId: second.id, membershipId: secondApproval.id,
      membershipGeneration: 1, assignedBy: actors.coordinator.id, joinedAt: now });
    const event = await publish({ participationLimit: 2 });
    await call('patch', '/admin/institutions/' + org.id + '/memberships/' + secondApproval.id, 'admin')
      .send({ version: 1, status: 'revoked', reason: 'Genuine withdrawal' }).expect(200);
    const withdrawalTime = now.toISOString();
    now = endAt;
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    const rows = await AssessmentRoster.find({ assessmentId: event.id }).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean();
    const ledgers = await JudgeUsage.find({}).sort({ _id: 1 }).lean();
    await revoke().expect(200);
    for (const role of ['admin', 'coordinator']) {
      const first = (await participants(event, role, { limit: 1 }).expect(200)).body.data;
      const next = (await participants(event, role, { limit: 1, page: 2 }).expect(200)).body.data;
      expect(first.pagination).toMatchObject({ totalItems: 2, totalPages: 2, hasNextPage: true });
      expect(next.pagination).toMatchObject({ totalItems: 2, totalPages: 2, hasPreviousPage: true, hasNextPage: false });
      expect([...first.items, ...next.items]).toEqual([
        expect.objectContaining({ studentId: second.id, eligibilityStatus: 'withdrawn', withdrawnAt: withdrawalTime }),
        expect.objectContaining({ studentId: actors.student.id, eligibilityStatus: 'eligible', withdrawnAt: null }),
      ]);
      for (const [status, studentId] of [['not-started', actors.student.id], ['withdrawn', second.id]]) {
        const result = (await participants(event, role, { status, limit: 1 }).expect(200)).body.data;
        expect(result.items).toHaveLength(1);
        expect(result.items[0].studentId).toBe(studentId);
        expect(result.pagination).toMatchObject({ totalItems: 1, totalPages: 1, hasNextPage: false });
      }
    }
    expect(await AssessmentRoster.find({ assessmentId: event.id }).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean()).toEqual(rows);
    expect(await JudgeUsage.find({}).sort({ _id: 1 }).lean()).toEqual(ledgers);
    expect(ledgers).toHaveLength(3);
    expect(ledgers.every(({ reserved, consumed, uncertain }) => reserved === 0 && consumed === 0 && uncertain === 0)).toBe(true);
    expect(await Assessment.findById(event.id)).toMatchObject({ eligibleCount: 2 });
  });
  it('continues reporting open-event effective withdrawal before and after worker recovery', async () => {
    const event = await publish();
    now = startAt;
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await expectParticipantViews(event, { eligibilityStatus: 'withdrawn', withdrawnAt: null }, 'withdrawn');
    await start(event).expect(401);
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    const recovered = await rosterRecord(event);
    expect(recovered).toMatchObject({ withdrawalReason: 'inactive-account', withdrawnAt: now, holdRemaining: 0 });
    await expectParticipantViews(event, { eligibilityStatus: 'withdrawn', withdrawnAt: now.toISOString() }, 'withdrawn');
    now = endAt;
    await expectParticipantViews(event, { eligibilityStatus: 'withdrawn', withdrawnAt: recovered.withdrawnAt.toISOString() }, 'withdrawn');
    await checkBalances(0, 0);
  });
  it('enforces early/end boundaries and one idempotent start with a clipped deadline', async () => {
    const event = await publish();
    now = new Date(+startAt - 1);
    expect((await start(event).expect(409)).body.code).toBe('assessment_not_started');
    await start(event, 'foreign').expect(404);
    await call('post', discover + '/' + event.id + '/start').send({ deadlineAt: endAt }).expect(400);
    now = new Date(+endAt - 60000);
    const replies = await Promise.all([start(event), start(event)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 201]);
    const attempt = replies[0].body.data.attempt;
    expect(attempt.deadlineAt).toBe(endAt.toISOString());
    expect(await AssessmentAttempt.countDocuments()).toBe(1);
    now = endAt;
    expect((await start(event).expect(200)).body.data.attempt).toMatchObject({ deadlineAt: attempt.deadlineAt, status: 'expired' });
    await call('get', path(attempt.id), 'foreign').expect(404);
    expect((await call('get', path(attempt.id)).expect(200)).body.data.attempt.problems).toBeUndefined();
    await checkBalances(0, 0);
  });
  it('blocks a brand-new start at the exclusive event end', async () => {
    const event = await publish(); now = endAt;
    expect((await start(event).expect(409)).body.code).toBe('assessment_closed');
    expect(await AssessmentAttempt.countDocuments()).toBe(0);
  });
  it('serializes competing starts across events and preserves the first deadline', async () => {
    const one = await publish(); const two = await publish(); now = startAt;
    const replies = await Promise.all([start(one), start(two)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(replies.find(({ status }) => status === 409).body.code).toBe('active_attempt');
    const attempt = replies.find(({ status }) => status === 201).body.data.attempt;
    now = new Date(+startAt + 1000);
    expect((await call('get', path(attempt.id)).expect(200)).body.data.attempt.deadlineAt).toBe(attempt.deadlineAt);
  });
  it('rejects stale institutional approval generation and inactive accounts', async () => {
    const event = await publish(); now = startAt;
    await InstitutionMembership.updateOne({ _id: approval.id }, { $inc: { generation: 1 } });
    expect((await start(event).expect(409)).body.code).toBe('eligibility_changed');
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await start(event).expect(401);
  });
  it('preserves started eligibility after batch removal and cancels immediately on revocation', async () => {
    const { attempt } = await begin();
    await call('patch', '/coordinator/institutions/' + org.id + '/batches/' + batch.id + '/students/' + actors.student.id, 'coordinator')
      .send({ version: 1, status: 'removed' }).expect(200);
    await call('get', path(attempt.id) + '/problems/' + problem.id).expect(200);
    await call('patch', '/admin/institutions/' + org.id + '/memberships/' + approval.id, 'admin')
      .send({ version: 1, status: 'revoked', reason: 'Synthetic' }).expect(200);
    await call('get', path(attempt.id) + '/problems/' + problem.id).expect(409);
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'cancelled', closureReason: 'membership-revoked', finishedAt: now });
    await checkBalances(0, 0);
  });
  it('keeps the snapshot immutable, transfers the hold, settles simulated execution and excludes practice history', async () => {
    const { attempt } = await begin();
    await Problem.updateOne({ _id: problem.id }, { $set: { title: 'Changed', status: 'archived' }, $inc: { revision: 1 } });
    await TestCase.updateOne({ _id: hidden.id }, { $set: { input: 'Different input', expectedOutput: 'Different output' } });
    const detail = await call('get', path(attempt.id) + '/problems/' + problem.id).expect(200);
    expect(detail.body.data.problem.title).toBe('Synthetic problem');
    expect(detail.text).not.toMatch(/SECRET-INPUT|SECRET-OUTPUT|hiddenCases|digest/);
    const admitted = await submit(attempt).expect(202);
    const id = admitted.body.data.job.id;
    expect((await submit(attempt).expect(200)).body.data.job.id).toBe(id);
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 3 });
    await checkBalances(5, 0);
    const seen = [];
    await worker(({ stdin }) => { seen.push(stdin); return executionResult('success', { stdout: stdin === 'SECRET-INPUT' ? 'SECRET-OUTPUT' : '1' }); });
    expect(seen).toEqual(['1', 'SECRET-INPUT']);
    await checkBalances(3, 2);
    const job = await Execution.findById(id);
    expect(job).toMatchObject({ verdict: 'accepted', status: 'completed', countsForProgress: false, revision: 2 });
    const result = await call('get', path(attempt.id) + '/executions/' + id).expect(200);
    expect(result.body.data.job).toMatchObject({ verdict: 'accepted', simulated: true, sourceCode: source().sourceCode });
    expect(result.text).not.toMatch(/SECRET-INPUT|SECRET-OUTPUT|budgetKey|leaseToken/);
    await call('get', path(attempt.id) + '/executions/' + id, 'foreign').expect(404);
    await call('get', '/submissions/' + id).expect(404);
    expect((await call('get', '/submissions').expect(200)).body.data.items).toHaveLength(0);
    expect(await readFirstCompletions(actors.student.id, [problem._id], new Date())).toHaveLength(0);
    await finish(attempt).expect(200); await checkBalances(0, 2);
    expect((await call('get', path(attempt.id) + '/executions/' + id).expect(200)).body.data.job.sourceCode).toBeUndefined();
  });
  it('rejects foreign problem, hidden sample selector, invalid source, role and language', async () => {
    const { attempt } = await begin();
    await submit(attempt, 'different-problem', { ...source(), problemId: new mongoose.Types.ObjectId().toString() }).expect(404);
    await submit(attempt, 'invalid-language', { ...source(), language: 'python' }).expect(400);
    await submit(attempt, 'oversize-source', { ...source(), sourceCode: 'x'.repeat(config.judge.sourceBytes + 1) }).expect(413);
    await submit(attempt, 'foreign-student', source(), 'foreign').expect(404);
    await call('post', path(attempt.id) + '/run').set('Idempotency-Key', 'hidden-sample').send({ ...source(), sampleCaseId: hidden.id }).expect(404);
    expect(await Execution.countDocuments()).toBe(0);
    await checkBalances(5, 0);
  });
  it('enforces single-sample run limit and hides output after terminal attempt', async () => {
    const { attempt } = await begin();
    const run = (key) => call('post', path(attempt.id) + '/run').set('Idempotency-Key', key).send({ ...source(), sampleCaseId: sample.id });
    const result = await run('sample-run-key').expect(202);
    await run('sample-run-key').expect(200);
    await worker();
    expect((await run('sample-run-second').expect(409)).body.code).toBe('sample_run_limit');
    const id = result.body.data.job.id;
    expect((await call('get', path(attempt.id) + '/executions/' + id).expect(200)).body.data.job.cases[0].output).toBe('1');
    await finish(attempt).expect(200);
    expect((await call('get', path(attempt.id) + '/executions/' + id).expect(200)).body.data.job.cases).toBeUndefined();
    await checkBalances(0, 1);
  });
  it('admits concurrent replay once, rejects conflicting keys and enforces submission limit', async () => {
    const { attempt } = await begin({ sampleRunsPerProblem: 0 });
    const replies = await Promise.all([submit(attempt), submit(attempt)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 202]);
    expect(await Execution.countDocuments()).toBe(1);
    expect((await submit(attempt, 'synthetic-submit-1', { ...source(), sourceCode: 'changed' }).expect(409)).body.code).toBe('idempotency_conflict');
    await submit(attempt, 'active-job-key').expect(409);
    await worker();
    await submit(attempt, 'second-job-key').expect(202);
    await worker();
    expect((await submit(attempt, 'third-job-key').expect(409)).body.code).toBe('submission_limit');
    await checkBalances(0, 4);
  });
  it.each(['wrong_answer', 'compilation_error', 'runtime_error', 'time_limit_exceeded'])('settles simulated %s and returns unused reservation', async (verdict) => {
    const { attempt } = await begin();
    const response = await submit(attempt).expect(202);
    await worker(() => verdict === 'wrong_answer' ? executionResult('success', { stdout: 'wrong' }) : executionResult(verdict));
    expect(await Execution.findById(response.body.data.job.id)).toMatchObject({ status: 'completed', verdict, countsForProgress: false });
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 4 });
    await checkBalances(4, 1);
    await finish(attempt).expect(200); await checkBalances(0, 1);
  });
  it('retains uncertain credit on provider failure and releases unused units on finish', async () => {
    const { attempt } = await begin();
    await submit(attempt).expect(202);
    await worker(() => executionResult('judge_error', { credit: 'uncertain', errorCode: 'provider_timeout' }));
    await checkBalances(4, 0, 1);
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 4 });
    await finish(attempt).expect(200); await checkBalances(0, 0, 1);
  });
  it('allows pending admitted job settlement after deadline, denies late admission and permits exact replay', async () => {
    const { attempt } = await begin();
    now = new Date(Date.parse(attempt.deadlineAt) - 1);
    const admitted = await submit(attempt).expect(202);
    now = new Date(attempt.deadlineAt);
    expect((await submit(attempt, 'deadline-late').expect(409)).body.code).toBe('attempt_expired');
    expect((await submit(attempt).expect(200)).body.data.job.id).toBe(admitted.body.data.job.id);
    const terminal = await finish(attempt).expect(200);
    expect(terminal.body.data).toMatchObject({ pendingSubmissionCount: 1, attempt: { status: 'expired' } });
    await checkBalances(2, 0);
    await worker(); await checkBalances(0, 2);
  });
  it('serializes cancellation vs admission and settles only admitted jobs', async () => {
    const { event, attempt } = await begin();
    const [admitted, cancelled] = await Promise.all([submit(attempt), cancel(event)]);
    expect(cancelled.status).toBe(200);
    expect([202, 409]).toContain(admitted.status);
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'cancelled' });
    if (admitted.status === 202) { await checkBalances(2, 0); await worker(); await checkBalances(0, 2); }
    else await checkBalances(0, 0);
  });
  it('rolls back admission and its rate bucket if job insertion fails', async () => {
    const { attempt } = await begin();
    const spy = vi.spyOn(Execution, 'create').mockRejectedValueOnce(Error('Synthetic failure'));
    try { await submit(attempt).expect(500); } finally { spy.mockRestore(); }
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 5 });
    expect((await AssessmentAttempt.findById(attempt.id)).admissions[0].submissions).toBe(0);
    expect(await JudgeUsage.countDocuments({ _id: { $regex: '^rate:' } })).toBe(0);
    await checkBalances(5, 0);
    await submit(attempt).expect(202);
  });
  it('blocks unsafe grading configuration and insufficient holds', async () => {
    const { attempt } = await begin();
    app.locals.judgeConfig = { ...config.judge, provider: 'jdoodle' };
    expect((await submit(attempt).expect(409)).body.code).toBe('grading_mode_unavailable');
    app.locals.judgeConfig = config.judge;
    await AssessmentRoster.updateOne({}, { $set: { holdRemaining: 1 } });
    expect((await submit(attempt).expect(409)).body.code).toBe('capacity_unavailable');
    expect(await Execution.countDocuments()).toBe(0);
  });
  it('rejects an old frozen batch generation before starting', async () => {
    const event = await publish();
    await call('patch', '/coordinator/institutions/' + org.id + '/batches/' + batch.id + '/students/' + actors.student.id, 'coordinator')
      .send({ version: 1, status: 'removed' }).expect(200);
    now = startAt;
    expect((await start(event).expect(409)).body.code).toBe('eligibility_changed');
    await checkBalances(0, 0);
  });
  it('cancels on suspension and prevents new admissions while allowing prior jobs to settle', async () => {
    const { attempt } = await begin();
    await submit(attempt).expect(202);
    await call('patch', '/admin/institutions/' + org.id, 'admin').send({ version: 1, status: 'suspended', reason: 'Synthetic' }).expect(200);
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'cancelled', closureReason: 'event-cancelled' });
    await submit(attempt, 'suspended-new').expect(409);
    await checkBalances(2, 0);
    await worker(); await checkBalances(0, 2);
  });
  it('serializes manual finish against admission and preserves terminal state on replay', async () => {
    const { attempt } = await begin();
    const [admission, finished] = await Promise.all([submit(attempt), finish(attempt)]);
    expect(finished.status).toBe(200);
    expect([202, 409]).toContain(admission.status);
    const replay = await finish(attempt).expect(200);
    expect(replay.body.data.attempt.finishedAt).toBe(finished.body.data.attempt.finishedAt);
    if (admission.status === 202) { await worker(); await checkBalances(0, 2); }
    else await checkBalances(0, 0);
  });
  it.each(['revocation', 'suspension'])('serializes %s against admission under the shared gate', async (kind) => {
    const { attempt } = await begin();
    const change = kind === 'revocation'
      ? call('patch', '/admin/institutions/' + org.id + '/memberships/' + approval.id, 'admin')
        .send({ version: 1, status: 'revoked', reason: 'Synthetic race' })
      : call('patch', '/admin/institutions/' + org.id, 'admin').send({ version: 1, status: 'suspended', reason: 'Synthetic race' });
    const [admission, changed] = await Promise.all([submit(attempt), change]);
    expect(changed.status).toBe(200);
    expect([202, 409]).toContain(admission.status);
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'cancelled', finishedAt: now });
    await submit(attempt, 'after-institution-race').expect(409);
    expect(await Execution.countDocuments()).toBe(admission.status === 202 ? 1 : 0);
    if (admission.status === 202) { await worker(); await checkBalances(0, 2); }
    else await checkBalances(0, 0);
  });
  it('admits at most one concurrent distinct submission against the same roster hold', async () => {
    const { attempt } = await begin();
    const replies = await Promise.all([submit(attempt, 'distinct-key-one'), submit(attempt, 'distinct-key-two')]);
    expect(replies.map(({ status }) => status).sort()).toEqual([202, 409]);
    expect(await Execution.countDocuments()).toBe(1);
    expect((await AssessmentAttempt.findById(attempt.id)).admissions[0].submissions).toBe(1);
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 3 });
    await checkBalances(5, 0);
  });
  it('observes an inactive account through the worker even when the entire hold is allocated', async () => {
    const { attempt } = await begin({ submissionsPerProblem: 1, sampleRunsPerProblem: 0 });
    await submit(attempt).expect(202);
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await worker();
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'cancelled', closureReason: 'inactive-account' });
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 0, withdrawalReason: 'inactive-account' });
    await checkBalances(0, 2);
  });
  it('rejects a request received before deadline which misses the guarded admission boundary', async () => {
    const { attempt } = await begin();
    const received = new Date(Date.parse(attempt.deadlineAt) - 1);
    let calls = 0;
    await expect(admitAssessmentJob({ id: actors.student.id, role: 'student' }, attempt.id, source(), 'submission',
      'late-admission-key', config.judge, 'test', received, () => calls++ === 0 ? received : new Date(attempt.deadlineAt)))
      .rejects.toMatchObject({ publicCode: 'attempt_expired' });
    expect(await Execution.countDocuments()).toBe(0);
    await checkBalances(5, 0);
  });
  it('shares persistent execution rate buckets and preserves held credits on rate rejection', async () => {
    const { attempt } = await begin();
    const minute = Math.floor(+now / 60000);
    await JudgeUsage.create({ _id: 'rate:' + actors.student.id + ':submission:' + minute, requests: config.judge.submissionsPerMinute });
    expect((await submit(attempt).expect(429)).body.code).toBe('execution_rate_limit');
    await checkBalances(5, 0);
    expect(await Execution.countDocuments()).toBe(0);
  });
  it('shares the existing queue with ordinary practice and denies an exhausted queue', async () => {
    const judge = { ...config.judge, pending: 1 };
    app.locals.judgeConfig = judge;
    const { attempt } = await begin();
    await enqueue({ config: judge, userId: actors.foreign.id, slug: problem.slug, type: 'submission', key: 'practice-queue-key',
      body: { sourceCode: 'class Main {}', language: 'java' } });
    expect((await submit(attempt).expect(429)).body.code).toBe('execution_queue_full');
    expect(await Execution.countDocuments()).toBe(1);
    await checkBalances(5, 0);
  });
  it('protects the assessment single-active-job rule even with a larger ordinary practice active limit', async () => {
    const judge = { ...config.judge, userActive: 2 };
    app.locals.judgeConfig = judge;
    const { attempt } = await begin();
    await submit(attempt).expect(202);
    await expect(enqueue({ config: judge, userId: actors.student.id, slug: problem.slug, type: 'submission',
      key: 'ordinary-practice-during-assessment', body: { sourceCode: 'class Main {}', language: 'java' } }))
      .rejects.toMatchObject({ publicCode: 'active_execution' });
    expect(await Execution.countDocuments()).toBe(1);
    await checkBalances(5, 0);
  });
  it('recovers a stale lease without double charging and retains uncertain work', async () => {
    const { attempt } = await begin();
    await submit(attempt).expect(202);
    const job = await claimExecution(config.judge, { clock: () => now });
    expect(await beginCase(job, config.judge, { clock: () => now })).toBe('ready');
    now = new Date(+job.leaseExpiresAt + 1);
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    expect(await Execution.findById(job._id)).toMatchObject({ status: 'failed', verdict: 'judge_error' });
    expect(await stopExecution(job, 'judge_error')).toBe(false);
    await checkBalances(4, 0, 1);
    await finish(attempt).expect(200);
    await checkBalances(0, 0, 1);
  });
  it('returns known unused credits to a still active hold without charging the provider', async () => {
    const { attempt } = await begin();
    await submit(attempt).expect(202);
    await worker(() => executionResult('judge_error', { credit: 'none', errorCode: 'provider_credentials' }));
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 5 });
    await checkBalances(5, 0);
    expect((await AssessmentAttempt.findById(attempt.id)).admissions[0].submissions).toBe(1);
    await finish(attempt).expect(200); await checkBalances(0, 0);
  });
  it('recovers an expired attempt with zero unallocated hold and preserves admitted work', async () => {
    const { attempt } = await begin({ submissionsPerProblem: 1, sampleRunsPerProblem: 0 });
    await submit(attempt).expect(202);
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 0 });
    now = new Date(attempt.deadlineAt);
    // The queued job has expired its lease allowance by now; claim reconciles the attempt and the job.
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    expect(await AssessmentAttempt.findById(attempt.id)).toMatchObject({ status: 'expired', finishedAt: now });
    await checkBalances(0, 0);
  });
  it('fails closed on a corrupted immutable snapshot before admitting a job', async () => {
    const { attempt } = await begin();
    await AssessmentProblemSnapshot.collection.updateOne({}, { $set: { description: 'tampered synthetic snapshot' } });
    expect((await submit(attempt).expect(503)).body).toMatchObject({
      code: 'assessment_content_unavailable', message: 'Assessment problem content is unavailable.',
    });
    await call('get', path(attempt.id) + '/problems/' + problem.id).expect(503);
    await checkBalances(5, 0);
    expect(await Execution.countDocuments()).toBe(0);
  });
  it('excludes even synthetic live-looking assessment records from official practice and analytics', async () => {
    const { attempt } = await begin();
    const accepted = await submit(attempt).expect(202);
    await worker();
    // Deliberately label a synthetic persisted record as live to exercise the context guard independently of provider checks.
    await Execution.collection.updateOne({ _id: new mongoose.Types.ObjectId(accepted.body.data.job.id) },
      { $set: { provider: 'jdoodle', countsForProgress: true, gradingMethod: 'verified_execution', completedAt: new Date() } });
    expect((await progressSummary(actors.student.id)).solvedProblems).toBe(0);
    expect(await readFirstCompletions(actors.student.id, [problem._id], new Date())).toHaveLength(0);
    expect((await call('get', '/submissions').expect(200)).body.data.items).toHaveLength(0);
  });
});
