import assert from 'node:assert/strict';
import { fork, spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer, connect } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import mongoose from '../../server/node_modules/mongoose/index.js';
import '../../server/src/app.js';
import { readConfig } from '../../server/src/config/env.js';
import { createUser } from '../../server/src/services/auth.service.js';
import { Problem } from '../../server/src/models/problem.model.js';
import { Execution, JudgeUsage } from '../../server/src/models/execution.model.js';
import { beginCase, claimExecution, enqueue, recordCase } from '../../server/src/services/judge/queue.js';
import { executionResult } from '../../server/src/services/judge/providers.js';

const mongoPort = process.env.CODECAMPUS_TEST_MONGO_PORT;
const setName = process.env.CODECAMPUS_TEST_REPLICA_SET;
assert.ok(/^\d{4,5}$/.test(mongoPort ?? '') && Number(mongoPort) <= 65535);
assert.ok(setName === 'codecampus-ci' || setName === 'phase85');
const client = new mongoose.mongo.MongoClient(`mongodb://127.0.0.1:${mongoPort}/?directConnection=true`);
const dbName = `codecampus_ci_runtime_${randomUUID().replaceAll('-', '')}`;
const entry = fileURLToPath(new URL('../../server/src/index.js', import.meta.url));
const windows = process.platform === 'win32';
const children = new Set();
const sockets = new Set();
let forward = true;
const proxy = createServer((socket) => {
  if (!forward) return socket.destroy();
  const upstream = connect(Number(mongoPort), '127.0.0.1');
  for (const connection of [socket, upstream]) {
    sockets.add(connection);
    connection.on('error', () => connection.destroy());
    connection.on('close', () => {
      sockets.delete(connection);
      socket.destroy();
      upstream.destroy();
    });
  }
  socket.pipe(upstream).pipe(socket);
});

async function listen(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}

async function freePort() {
  const server = createServer();
  const port = await listen(server);
  await new Promise((resolve) => server.close(resolve));
  return port;
}

const secrets = {
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
};

function launch(environment, graceful = false) {
  const env = {
    // Inherit OS essentials only. No owner app configuration can reach the child.
    ...Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      ['PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE'].includes(key.toUpperCase()))),
    NODE_ENV: 'test', JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false',
    ...environment,
  };
  const options = { env, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true };
  const child = windows && graceful
    ? fork(entry, [], {
      ...options, stdio: [...options.stdio, 'ipc'],
      execArgv: ['--import', new URL('./windows-shutdown.mjs', import.meta.url).href],
    })
    : spawn(process.execPath, [entry], options);
  children.add(child);
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => { output += chunk.toString(); });
  }
  const done = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', (code, signal) => {
      children.delete(child);
      resolve({ code, signal, output });
    });
  });
  return { child, done, output: () => output };
}

async function waitForRuntime(runtime, predicate, message) {
  await waitFor(async () => {
    if (runtime.child.exitCode !== null || runtime.child.signalCode !== null) {
      throw new Error(`${message}: ${runtime.output()}`);
    }
    return predicate();
  }, message);
}

async function waitFor(predicate, message, timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs;
  do {
    if (await predicate()) return;
    await delay(250);
  } while (Date.now() < deadline);
  throw new Error(message);
}

