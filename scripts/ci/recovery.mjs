import assert from 'node:assert/strict';
import { fork, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import mongoose from '../../server/node_modules/mongoose/index.js';

async function fingerprint(db) {
  const result = {};
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  for (const { name } of collections.sort((a, b) => a.name.localeCompare(b.name))) {
    const collection = db.collection(name);
    const documents = await collection.find().sort({ _id: 1 }).toArray();
    const indexes = await collection.indexes();
    result[name] = {
      count: documents.length,
      documents: createHash('sha256').update(mongoose.mongo.BSON.EJSON.stringify(documents, { relaxed: false })).digest('hex'),
      indexes: indexes.sort((a, b) => a.name.localeCompare(b.name)).map(({ ns, ...index }) => index),
    };
  }
  return result;
}

async function smoke(entry, mongoUri, student, password, attemptId) {
  const listener = createServer();
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const port = listener.address().port;
  await new Promise((done) => listener.close(done));
  const origin = 'http://127.0.0.1:5198';
  const child = fork(entry, [], {
    env: {
      ...Object.fromEntries(Object.entries(process.env).filter(([key]) =>
        ['PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE'].includes(key.toUpperCase()))),
      NODE_ENV: 'test', PORT: String(port), MONGODB_URI: mongoUri, CORS_ORIGIN: origin,
      JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
      BCRYPT_SALT_ROUNDS: '10', JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false',
    },
    execArgv: process.platform === 'win32' ? ['--import', new URL('./windows-shutdown.mjs', import.meta.url).href] : [],
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  const exited = once(child, 'exit');
  try {
    const api = `http://127.0.0.1:${port}/api/v1`;
    for (let attempt = 0; attempt < 120; attempt++) {
      const response = await fetch(`${api}/health/ready`, { signal: AbortSignal.timeout(1000) }).catch(() => null);
      if (response?.status === 200) break;
      assert.equal(child.exitCode, null, 'Smoke process stopped unexpectedly');
      if (attempt === 119) throw new Error('Release did not become ready');
      await delay(250);
    }
    const login = await fetch(`${api}/auth/login`, {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: student.email, password }),
    });
    assert.equal(login.status, 200);
    const token = (await login.json()).data.accessToken;
    const result = await fetch(`${api}/student/assessment-attempts/${attemptId}/result`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(result.status, 200);
    const body = await result.json();
    assert.equal(body.success, true);
    assert.equal(result.headers.get('cache-control'), 'no-store');
    // The API reports the wall clock independently of its immutable result payload.
    assert.ok(Number.isFinite(Date.parse(body.data.serverTime)));
    assert.ok(Number.isFinite(Date.parse(body.data.result.serverTime)));
    const { serverTime, result: { serverTime: resultTime, ...record }, ...other } = body.data;
    return { ...other, result: record };
  } finally {
    if (child.exitCode === null) {
      if (process.platform === 'win32') child.send('shutdown');
      else child.kill('SIGTERM');
      const timeout = setTimeout(() => child.kill('SIGKILL'), 12000);
      try {
        const [code] = await exited;
        assert.equal(code, 0, 'Release shutdown failed');
      } finally {
        clearTimeout(timeout);
      }
    }
  }
}

export async function rehearseRecovery({ dbName, port, student, password, attemptId }) {
  const expected = process.env.CODECAMPUS_TEST_REPLICA_SET;
  assert.match(dbName, /^codecampus_phase75_postman_[a-f0-9]{16}$/);
  assert.ok(expected === 'phase85' || expected === 'codecampus-ci');
  assert.ok(/^\d{4,5}$/.test(port) && Number(port) <= 65535);
  const source = mongoose.connection.db;
  const hello = await source.admin().command({ hello: 1 });
  assert.equal(hello.setName, expected);
  assert.equal(hello.isWritablePrimary, true);
  assert.deepEqual(hello.hosts, [`127.0.0.1:${port}`]);
  assert.equal(source.databaseName, dbName);
  const destination = `${dbName}_restore`;
  const client = mongoose.connection.getClient();
  const restored = client.db(destination);
  assert.equal((await restored.listCollections().toArray()).length, 0);
  const toolsPath = process.env.CODECAMPUS_DATABASE_TOOLS_DIR;
  const previous = process.env.CODECAMPUS_PREVIOUS_ENTRY;
  assert.ok(toolsPath && previous, 'Select the database tools and an isolated previous release entry');
  await mkdir('.cache', { recursive: true });
  const folder = await mkdtemp(resolve('.cache', 'recovery-'));
  const archive = join(folder, 'synthetic.archive.gz');
  const uri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
  const targetUri = `mongodb://127.0.0.1:${port}/${destination}?directConnection=true`;
  try {
    const before = await fingerprint(source);
    for (const name of ['users', 'institutions', 'assessments', 'assessmentattempts',
      'assessmentresults', 'assessmentproblemsnapshots', 'assessmentrosters', 'executions', 'judgeusages']) {
      assert.ok(before[name]?.count > 0, `Missing representative fixture ${name}`);
    }
    const suffix = process.platform === 'win32' ? '.exe' : '';
    for (const [tool, args] of [
      ['mongodump', ['--uri', uri, '--db', dbName, '--archive=' + archive, '--gzip']],
      ['mongorestore', ['--uri', uri, '--archive=' + archive, '--gzip', '--nsInclude', dbName + '.*',
        '--nsFrom', dbName + '.*', '--nsTo', destination + '.*']],
    ]) {
      const result = spawnSync(join(toolsPath, tool + suffix), args, { stdio: 'inherit', timeout: 120000 });
      assert.equal(result.status, 0, `${tool} failed`);
    }
    const after = await fingerprint(restored);
    assert.deepEqual(after, before);
    console.log('Verified restored collection counts, full BSON document hashes and index definitions:',
      JSON.stringify(Object.fromEntries(Object.entries(before).map(([name, value]) =>
        [name, { documents: value.count, indexes: value.indexes.length }]))));
    console.log('Synthetic backup SHA256:', createHash('sha256').update(await readFile(archive)).digest('hex'));
    const candidate = fileURLToPath(new URL('../../server/src/index.js', import.meta.url));
    const current = await smoke(candidate, targetUri, student, password, attemptId);
    const rollback = await smoke(resolve(previous), targetUri, student, password, attemptId);
    assert.equal(createHash('sha256').update(JSON.stringify(rollback)).digest('hex'),
      createHash('sha256').update(JSON.stringify(current)).digest('hex'));
    const immutable = await fingerprint(restored);
    for (const name of ['assessments', 'assessmentattempts', 'assessmentresults', 'assessmentproblemsnapshots',
      'assessmentrosters', 'executions', 'judgeusages']) assert.deepEqual(immutable[name], before[name]);
    console.log('Candidate and previous release login and own released result agree; immutable assessment and credit records preserved.');
  } finally {
    await restored.dropDatabase();
    await rm(folder, { recursive: true, force: true });
  }
}
