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
import { AssessmentRoster } from '../../src/models/assessmentRoster.model.js';
import { AssessmentProblemSnapshot } from '../../src/models/assessmentProblemSnapshot.model.js';
import { Execution, JudgeUsage } from '../../src/models/execution.model.js';
import { ensureInstitutionIndexes } from '../../src/services/institutions/scope.js';
import { ensureAssessmentIndexes } from '../../src/services/assessments/authoring.js';
import { authEnvironment } from '../helpers/authConfig.js';

const require = createRequire(import.meta.url);
const newman = require(process.env.CODECAMPUS_NEWMAN_MODULE || '../../../.cache/phase4/postman-runner/node_modules/newman');
const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Select a disposable loopback replica-set port');
const dbName = 'codecampus_phase73_postman_' + randomBytes(8).toString('hex');
const uri = 'mongodb://127.0.0.1:' + port + '/?directConnection=true';
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: 'http://127.0.0.1:5198',
  JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'true', JUDGE_REQUEST_TIMEOUT_MS: '500', JUDGE_JOB_TIMEOUT_MS: '60000', BCRYPT_SALT_ROUNDS: '10' });
const manual = process.argv[2] === '--manual';
assert.ok(process.argv.length === 2 || (manual && process.argv.length === 3), 'Use no argument for Newman or --manual for Postman Desktop');
const password = manual ? process.env.CODECAMPUS_PHASE73_MANUAL_PASSWORD : randomBytes(15).toString('hex');
assert.ok(password && password.length >= 8 && Buffer.byteLength(password, 'utf8') <= 72, 'Set a temporary synthetic password for manual mode');
let server, disposable = false;
const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));

