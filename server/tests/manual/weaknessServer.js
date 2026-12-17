import { once } from 'node:events';
import { createInterface } from 'node:readline';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { Execution } from '../../src/models/execution.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { User } from '../../src/models/user.model.js';
import { createUser } from '../../src/services/auth.service.js';
import { authEnvironment } from '../helpers/authConfig.js';
import { addExcludedWeaknessFixtures, createWeaknessFixtures, weaknessFixturePassword } from '../helpers/weaknessFixtures.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
if (!/^\d{4,5}$/.test(port ?? '') || Number(port) > 65535) throw new Error('Set CODECAMPUS_TEST_MONGO_PORT to a disposable loopback replica set port.');
const dbName = `codecampus_weakness_manual_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', JUDGE_ENABLED: 'false' });
let server;
let disposableDatabase = false;

try {
  await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 4000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName || !hello.isWritablePrimary) throw new Error('The loopback database must be a replica-set primary.');
  disposableDatabase = true;
  await Promise.all([User.createIndexes(), Problem.createIndexes(), Execution.createIndexes()]);
  const admin = await createUser({
    fullName: 'Synthetic Catalog Owner', email: 'weakness-owner@example.test', password: weaknessFixturePassword,
  }, 'admin', 10);
  const { actors, problems } = await createWeaknessFixtures(admin.id);
  await addExcludedWeaknessFixtures(actors.weak, problems[0]);
  server = createApp({ config }).listen(5096, '127.0.0.1');
  await once(server, 'listening');
  console.info('Weakness fixtures are available at http://127.0.0.1:5096. Press Enter or Ctrl+C to stop.');
  const input = createInterface({ input: process.stdin });
  await new Promise((resolve) => {
    input.once('line', resolve);
    input.once('SIGINT', resolve);
    input.once('close', resolve);
    process.once('SIGINT', resolve);
    process.once('SIGTERM', resolve);
  });
  input.close();
} finally {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  if (disposableDatabase && mongoose.connection.name === dbName && mongoose.connection.readyState === 1) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
}
