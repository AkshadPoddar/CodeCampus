import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { createUser } from '../../src/services/auth.service.js';
import { issueAccessToken } from '../../src/services/token.service.js';
import { Execution, JudgeUsage } from '../../src/models/execution.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { RevisionSchedule } from '../../src/models/revisionSchedule.model.js';
import { RevisionReview } from '../../src/models/revisionReview.model.js';
import { DailyStudyPlan } from '../../src/models/dailyStudyPlan.model.js';
import { StudentTrackEnrollment } from '../../src/models/studentTrackEnrollment.model.js';
import { ensureRevisionIndexes } from '../../src/services/revisions/schedules.js';
import { ensureReviewIndexes } from '../../src/services/revisions/reviews.js';
import { ensureTrackIndexes } from '../../src/services/tracks/admin.js';
import { ensureEnrollmentIndexes } from '../../src/services/tracks/enrollments.js';
import { ensurePlanIndexes } from '../../src/services/planning/plans.js';
import { initializeJudge } from '../../src/services/judge/queue.js';
import { seedStarterProblems } from '../../scripts/data/seed-starter.js';
import { authEnvironment } from '../helpers/authConfig.js';

const require = createRequire(import.meta.url);
const newman = require(process.env.CODECAMPUS_NEWMAN_MODULE || '../../../.cache/phase4/postman-runner/node_modules/newman');
const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Select a disposable loopback replica-set port');
const dbName = 'codecampus_phase68_postman_' + randomBytes(8).toString('hex');
const uri = 'mongodb://127.0.0.1:' + port + '/?directConnection=true';
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: 'http://127.0.0.1:5198',
  JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false', BCRYPT_SALT_ROUNDS: '10' });
const password = randomBytes(15).toString('hex');
const oid = () => new mongoose.Types.ObjectId();
const day = 86400000;
let server, disposable = false;

async function solve(student, problem, when) {
  const id = oid();
  await Execution.collection.insertOne({ _id: id, userId: new mongoose.Types.ObjectId(student.id), problemId: problem._id,
    problemSlug: problem.slug, problemTitle: problem.title, problemNumber: problem.problemNumber, difficulty: problem.difficulty,
    revision: problem.revision ?? 0, language: 'java', type: 'submission', operation: 'submission', provider: 'jdoodle',
    status: 'completed', verdict: 'accepted_output_based', gradingMethod: 'output_based', countsForProgress: false,
    totalCases: 7, executedCases: 7, comparedCases: 7, matchedCases: 7, verifiedCases: 0, createdAt: new Date(when.getTime() - 1000),
    completedAt: when, idempotencyKey: String(id), sourceCode: 'SYNTHETIC-PRIVATE-SOURCE',
    snapshot: [{ input: 'SYNTHETIC-PRIVATE-CASE', expectedOutput: 'SYNTHETIC-PRIVATE-ANSWER' }] });
  return id;
}
async function readJson(path) {
  return JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
}
function runNewman(collection, environment) {
  return new Promise((resolve, reject) => {
    newman.run({ collection, environment, folder: ['Phase 6'], reporters: [], timeoutRequest: 15000, timeoutScript: 75000 },
      (error, summary) => error ? reject(error) : resolve(summary));
  });
}

try {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 4000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary, 'Require a disposable writable replica-set primary');
  disposable = true;
  await Promise.all([ensureRevisionIndexes(), ensureReviewIndexes(), ensureTrackIndexes(), ensureEnrollmentIndexes(), ensurePlanIndexes(), initializeJudge()]);
  const actors = {};
  for (const [name, role] of Object.entries({ student: 'student', secondStudent: 'student', admin: 'admin', coordinator: 'coordinator' })) {
    actors[name] = await createUser({ fullName: 'Synthetic ' + name, email: name.toLowerCase() + '@example.test', password }, role, 10);
  }
  assert.equal((await seedStarterProblems(actors.admin.id)).inserted, 30);
  const problems = await Problem.find({ status: 'published' }).select('+revision').sort({ problemNumber: 1 }).limit(5);
  assert.equal(problems.length, 5);
  const now = Date.now();
  const firstCompletedAt = new Date(now - 3 * day);
  const schedules = [];
  for (const [index, problem] of problems.slice(0, 3).entries()) {
    const executionId = await solve(actors.student, problem, firstCompletedAt);
    schedules.push(await RevisionSchedule.create({ studentId: actors.student.id, problemId: problem.id,
      originatingSubmissionId: executionId, firstCompletedAt, nextReviewAt: new Date(now + (index === 2 ? day * 2 : -day * 2)) }));
  }
  await solve(actors.student, problems[3], firstCompletedAt);
  const evidence = await solve(actors.student, problems[1], new Date(now - 2000));
  const executionsBefore = await Execution.collection.find({}).sort({ _id: 1 }).toArray();
  server = createApp({ config }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  assert.equal((await fetch(baseUrl + '/api/v1/health/ready')).status, 200);
  const collection = await readJson('../../../postman/CodeCampus.postman_collection.json');
  const environment = await readJson('../../../postman/CodeCampus.local.postman_environment.json');
  const values = {
    baseUrl, frontendOrigin: config.corsOrigin, phase6FixtureMode: 'isolated',
    phase6ProblemId: problems[0].id, phase6OptionalProblemId: problems[4].id, phase6RevisionId: schedules[0].id,
    phase6OfficialRevisionId: schedules[1].id, phase6OfficialSubmissionId: String(evidence), phase6OtherStudentId: actors.secondStudent.id,
    ...Object.fromEntries(Object.entries(actors).map(([name, actor]) => [name + 'AccessToken', issueAccessToken(config, actor.id)])),
  };
  for (const [key, value] of Object.entries(values)) {
    const variable = environment.values.find((entry) => entry.key === key);
    assert.ok(variable, 'Missing fixture environment variable ' + key);
    variable.value = value;
  }
  const summary = await runNewman(collection, environment);
  const { requests, assertions, testScripts, prerequestScripts } = summary.run.stats;
  const failures = summary.run.failures.map(({ source, error }) => ({ request: source?.name, message: error.message }));
  console.info(JSON.stringify({ requests, assertions, testScripts, prerequestScripts, failures }, null, 2));
  assert.equal(requests.total, collection.item.find(({ name }) => name === 'Phase 6').item.length);
  assert.equal(requests.failed, 0);
  assert.equal(requests.pending, 0);
  assert.equal(assertions.failed, 0);
  assert.equal(assertions.pending, 0);
  assert.equal(testScripts.total, requests.total);
  assert.equal(testScripts.failed, 0);
  assert.equal(testScripts.pending, 0);
  assert.equal(prerequestScripts.failed, 0);
  assert.equal(prerequestScripts.pending, 0);
  assert.equal(failures.length, 0);
  assert.equal(await RevisionSchedule.countDocuments(), 4);
  assert.equal(await RevisionReview.countDocuments(), 2);
  assert.equal(await StudentTrackEnrollment.countDocuments(), 1);
  assert.equal(await DailyStudyPlan.countDocuments(), 1);
  assert.deepEqual(await Execution.collection.find({}).sort({ _id: 1 }).toArray(), executionsBefore);
  assert.equal(await JudgeUsage.countDocuments(), 0);
  console.info('Database invariants verified: 4 schedules, 2 immutable review events, 1 enrollment, 1 plan, unchanged execution history, 0 judge usage records.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