try {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary, 'Require disposable writable replica-set primary');
  disposable = true;
  await Promise.all([ensureInstitutionIndexes(), ensureAssessmentIndexes(), Problem.createIndexes(), TestCase.createIndexes()]);
  const actors = {};
  for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', phase72OtherCoordinator: 'coordinator', student: 'student', secondStudent: 'student' })) {
    actors[name] = await createUser({ fullName: 'Synthetic '+name, email: name.toLowerCase()+'@example.test', password }, role, 10);
  }
  const adminId = actors.admin.id;
  async function seedInstitution(label, coordinator, student) {
    const institution = await Institution.create({ name: 'Synthetic institution '+label, normalizedName: 'synthetic institution '+label,
      reference: 'phase73-institution-'+label, createdBy: adminId, updatedBy: adminId, verifiedBy: adminId,
      verifiedAt: new Date(), verificationNote: 'Synthetic fixture' });
    await InstitutionMembership.create({ institutionId: institution.id, userId: coordinator.id, membershipRole: 'coordinator',
      status: 'approved', generation: 1, approvedAt: new Date(), approvedBy: adminId });
    const approval = await InstitutionMembership.create({ institutionId: institution.id, userId: student.id, membershipRole: 'student', consentVersion: '1',
      status: 'approved', generation: 1, approvedAt: new Date(), approvedBy: adminId });
    const batch = await Batch.create({ institutionId: institution.id, name: 'Synthetic Batch '+label, normalizedName: 'synthetic batch '+label,
      createdBy: coordinator.id, updatedBy: coordinator.id });
    await BatchMembership.create({ institutionId: institution.id, batchId: batch.id, studentId: student.id,
      membershipId: approval.id, membershipGeneration: 1, assignedBy: coordinator.id, joinedAt: new Date() });
    return { institution, batch };
  }
  const a = await seedInstitution('a', actors.coordinator, actors.student);
  const b = await seedInstitution('b', actors.phase72OtherCoordinator, actors.secondStudent);
  const problem = await Problem.create({ problemNumber: 1, title: 'Synthetic sum', slug: 'phase73-synthetic-sum', difficulty: 'easy',
    status: 'published', revision: 1, topics: ['arrays'], description: 'Read integers', starterCode: { java: 'class Main {}' },
    createdBy: adminId, updatedBy: adminId });
  await TestCase.insertMany([{ problemId: problem.id, order: 1, visibility: 'sample', input: '1', expectedOutput: '1' },
    { problemId: problem.id, order: 2, visibility: 'hidden', input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }]);
  // Only an HTTP app is started. No judge worker or external provider is created.
  server = createApp({ config }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  for (const path of ['/api/v1/health', '/api/v1/health/ready']) assert.equal((await fetch(baseUrl + path)).status, 200);
  const collection = await readJson('../../../postman/CodeCampus.postman_collection.json');
  const environment = await readJson('../../../postman/CodeCampus.local.postman_environment.json');
  const start = new Date(); start.setUTCHours(10, 0, 0, 0); start.setUTCDate(start.getUTCDate() + 1);
  const values = { baseUrl, frontendOrigin: config.corsOrigin, phase73FixtureMode: 'isolated',
    phase73InstitutionAId: a.institution.id, phase73InstitutionBId: b.institution.id, phase73BatchAId: a.batch.id, phase73BatchBId: b.batch.id,
    phase73ProblemId: problem.id, phase73CoordinatorId: actors.coordinator.id,
    phase73StartAt: start.toISOString(), phase73EndAt: new Date(+start + 3600000).toISOString() };
  for (const [name, actor] of Object.entries(actors)) {
    values[name+'Email'] = actor.email;
    values[name+'Password'] = password;
  }
  for (const [key, value] of Object.entries(values)) {
    const variable = environment.values.find((entry) => entry.key === key);
    assert.ok(variable, 'Missing fixture variable '+key);
    variable.value = value;
  }
  if (manual) {
    console.info('Disposable manual API ready; database: ' + dbName + '. Copy these non-secret fixture values into the local Postman environment:');
    console.info(JSON.stringify(Object.fromEntries(Object.entries(values).filter(([key]) => !key.endsWith('Password'))), null, 2));
    console.info('Use your temporary synthetic password for all five fixture accounts. Press Ctrl+C after inspection to clean up.');
    await new Promise((resolve) => process.once('SIGINT', resolve));
  } else {
    const summary = await new Promise((resolve, reject) => {
      newman.run({ collection, environment, folder: ['Assessment Management'], reporters: [], timeoutRequest: 15000, timeoutScript: 15000 },
        (error, result) => error ? reject(error) : resolve(result));
    });
    const { requests, assertions, testScripts, prerequestScripts } = summary.run.stats;
    const failures = summary.run.failures.map(({ source, error }) => ({ request: source?.name, message: error.message }));
    console.info(JSON.stringify({ requests, assertions, testScripts, prerequestScripts, failures }, null, 2));
    const expected = collection.item.find(({ name }) => name === 'Assessment Management').item.length;
    assert.equal(requests.total, expected);
    assert.equal(testScripts.total, expected);
    for (const stats of [requests, assertions, testScripts, prerequestScripts]) {
      assert.equal(stats.failed, 0);
      assert.equal(stats.pending, 0);
    }
    assert.equal(failures.length, 0);
    assert.equal(await Assessment.countDocuments(), 4);
    assert.equal(await Assessment.countDocuments({ status: 'archived' }), 2);
    assert.equal(await Assessment.countDocuments({ status: 'cancelled' }), 2);
    assert.equal(await AssessmentProblemSnapshot.countDocuments(), 1);
    assert.equal(await AssessmentRoster.countDocuments(), 2);
    assert.equal(await AssessmentRoster.countDocuments({ holdRemaining: 0, withdrawalReason: 'event-cancelled' }), 2);
    assert.equal(await AssessmentRoster.countDocuments({ holdInitial: 6, membershipGeneration: 1 }), 2);
    assert.equal(await JudgeUsage.countDocuments(), 2);
    assert.equal(await JudgeUsage.countDocuments({ reserved: 0, consumed: 0, uncertain: 0 }), 2);
    assert.equal(await InstitutionalAudit.countDocuments({ resourceType: 'assessment' }), 11);
    assert.equal(await InstitutionalAudit.countDocuments(), 13);
    assert.equal(await Execution.countDocuments(), 0);
    console.info('Verified 4 assessments (2 archived, 2 cancelled), 1 reused immutable snapshot, 2 retained roster rows, 2 zeroed credit ledgers, 13 audit events and zero executions. No live provider requests.');
  }
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
