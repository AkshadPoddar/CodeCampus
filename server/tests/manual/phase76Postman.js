import assert from 'node:assert/strict';
import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { User } from '../../src/models/user.model.js';
import { issueAccessToken } from '../../src/services/token.service.js';
import { authEnvironment } from '../helpers/authConfig.js';
import { analyticsIndexes, analyticsNow, createAnalyticsFixtures, readAnalyticsFacts } from '../helpers/coordinatorAnalyticsFixtures.js';

const require = createRequire(import.meta.url);
const newman = require(process.env.CODECAMPUS_NEWMAN_MODULE || '../../../.cache/phase4/postman-runner/node_modules/newman');
const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Choose disposable loopback port');
const dbName = 'codecampus_phase76_postman_' + randomBytes(8).toString('hex');
const uri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: 'http://127.0.0.1:5198', JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'false' });
const password = randomBytes(18).toString('hex');
const readJson = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
let server, disposable = false;
try {
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary && hello.hosts.every((host) => host === `127.0.0.1:${port}`), 'Require isolated writable loopback replica');
  disposable = true;
  await analyticsIndexes();
  const fixture = await createAnalyticsFixtures();
  const { actors } = fixture;
  await User.updateOne({ _id: actors.coordinator._id }, { passwordHash: await bcrypt.hash(password, 10) });
  const app = createApp({ config, logger: { info() {}, error() {}, warn() {} } });
  app.locals.assessmentClock = () => analyticsNow;
  server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const collection = await readJson('../../../postman/CodeCampus.postman_collection.json');
  const environment = await readJson('../../../postman/CodeCampus.local.postman_environment.json');
  const values = { baseUrl, frontendOrigin: config.corsOrigin, coordinatorEmail: actors.coordinator.email, coordinatorPassword: password,
    studentAccessToken: issueAccessToken(config, actors.alice.id), phase76RevokedAccessToken: issueAccessToken(config, actors.stale.id),
    phase76InactiveAccessToken: issueAccessToken(config, actors.suspended.id), phase76FixtureMode: 'isolated', phase76InstitutionId: fixture.org.id,
    phase76EmptyInstitutionId: fixture.emptyOrg.id, phase76ForeignInstitutionId: fixture.foreignOrg.id, phase76BatchId: fixture.batch.id,
    phase76ArchivedBatchId: fixture.archivedBatch.id, phase76ForeignBatchId: fixture.foreignBatch.id, phase76StudentId: actors.alice.id,
    phase76ForeignStudentId: actors.foreign.id, phase76FormerStudentId: actors.former.id, phase76From: fixture.events['Simulated historical'].endAt.toISOString(),
    phase76To: fixture.events['Verified fixture'].endAt.toISOString() };
  for (const [key, value] of Object.entries(values)) {
    const variable = environment.values.find((entry) => entry.key === key); assert.ok(variable, 'Missing fixture variable ' + key); variable.value = value;
  }
  const before = await readAnalyticsFacts();
  const folder = collection.item.find(({ name }) => name === 'Coordinator Analytics'); assert.ok(folder);
  const summary = await new Promise((resolve, reject) => newman.run({ collection, environment, folder: [folder.name], reporters: [], timeoutRequest: 15000, timeoutScript: 15000 },
    (error, result) => error ? reject(error) : resolve(result)));
  const stats = Object.fromEntries(['requests', 'assertions', 'testScripts', 'prerequestScripts'].map((name) => [name, summary.run.stats[name]]));
  const failures = summary.run.failures.map(({ source, error }) => ({ request: source?.name, message: error.message }));
  console.info(JSON.stringify({ ...stats, failures }, null, 2));
  assert.equal(stats.requests.total, folder.item.length); assert.equal(stats.testScripts.total, folder.item.length);
  for (const stat of Object.values(stats)) { assert.equal(stat.failed, 0); assert.equal(stat.pending, 0); }
  assert.equal(failures.length, 0);
  const after = await readAnalyticsFacts();
  // The one login updates its own last-login timestamp. All analytics requests must be read-only.
  for (const snapshot of [before, after]) {
    const coordinator = snapshot.users.find(({ _id }) => _id.equals(actors.coordinator._id));
    delete coordinator.lastLoginAt; delete coordinator.updatedAt;
  }
  assert.deepEqual(after, before);
  console.info('Verified immutable assessment, roster, attempt, snapshot, result, execution, judge usage, revision, placement track and planner facts; zero live calls. Counts:', JSON.stringify(Object.fromEntries(Object.entries(after).map(([name, rows]) => [name, rows.length]))));
} finally {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
