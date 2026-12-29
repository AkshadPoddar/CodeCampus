import assert from 'node:assert/strict';
import { fork } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [root, outputName, operationsFile, selectionFile] = process.argv.slice(2);
const evidence = path.resolve(root);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.match(outputName, /^stage-c-[a-z0-9-]+$/);
const output = path.join(evidence, outputName);
await mkdir(output);
const operations = JSON.parse(await readFile(operationsFile, 'utf8'));
const selected = selectionFile ? new Set(JSON.parse(await readFile(selectionFile, 'utf8'))) : new Set(operations.map(({ id }) => id));
const workers = new Set();

function receive(child) {
  return new Promise((resolve, reject) => {
    const exited = (code) => {
      child.off('message', received);
      reject(new Error(`Read worker exited: ${code}`));
    };
    const received = (message) => {
      child.off('exit', exited);
      if (message.error) reject(new Error(message.error));
      else resolve(message);
    };
    child.once('message', received);
    child.once('exit', exited);
  });
}

async function start(scenario) {
  const child = fork(new URL('./read-worker.js', import.meta.url), [evidence, scenario], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  workers.add(child);
  return { child, ready: await receive(child) };
}

async function call(worker, message) {
  const reply = receive(worker.child);
  worker.child.send(message);
  return reply;
}

async function close(worker) {
  await call(worker, { action: 'close' });
  workers.delete(worker.child);
}

try {
  // One bounded request per operation establishes response identity and query work on the same fixtures.
  for (const scenario of new Set(operations.map(({ scenario }) => scenario))) {
    const worker = await start(scenario);
    try {
      const scenarioOps = operations.filter((op) => op.scenario === scenario);
      const result = await call(worker, { operations: scenarioOps, concurrency: 1, capture: true });
      assert.equal(result.samples.length, scenarioOps.length);
      for (const [index, sample] of result.samples.entries()) {
        assert.equal(sample.errors.length, 0, `${scenarioOps[index].id}: ${sample.errors.join(', ')}`);
        await appendFile(path.join(output, 'probe.jsonl'), JSON.stringify({ operationId: scenarioOps[index].id, scenario, ...sample }) + '\n');
      }
      const details = await call(worker, { action: 'details' });
      await writeFile(path.join(output, `correctness-${scenario}.json`), JSON.stringify(details.data, null, 2));
      const { plans } = await call(worker, { action: 'explain', shapes: details.shapes });
      await writeFile(path.join(output, `explain-${scenario}.json`), JSON.stringify(plans, null, 2));
      console.log(`Probe ${scenario}: ${scenarioOps.length} expected responses`);
    } finally {
      await close(worker);
    }
  }
  // Cold observations mirror Stage B: fresh process and connection, exactly one measured HTTP request.
  for (const op of operations.filter(({ id }) => selected.has(id))) {
    for (let repetition = 0; repetition < 3; repetition++) {
      const worker = await start(op.scenario);
      try {
        const result = await call(worker, { operations: [op], concurrency: 1, capture: false });
        assert.equal(result.samples[0].errors.length, 0, `Cold operation ${op.id}`);
        await appendFile(path.join(output, 'cold.jsonl'), JSON.stringify({ operationId: op.id, repetition, startup: worker.ready, ...result }) + '\n');
      } finally {
        await close(worker);
      }
    }
    console.log(`Cold operation ${op.id}: three observations`);
  }
} finally {
  for (const child of workers) child.kill();
}
