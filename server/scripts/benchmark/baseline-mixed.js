import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { readFile, appendFile, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';

const evidence = path.resolve(process.argv[2]);
const out = path.join(evidence, process.argv[3] ?? 'stage-b');
assert.equal(path.dirname(out), evidence);
assert.match(path.basename(out), /^stage-b(?:-[a-z0-9-]+)?$/);
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
const ops = JSON.parse(await readFile(out + '/operations.json', 'utf8'));
const setup = JSON.parse(await readFile(new URL('./measurement.json', import.meta.url), 'utf8'));
const choose = (scenario, pattern, actor) => {
  const op = ops.find(op => op.scenario === scenario && op.path.includes(pattern) && (!actor || op.actor === actor));
  assert.ok(op, scenario + pattern);
  return op;
};
const mix = [
  choose('history', '/problems?page=1&limit=50'),
  choose('history', '/submissions?page=1&limit=50'),
  choose('history', '/student/analytics/overview', 'student'),
  choose('planner', '/student/study-plan/today'),
  choose('institutions', '/participants?'),
  choose('coord_large', '/analytics/readiness'),
];
await writeFile(out + '/mixed-order.json', JSON.stringify(mix, null, 2));
const workers = new Map();
function receive(child) {
  return new Promise((resolve, reject) => {
    const exit = code => { child.off('message', receiveMessage); reject(new Error('worker exited ' + code)); };
    const receiveMessage = message => { child.off('exit', exit); message.error ? reject(new Error(message.error)) : resolve(message); };
    child.once('exit', exit); child.once('message', receiveMessage);
  });
}
async function call(child, message) {
  const answer = receive(child);
  child.send(message);
  return answer;
}
const budgets = new Map();
async function pace(operations) {
  const groups = new Map();
  for (const op of operations.filter(op => op.limit)) {
    const key = [op.scenario, op.actor, op.group].join(':');
    const previous = groups.get(key);
    groups.set(key, { count: (previous?.count ?? 0) + 1, limit: op.limit });
  }
  for (;;) {
    const now = Date.now();
    let wait = 0;
    for (const [key, group] of groups) {
      const budget = budgets.get(key);
      if (budget && now < budget.reset && budget.count + group.count > group.limit) wait = Math.max(wait, budget.reset - now);
    }
    if (wait) { await sleep(Math.min(wait, 1000)); continue; }
    for (const [key, group] of groups) {
      const budget = budgets.get(key);
      budgets.set(key, budget && now < budget.reset ? { ...budget, count: budget.count + group.count } : { count: group.count, reset: now + 60500 });
    }
    return;
  }
}
try {
  for (const scenario of [...new Set(mix.map(op => op.scenario))]) {
    const child = fork(new URL('./read-worker.js', import.meta.url), [evidence, scenario], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
    workers.set(scenario, child);
    await receive(child);
  }
  for (const concurrency of setup.samples.concurrency) {
    for (let block = 0; block < setup.samples.blocks; block++) {
      let next = 0;
      for (const [warmup, count] of [[true, setup.samples.warmupPerBlock], [false, setup.samples.measuredPerBlock]]) {
        for (let sent = 0; sent < count;) {
          const size = Math.min(concurrency, count - sent);
          const operations = Array.from({ length: size }, () => mix[next++ % mix.length]);
          const paceStarted = performance.now();
          await pace(operations);
          const pacingMs = performance.now() - paceStarted;
          const groups = Map.groupBy(operations, op => op.scenario);
          const begin = performance.now();
          const data = await Promise.all([...groups].map(async ([scenario, operations]) => ({ scenario, ...await call(workers.get(scenario), { operations, concurrency, capture: false }) })));
          await appendFile(out + '/mixed.jsonl', JSON.stringify({ concurrency, block, warmup, pacingMs, elapsedMs: performance.now() - begin, at: new Date(), data }) + '\n');
          sent += size;
        }
      }
      console.log('Mixed', concurrency, 'block', block + 1, 'complete');
    }
  }
} finally {
  for (const child of workers.values()) await call(child, { action: 'close' }).catch(() => child.kill());
}
