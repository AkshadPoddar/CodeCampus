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
import { InstitutionalAudit } from '../../src/models/institutionalAudit.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { TestCase } from '../../src/models/testCase.model.js';
import { Assessment } from '../../src/models/assessment.model.js';
import { AssessmentAttempt } from '../../src/models/assessmentAttempt.model.js';
import { AssessmentRoster } from '../../src/models/assessmentRoster.model.js';
import { AssessmentProblemSnapshot } from '../../src/models/assessmentProblemSnapshot.model.js';
import { AssessmentResult } from '../../src/models/assessmentResult.model.js';
import { Execution, JudgeUsage } from '../../src/models/execution.model.js';
import { ensureInstitutionIndexes } from '../../src/services/institutions/scope.js';
import { ensureAssessmentIndexes } from '../../src/services/assessments/authoring.js';
import { initializeJudge, claimExecution } from '../../src/services/judge/queue.js';
import { budgetWindow } from '../../src/services/judge/budget.js';
import { createMockProvider, executionResult } from '../../src/services/judge/providers.js';
import { judgeExecution } from '../../src/workers/judge.worker.js';
import { authEnvironment } from '../helpers/authConfig.js';

const require = createRequire(import.meta.url);
const newman = require(process.env.CODECAMPUS_NEWMAN_MODULE || '../../../.cache/phase4/postman-runner/node_modules/newman');
const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Select disposable loopback port');
const dbName = 'codecampus_phase75_postman_' + randomBytes(8).toString('hex');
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
  assert.ok(hello.setName && hello.isWritablePrimary && hello.hosts.every((host) => host === '127.0.0.1:' + port), 'Require disposable writable single-node loopback replica');
  disposable = true;
  await ensureInstitutionIndexes(); await ensureAssessmentIndexes(); await initializeJudge(); await Problem.createIndexes(); await TestCase.createIndexes();
  const actors = {};
  for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', phase72OtherCoordinator: 'coordinator',
    student: 'student', secondStudent: 'student', phase75ThirdStudent: 'student' })) {
    actors[name] = await createUser({ fullName: 'Synthetic ' + name, email: name.toLowerCase() + '@example.test', password }, role, 10);
  }
  const adminId = actors.admin.id;
  async function institution(label, members) {
    const org = await Institution.create({ name: 'Synthetic institution ' + label, normalizedName: 'synthetic institution ' + label,
      reference: 'phase75-institution-' + label, createdBy: adminId, updatedBy: adminId, verifiedBy: adminId, verifiedAt: new Date(), verificationNote: 'Synthetic' });
    for (const name of members) {
      const role = name === 'coordinator' || name === 'phase72OtherCoordinator' ? 'coordinator' : 'student';
      await InstitutionMembership.create({ institutionId: org.id, userId: actors[name].id, membershipRole: role, status: 'approved', generation: 1,
        approvedAt: new Date(), approvedBy: adminId, ...(role === 'student' && { consentVersion: '1' }) });
    }
    return org;
  }
  const students = ['student', 'secondStudent', 'phase75ThirdStudent'];
  const org = await institution('a', ['coordinator', ...students]);
  await institution('b', ['phase72OtherCoordinator']);
  const problem = await Problem.create({ problemNumber: 1, title: 'Synthetic problem', slug: 'phase75-synthetic', difficulty: 'easy',
    status: 'published', revision: 1, topics: ['arrays'], description: 'Read integers', starterCode: { java: 'class Main {}' }, createdBy: adminId, updatedBy: adminId });
  await TestCase.insertMany([{ problemId: problem.id, order: 1, visibility: 'sample', input: '1', expectedOutput: '1' },
    { problemId: problem.id, order: 2, visibility: 'hidden', input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }]);
  const startAt = new Date(); startAt.setUTCHours(10, 0, 0, 0); startAt.setUTCDate(startAt.getUTCDate() + 1);
  const endAt = new Date(+startAt + 3600000);
  let now = new Date();
  const app = createApp({ config, logger }); app.locals.assessmentClock = () => now;
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  for (const endpoint of ['/api/v1/health', '/api/v1/health/ready']) assert.equal((await fetch(baseUrl + endpoint)).status, 200);
  const tokens = {};
  async function post(path, body, actor, expected = 200, extra = {}) {
    const response = await fetch(baseUrl + '/api/v1' + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: config.corsOrigin,
      ...(actor && { Authorization: 'Bearer ' + tokens[actor] }), ...extra }, body: JSON.stringify(body) });
    assert.equal(response.status, expected, 'Unexpected fixture HTTP status for ' + path);
    return (await response.json()).data;
  }
  for (const name of ['coordinator', ...students]) tokens[name] = (await post('/auth/login', { email: actors[name].email, password })).accessToken;
  const management = '/coordinator/institutions/' + org.id + '/assessments';
  const draft = (await post(management, { title: 'Synthetic result assessment', instructions: 'Submit Java', startAt, endAt, durationMinutes: 30,
    eligibility: { policy: 'students', studentIds: students.map((name) => actors[name].id) }, participationLimit: 3,
    problems: [{ problemId: problem.id, points: 100 }], submissionsPerProblem: 1, sampleRunsPerProblem: 0 }, 'coordinator', 201)).assessment;
  const event = (await post(management + '/' + draft.id + '/publish', { version: draft.version }, 'coordinator')).assessment;
  assert.equal(event.version, 2);
  now = startAt;
  let simulatedCalls = 0;
  const attempts = {};
  for (const name of students) {
    const attempt = (await post('/student/assessments/' + event.id + '/start', {}, name, 201)).attempt;
    attempts[name] = attempt;
    const path = '/student/assessment-attempts/' + attempt.id;
    await post(path + '/submit', { problemId: problem.id, language: 'java', sourceCode: 'class Main {}' }, name, 202, { 'Idempotency-Key': 'phase75-synthetic' });
    const job = await claimExecution(config.judge, { clock: () => now });
    assert.equal(job.provider, 'mock');
    const provider = createMockProvider(({ stdin }) => {
      simulatedCalls++;
      return executionResult('success', { stdout: name === 'phase75ThirdStudent' ? 'wrong' : stdin === 'PRIVATE-CASE' ? 'PRIVATE-ANSWER' : '1' });
    });
    assert.equal(await judgeExecution(job, config.judge, provider, new AbortController().signal, logger, { clock: () => now }), true);
    await post(path + '/finish', {}, name);
  }
  const collection = await readJson('../../../postman/CodeCampus.postman_collection.json');
  let environment = await readJson('../../../postman/CodeCampus.local.postman_environment.json');
  const values = { baseUrl, frontendOrigin: config.corsOrigin, phase75FixtureMode: 'isolated', phase75InstitutionId: org.id,
    phase75AssessmentId: event.id, phase75AttemptId: attempts.student.id, phase75SecondAttemptId: attempts.secondStudent.id,
    phase75ThirdAttemptId: attempts.phase75ThirdStudent.id };
  for (const [name, actor] of Object.entries(actors)) { values[name + 'Email'] = actor.email; values[name + 'Password'] = password; }
  for (const [key, value] of Object.entries(values)) {
    const variable = environment.values.find((entry) => entry.key === key); assert.ok(variable, 'Missing fixture variable ' + key); variable.value = value;
  }
  const stats = Object.fromEntries(['requests', 'assertions', 'testScripts', 'prerequestScripts'].map((name) => [name, { total: 0, failed: 0, pending: 0 }]));
  async function run(name) {
    const folder = collection.item.slice(23).flatMap((node) => node.item).find((node) => node.name === name);
    assert.ok(folder);
    const summary = await new Promise((resolve, reject) => newman.run({ collection, environment, folder: [name], reporters: [], timeoutRequest: 15000, timeoutScript: 15000 },
      (error, result) => error ? reject(error) : resolve(result)));
    const failures = summary.run.failures.map(({ source, error }) => ({ request: source?.name, message: error.message }));
    console.info(name, JSON.stringify({ requests: summary.run.stats.requests, assertions: summary.run.stats.assertions, failures }));
    assert.equal(summary.run.stats.requests.total, folder.item.length); assert.equal(summary.run.stats.testScripts.total, folder.item.length);
    for (const name of Object.keys(stats)) {
      const actual = summary.run.stats[name]; assert.equal(actual.failed, 0); assert.equal(actual.pending, 0);
      for (const metric of Object.keys(stats[name])) stats[name][metric] += actual[metric];
    }
    assert.equal(failures.length, 0); environment = summary.environment.toJSON();
  }
  const rosterBefore = await AssessmentRoster.find({}).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean();
  const jobsBefore = await Execution.find({}).sort({ _id: 1 }).lean();
  await run('Result Preview'); assert.equal(await AssessmentResult.countDocuments(), 0);
  now = endAt; await run('Finalize Results'); await run('Leaderboard Before Release');
  await run('Release Results'); await run('Leaderboard After Release');
  console.info('Combined Newman results', JSON.stringify(stats, null, 2));
  const stored = await Assessment.findById(event.id).lean();
  assert.equal(stored.resultState, 'finalized'); assert.equal(stored.version, 4);
  assert.equal(+stored.finalizedAt, +endAt); assert.equal(+stored.releasedAt, +endAt);
  const rows = await AssessmentResult.find({ assessmentId: event.id }).sort({ rank: 1, studentId: 1 }).lean();
  assert.equal(rows.length, 3); assert.deepEqual(rows.map((r) => r.rank), [1, 1, 3]); assert.deepEqual(rows.map((r) => r.totalScore), [100, 100, 0]);
  assert.equal(new Set(rows.map((r) => String(r.attemptId))).size, 3);
  for (const row of rows) {
    assert.equal(row.assessmentVersion, event.publishedVersion); assert.equal(row.maximumScore, 100); assert.equal(row.knownPoints, row.totalScore);
    assert.equal(row.gradingMode, 'simulated'); assert.equal(row.evidenceStatus, 'assessable'); assert.equal(row.scoringVersion, 'full-problem-v1');
    assert.equal(+row.finalizedAt, +endAt); assert.equal(+row.createdAt, +endAt);
    assert.equal(row.problems[0].earnedPoints, row.totalScore); assert.equal(row.problems[0].admittedCount, 1);
    assert.equal(String(row.problems[0].snapshotId), String(stored.problems[0].snapshotId));
    const attempt = await AssessmentAttempt.findById(row.attemptId).lean(); assert.equal(String(attempt.studentId), String(row.studentId)); assert.equal(attempt.status, 'submitted');
    const roster = rosterBefore.find((record) => String(record._id) === String(row.rosterId));
    assert.ok(roster); assert.equal(String(roster.studentId), String(row.studentId)); assert.equal(String(attempt.rosterId), String(row.rosterId));
    assert.equal(+row.startedAt, +attempt.startedAt); assert.equal(+row.deadlineAt, +attempt.deadlineAt); assert.equal(+row.finishedAt, +attempt.finishedAt);
    const job = jobsBefore.find((record) => String(record.assessmentContext.attemptId) === String(row.attemptId));
    assert.ok(job); assert.equal(String(job.userId), String(row.studentId));
    if (row.totalScore === 100) assert.equal(String(row.problems[0].firstAcceptedExecutionId), String(job._id));
    else assert.equal(row.problems[0].firstAcceptedExecutionId, undefined);
  }
  assert.equal(await AssessmentProblemSnapshot.countDocuments(), 1); assert.equal(await AssessmentAttempt.countDocuments(), 3);
  assert.deepEqual(await AssessmentRoster.find({}).select('+budgetKey +holdInitial +holdRemaining').sort({ _id: 1 }).lean(), rosterBefore);
  assert.ok(rosterBefore.every((row) => row.holdInitial === 2 && row.holdRemaining === 0 && row.withdrawnAt === null));
  assert.deepEqual(await Execution.find({}).sort({ _id: 1 }).lean(), jobsBefore); assert.equal(jobsBefore.length, 3);
  assert.ok(jobsBefore.every((job) => job.provider === 'mock' && job.status === 'completed' && !job.countsForProgress));
  const key = budgetWindow('mock', startAt).key;
  const shared = await JudgeUsage.findById(key).lean(); assert.deepEqual([shared.reserved, shared.consumed, shared.uncertain], [0, 5, 0]);
  for (const name of students) {
    const ledger = await JudgeUsage.findById(key + ':' + actors[name].id).lean();
    assert.deepEqual([ledger.reserved, ledger.consumed, ledger.uncertain], [0, name === 'phase75ThirdStudent' ? 1 : 2, 0]);
  }
  const audit = await InstitutionalAudit.find({ resourceId: event.id }).lean();
  assert.equal(audit.length, 4); assert.equal(audit.filter((row) => row.action === 'assessment-finalized').length, 1);
  assert.equal(audit.filter((row) => row.action === 'assessment-results-released').length, 1); assert.equal(simulatedCalls, 5);
  const indexes = await AssessmentResult.collection.indexes();
  for (const [name, unique] of [['attemptId_1', true], ['assessmentId_1_studentId_1', true], ['assessmentId_1_evidenceStatus_1_rank_1__id_1', false]]) {
    const index = indexes.find((item) => item.name === name); assert.ok(index, 'Missing result index ' + name); assert.equal(Boolean(index.unique), unique);
  }
  const explain = await AssessmentResult.find({ assessmentId: event.id, evidenceStatus: 'assessable' }).sort({ rank: 1, _id: 1 }).explain('executionStats');
  console.info('Result leaderboard explain', JSON.stringify({ returned: explain.executionStats.nReturned, examined: explain.executionStats.totalDocsExamined }));
  console.info('Verified 1 finalized/released assessment, 3 frozen rosters/attempts/results/jobs, 1 snapshot, ranks 1/1/3, scores 100/100/0, 6 held = 5 consumed + 1 released, 4 zero-reserved daily ledgers, 4 assessment audits, zero live calls.');
  if (process.argv.includes('--rehearse-recovery')) {
    const { rehearseRecovery } = await import('../../../scripts/ci/recovery.mjs');
    await rehearseRecovery({ dbName, port, student: actors.student, password, attemptId: attempts.student.id });
  }
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
