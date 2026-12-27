import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { createUser } from '../../src/services/auth.service.js';
import { Institution } from '../../src/models/institution.model.js';
import { InstitutionMembership } from '../../src/models/institutionMembership.model.js';
import { Batch } from '../../src/models/batch.model.js';
import { BatchMembership } from '../../src/models/batchMembership.model.js';
import { InstitutionalAudit } from '../../src/models/institutionalAudit.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { TestCase } from '../../src/models/testCase.model.js';
import { Assessment } from '../../src/models/assessment.model.js';
import { AssessmentAttempt } from '../../src/models/assessmentAttempt.model.js';
import { AssessmentRoster } from '../../src/models/assessmentRoster.model.js';
import { AssessmentProblemSnapshot } from '../../src/models/assessmentProblemSnapshot.model.js';
import { Execution, JudgeUsage } from '../../src/models/execution.model.js';
import { createAssessment } from '../../src/services/assessments/authoring.js';
import { publishAssessment } from '../../src/services/assessments/lifecycle.js';
import { ensureInstitutionIndexes } from '../../src/services/institutions/scope.js';
import { initializeJudge, claimExecution } from '../../src/services/judge/queue.js';
import { budgetWindow } from '../../src/services/judge/budget.js';
import { createMockProvider, executionResult } from '../../src/services/judge/providers.js';
import { judgeExecution } from '../../src/workers/judge.worker.js';
import { authEnvironment } from '../helpers/authConfig.js';

const require = createRequire(import.meta.url);
const newman = require(process.env.CODECAMPUS_NEWMAN_MODULE || '../../../.cache/phase4/postman-runner/node_modules/newman');
const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Select disposable loopback port');
const dbName = 'codecampus_phase74_postman_' + randomBytes(8).toString('hex');
const uri = 'mongodb://127.0.0.1:' + port + '/?directConnection=true';
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: 'http://127.0.0.1:5198',
  JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'true', JUDGE_REQUEST_TIMEOUT_MS: '500', JUDGE_JOB_TIMEOUT_MS: '60000', BCRYPT_SALT_ROUNDS: '10' });