async function status(port, path = 'health/ready') {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/${path}`, { signal: AbortSignal.timeout(1000) });
    return response.status;
  } catch {
    return 0;
  }
}

async function stop(runtime) {
  if (windows) runtime.child.send('shutdown');
  else runtime.child.kill('SIGTERM');
  const deadline = setTimeout(() => runtime.child.kill('SIGKILL'), 15000);
  const result = await runtime.done.finally(() => clearTimeout(deadline));
  assert.equal(result.code, 0);
  assert.match(result.output, /Shutdown complete/);
  for (const secret of Object.values(secrets)) assert.ok(!result.output.includes(secret));
  console.log(result.output.trim());
}

let owned = false;
try {
  await client.connect();
  const hello = await client.db('admin').command({ hello: 1 });
  assert.equal(hello.setName, setName);
  assert.equal(hello.isWritablePrimary, true);
  owned = true;
  const missing = await launch({ NODE_ENV: 'production' }).done;
  assert.equal(missing.code, 1);
  assert.match(missing.output, /JWT_ACCESS_SECRET/);
  assert.ok(!missing.output.includes('listening'));
  const insecure = await launch({ ...secrets, NODE_ENV: 'production', MONGODB_URI: 'mongodb://127.0.0.1:1/test',
    CORS_ORIGIN: 'https://example.test' }).done;
  assert.equal(insecure.code, 1);
  assert.match(insecure.output, /MONGODB_URI/);
  const isolated = await launch({ NODE_ENV: 'test' }).done;
  assert.equal(isolated.code, 1);
  assert.match(isolated.output, /JWT_ACCESS_SECRET/);
  console.log('Production and test configuration reject absent or insecure settings.');

  const occupied = createServer((socket) => socket.end('occupied'));
  // Match the application's wildcard bind, including Windows dual-stack behavior.
  occupied.listen(0);
  await once(occupied, 'listening');
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const started = performance.now();
      const runtime = launch({ ...secrets, PORT: String(occupied.address().port),
        MONGODB_URI: `mongodb://127.0.0.1:${mongoPort}/${dbName}?directConnection=true`,
        JUDGE_ENABLED: 'true', JUDGE_PROVIDER: 'mock' });
      let forced = false;
      const deadline = setTimeout(() => { forced = true; runtime.child.kill('SIGKILL'); }, 12500);
      const result = await runtime.done.finally(() => clearTimeout(deadline));
      const elapsedMs = Math.round(performance.now() - started);
      console.log(`Occupied port attempt ${attempt + 1}: exit=${result.code}, signal=${result.signal}, elapsed=${elapsedMs}ms, forced=${forced}`);
      console.log(result.output.trim());
      assert.equal(forced, false);
      assert.equal(result.code, 1);
      assert.equal(result.signal, null);
      assert.match(result.output, /Port is already in use/);
      assert.match(result.output, /Shutdown complete/);
      assert.doesNotMatch(result.output, /is listening|Connected successfully|Index provisioning complete|Worker started/);
      assert.deepEqual(await client.db(dbName).listCollections().toArray(), []);
      const response = await new Promise((resolve, reject) => {
        const socket = connect(occupied.address().port, '127.0.0.1');
        socket.once('data', (chunk) => { socket.destroy(); resolve(chunk.toString()); });
        socket.once('error', reject);
      });
      assert.equal(response, 'occupied');
    }
  } finally {
    await new Promise((resolve) => occupied.close(resolve));
  }

  const port = await freePort();
  const unavailable = launch({ ...secrets, PORT: String(port), MONGODB_URI: '' }, true);
  await waitForRuntime(unavailable, async () => await status(port, 'health') === 200, 'No-database liveness unavailable');
  assert.equal(await status(port), 503);
  await stop(unavailable);
  assert.equal(await status(port, 'health'), 0);

  const proxyPort = await listen(proxy);
  const config = { ...secrets, PORT: String(port),
    MONGODB_URI: `mongodb://127.0.0.1:${proxyPort}/${dbName}?directConnection=true` };
  forward = false;
  const failed = launch(config, true);
  await waitForRuntime(failed, () => failed.output().includes('Initial connection failed'), 'Expected connection failure');
  assert.equal(await status(port, 'health'), 200);
  assert.equal(await status(port), 503);
  await stop(failed);

  forward = true;
  const running = launch({ ...config, JUDGE_ENABLED: 'true', JUDGE_PROVIDER: 'mock' }, true);
  await waitForRuntime(running, async () => await status(port) === 200, 'Database/index readiness unavailable');
  assert.match(running.output(), /Index provisioning complete/);
  assert.match(running.output(), /Worker started/);
  const db = client.db(dbName);
  let indexes = 0;
  for (const model of Object.values(mongoose.models)) {
    const actual = await db.collection(model.collection.name).indexes();
    for (const [key] of model.schema.indexes()) {
      assert.ok(actual.some((index) => JSON.stringify(index.key) === JSON.stringify(key)), `Missing index for ${model.modelName}`);
      indexes++;
    }
  }
  console.log(`Provisioned ${indexes} declared indexes across ${Object.keys(mongoose.models).length} models before readiness.`);
  forward = false;
  for (const socket of sockets) socket.destroy();
  await waitFor(async () => await status(port) === 503, 'Disconnect did not invalidate readiness');
  assert.equal(await status(port, 'health'), 200);
  forward = true;
  await waitFor(async () => await status(port) === 200, 'Reconnect did not restore readiness');
  await stop(running);
  assert.equal(await status(port, 'health'), 0);

  // Persist the same ledger state left by an interrupted dispatch, with another job queued.
  await mongoose.connect(`mongodb://127.0.0.1:${mongoPort}/${dbName}?directConnection=true`);
  const judgeConfig = readConfig({ ...secrets, NODE_ENV: 'test', JUDGE_ENABLED: 'true', JUDGE_PROVIDER: 'mock' }).judge;
  const actors = [];
  for (const role of ['admin', 'student', 'student']) {
    actors.push(await createUser({ fullName: 'Synthetic runtime actor',
      email: `runtime-${actors.length}@example.test`, password: randomBytes(20).toString('hex') }, role, 10));
  }
  const problem = await Problem.create({
    problemNumber: 1, title: 'Synthetic runtime problem', slug: 'runtime-problem', difficulty: 'easy',
    status: 'published', revision: 1, topics: ['arrays'], description: 'Synthetic fixture',
    starterCode: { java: 'class Main {}' }, createdBy: actors[0].id, updatedBy: actors[0].id,
  });
  const jobs = [];
  for (const actor of actors.slice(1)) {
    jobs.push(await enqueue({ config: judgeConfig, userId: actor.id, slug: problem.slug, type: 'custom-run',
      key: 'runtime-recovery', body: { language: 'java', sourceCode: 'class Main {}', stdin: 'synthetic' } }));
  }
  const interrupted = await claimExecution(judgeConfig);
  assert.equal(await beginCase(interrupted, judgeConfig), 'ready');
  await Execution.updateOne({ _id: interrupted._id }, { leaseExpiresAt: new Date(0) });
  const pending = jobs.find((job) => String(job._id) !== String(interrupted._id));
  const resumed = launch({ ...config, JUDGE_ENABLED: 'true', JUDGE_PROVIDER: 'mock' }, true);
  await waitForRuntime(resumed, async () => await status(port) === 200, 'Restart worker readiness unavailable');
  await waitFor(async () => (await Execution.findById(pending._id).lean())?.status === 'completed', 'Queued work did not resume');
  const failedJob = await Execution.findById(interrupted._id).lean();
  assert.equal(failedJob.status, 'failed');
  assert.equal(failedJob.verdict, 'judge_error');
  assert.equal(await recordCase(interrupted, executionResult('success'), { verdict: 'accepted' }, true), false);
  const ledger = await JudgeUsage.findById(interrupted.budgetKey).lean();
  assert.deepEqual([ledger.reserved, ledger.uncertain, ledger.consumed], [0, 1, 1]);
  await stop(resumed);
  await mongoose.disconnect();
  console.log('Restart recovered the expired ambiguous dispatch, fenced stale settlement and completed queued work; credits reserved/uncertain/consumed = 0/1/1.');

  const restarted = launch(config, true);
  await waitForRuntime(restarted, async () => await status(port) === 200, 'Restart readiness unavailable');
  assert.match(restarted.output(), /Worker disabled/);
  await stop(restarted);
  assert.equal(await status(port, 'health'), 0);
  console.log(`Runtime checks passed (${windows ? 'Windows signal handler via IPC' : 'OS SIGTERM'}).`);
} finally {
  for (const child of children) child.kill('SIGKILL');
  for (const socket of sockets) socket.destroy();
  if (proxy.listening) await new Promise((resolve) => proxy.close(resolve));
  await mongoose.disconnect();
  if (owned) await client.db(dbName).dropDatabase();
  await client.close();
}
