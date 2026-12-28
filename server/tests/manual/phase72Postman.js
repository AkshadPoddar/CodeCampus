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
import { Execution, JudgeUsage } from '../../src/models/execution.model.js';
import { ensureInstitutionIndexes } from '../../src/services/institutions/scope.js';
import { authEnvironment } from '../helpers/authConfig.js';

const require = createRequire(import.meta.url);
const newman = require(process.env.CODECAMPUS_NEWMAN_MODULE || '../../../.cache/phase4/postman-runner/node_modules/newman');
const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Select a disposable loopback replica-set port');
const dbName = 'codecampus_phase72_postman_' + randomBytes(8).toString('hex');
const uri = 'mongodb://127.0.0.1:' + port + '/?directConnection=true';
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: 'http://127.0.0.1:5198',
  JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false', BCRYPT_SALT_ROUNDS: '10' });
const password = randomBytes(15).toString('hex');
let server, disposable = false;

async function readJson(path) {
  return JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
}

try {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 4000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary, 'Require a disposable writable replica-set primary');
  disposable = true;
  await ensureInstitutionIndexes();
  const actors = {};
  for (const [name, role] of Object.entries({
    admin: 'admin', coordinator: 'coordinator', phase72OtherCoordinator: 'coordinator', student: 'student', secondStudent: 'student',
  })) {
    actors[name] = await createUser({ fullName: 'Synthetic ' + name, email: name.toLowerCase() + '@example.test',
      password, college: 'Synthetic College A' }, role, 10);
  }
  server = createApp({ config }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  for (const path of ['/api/v1/health', '/api/v1/health/ready']) assert.equal((await fetch(baseUrl + path)).status, 200);
  const collection = await readJson('../../../postman/CodeCampus.postman_collection.json');
  const environment = await readJson('../../../postman/CodeCampus.local.postman_environment.json');
  const values = { baseUrl, frontendOrigin: config.corsOrigin, phase72FixtureMode: 'isolated' };
  for (const [name, actor] of Object.entries(actors)) {
    values[name + 'Email'] = actor.email;
    values[name + 'Password'] = password;
  }
  for (const [key, value] of Object.entries(values)) {
    const variable = environment.values.find((entry) => entry.key === key);
    assert.ok(variable, 'Missing fixture environment variable ' + key);
    variable.value = value;
  }
  const summary = await new Promise((resolve, reject) => {
    newman.run({ collection, environment, folder: ['Milestone 7.2'], reporters: [], timeoutRequest: 15000, timeoutScript: 15000 },
      (error, result) => error ? reject(error) : resolve(result));
  });
  const { requests, assertions, testScripts, prerequestScripts } = summary.run.stats;
  const failures = summary.run.failures.map(({ source, error }) => ({ request: source?.name, message: error.message }));
  console.info(JSON.stringify({ requests, assertions, testScripts, prerequestScripts, failures }, null, 2));
  const expected = collection.item.find(({ name }) => name === 'Milestone 7.2').item.reduce((sum, folder) => sum + folder.item.length, 0);
  assert.equal(requests.total, expected);
  for (const item of [requests, assertions, testScripts, prerequestScripts]) {
    assert.equal(item.failed, 0);
    assert.equal(item.pending, 0);
  }
  assert.equal(testScripts.total, expected);
  assert.equal(failures.length, 0);
  assert.equal(await Institution.countDocuments(), 2);
  assert.equal(await InstitutionMembership.countDocuments(), 4);
  assert.equal(await InstitutionMembership.countDocuments({ status: 'approved' }), 4);
  assert.equal(await Batch.countDocuments(), 3);
  assert.equal(await Batch.countDocuments({ status: 'archived' }), 1);
  assert.equal(await BatchMembership.countDocuments(), 2);
  const row = await BatchMembership.findOne({ studentId: actors.student.id });
  assert.equal(row.status, 'active');
  assert.equal(row.generation, 3);
  assert.equal(row.membershipGeneration, 2);
  assert.equal(await InstitutionalAudit.countDocuments(), 23);
  assert.equal(await Execution.countDocuments(), 0);
  assert.equal(await JudgeUsage.countDocuments(), 0);
  console.info('Database invariants verified: 2 institutions, 4 approved relationships, 3 batches (1 archived), 2 batch memberships, 23 audit events, 0 executions and 0 judge usage rows.');
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
