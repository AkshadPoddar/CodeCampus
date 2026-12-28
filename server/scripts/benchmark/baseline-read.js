import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { readFile, writeFile, appendFile, mkdir } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import mongoose from 'mongoose';

const evidence = path.resolve(process.argv[2]);
const output = path.join(evidence, process.argv[3] ?? 'stage-b');
assert.equal(path.dirname(output), evidence);
assert.match(path.basename(output), /^stage-b(?:-[a-z0-9-]+)?$/);
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
await mkdir(output);
const manifest = JSON.parse(await readFile(evidence + '/fixtures.json', 'utf8'));
const setup = JSON.parse(await readFile(new URL('./measurement.json', import.meta.url), 'utf8'));
const envManifest = JSON.parse(await readFile(evidence + '/manifest.json', 'utf8'));
const max = setup.samples;
const retry = process.argv[4] ? JSON.parse(await readFile(process.argv[4], 'utf8')) : null;
const operations = [];
for (const workload of setup.workloads.filter(w => w.method === 'GET')) {
  for (const scenario of workload.scenarios) {
    const expected = manifest.scenarios[scenario].expected;
    const replacements = { institution: expected.institution, batch: expected.batches?.[0], alice: expected.actors.alice,
      released: expected.events?.released?.id, releasedAttempt: expected.events?.released?.attempt, primaryTrackId: envManifest.resolvedReferences.primaryTrackId };
    for (const actor of workload.actors ?? [workload.actor]) for (let route of workload.paths) {
      route = route.replace(/\{(\w+)\}/g, (_, key) => { assert.ok(replacements[key], key); return replacements[key]; });
      let group, limit;
      if (route.startsWith('/student/analytics/')) { group = 'analytics'; limit = 30; }
      else if (route.startsWith('/student/revisions')) { group = 'revisions'; limit = 30; }
      else if (route.startsWith('/student/practice-preferences')) { group = 'preferences'; limit = 30; }
      else if (route.startsWith('/student/study-plan') || route === '/student/daily-goals') { group = 'planning'; limit = 30; }
      else if (route.includes('placement-tracks')) { group = 'tracks'; limit = 30; }
      else if (route.startsWith('/coordinator/')) { group = 'coordinator'; limit = 60; }
      else if (route.startsWith('/student/assessment')) { group = 'assessment'; limit = 60; }
      operations.push({ id: operations.length, scenario, actor, path: route, expectedStatus: workload.expectedStatus ?? 200, group, limit });
    }
  }
}
await writeFile(output + '/operations.json', JSON.stringify(operations, null, 2));
const workers = new Map();
const live = new Set();
function receive(child) {
  return new Promise((resolve, reject) => {
    const failed = (code) => { child.off('message', handle); reject(new Error('Worker exited: ' + code)); };
    const handle = result => { child.off('exit', failed); result.error ? reject(new Error(result.error)) : resolve(result); };
    child.once('message', handle);
    child.once('exit', failed);
  });
}
async function create(scenario) {
  const child = fork(new URL('./read-worker.js', import.meta.url), [evidence, scenario], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  live.add(child);
  const ready = await receive(child);
  return { child, ready };
}
async function call(worker, message) {
  const answer = receive(worker.child);
  worker.child.send(message);
  return answer;
}
async function close(worker) {
  await call(worker, { action: 'close' });
  live.delete(worker.child);
}
const raw = output + '/reads.jsonl';
const budgets = new Map();
const tasks = retry ? retry.map(({ operationId, block }) => { const op = operations[operationId]; assert.ok(op && block >= 0 && block < max.blocks); return { op, block, endBlock: block + 1, warm: 0, measured: 0 }; }) : operations.map(op => ({ op, block: 0, endBlock: max.blocks, warm: 0, measured: 0 }));
const targetMeasured = tasks.reduce((total, task) => total + (task.endBlock - task.block) * max.measuredPerBlock, 0);
let totalMeasured = 0;
const begin = new Date().toISOString();
const cpuClient = new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27984/?directConnection=true', { serverSelectionTimeoutMS: 5000 });
await cpuClient.connect();
const databaseAdmin = cpuClient.db('admin');
async function mongoResource() {
  const status = await databaseAdmin.command({ serverStatus: 1 });
  return { at: new Date().toISOString(), residentMB: status.mem.resident, virtualMB: status.mem.virtual, connections: status.connections.current,
    userMicros: status.extra_info?.user_time_us, systemMicros: status.extra_info?.system_time_us, opcounters: status.opcounters };
}
const summaries = [];
const shapeIds = new Map();
try {
  // Separate persistent apps isolate the existing account-limit stores. Exactly one batch runs at a time.
  for (const scenario of [...new Set(tasks.map(task => task.op.scenario))]) {
    const worker = await create(scenario);
    workers.set(scenario, worker);
    console.log('Ready', scenario, worker.ready.pid, worker.ready.port);
  }
  await writeFile(output + '/workers.json', JSON.stringify([...workers].map(([key, w]) => [key, w.ready]), null, 2));
  const resourceBefore = await mongoResource();
  let lastProgress = performance.now();
  let coldIndex = 0;
  const coldTasks = retry ? [] : Array.from({ length: max.coldObservationsPerOperation }, (_, repetition) => operations.map(op => ({ op, repetition }))).flat();
  while (tasks.some(task => task.block < task.endBlock)) {
    let madeProgress = false;
    for (const task of tasks) {
      if (task.block >= task.endBlock) continue;
      const { op, block } = task;
      const key = [op.scenario, op.actor, op.group].join(':');
      let budget = budgets.get(key);
      const time = Date.now();
      if (!budget || time >= budget.reset) {
        budget = { count: 0, reset: time + 60500 };
        budgets.set(key, budget);
      }
      const available = op.limit ? op.limit - budget.count : Infinity;
      if (available <= 0) continue;
      const warmup = task.warm < max.warmupPerBlock;
      const remaining = warmup ? max.warmupPerBlock - task.warm : max.measuredPerBlock - task.measured;
      const count = Math.min(remaining, available, 10);
      const worker = workers.get(op.scenario);
      const result = await call(worker, { operations: Array(count).fill(op), concurrency: 1, capture: (retry || task.block === 0) && warmup && task.warm === 0 });
      const measuredAt = new Date().toISOString();
      if (op.limit) budget.count += count;
      if (result.samples.some(sample => sample.status === 429)) { budget.count = op.limit; budget.reset = Date.now() + 60500; }
      const entry = { operationId: op.id, scenario: op.scenario, block, warmup, measuredAt, ...result };
      await appendFile(raw, JSON.stringify(entry) + '\n');
      if (result.shapes.length) shapeIds.set(op.id, result.shapes);
      if (warmup) task.warm += count;
      else { task.measured += count; totalMeasured += count; }
      if (task.measured === max.measuredPerBlock) { task.block++; task.warm = 0; task.measured = 0; }
      madeProgress = true;
      if (performance.now() - lastProgress > 12000) {
        console.log('Measured', totalMeasured, '/', targetMeasured, 'cold', coldIndex, '/', coldTasks.length);
        lastProgress = performance.now();
      }
    }
    if (!madeProgress) {
      if (coldIndex < coldTasks.length) {
        const { op, repetition } = coldTasks[coldIndex++];
        const cold = await create(op.scenario);
        try {
          const result = await call(cold, { operations: [op], concurrency: 1, capture: false });
          await appendFile(output + '/cold.jsonl', JSON.stringify({ operationId: op.id, repetition, startup: cold.ready, ...result }) + '\n');
        } finally { await close(cold); }
      } else await sleep(500);
    }
  }
  // Finish the remaining cold observations outside the warm measurements.
  while (coldIndex < coldTasks.length) {
    const { op, repetition } = coldTasks[coldIndex++];
    const cold = await create(op.scenario);
    try {
      const result = await call(cold, { operations: [op], concurrency: 1, capture: false });
      await appendFile(output + '/cold.jsonl', JSON.stringify({ operationId: op.id, repetition, startup: cold.ready, ...result }) + '\n');
    } finally { await close(cold); }
    if (coldIndex % 20 === 0) console.log('Cold', coldIndex, '/', coldTasks.length);
  }
  for (const [scenario, worker] of workers) {
    const details = await call(worker, { action: 'details' });
    await writeFile(output + '/correctness-' + scenario + '.json', JSON.stringify(details.data, null, 2));
    // Capture each distinct query shape from the first warmup of each operation.
    const explained = await call(worker, { action: 'explain', shapes: details.shapes });
    await writeFile(output + '/explain-' + scenario + '.json', JSON.stringify(explained.plans, null, 2));
    console.log('Explains', scenario, details.shapes.length);
  }
  await writeFile(output + '/query-shapes-by-operation.json', JSON.stringify([...shapeIds], null, 2));
  await writeFile(output + '/resources.json', JSON.stringify({ begin, end: new Date().toISOString(), mongoBefore: resourceBefore, mongoAfter: await mongoResource() }, null, 2));
  console.log('Read measurements complete', totalMeasured);
} finally {
  for (const worker of workers.values()) if (live.has(worker.child)) await close(worker).catch(() => worker.child.kill());
  for (const child of live) child.kill();
  await cpuClient.close();
}
