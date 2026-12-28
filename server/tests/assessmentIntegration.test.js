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
import { InstitutionalAudit } from '../src/models/institutionalAudit.model.js';
import { Problem } from '../src/models/problem.model.js';
import { TestCase } from '../src/models/testCase.model.js';
import { Assessment } from '../src/models/assessment.model.js';
import { AssessmentRoster } from '../src/models/assessmentRoster.model.js';
import { AssessmentProblemSnapshot } from '../src/models/assessmentProblemSnapshot.model.js';
import { Execution, JudgeGate, JudgeUsage } from '../src/models/execution.model.js';
import { ensureAssessmentIndexes } from '../src/services/assessments/authoring.js';
import { ensureInstitutionIndexes, models } from '../src/services/institutions/scope.js';
import { captureProblemSuites, freezeSnapshots } from '../src/services/assessments/snapshots.js';
import { resolveRoster } from '../src/services/assessments/roster.js';
import { claimExecution, queueTransaction } from '../src/services/judge/queue.js';
import { reserveCredits } from '../src/services/judge/budget.js';
import { recoverWindowHolds } from '../src/services/assessments/holds.js';
import { transitionProblem } from '../src/services/problem.service.js';
import { budgetWindow } from '../src/services/judge/budget.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = 'codecampus_phase73_test_' + new mongoose.Types.ObjectId();
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'true',
  JUDGE_REQUEST_TIMEOUT_MS: '500', JUDGE_JOB_TIMEOUT_MS: '60000', JUDGE_MAX_PENDING_JOBS: '10' });
let app, disposable, actors, orgA, orgB, batchA, batchB, problem, approvalA;
const call = (method, path, actor = 'coordinator') => {
  const req = request(app)[method]('/api/v1' + path);
  return actor ? req.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : req;
};
const base = (org = orgA, role = 'coordinator') => '/' + role + '/institutions/' + org.id + '/assessments';
async function create(body = {}) { return (await call('post', base()).send(body).expect(201)).body.data.assessment; }
function futureSchedule(days = 1) {
  const next = new Date();
  next.setUTCHours(10, 0, 0, 0);
  next.setUTCDate(next.getUTCDate() + days);
  return { startAt: next.toISOString(), endAt: new Date(+next + 60 * 60000).toISOString(), durationMinutes: 30 };
}
function configBody(extra = {}) {
  // Schedule in a future simulation window so it is safe at any UTC time.
  return { title: 'Practice event', instructions: 'Submit Java solutions', ...futureSchedule(),
    problems: [{ problemId: problem.id, points: 100 }], eligibility: { policy: 'batches', batchIds: [batchA.id] }, ...extra };
}
const publish = (draft, org = orgA, actor = 'coordinator') => call('post', base(org)+'/'+draft.id+'/publish', actor).send({ version: draft.version });
const cancel = (assessment, reason = 'Synthetic cancellation', role = 'coordinator', actor = 'coordinator') =>
  call('post', base(orgA, role)+'/'+assessment.id+'/cancel', actor).send({ version: assessment.version, reason });

