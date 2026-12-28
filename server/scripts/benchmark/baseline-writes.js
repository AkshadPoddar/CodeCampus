import assert from 'node:assert/strict';
import { readFile, appendFile, writeFile } from 'node:fs/promises';
import { createHash, randomBytes } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { once } from 'node:events';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { issueAccessToken } from '../../src/services/token.service.js';
import { createMockProvider, executionResult } from '../../src/services/judge/providers.js';
import { startJudgeWorker } from '../../src/workers/judge.worker.js';
import { initializeJudge, claimExecution } from '../../src/services/judge/queue.js';
import { judgeExecution } from '../../src/workers/judge.worker.js';
import { budgetWindow } from '../../src/services/judge/budget.js';
import { mutateTodayPlan } from '../../src/services/planning/plans.js';
import { createAssessment } from '../../src/services/assessments/authoring.js';
import { publishAssessment } from '../../src/services/assessments/lifecycle.js';
import { Assessment } from '../../src/models/assessment.model.js';
import { AssessmentResult } from '../../src/models/assessmentResult.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { Execution, JudgeUsage } from '../../src/models/execution.model.js';

const [root, selected, run = 'stage-b'] = process.argv.slice(2);
const evidence = path.resolve(root);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.ok(['planner', 'queue', 'assessment_queue'].includes(selected));
const output = path.join(evidence, run);
assert.equal(path.dirname(output), evidence);
assert.match(path.basename(output), /^stage-b(?:-[a-z0-9-]+)?$/);
const owner = JSON.parse((await readFile(evidence + '/ownership.json', 'utf8')).replace(/^\uFEFF/, ''));
const fixtures = JSON.parse(await readFile(evidence + '/fixtures.json', 'utf8'));
const fixture = fixtures.scenarios[selected];
const setup = JSON.parse(await readFile(new URL('./measurement.json', import.meta.url), 'utf8'));
const snapshotHashes = JSON.parse(await readFile(evidence + '/snapshot-hashes.json', 'utf8'));
const text = await readFile(evidence + '/snapshot-' + selected + '.ejson', 'utf8');
assert.equal(createHash('sha256').update(text).digest('hex'), snapshotHashes[selected]);
const snapshot = mongoose.mongo.BSON.EJSON.parse(text);
assert.equal(owner.port, 27984); assert.equal(owner.set, 'phase83bench');
assert.equal(owner.data, path.resolve('.cache', 'phase83-mongo-' + owner.run));
const dbName = `b83_${owner.run}_stageb_${selected}`;
const uri = `mongodb://127.0.0.1:27984/${dbName}?directConnection=true`;
const keys = { JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex') };
const config = readConfig({ ...(selected === 'planner' ? setup.readConfig : setup.queueConfig), ...keys, PORT: '50984', MONGODB_URI: uri, CORS_ORIGIN: setup.corsOrigin });
let owned = false;
let server;
let stop;
let current;
let pollProbes = 0;
let queuedClaims = 0;
let peakRss = process.memoryUsage().rss;
const sampler = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss); }, 250);
let database;
async function start() {
  await mongoose.connect(uri, { monitorCommands: true, autoCreate: false, autoIndex: false, serverSelectionTimeoutMS: 5000 });
  database = mongoose.connection.db;
  const admin = database.admin();
  const hello = await admin.command({ hello: 1 });
  const { parsed } = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(hello.setName, owner.set); assert.equal(hello.isWritablePrimary, true);
  assert.deepEqual(hello.hosts, ['127.0.0.1:27984']); assert.equal(parsed.storage.dbPath, owner.data);
  assert.equal(parsed.net.bindIp, '127.0.0.1'); assert.equal(parsed.net.port, 27984);
  assert.equal((await admin.command({ serverStatus: 1 })).pid, owner.pid);
  const inventory = (await admin.command({ listDatabases: 1, nameOnly: true })).databases.map(row => row.name).sort();
  assert.deepEqual(inventory, ['admin', 'config', 'local', ...Object.values(fixtures.scenarios).map(v => v.dbName)].sort());
  assert.equal((await database.listCollections().toArray()).length, 0);
  owned = true;
  for (const [name, { indexes, documents }] of Object.entries(snapshot)) {
    await database.createCollection(name);
    const collection = database.collection(name);
    for (const { key, v, ...options } of indexes.filter(i => i.name !== '_id_')) await collection.createIndex(key, options);
    if (documents.length) await collection.insertMany(documents);
    assert.equal(await collection.countDocuments(), fixture.collections[name].count);
  }
  mongoose.connection.getClient().on('commandStarted', ({ commandName, command }) => {
    if (current) current[commandName] = (current[commandName] ?? 0) + 1;
    if (commandName === 'find' && command.find === 'executions') {
      if (command.filter?.status?.$in?.includes('queued') && command.filter.status.$in.includes('running')) pollProbes++;
      if (command.filter?.status === 'queued' && command.filter.provider === 'mock') queuedClaims++;
    }
  });
}
function begin() {
  current = {};
  pollProbes = 0;
  queuedClaims = 0;
  peakRss = process.memoryUsage().rss;
  return { at: performance.now(), cpu: process.cpuUsage() };
}
function end(timer) {
  const usage = process.cpuUsage(timer.cpu);
  const result = { elapsedMs: performance.now() - timer.at, commands: current, pollProbes, queuedClaims, cpuMicros: usage.user + usage.system, peakRss: Math.max(peakRss, process.memoryUsage().rss) };
  current = null;
  return result;
}
async function log(data) {
  await appendFile(output + '/' + selected + '.jsonl', JSON.stringify({ at: new Date(), ...data }) + '\n');
}
async function planner() {
  const ownerId = new mongoose.Types.ObjectId(fixture.expected.actors.student);
  const originalUser = snapshot.users.documents.find(row => String(row._id) === String(ownerId));
  const originalPlans = snapshot.dailyStudyPlans.documents.filter(row => String(row.studentId) === String(ownerId));
  const clockTime = new Date(setup.referenceClock);
  const clock = () => clockTime;
  const reset = async () => {
    await database.collection('users').replaceOne({ _id: ownerId }, originalUser);
    const collection = database.collection('dailyStudyPlans');
    await collection.deleteMany({ studentId: ownerId });
    await collection.insertMany(originalPlans);
  };
  for (const operation of ['generate', 'refresh', 'replay']) {
    for (let block = 0; block < setup.samples.blocks; block++) {
      for (let index = 0; index < setup.samples.warmupPerBlock + setup.samples.measuredPerBlock; index++) {
        await reset();
        let prior;
        if (operation !== 'generate') prior = await mutateTodayPlan(String(ownerId), { clock });
        const timer = begin();
        const result = await mutateTodayPlan(String(ownerId), operation === 'refresh'
          ? { refresh: true, expectedVersion: prior.data.plan.planVersion, clock: () => new Date(+clockTime + 120000) }
          : { clock });
        const metrics = end(timer);
        assert.equal(result.created, operation === 'generate');
        assert.ok(result.data.plan);
        assert.equal(await database.collection('dailyStudyPlans').countDocuments({ studentId: ownerId }), originalPlans.length + 1);
        if (operation === 'refresh') assert.equal(result.data.plan.planVersion, prior.data.plan.planVersion + 1);
        if (operation === 'replay') assert.equal(result.data.plan.planVersion, prior.data.plan.planVersion);
        await log({ operation, block, warmup: index < setup.samples.warmupPerBlock, status: 'ok', version: result.data.plan.planVersion, ...metrics });
      }
      console.log('Planner', operation, 'block', block + 1);
    }
  }
  await reset();
  const race = await Promise.all([mutateTodayPlan(String(ownerId), { clock }), mutateTodayPlan(String(ownerId), { clock })]);
  assert.equal(race.filter(row => row.created).length, 1);
  assert.equal(await database.collection('dailyStudyPlans').countDocuments({ studentId: ownerId }), originalPlans.length + 1);
  await log({ operation: 'simultaneous-generation', created: race.map(row => row.created), ownerPlanCount: originalPlans.length + 1 });
  await reset();
  const app = createApp({ config });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  assert.equal((await fetch(base + '/health/ready')).status, 200);
  let timer = begin();
  const generated = await request('student', '/student/study-plan/today/generate', { method: 'POST', body: {} });
  assert.equal(generated.status, 201);
  await log({ operation: 'http-generate', status: generated.status, responseBytes: generated.bytes, ...end(timer) });
  timer = begin();
  const replay = await request('student', '/student/study-plan/today/generate', { method: 'POST', body: {} });
  assert.equal(replay.status, 200); assert.equal(replay.data.plan.id, generated.data.plan.id);
  await log({ operation: 'http-replay', status: replay.status, responseBytes: replay.bytes, ...end(timer) });
  await reset();
  const prior = await mutateTodayPlan(String(ownerId), { clock: () => new Date(Date.now() - 120000) });
  timer = begin();
  const refreshed = await request('student', '/student/study-plan/today/refresh', { method: 'POST', body: { expectedVersion: prior.data.plan.planVersion } });
  assert.equal(refreshed.status, 200); assert.equal(refreshed.data.plan.planVersion, prior.data.plan.planVersion + 1);
  await log({ operation: 'http-refresh', status: refreshed.status, responseBytes: refreshed.bytes, ...end(timer) });
  await reset();
}
const tokens = Object.fromEntries(Object.entries(fixture.expected.actors).map(([name, actor]) => [name, issueAccessToken(config, String(actor))]));
let base;
async function request(actor, route, { method = 'GET', body, key } = {}) {
  const start = performance.now();
  const response = await fetch(base + route, { method, headers: { Authorization: 'Bearer ' + tokens[actor],
    ...(body ? { 'Content-Type': 'application/json' } : {}), ...(key ? { 'Idempotency-Key': key } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const raw = await response.text();
  const payload = JSON.parse(raw);
  return { status: response.status, elapsedMs: performance.now() - start, bytes: Buffer.byteLength(raw), data: payload.data, code: payload.code, retryAfter: response.headers.get('retry-after'), rateLimit: response.headers.get('ratelimit') };
}
async function queue() {
  assert.equal(config.judge.provider, 'mock');
  await initializeJudge();
  const app = createApp({ config });
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  assert.equal((await fetch(base + '/health/ready')).status, 200);
  const problem = await Problem.findOne({ slug: 'bench-1' }).lean();
  assert.ok(problem);
  const providerSamples = [];
  const provider = createMockProvider(async ({ stdin }) => {
    const started = performance.now();
    await sleep(10);
    providerSamples.push(performance.now() - started);
    return executionResult('success', { stdout: stdin, providerRequestSucceeded: true, exitCode: 0 });
  });
  const logger = { info() {}, warn(message) { console.log(message); }, error(message) { console.log(message); } };
  const worker = () => startJudgeWorker(config.judge, { databaseReady: () => true, logger, provider });
  const assessment = selected === 'assessment_queue';
  const preserved = {};
  const mutable = assessment ? ['executions', 'judgeusages', 'judgegates', 'assessmentattempts', 'assessmentrosters', 'assessments', 'assessmentresults', 'institutionalaudits', 'problems', 'users', 'institutions'] : ['executions', 'judgeusages', 'judgegates', 'problems'];
  for (const name of mutable) preserved[name] = await database.collection(name).find().toArray();
  let event;
  if (assessment) {
    event = await Assessment.findById(fixture.expected.events.open.id).select('+budget').lean();
    // If the original window elapsed, republish an identical legal four-owner event in this disposable clone.
    if (+event.endAt < Date.now() + 600000 || budgetWindow('mock', new Date()).key !== event.budget?.windowKey) {
      for (const name of ['assessments', 'assessmentattempts', 'assessmentrosters', 'assessmentresults', 'judgeusages', 'institutionalaudits']) await database.collection(name).deleteMany({});
      const anchor = new Date();
      const actor = { id: fixture.expected.actors.coordinator, role: 'coordinator' };
      for (const [kind, startAt] of [['open', new Date(+anchor - 300000)], ['upcoming', new Date(+anchor + 86400000)]]) {
        const endAt = new Date(+startAt + 7200000);
        const draft = await createAssessment(actor, fixture.expected.institution, { title: 'Synthetic ' + kind, instructions: 'Read and echo the integer.',
          startAt, endAt, durationMinutes: 30, problems: [{ problemId: String(problem._id), points: 100 }], eligibility: { policy: 'students', studentIds: Array.from({ length: 4 }, (_, i) => fixture.expected.actors['queue-' + i]), batchIds: [] }, participationLimit: 4, submissionsPerProblem: 1, sampleRunsPerProblem: 0 });
        const published = await publishAssessment(actor, fixture.expected.institution, draft.id, { version: draft.version }, config.judge, 'test', { clock: () => new Date(+startAt - 60000) });
        if (kind === 'open') event = await Assessment.findById(published.id).select('+budget').lean();
        await log({ operation: 'republished-equivalent-window', kind, startAt, endAt, participantCount: 4 });
      }
      for (const name of mutable) preserved[name] = await database.collection(name).find().toArray();
    }
  }
  const reset = async () => {
    if (stop) { await stop(); stop = null; }
    for (const name of mutable) {
      const coll = database.collection(name);
      await coll.deleteMany({});
      if (preserved[name].length) await coll.insertMany(preserved[name]);
    }
  };
  const source = { language: 'java', sourceCode: 'class Main { public static void main(String[] args) {} }' };
  let nextId = 0;
  let lifecycleWindow = 0;
  let lifecycleCalls = 0;
  async function batch(concurrency, block, warmup, amount) {
    await reset();
    const owners = Array.from({ length: amount }, (_, i) => 'queue-' + i);
    const attempts = {};
    if (assessment) {
      // The latest first-start timestamp conservatively covers all four independent account windows.
      if (lifecycleCalls >= 10) {
        await sleep(Math.max(0, lifecycleWindow + 62000 - Date.now()));
        lifecycleCalls = 0;
      }
      for (const actor of owners) {
        let started = await request(actor, '/student/assessments/' + event._id + '/start', { method: 'POST', body: {} });
        while (started.status === 429 && started.retryAfter && Number(started.retryAfter) <= 60) {
          await log({ operation: 'lifecycle-rate-limit', actor, status: started.status, retryAfter: started.retryAfter });
          await sleep(Number(started.retryAfter) * 1000 + 1000);
          started = await request(actor, '/student/assessments/' + event._id + '/start', { method: 'POST', body: {} });
        }
        if (started.status !== 201) await log({ operation: 'unexpected-start', actor, status: started.status, code: started.code });
        assert.equal(started.status, 201);
        attempts[actor] = started.data.attempt.id ?? started.data.attempt.attemptId;
        assert.ok(attempts[actor]);
      }
      if (lifecycleCalls === 0) lifecycleWindow = Date.now();
      lifecycleCalls += 2;
    }
    const timer = begin();
    const emptyStatus = await request('queue-0', '/judge/status?slug=bench-1');
    assert.equal(emptyStatus.status, 200);
    const admissions = [];
    async function admit(actor, key = 'stageb-' + (++nextId) + '-' + actor, retry = false) {
      const route = assessment ? '/student/assessment-attempts/' + attempts[actor] + '/submit' : '/problems/bench-1/submit';
      const result = await request(actor, route, { method: 'POST', body: assessment ? { ...source, problemId: String(problem._id) } : source, key });
      const id = assessment ? result.data?.job?.executionId ?? result.data?.job?.id : result.data?.submissionId;
      return { actor, route, key, id, status: result.status, elapsedMs: result.elapsedMs, bytes: result.bytes, code: result.code, retry };
    }
    for (let i = 0; i < owners.length; i += concurrency) admissions.push(...await Promise.all(owners.slice(i, i + concurrency).map(actor => admit(actor))));
    const initialAccepted = admissions.filter(row => row.status === 202 && row.id);
    const blocked = admissions.filter(row => row.status !== 202);
    assert.equal(initialAccepted.length, assessment ? 1 : amount);
    assert.ok(blocked.every(row => assessment && row.status === 409 && row.code === 'capacity_unavailable'));
    const acceptedAt = performance.now();
    const initial = await Execution.countDocuments({ status: 'queued' });
    assert.equal(initial, assessment ? 1 : amount);
    assert.equal(await Execution.countDocuments({ status: 'running' }), 0);
    const providerStart = providerSamples.length;
    stop = worker();
    async function settle(ids) {
      const deadline = Date.now() + 60000;
      do {
        const jobs = await Execution.find({ _id: { $in: ids } }).lean();
        if (jobs.length === ids.length && jobs.every(job => ['completed', 'failed', 'cancelled'].includes(job.status))) {
          assert.ok(jobs.every(job => job.status === 'completed'), 'Unexpected terminal job state');
          return jobs;
        }
        await sleep(200);
      } while (Date.now() < deadline);
      throw new Error('Mock jobs did not settle within the bounded window');
    }
    let jobs = await settle(initialAccepted.map(row => row.id));
    for (const row of blocked) {
      const retry = await admit(row.actor, row.key, true);
      admissions.push(retry);
      assert.equal(retry.status, 202); assert.ok(retry.id);
      jobs.push(...await settle([retry.id]));
    }
    await stop(); stop = null;
    const completionElapsedMs = performance.now() - acceptedAt;
    assert.equal(jobs.length, amount);
    const statuses = [];
    for (const row of admissions.filter(row => row.status === 202)) {
      const route = assessment ? '/student/assessment-attempts/' + attempts[row.actor] + '/executions/' + row.id : '/submissions/' + row.id;
      const status = await request(row.actor, route);
      assert.equal(status.status, 200);
      statuses.push({ actor: row.actor, elapsedMs: status.elapsedMs, status: status.status, bytes: status.bytes });
    }
    const accounting = await JudgeUsage.findById(budgetWindow('mock', new Date()).key).lean();
    assert.equal(accounting.consumed, amount * 2);
    assert.equal(accounting.reserved, assessment ? (4 - amount) * 2 : 0);
    assert.equal(accounting.uncertain, 0);
    const data = jobs.map(job => ({ id: String(job._id), status: job.status, verdict: job.verdict, totalCases: job.totalCases, executedCases: job.executedCases,
      waitMs: +job.startedAt - +job.createdAt, completionMs: +job.completedAt - +job.createdAt }));
    assert.ok(data.every(row => row.totalCases === 2 && row.executedCases === 2 && row.verdict === 'accepted'));
    const metrics = end(timer);
    await log({ operation: 'burst', concurrency, block, warmup, amount, emptyStatus: emptyStatus.status, admissions, statuses, initial, completionElapsedMs, jobs: data,
      providerMs: providerSamples.slice(providerStart), accounting: { reserved: accounting.reserved, consumed: accounting.consumed, uncertain: accounting.uncertain }, ...metrics });
    if (assessment) {
      const finish = await Promise.all(owners.map(actor => request(actor, '/student/assessment-attempts/' + attempts[actor] + '/finish', { method: 'POST', body: {} })));
      assert.ok(finish.every(result => result.status === 200));
      await log({ operation: 'finish', concurrency, block, warmup, status: finish.map(result => result.status), elapsedMs: finish.map(result => result.elapsedMs) });
    }
  }
  await reset();
  const idleTimer = begin();
  stop = worker(); await sleep(3200); await stop(); stop = null;
  await log({ operation: 'idle-worker', ...end(idleTimer) });
  for (const concurrency of setup.samples.concurrency) {
    if (assessment && concurrency > 4) continue; // Four legally held independent participants.
    for (let block = 0; block < setup.samples.blocks; block++) {
      await batch(concurrency, block, true, assessment ? 4 : 5);
      await batch(concurrency, block, false, assessment ? 4 : 8);
      console.log(selected, concurrency, 'block', block + 1);
    }
  }
  // Bounded duplicate, lease and restart exercise with untouched mock credit limits.
  if (!assessment) {
    await reset();
    const actor = 'queue-0', key = 'stageb-duplicate-lease';
    // A service-level duplicate follows the measured HTTP bursts, keeping the HTTP admission total below its IP cap.
    const { enqueue } = await import('../../src/services/judge/queue.js');
    const input = { config: config.judge, userId: fixture.expected.actors[actor], slug: 'bench-1', type: 'submission', key, body: source };
    const duplicates = await Promise.all([enqueue(input), enqueue(input)]);
    assert.equal(String(duplicates[0]._id), String(duplicates[1]._id));
    assert.equal(await Execution.countDocuments(), 1);
    const lease = await claimExecution(config.judge);
    assert.ok(lease);
    const recovered = await claimExecution(config.judge, { clock: () => new Date(+lease.leaseExpiresAt + 1) });
    assert.equal(recovered, null);
    const terminal = await Execution.findById(lease._id).lean();
    assert.equal(terminal.status, 'failed');
    stop = worker();
    await sleep(1700);
    await stop(); stop = null;
    const ledger = await JudgeUsage.findById(budgetWindow('mock', new Date()).key).lean();
    assert.equal(ledger.reserved, 0);
    await log({ operation: 'duplicate-lease-restart', sameId: true, count: 1, terminal: terminal.status, reserved: ledger.reserved, uncertain: ledger.uncertain });
    await reset();
    const interruptedTimer = begin();
    const interruptedJobs = await Promise.all(['queue-0', 'queue-1'].map((name, i) => enqueue({ config: config.judge, userId: fixture.expected.actors[name], slug: 'bench-1', type: 'submission', key: 'stageb-interrupt-' + i, body: source })));
    let notifyEntered;
    const entered = new Promise(resolve => { notifyEntered = resolve; });
    const interruptible = createMockProvider(({ signal }) => new Promise(resolve => {
      notifyEntered();
      if (signal.aborted) resolve(executionResult('judge_error', { credit: 'uncertain' }));
      else signal.addEventListener('abort', () => resolve(executionResult('judge_error', { credit: 'uncertain' })), { once: true });
    }));
    stop = startJudgeWorker(config.judge, { databaseReady: () => true, logger, provider: interruptible });
    await Promise.race([entered, sleep(10000).then(() => { throw new Error('Mock call did not begin'); })]);
    await stop(); stop = null;
    const partial = await Execution.find({ _id: { $in: interruptedJobs.map(row => row._id) } }).lean();
    assert.equal(partial.filter(row => row.status === 'failed').length, 1);
    assert.equal(partial.filter(row => row.status === 'queued').length, 1);
    stop = worker();
    const restartDeadline = Date.now() + 30000;
    while (await Execution.countDocuments({ status: { $in: ['queued', 'running'] } }) && Date.now() < restartDeadline) await sleep(200);
    await stop(); stop = null;
    const restartLedger = await JudgeUsage.findById(budgetWindow('mock', new Date()).key).lean();
    assert.equal(await Execution.countDocuments({ status: 'completed', verdict: 'accepted' }), 1);
    assert.equal(restartLedger.reserved, 0); assert.equal(restartLedger.consumed, 2); assert.equal(restartLedger.uncertain, 1);
    await log({ operation: 'interrupted-provider-restart', failed: 1, completed: 1, reserved: restartLedger.reserved, consumed: restartLedger.consumed, uncertain: restartLedger.uncertain, ...end(interruptedTimer) });
    await reset();
    const burstTimer = begin();
    const results = [];
    for (let i = 0; i < 32; i += 8) {
      const outcomes = await Promise.allSettled(Array.from({ length: 8 }, (_, j) => enqueue({ config: config.judge, userId: fixture.expected.actors['queue-' + (i + j)], slug: 'bench-1', type: 'submission', key: 'stageb-cap-' + (i+j), body: source })));
      results.push(...outcomes.map(row => row.status === 'fulfilled' ? { accepted: true } : { accepted: false, code: row.reason.publicCode, status: row.reason.statusCode }));
    }
    assert.equal(results.filter(row => row.accepted).length, 10);
    assert.ok(results.filter(row => !row.accepted).every(row => row.status === 429));
    stop = worker();
    const settleDeadline = Date.now() + 60000;
    while (await Execution.countDocuments({ status: { $in: ['queued', 'running'] } }) && Date.now() < settleDeadline) await sleep(200);
    await stop(); stop = null;
    const finalLedger = await JudgeUsage.findById(budgetWindow('mock', new Date()).key).lean();
    assert.equal(finalLedger.reserved, 0); assert.equal(finalLedger.consumed, 20);
    await log({ operation: 'bounded-32-burst', requested: 32, accepted: 10, rejections: results.filter(row => !row.accepted), consumed: finalLedger.consumed, ...end(burstTimer) });
  } else {
    // Four eligible owners can issue eight concurrent paired idempotent requests without raising the participant cap.
    await reset();
    const { startAttempt, finishAttempt } = await import('../../src/services/assessments/participation.js');
    const { admitAssessmentJob } = await import('../../src/services/assessments/execution.js');
    const clock = () => new Date();
    const actors = Array.from({ length: 4 }, (_, i) => ({ id: fixture.expected.actors['queue-' + i], role: 'student' }));
    const attempts = await Promise.all(actors.map(actor => startAttempt(actor, String(event._id), config.judge, 'test', clock)));
    const timerEight = begin();
    const submitPair = (actor, i) => [0, 1].map(() => admitAssessmentJob(actor, attempts[i].attempt.id, { ...source, problemId: String(problem._id) }, 'submission', 'stageb-pair-' + i, config.judge, 'test', clock(), clock));
    const first = await Promise.allSettled(actors.flatMap(submitPair));
    const accepted = first.filter(row => row.status === 'fulfilled').map(row => row.value);
    const rejected = first.filter(row => row.status === 'rejected');
    assert.equal(accepted.filter(row => row.created).length, 1);
    assert.equal(accepted.length, 2);
    assert.equal(rejected.length, 6);
    assert.ok(rejected.every(row => row.reason.publicCode === 'capacity_unavailable'));
    const retryOwners = actors.map((actor, i) => ({ actor, i })).filter(({ i }) => first[i*2].status === 'rejected');
    stop = worker();
    async function settleAll() {
      const until = Date.now() + 60000;
      while (await Execution.countDocuments({ status: { $in: ['queued', 'running'] } }) && Date.now() < until) await sleep(200);
      assert.equal(await Execution.countDocuments({ status: { $in: ['queued', 'running'] } }), 0);
    }
    await settleAll();
    for (const { actor, i } of retryOwners) {
      const rows = await Promise.all(submitPair(actor, i));
      assert.equal(rows.filter(row => row.created).length, 1);
      accepted.push(...rows);
      await settleAll();
    }
    await stop(); stop = null;
    assert.equal(accepted.filter(row => row.created).length, 4);
    assert.equal(new Set(accepted.map(row => row.job.id)).size, 4);
    assert.equal(await Execution.countDocuments(), 4);
    const completed = await Execution.countDocuments({ status: 'completed', verdict: 'accepted' });
    assert.equal(completed, 4);
    const finished = await Promise.all(actors.flatMap((actor, i) => [0, 1].map(() => finishAttempt(actor, attempts[i].attempt.id, clock))));
    assert.equal(finished.length, 8);
    const ledger = await JudgeUsage.findById(budgetWindow('mock', new Date()).key).lean();
    assert.equal(ledger.consumed, 8); assert.equal(ledger.reserved, 0);
    await log({ operation: 'eight-client-paired-assessment', accepted: 4, replayed: 4, initialCapacityRejections: 6, completed, finishCalls: 8, reserved: ledger.reserved, consumed: ledger.consumed, ...end(timerEight) });
    // Race finalization of the four completed owners at a controlled closed-event clock.
    const { finalizeAssessment } = await import('../../src/services/assessments/results.js');
    const actor = { id: fixture.expected.actors.coordinator, role: 'coordinator' };
    const closedClock = () => new Date(+event.endAt + 1);
    const timer = begin();
    const results = await Promise.all([1, 2].map(() => finalizeAssessment(actor, fixture.expected.institution, String(event._id), { version: event.version }, closedClock)));
    assert.ok(results.every(result => result.resultCount === 4));
    assert.equal(await AssessmentResult.countDocuments({ assessmentId: event._id }), 4);
    await log({ operation: 'simultaneous-finalization', resultCounts: results.map(row => row.resultCount), ...end(timer) });
  }
  await reset();
}
try {
  await start();
  if (selected === 'planner') await planner(); else await queue();
  await writeFile(output + '/' + selected + '-complete.json', JSON.stringify({ scenario: selected, clone: dbName, completedAt: new Date(), status: 'complete' }, null, 2));
} finally {
  clearInterval(sampler);
  if (stop) await stop();
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  if (owned && mongoose.connection.name === dbName) await database.dropDatabase();
  await mongoose.disconnect();
}