const password = randomBytes(15).toString('hex');
const logger = { info() {}, warn() {}, error() {} };
const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
let server, disposable = false;
try {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary && hello.hosts.every((host) => host === '127.0.0.1:' + port),
    'Require a disposable writable single-node loopback replica set');
  disposable = true;
  await ensureInstitutionIndexes();
  await initializeJudge();
  await Problem.createIndexes();
  await TestCase.createIndexes();
  const actors = {};
  for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', phase72OtherCoordinator: 'coordinator',
    student: 'student', secondStudent: 'student' })) {
    actors[name] = await createUser({ fullName: 'Synthetic ' + name, email: name.toLowerCase() + '@example.test', password }, role, 10);
  }
  const adminId = actors.admin.id;
  async function seedInstitution(label, coordinator, student) {
    const institution = await Institution.create({ name: 'Synthetic institution ' + label, normalizedName: 'synthetic institution ' + label,
      reference: 'phase74-institution-' + label, createdBy: adminId, updatedBy: adminId, verifiedBy: adminId,
      verifiedAt: new Date(), verificationNote: 'Synthetic' });
    await InstitutionMembership.create({ institutionId: institution.id, userId: coordinator.id, membershipRole: 'coordinator',
      status: 'approved', generation: 1, approvedAt: new Date(), approvedBy: adminId });
    const approval = await InstitutionMembership.create({ institutionId: institution.id, userId: student.id, membershipRole: 'student',
      status: 'approved', generation: 1, approvedAt: new Date(), approvedBy: adminId, consentVersion: '1' });
    const batch = await Batch.create({ institutionId: institution.id, name: 'Synthetic batch ' + label, normalizedName: 'synthetic batch ' + label,
      createdBy: coordinator.id, updatedBy: coordinator.id });
    await BatchMembership.create({ institutionId: institution.id, studentId: student.id, batchId: batch.id, membershipId: approval.id,
      membershipGeneration: 1, assignedBy: coordinator.id, joinedAt: new Date() });
    return { institution, batch };
  }
  const a = await seedInstitution('a', actors.coordinator, actors.student);
  await seedInstitution('b', actors.phase72OtherCoordinator, actors.secondStudent);
  const problem = await Problem.create({ problemNumber: 1, title: 'Synthetic problem', slug: 'phase74-synthetic', difficulty: 'easy',
    status: 'published', revision: 1, topics: ['arrays'], description: 'Read integers', starterCode: { java: 'class Main {}' },
    createdBy: adminId, updatedBy: adminId });
  const [, hidden] = await TestCase.insertMany([{ problemId: problem.id, order: 1, visibility: 'sample', input: '1', expectedOutput: '1' },
    { problemId: problem.id, order: 2, visibility: 'hidden', input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }]);
  const startAt = new Date(); startAt.setUTCHours(10, 0, 0, 0); startAt.setUTCDate(startAt.getUTCDate() + 1);
  const endAt = new Date(+startAt + 3600000);
  const deadlineAt = new Date(+startAt + 30 * 60000);
  let now = new Date();
  const coordinator = { id: actors.coordinator.id, role: 'coordinator' };
  const draft = await createAssessment(coordinator, a.institution.id, { title: 'Synthetic assessment', instructions: 'Submit Java',
    startAt, endAt, durationMinutes: 30, problems: [{ problemId: problem.id, points: 100 }],
    eligibility: { policy: 'batches', batchIds: [a.batch.id], studentIds: [] }, submissionsPerProblem: 2, sampleRunsPerProblem: 1 });
  const event = await publishAssessment(coordinator, a.institution.id, draft.id, { version: draft.version }, config.judge, 'test', { clock: () => now });
  const app = createApp({ config, logger });
  app.locals.assessmentClock = () => now;
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  for (const endpoint of ['/api/v1/health', '/api/v1/health/ready']) assert.equal((await fetch(baseUrl + endpoint)).status, 200);
  const collection = await readJson('../../../postman/CodeCampus.postman_collection.json');
  let environment = await readJson('../../../postman/CodeCampus.local.postman_environment.json');
  const values = { baseUrl, frontendOrigin: config.corsOrigin, phase74FixtureMode: 'isolated',
    phase74InstitutionId: a.institution.id, phase74AssessmentId: event.id, phase74ProblemId: problem.id,
    phase74HiddenId: hidden.id, phase74DeadlineAt: deadlineAt.toISOString() };
  for (const [name, actor] of Object.entries(actors)) {
    values[name + 'Email'] = actor.email;
    values[name + 'Password'] = password;
  }
  for (const [key, value] of Object.entries(values)) {
    const variable = environment.values.find((entry) => entry.key === key);
    assert.ok(variable, 'Missing fixture variable ' + key);
    variable.value = value;
  }
  const stats = Object.fromEntries(['requests', 'assertions', 'testScripts', 'prerequestScripts'].map((name) => [name, { total: 0, failed: 0, pending: 0 }]));
  async function run(folder) {
    const summary = await new Promise((resolve, reject) => {
      newman.run({ collection, environment, folder: [folder.name], reporters: [], timeoutRequest: 15000, timeoutScript: 15000 },
        (error, result) => error ? reject(error) : resolve(result));
    });
    const failures = summary.run.failures.map(({ source, error }) => ({ request: source?.name, message: error.message }));
    console.info(folder.name, JSON.stringify({ requests: summary.run.stats.requests, assertions: summary.run.stats.assertions, failures }));
    assert.equal(summary.run.stats.requests.total, folder.item.length);
    assert.equal(summary.run.stats.testScripts.total, folder.item.length);
    for (const name of Object.keys(stats)) {
      const actual = summary.run.stats[name];
      assert.equal(actual.failed, 0); assert.equal(actual.pending, 0);
      for (const metric of Object.keys(stats[name])) stats[name][metric] += actual[metric];
    }
    assert.equal(failures.length, 0);
    environment = summary.environment.toJSON();
  }
  let simulatedCalls = 0;
  const provider = createMockProvider(({ stdin }) => {
    simulatedCalls++;
    return executionResult('success', { stdout: stdin === 'PRIVATE-CASE' ? 'PRIVATE-ANSWER' : '1' });
  });
  async function settle(type) {
    const job = await claimExecution(config.judge, { clock: () => now });
    assert.equal(job?.provider, 'mock');
    assert.equal(job?.type, type);
    assert.equal(await judgeExecution(job, config.judge, provider, new AbortController().signal, logger, { clock: () => now }), true);
  }
  await run(collection.item.find(({ name }) => name === 'Assessment Discovery'));
  now = startAt;
  await run(collection.item.find(({ name }) => name === 'Assessment Participation'));
  const [sampleAdmission, submissionAdmission, closure, settlement] = collection.item.find(({ name }) => name === 'Assessment Execution').item;
  await run(sampleAdmission);
  await settle('sample-run');
  now = new Date(+deadlineAt - 1);
  await run(submissionAdmission);
  now = deadlineAt;
  await run(closure);
  await settle('submission');
  await run(settlement);
  assert.equal(await claimExecution(config.judge, { clock: () => now }), null);
  console.info('Combined Newman results', JSON.stringify(stats, null, 2));

  const attempt = await AssessmentAttempt.findOne().lean();
  const roster = await AssessmentRoster.findOne().select('+holdInitial +holdRemaining +budgetKey').lean();
  const snapshot = await AssessmentProblemSnapshot.findOne().lean();
  assert.equal(await Assessment.countDocuments(), 1);
  assert.equal(await AssessmentAttempt.countDocuments(), 1);
  assert.equal(await AssessmentRoster.countDocuments(), 1);
  assert.equal(await AssessmentProblemSnapshot.countDocuments(), 1);
  assert.equal(String(attempt.studentId), actors.student.id);
  assert.equal(String(attempt.rosterId), String(roster._id));
  assert.equal(attempt.status, 'expired');
  assert.equal(attempt.closureReason, 'deadline');
  assert.equal(+attempt.startedAt, +startAt);
  assert.equal(+attempt.deadlineAt, +deadlineAt);
  assert.equal(+attempt.finishedAt, +deadlineAt);
  assert.equal(attempt.admissions[0].submissions, 1);
  assert.equal(attempt.admissions[0].sampleRuns, 1);
  assert.equal(roster.holdInitial, 5); assert.equal(roster.holdRemaining, 0);
  const jobs = await Execution.find().select('+reserved +snapshot').lean();
  assert.equal(jobs.length, 2);
  for (const job of jobs) {
    assert.equal(String(job.userId), actors.student.id);
    assert.equal(String(job.assessmentContext.attemptId), String(attempt._id));
    assert.equal(String(job.assessmentContext.snapshotId), String(snapshot._id));
    assert.equal(job.assessmentContext.eligibleAtAdmission, true);
    assert.ok(job.assessmentContext.receivedAt <= job.assessmentContext.admittedAt && job.assessmentContext.admittedAt < attempt.deadlineAt);
    assert.ok(job.assessmentContext.admittedAt <= job.startedAt && job.startedAt <= job.completedAt);
    assert.equal(job.status, 'completed'); assert.equal(job.verdict, 'accepted');
    assert.equal(job.provider, 'mock'); assert.equal(job.countsForProgress, false);
    assert.equal(job.reserved, 0); assert.equal(job.snapshot, undefined);
  }
  const window = budgetWindow('mock', startAt);
  for (const key of [window.key, window.key + ':' + actors.student.id]) {
    const usage = await JudgeUsage.findById(key).lean();
    assert.equal(usage.reserved, 0); assert.equal(usage.consumed, 3); assert.equal(usage.uncertain, 0);
  }
  assert.equal(await JudgeUsage.countDocuments({ reserved: { $lt: 0 } }), 0);
  assert.equal(await JudgeUsage.countDocuments({ _id: { $regex: '^rate:' } }), 2);
  assert.equal(await InstitutionalAudit.countDocuments({ resourceType: 'assessment' }), 2);
  assert.equal(simulatedCalls, 3);
  const plans = [
    ['attempt uniqueness', AssessmentAttempt.find({ studentId: actors.student.id, assessmentId: event.id })],
    ['assessment job lookup', Execution.find({ 'assessmentContext.attemptId': attempt._id, type: 'submission' })],
    ['ordinary practice history', Execution.find({ userId: actors.student.id, type: 'submission', assessmentContext: null }).sort({ createdAt: -1, _id: -1 })],
  ];
  for (const [name, query] of plans) {
    const explanation = await query.explain('executionStats');
    const indexes = [];
    function inspect(plan) {
      if (!plan || typeof plan !== 'object') return;
      if (plan.indexName) indexes.push(plan.indexName);
      for (const value of Object.values(plan)) if (typeof value === 'object') inspect(value);
    }
    inspect(explanation.queryPlanner.winningPlan);
    console.info(name, JSON.stringify({ indexes, returned: explanation.executionStats.nReturned, examined: explanation.executionStats.totalDocsExamined }));
  }
  console.info('Verified 1 assessment, attempt, snapshot and roster; 2 admitted and settled mock jobs, 3 simulated provider calls, 2 zero-reserved ledgers, 2 rate buckets, 2 assessment audits, zero live provider requests.');
} catch (error) {
  console.error('Milestone 7.4 verification failed:', error.message);
  throw error;
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