describe.skipIf(!port)('Milestone 7.3 isolated assessment management', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw Error('Select disposable loopback port');
    await mongoose.connect('mongodb://127.0.0.1:' + port + '/?directConnection=true', { dbName, serverSelectionTimeoutMS: 5000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw Error('Require disposable writable primary');
    disposable = true;
    await Promise.all([ensureInstitutionIndexes(), ensureAssessmentIndexes(), User.createIndexes(), Problem.createIndexes(), TestCase.createIndexes()]);
  });
  beforeEach(async () => {
    app = createApp({ config, logger: { error() {} } });
    for (const model of [...models, Assessment, AssessmentRoster, AssessmentProblemSnapshot, TestCase, Problem, User, Execution, JudgeUsage]) {
      await model.deleteMany({});
    }
    actors = {};
    for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', other: 'coordinator', student: 'student', foreign: 'student' })) {
      actors[name] = await User.create({ fullName: 'Synthetic ' + name, email: name+'@example.test', role, passwordHash: 'synthetic' });
    }
    const actorId = actors.admin.id;
    orgA = await Institution.create({ name: 'Institution A', normalizedName: 'institution a', reference: 'institution-a', verifiedBy: actorId, createdBy: actorId, updatedBy: actorId, verifiedAt: new Date(), verificationNote: 'Synthetic' });
    orgB = await Institution.create({ name: 'Institution B', normalizedName: 'institution b', reference: 'institution-b', verifiedBy: actorId, createdBy: actorId, updatedBy: actorId, verifiedAt: new Date(), verificationNote: 'Synthetic' });
    for (const [org, name, membershipRole] of [[orgA,'coordinator','coordinator'],[orgB,'other','coordinator'],[orgA,'student','student'],[orgB,'foreign','student']]) {
      const membership = await InstitutionMembership.create({ institutionId: org.id, userId: actors[name].id, membershipRole, status: 'approved',
        generation: 1, approvedAt: new Date(), approvedBy: actorId, ...(membershipRole === 'student' && { consentVersion: '1' }) });
      if (name === 'student') approvalA = membership;
    }
    batchA = await Batch.create({ institutionId: orgA.id, name: 'AIML', normalizedName: 'aiml', createdBy: actors.coordinator.id, updatedBy: actors.coordinator.id });
    batchB = await Batch.create({ institutionId: orgB.id, name: 'CSE', normalizedName: 'cse', createdBy: actors.other.id, updatedBy: actors.other.id });
    await BatchMembership.create({ institutionId: orgA.id, batchId: batchA.id, studentId: actors.student.id,
      membershipId: approvalA.id, membershipGeneration: 1, assignedBy: actors.coordinator.id, joinedAt: new Date() });
    problem = await Problem.create({ problemNumber: 1, slug: 'synthetic-sum', title: 'Synthetic sum', difficulty: 'easy', topics: ['arrays'],
      status: 'published', revision: 2, description: 'Read integers', starterCode: { java: 'class Main {}' }, createdBy: actorId, updatedBy: actorId });
    await TestCase.insertMany([{ problemId: problem.id, order: 1, visibility: 'sample', input: '1', expectedOutput: '1' },
      { problemId: problem.id, order: 2, visibility: 'hidden', input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }]);
  });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  it('creates an empty draft and uses contest release defaults', async () => {
    const empty = await create();
    expect(empty).toMatchObject({ title: 'Untitled assessment',status: 'draft',version: 1, startAt: null, draftProblems: [] });
    const contest = await create({ type: 'private-contest' });
    expect(contest).toMatchObject({ resultVisibility: 'after-close', leaderboardVisibility: 'after-close' });
  });
  it('updates and clears schedules, rejects stale and invalid merged updates', async () => {
    const draft = await create(configBody());
    const path = base() + '/' + draft.id;
    await call('patch', path).send({ version: 1, durationMinutes: 180 }).expect(400);
    const updated = (await call('patch', path).send({ version: 1, title: 'Updated', startAt: null }).expect(200)).body.data.assessment;
    expect(updated).toMatchObject({ startAt: null, title: 'Updated', version: 2 });
    await call('patch', path).send({ version: 1, description: 'Stale' }).expect(409);
    await call('post', base()).send(configBody({ problems: [{ problemId: new mongoose.Types.ObjectId().toString(),points: 1 }] })).expect(400);
    await call('post', base()).send(configBody({ eligibility: { policy: 'batches', batchIds: [batchB.id] } })).expect(400);
    await call('post', base()).send(configBody({ eligibility: { policy: 'students', studentIds: [actors.foreign.id] } })).expect(400);
  });
  it('scopes management and oversight to approved roles and institutions', async () => {
    const draft = await create(configBody());
    const path = base() + '/' + draft.id;
    await call('get', path, null).expect(401);
    await call('post', base(), 'student').send({}).expect(403);
    await call('get', path, 'other').expect(404);
    await call('get', base(orgB)+'/'+draft.id, 'other').expect(404);
    await call('get', base(orgA, 'admin')+'/'+draft.id, 'admin').expect(200);
    await call('post', base(orgA, 'admin'), 'admin').send({}).expect(404);
    const list = await call('get', base()+'?status=draft&search=Practice&limit=1').expect(200);
    expect(list.body.data.pagination.totalItems).toBe(1);
    expect(list.text).not.toMatch(/PRIVATE-CASE|PRIVATE-ANSWER|verificationNote|passwordHash/);
    await InstitutionMembership.updateOne({ userId: actors.coordinator.id }, { $set: { status: 'revoked' } });
    await call('get', path).expect(404);
    await call('patch', path).send({ version: 1, title: 'Forbidden' }).expect(404);
    await Institution.updateOne({ _id: orgA.id }, { $set: { status: 'suspended' } });
    await call('get', base(orgA, 'admin')+'/'+draft.id, 'admin').expect(200);
  });
  it('captures ordered private case snapshots once per problem revision', async () => {
    const draft = await create(configBody());
    const record = await Assessment.findById(draft.id).lean();
    const first = await Assessment.db.transaction(async (session) => freezeSnapshots(await captureProblemSuites(record, config.judge, session, { lock: true }), session));
    const second = await Assessment.db.transaction(async (session) => freezeSnapshots(await captureProblemSuites(record, config.judge, session, { lock: true }), session));
    expect(String(first[0].snapshotId)).toBe(String(second[0].snapshotId));
    const stored = await AssessmentProblemSnapshot.findById(first[0].snapshotId).select('+hiddenCases +digest').lean();
    expect(stored.hiddenCases[0].input).toBe('PRIVATE-CASE');
    expect(stored.revision).toBe(2);
    expect((await AssessmentProblemSnapshot.findById(stored._id).lean()).hiddenCases).toBeUndefined();
    expect(await AssessmentProblemSnapshot.countDocuments()).toBe(1);
  });
  it('deduplicates batch union and captures qualifying and analytics generations', async () => {
    const extra = await Batch.create({ institutionId: orgA.id, name: 'Extra', normalizedName: 'extra', createdBy: actors.coordinator.id, updatedBy: actors.coordinator.id });
    await BatchMembership.create({ institutionId: orgA.id, batchId: extra.id, studentId: actors.student.id,
      membershipId: approvalA.id, membershipGeneration: 1, assignedBy: actors.coordinator.id, joinedAt: new Date(), generation: 2 });
    const draft = await create(configBody({ eligibility: { policy: 'batches', batchIds: [batchA.id, extra.id] } }));
    const record = await Assessment.findById(draft.id).lean();
    const roster = await Assessment.db.transaction((session) => resolveRoster(record, session, { lock: true }));
    expect(roster).toHaveLength(1);
    expect(roster[0].qualifyingBatches).toHaveLength(2);
    expect(roster[0].qualifyingBatches.map(({ generation }) => generation).sort()).toEqual([1, 2]);
    expect(roster[0].analyticsBatchIds).toHaveLength(2);
    await InstitutionMembership.updateOne({ _id: approvalA.id }, { $inc: { generation: 1 } });
    await expect(Assessment.db.transaction((session) => resolveRoster(record, session))).rejects.toMatchObject({ statusCode: 409 });
  });
  it('previews without writes, atomically publishes, and preserves immutable metadata and cases', async () => {
    const draft = await create(configBody());
    const preview = (await call('get', base()+'/'+draft.id+'/capacity').expect(200)).body.data;
    expect(preview).toMatchObject({ canPublish: true, capacity: { totalRequiredCredits: 2, eligibleCount: 1, blockers: [] } });
    expect(await JudgeUsage.countDocuments()).toBe(0);
    expect(await AssessmentProblemSnapshot.countDocuments()).toBe(0);
    const replied = await publish(draft).expect(200);
    const event = replied.body.data.assessment;
    expect(event).toMatchObject({ status: 'published', version: 2, publishedVersion: 2, maximumScore: 100, eligibleCount: 1 });
    expect(replied.text).not.toMatch(/PRIVATE-CASE|PRIVATE-ANSWER|digest|holdRemaining|windowKey|configurationFingerprint|hiddenCases/);
    const row = await AssessmentRoster.findOne({ assessmentId: draft.id }).select('+holdRemaining +holdInitial +budgetKey').lean();
    expect(row).toMatchObject({ holdRemaining: 2, holdInitial: 2, membershipGeneration: 1, publishedVersion: 2 });
    expect(await JudgeUsage.findById(row.budgetKey)).toMatchObject({ reserved: 2 });
    expect(await JudgeUsage.findById(row.budgetKey + ':' + row.studentId)).toMatchObject({ reserved: 2 });
    await Problem.updateOne({ _id: problem.id }, { $set: { title: 'New library title', status: 'archived' }, $inc: { revision: 1 } });
    const after = (await call('get', base()+'/'+draft.id).expect(200)).body.data.assessment;
    expect(after.problems[0]).toMatchObject({ title: 'Synthetic sum', revision: 2 });
    await call('patch', base()+'/'+draft.id).send({ version: 2, title: 'Changed' }).expect(409);
    await publish(draft).expect(200);
    expect(await AssessmentRoster.countDocuments()).toBe(1);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-published' })).toBe(1);
  });
  it('rejects invalid publication and unsafe mode while keeping drafts untouched', async () => {
    const empty = await create();
    const invalid = await publish(empty).expect(409);
    expect(invalid.body.code).toBe('publication_invalid');
    for (const gradingMode of ['verified', 'output-based-practice']) {
      const draft = await create(configBody({ gradingMode }));
      const preview = await call('get', base()+'/'+draft.id+'/capacity').expect(200);
      expect(preview.body.data.capacity.blockers).toContain('grading_mode_unavailable');
      expect((await publish(draft).expect(409)).body.code).toBe('grading_mode_unavailable');
    }
    await call('post','/admin/institutions/'+orgA.id+'/capacity-confirmations','admin').send({
      confirmedDailyLimit: 20, confirmedConcurrent: 1, confirmedRatePerMinute: 1, expiresAt: new Date(Date.now()+10000).toISOString(), reason: 'Synthetic',
    }).expect(409);
    const draft = await create(configBody());
    await TestCase.deleteOne({ problemId: problem.id, visibility: 'hidden' });
    await publish(draft).expect(409);
    expect(await Assessment.countDocuments({ status: 'published' })).toBe(0);
    expect(await JudgeUsage.countDocuments()).toBe(0);
    expect(await AssessmentProblemSnapshot.countDocuments()).toBe(0);
  });
  it('serializes simultaneous same-event publication and cancellation replays', async () => {
    const draft = await create(configBody());
    const replies = await Promise.all([publish(draft), publish(draft)]);
    expect(replies.map(({ status }) => status)).toEqual([200, 200]);
    expect(await AssessmentRoster.countDocuments()).toBe(1);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-published' })).toBe(1);
    const event = replies[0].body.data.assessment;
    const cancellations = await Promise.all([cancel(event), cancel(event)]);
    expect(cancellations.map(({ status }) => status)).toEqual([200, 200]);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-cancelled' })).toBe(1);
    expect((await JudgeUsage.find({})).every((row) => row.reserved === 0)).toBe(true);
    const roster = await AssessmentRoster.findOne().select('+holdRemaining +holdInitial').lean();
    expect(roster).toMatchObject({ holdInitial: 2, holdRemaining: 0, withdrawalReason: 'event-cancelled' });
    expect(await AssessmentProblemSnapshot.countDocuments()).toBe(1);
    await call('post', base()+'/'+draft.id+'/archive').send({ version: 3, reason: 'Historical' }).expect(409);
  });
  it('does not overbook per-student or shared credits during simultaneous publications', async () => {
    const one = await create(configBody({ submissionsPerProblem: 3 }));
    const two = await create(configBody({ submissionsPerProblem: 3 }));
    const results = await Promise.all([publish(one), publish(two)]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await AssessmentRoster.countDocuments()).toBe(1);
    const row = await AssessmentRoster.findOne().select('+budgetKey +holdRemaining').lean();
    expect(await JudgeUsage.findById(row.budgetKey)).toMatchObject({ reserved: 6 });
    // An ordinary practice reservation for the same budget window sees the held credits.
    const event = await Assessment.findById(row.assessmentId).lean();
    await expect(queueTransaction((session) => reserveCredits(config.judge, actors.student.id, 'submission', 5, event.startAt, session)))
      .rejects.toMatchObject({ statusCode: 429 });
    app = createApp({ config: { ...config, judge: { ...config.judge, dailyCredits: 7 } }, logger: { error() {} } });
    const foreign = (await call('post', base(orgB),'other').send(configBody({ eligibility: { policy: 'students', studentIds: [actors.foreign.id] } })).expect(201)).body.data.assessment;
    await publish(foreign, orgB, 'other').expect(409);
    expect(await JudgeUsage.findById(row.budgetKey)).toMatchObject({ reserved: 6 });
  });
  it('rolls back snapshots, roster, reservations and publication when audit insertion fails', async () => {
    const draft = await create(configBody());
    const spy = vi.spyOn(InstitutionalAudit, 'create').mockRejectedValueOnce(new Error('Injected audit failure'));
    try { await publish(draft).expect(500); } finally { spy.mockRestore(); }
    expect(await Assessment.findById(draft.id)).toMatchObject({ status: 'draft', version: 1 });
    expect(await AssessmentRoster.countDocuments()).toBe(0);
    expect(await AssessmentProblemSnapshot.countDocuments()).toBe(0);
    expect(await JudgeUsage.countDocuments()).toBe(0);
    await publish(draft).expect(200);
  });
  it('allows terminal draft archive with exact replay and rejects cancel of draft', async () => {
    const draft = await create();
    await cancel(draft).expect(409);
    const archive = () => call('post', base()+'/'+draft.id+'/archive').send({ version: 1, reason: 'Archive draft' });
    expect((await archive().expect(200)).body.data.assessment.status).toBe('archived');
    await archive().expect(200);
    await publish(draft).expect(409);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-archived' })).toBe(1);
    expect(await JudgeUsage.countDocuments()).toBe(0);
  });
  it('serializes cancel and publication and supports admin oversight cancellation', async () => {
    const draft = await create(configBody());
    const [p, c] = await Promise.all([publish(draft), cancel(draft)]);
    expect(p.status).toBe(200);
    expect(c.status).toBe(409);
    await cancel(p.body.data.assessment, 'Admin cancellation', 'admin', 'admin').expect(200);
    expect(await Assessment.findById(draft.id)).toMatchObject({ status: 'cancelled' });
    expect((await JudgeUsage.find({})).every((row) => row.reserved === 0)).toBe(true);
  });
  it('withdraws revoked students and preserves frozen generations after reapproval', async () => {
    const draft = await create(configBody());
    await publish(draft).expect(200);
    const path = '/admin/institutions/'+orgA.id+'/memberships/'+approvalA.id;
    await call('patch', path, 'admin').send({ version: 1, status: 'revoked', reason: 'Revoked synthetic' }).expect(200);
    const row = await AssessmentRoster.findOne().select('+holdRemaining +holdInitial').lean();
    expect(row).toMatchObject({ holdRemaining: 0, holdInitial: 2, withdrawalReason: 'membership-revoked', membershipGeneration: 1 });
    await call('patch', path, 'admin').send({ version: 2, status: 'approved', reason: 'Approved again' }).expect(200);
    expect(await AssessmentRoster.findById(row._id).lean()).toMatchObject({ membershipGeneration: 1, withdrawalReason: 'membership-revoked' });
    expect(await Assessment.findById(draft.id)).toMatchObject({ eligibleCount: 1 });
  });
  it('retains batch-union eligibility while one frozen relationship is valid, then withdraws upon archive', async () => {
    const extra = await Batch.create({ institutionId: orgA.id, name: 'Extra', normalizedName: 'extra', createdBy: actors.coordinator.id, updatedBy: actors.coordinator.id });
    await BatchMembership.create({ institutionId: orgA.id, batchId: extra.id, studentId: actors.student.id, membershipId: approvalA.id,
      membershipGeneration: 1, assignedBy: actors.coordinator.id, joinedAt: new Date() });
    const draft = await create(configBody({ eligibility: { policy: 'batches', batchIds: [batchA.id, extra.id] } }));
    await publish(draft).expect(200);
    const batchPath = '/coordinator/institutions/'+orgA.id+'/batches/';
    await call('patch', batchPath+batchA.id+'/students/'+actors.student.id).send({ version: 1, status: 'removed' }).expect(200);
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 2, withdrawnAt: null });
    await call('patch', batchPath+extra.id).send({ version: 1, status: 'archived', reason: 'Archive' }).expect(200);
    const row = await AssessmentRoster.findOne().select('+holdRemaining').lean();
    expect(row).toMatchObject({ holdRemaining: 0, withdrawalReason: 'batch-no-longer-eligible' });
    expect(row.qualifyingBatches).toHaveLength(2);
    expect(row.analyticsBatchIds).toHaveLength(2);
  });
  it('cancels open events and releases holds on institution suspension', async () => {
    const draft = await create(configBody());
    await publish(draft).expect(200);
    await call('patch', '/admin/institutions/'+orgA.id, 'admin').send({ version: 1, status: 'suspended', reason: 'Review' }).expect(200);
    expect(await Assessment.findById(draft.id)).toMatchObject({ status: 'cancelled' });
    expect(await AssessmentRoster.findOne().select('+holdRemaining')).toMatchObject({ holdRemaining: 0, withdrawalReason: 'institution-suspended' });
    await call('get', base()).expect(404);
    await call('patch', '/admin/institutions/'+orgA.id, 'admin').send({ version: 2, status: 'active' }).expect(200);
    expect(await Assessment.findById(draft.id)).toMatchObject({ status: 'cancelled' });
  });
  it('recovers expired holds once while retaining consumed and uncertain usage and roster history', async () => {
    const draft = await create(configBody());
    await publish(draft).expect(200);
    const row = await AssessmentRoster.findOne().select('+budgetKey').lean();
    await JudgeUsage.updateOne({ _id: row.budgetKey }, { $set: { consumed: 1, uncertain: 1 } });
    const now = new Date(draft.endAt);
    await queueTransaction((session) => recoverWindowHolds(row.budgetKey, now, session));
    await queueTransaction((session) => recoverWindowHolds(row.budgetKey, now, session));
    expect(await JudgeUsage.findById(row.budgetKey)).toMatchObject({ reserved: 0, consumed: 1, uncertain: 1 });
    expect(await AssessmentRoster.findById(row._id).select('+holdRemaining')).toMatchObject({ holdRemaining: 0, withdrawnAt: null });
    expect(await Assessment.findById(draft.id)).toMatchObject({ status: 'published', eligibleCount: 1 });
  });
  it('serializes publication against the existing problem lifecycle writer', async () => {
    const draft = await create(configBody());
    const [reply] = await Promise.all([
      publish(draft), transitionProblem(problem.id, 'archive', actors.admin.id),
    ]);
    expect([200, 409]).toContain(reply.status);
    if (reply.status === 200) {
      expect(await AssessmentProblemSnapshot.findOne()).toMatchObject({ revision: 2, title: 'Synthetic sum' });
      expect(await AssessmentRoster.countDocuments()).toBe(1);
    } else {
      expect(await AssessmentProblemSnapshot.countDocuments()).toBe(0);
      expect(await JudgeUsage.countDocuments()).toBe(0);
    }
  });
  it('serializes shared credit reservations across institutions and excludes uncertain usage', async () => {
    app = createApp({ config: { ...config, judge: { ...config.judge, dailyCredits: 3 } }, logger: { error() {} } });
    const a = await create(configBody());
    const b = (await call('post', base(orgB),'other').send(configBody({ eligibility: { policy: 'students', studentIds: [actors.foreign.id] } })).expect(201)).body.data.assessment;
    const replies = await Promise.all([publish(a), publish(b, orgB, 'other')]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    const window = budgetWindow('mock', new Date(a.startAt));
    expect(await JudgeUsage.findById(window.key)).toMatchObject({ reserved: 2 });
    await JudgeUsage.updateOne({ _id: window.key }, { $set: { uncertain: 1 } });
    expect(await JudgeUsage.findById(window.key)).toMatchObject({ reserved: 2, uncertain: 1 });
    const c = await create(configBody());
    expect((await publish(c).expect(409)).body.code).toBe('capacity_unavailable');
    expect(await AssessmentRoster.countDocuments()).toBe(1);
  });
  it('recovers deactivated account eligibility without rewriting historical identity', async () => {
    const draft = await create(configBody(futureSchedule(2)));
    await publish(draft).expect(200);
    const row = await AssessmentRoster.findOne().select('+budgetKey').lean();
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await queueTransaction((session) => recoverWindowHolds(row.budgetKey, new Date(), session));
    expect(await AssessmentRoster.findById(row._id).select('+holdRemaining')).toMatchObject({ holdRemaining: 0, withdrawalReason: 'inactive-account' });
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: true } });
    expect(await AssessmentRoster.findById(row._id)).toMatchObject({ membershipGeneration: 1, withdrawalReason: 'inactive-account' });
  });
  it('recovers an inactive account in a future budget window through the worker claim path', async () => {
    const draft = await create(configBody(futureSchedule(2)));
    await publish(draft).expect(200);
    const row = await AssessmentRoster.findOne().select('+budgetKey +holdInitial +holdRemaining').lean();
    const userKey = row.budgetKey + ':' + row.studentId;
    expect(row.budgetKey).not.toBe(budgetWindow('mock', new Date()).key);
    expect(row.holdInitial).toBe(2);
    expect(await JudgeUsage.findById(row.budgetKey)).toMatchObject({ reserved: 2 });
    expect(await JudgeUsage.findById(userKey)).toMatchObject({ reserved: 2 });
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    expect(await claimExecution(config.judge)).toBeNull();
    const recovered = await AssessmentRoster.findById(row._id).select('+holdInitial +holdRemaining').lean();
    expect(recovered).toMatchObject({ holdRemaining: 0, holdInitial: 2, withdrawalReason: 'inactive-account', membershipGeneration: 1 });
    expect(recovered.withdrawnAt).toBeInstanceOf(Date);
    expect(await JudgeUsage.findById(row.budgetKey)).toMatchObject({ reserved: 0 });
    expect(await JudgeUsage.findById(userKey)).toMatchObject({ reserved: 0 });
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: true } });
    expect(await claimExecution(config.judge)).toBeNull();
    expect(await AssessmentRoster.findById(row._id).select('+holdRemaining').lean()).toMatchObject({
      holdRemaining: 0, withdrawnAt: recovered.withdrawnAt, withdrawalReason: 'inactive-account',
    });
    expect(await JudgeUsage.countDocuments({ reserved: 0 })).toBe(2);
    expect(await Execution.countDocuments()).toBe(0);
  });
  it('keeps a valid future reservation during idle worker claims', async () => {
    const draft = await create(configBody(futureSchedule(2)));
    await publish(draft).expect(200);
    const row = await AssessmentRoster.findOne().select('+budgetKey +holdRemaining').lean();
    const gate = await JudgeGate.findById('queue').lean();
    expect(await claimExecution(config.judge)).toBeNull();
    expect(await claimExecution(config.judge)).toBeNull();
    expect(await AssessmentRoster.findById(row._id).select('+holdRemaining').lean()).toMatchObject({ holdRemaining: 2, withdrawnAt: null });
    expect(await JudgeUsage.countDocuments({ reserved: 2 })).toBe(2);
    expect((await JudgeGate.findById('queue').lean()).sequence).toBe(gate.sequence);
  });
  it.each(['current', 'expired'])('recovers %s window holds through the worker claim path', async (kind) => {
    const draft = await create(configBody(futureSchedule(2)));
    await publish(draft).expect(200);
    const row = await AssessmentRoster.findOne().select('+budgetKey').lean();
    const now = kind === 'current' ? new Date(draft.startAt) : new Date(Date.parse(draft.endAt) + 86400000);
    if (kind === 'current') await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await JudgeUsage.updateMany({}, { $set: { consumed: 1, uncertain: 1 } });
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    const recovered = await AssessmentRoster.findById(row._id).select('+holdRemaining').lean();
    expect(recovered.holdRemaining).toBe(0);
    expect(recovered.withdrawalReason).toBe(kind === 'current' ? 'inactive-account' : null);
    expect(await JudgeUsage.countDocuments({ reserved: 0, consumed: 1, uncertain: 1 })).toBe(2);
    expect(await claimExecution(config.judge, { clock: () => now })).toBeNull();
    expect(await JudgeUsage.countDocuments({ reserved: 0, consumed: 1, uncertain: 1 })).toBe(2);
  });
  it('rotates bounded future-window recovery past valid holds until all inactive windows are processed', async () => {
    for (const days of [2, 4]) {
      const draft = await create(configBody(futureSchedule(days)));
      await publish(draft).expect(200);
    }
    for (const days of [3, 5]) {
      const draft = (await call('post', base(orgB), 'other').send(configBody({
        ...futureSchedule(days), eligibility: { policy: 'students', studentIds: [actors.foreign.id] },
      })).expect(201)).body.data.assessment;
      await publish(draft, orgB, 'other').expect(200);
    }
    const heldRows = await AssessmentRoster.find().select('+budgetKey +holdRemaining').lean();
    expect(new Set(heldRows.map(({ budgetKey }) => budgetKey)).size).toBe(4);
    await User.updateOne({ _id: actors.foreign.id }, { $set: { isActive: false } });
    let remaining = 2;
    for (let tick = 0; tick < 4; tick++) {
      expect(await claimExecution(config.judge)).toBeNull();
      const next = await AssessmentRoster.countDocuments({ studentId: actors.foreign.id, holdRemaining: { $gt: 0 } });
      expect(remaining - next).toBeGreaterThanOrEqual(0);
      expect(remaining - next).toBeLessThanOrEqual(1);
      remaining = next;
    }
    expect(remaining).toBe(0);
    for (const row of heldRows) {
      const valid = String(row.studentId) === actors.student.id;
      const expected = valid ? 2 : 0;
      expect(await AssessmentRoster.findById(row._id).select('+holdRemaining').lean()).toMatchObject({
        holdRemaining: expected, withdrawalReason: valid ? null : 'inactive-account',
      });
      for (const key of [row.budgetKey, row.budgetKey + ':' + row.studentId]) {
        expect(await JudgeUsage.findById(key)).toMatchObject({ reserved: expected });
      }
    }
    expect(await claimExecution(config.judge)).toBeNull();
    expect(await JudgeUsage.countDocuments({ reserved: { $lt: 0 } })).toBe(0);
  });
  it('serializes concurrent future hold recovery and cancellation without a double debit', async () => {
    const draft = await create(configBody(futureSchedule(2)));
    const event = (await publish(draft).expect(200)).body.data.assessment;
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    const claims = await Promise.all([claimExecution(config.judge), claimExecution(config.judge), cancel(event)]);
    expect(claims[0]).toBeNull();
    expect(claims[1]).toBeNull();
    expect(claims[2].status).toBe(200);
    const row = await AssessmentRoster.findOne().select('+holdRemaining').lean();
    expect(row.holdRemaining).toBe(0);
    expect(['inactive-account', 'event-cancelled']).toContain(row.withdrawalReason);
    expect(await JudgeUsage.countDocuments({ reserved: 0 })).toBe(2);
    expect(await InstitutionalAudit.countDocuments({ action: 'assessment-cancelled' })).toBe(1);
    expect(await claimExecution(config.judge)).toBeNull();
    expect(await JudgeUsage.countDocuments({ reserved: { $lt: 0 } })).toBe(0);
  });
  it('rolls back worker recovery when the per-student ledger debit fails and retries safely', async () => {
    const draft = await create(configBody(futureSchedule(2)));
    await publish(draft).expect(200);
    const row = await AssessmentRoster.findOne().select('+budgetKey').lean();
    const userKey = row.budgetKey + ':' + row.studentId;
    await User.updateOne({ _id: actors.student.id }, { $set: { isActive: false } });
    await JudgeUsage.updateOne({ _id: userKey }, { $set: { reserved: 0 } });
    await expect(claimExecution(config.judge)).rejects.toThrow('assessment_hold_ledger_inconsistent');
    expect(await AssessmentRoster.findById(row._id).select('+holdRemaining').lean()).toMatchObject({ holdRemaining: 2, withdrawnAt: null });
    expect(await JudgeUsage.findById(row.budgetKey)).toMatchObject({ reserved: 2 });
    expect(await JudgeUsage.findById(userKey)).toMatchObject({ reserved: 0 });
    await JudgeUsage.updateOne({ _id: userKey }, { $set: { reserved: 2 } });
    expect(await claimExecution(config.judge)).toBeNull();
    expect(await AssessmentRoster.findById(row._id).select('+holdRemaining').lean()).toMatchObject({ holdRemaining: 0, withdrawalReason: 'inactive-account' });
    expect(await JudgeUsage.countDocuments({ reserved: 0 })).toBe(2);
    expect(await JudgeUsage.countDocuments({ reserved: { $lt: 0 } })).toBe(0);
  });
});
