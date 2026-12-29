import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const [root, beforeNames, afterNames, beforeProbe, afterProbe, workerDir, comparisonName = 'stage-c-comparison.json'] = process.argv.slice(2);
const evidence = path.resolve(root);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
const beforeDirs = beforeNames.split(',');
const afterDirs = afterNames.split(',');
for (const name of [...beforeDirs, ...afterDirs, beforeProbe, afterProbe]) assert.match(name, /^stage-[bc]-[a-z0-9-]+$/);
if (workerDir) assert.match(workerDir, /^stage-b-[a-z0-9-]+$/);
assert.match(comparisonName, /^stage-c-comparison(?:-[a-z0-9-]+)?\.json$/);
const json = async (directory, file) => JSON.parse(await readFile(path.join(evidence, directory, file), 'utf8'));
const jsonl = async (directory, file) => (await readFile(path.join(evidence, directory, file), 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
const total = (values) => values.reduce((sum, value) => sum + value, 0);
const stats = (values) => {
  const ordered = [...values].sort((a, b) => a - b);
  const percentile = (p) => ordered.length ? ordered[Math.ceil(p * ordered.length) - 1] : null;
  return { n: ordered.length, min: ordered[0] ?? null, p50: percentile(.5), p95: percentile(.95), max: ordered.at(-1) ?? null };
};
const commands = (rows) => {
  const counts = {};
  for (const row of rows) for (const [name, count] of Object.entries(row.counts ?? row.commands ?? {})) counts[name] = (counts[name] ?? 0) + count;
  return counts;
};

async function loadReads(dirs, probe) {
  const rows = (await Promise.all(dirs.map(dir => jsonl(dir, 'reads.jsonl')))).flat();
  const operations = await json(dirs[0], 'operations.json');
  const cold = await jsonl(probe, 'cold.jsonl');
  const result = [];
  for (const operation of operations) {
    const selected = rows.filter(row => row.operationId === operation.id);
    if (!selected.length) continue;
    const timed = selected.filter(row => !row.warmup);
    const samples = timed.flatMap(row => row.samples);
    const allSamples = selected.flatMap(row => row.samples);
    const counts = commands(timed);
    const errors = allSamples.filter(sample => sample.errors.length || !sample.stable || sample.status !== operation.expectedStatus);
    const coldRows = cold.filter(row => row.operationId === operation.id);
    assert.equal(coldRows.length, 3, `Cold coverage ${operation.id}`);
    const elapsedMs = total(timed.map(row => row.elapsedMs));
    result.push({ ...operation, measured: stats(samples.map(sample => sample.elapsedMs)),
      warmups: selected.filter(row => row.warmup).flatMap(row => row.samples).length,
      blocks: Array.from({ length: 3 }, (_, block) => stats(timed.filter(row => row.block === block).flatMap(row => row.samples).map(sample => sample.elapsedMs))),
      cold: stats(coldRows.flatMap(row => row.samples).map(sample => sample.elapsedMs)), coldStartup: stats(coldRows.map(row => row.startup.startupMs)),
      errors: errors.length, hashes: [...new Set(allSamples.map(sample => sample.hash))],
      commands: counts, commandsPerRequest: total(Object.values(counts)) / samples.length,
      bytes: stats(samples.map(sample => sample.bytes)), cpuMicros: total(timed.map(row => row.cpuMicros)),
      peakRss: Math.max(...timed.map(row => row.peakRss)), elapsedMs,
      expectedResponsesPerSecond: samples.filter(sample => sample.status === operation.expectedStatus && !sample.errors.length && sample.stable).length * 1000 / elapsedMs,
      successfulRequestsPerSecond: samples.filter(sample => sample.status === 200 && !sample.errors.length).length * 1000 / elapsedMs });
  }
  return result;
}

const before = await loadReads(beforeDirs, beforeProbe);
const after = await loadReads(afterDirs, afterProbe);
const beforeMap = new Map(before.map(row => [row.id, row]));
const percent = (a, b) => a ? (a - b) / a * 100 : null;
const reads = after.map(optimized => {
  const baseline = beforeMap.get(optimized.id);
  assert.ok(baseline, `Missing paired baseline ${optimized.id}`);
  assert.equal(baseline.measured.n, optimized.measured.n);
  assert.equal(baseline.warmups, optimized.warmups);
  return { id: optimized.id, scenario: optimized.scenario, actor: optimized.actor, route: optimized.path,
    baseline, optimized, sameResponse: JSON.stringify(baseline.hashes) === JSON.stringify(optimized.hashes),
    p50Improvement: percent(baseline.measured.p50, optimized.measured.p50), p95Improvement: percent(baseline.measured.p95, optimized.measured.p95) };
});

const beforeResponses = new Map((await jsonl(beforeProbe, 'probe.jsonl')).map(sample => [sample.operationId, sample]));
const afterResponses = await jsonl(afterProbe, 'probe.jsonl');
const allResponses = afterResponses.map(sample => {
  const previous = beforeResponses.get(sample.operationId);
  assert.ok(previous);
  return { operationId: sample.operationId, scenario: sample.scenario, path: sample.path, actor: sample.actor,
    beforeStatus: previous.status, afterStatus: sample.status, sameHash: previous.hash === sample.hash,
    beforeErrors: previous.errors, afterErrors: sample.errors, beforeCommands: previous.commands, afterCommands: sample.commands };
});
assert.equal(allResponses.length, beforeResponses.size);

async function mixedSummary(dir) {
  const rows = (await jsonl(dir, 'mixed.jsonl')).filter(row => !row.warmup);
  return [...Map.groupBy(rows, row => row.concurrency)].map(([concurrency, batches]) => {
    const processes = batches.flatMap(row => row.data);
    const samples = processes.flatMap(row => row.samples);
    const elapsedMs = total(batches.map(row => row.elapsedMs));
    const successful = samples.filter(sample => sample.status === 200 && !sample.errors.length && sample.stable).length;
    return { concurrency, successful, errors: samples.length - successful, duration: stats(samples.map(sample => sample.elapsedMs)),
      successfulRequestsPerSecond: successful * 1000 / elapsedMs, elapsedMs, pacingMs: total(batches.map(row => row.pacingMs)),
      commands: commands(processes), bytes: stats(samples.map(sample => sample.bytes)), cpuMicros: total(processes.map(row => row.cpuMicros)),
      peakRss: Math.max(...processes.map(row => row.peakRss)) };
  });
}

async function writeSummary(dir, queueDir = dir) {
  const planner = (await jsonl(dir, 'planner.jsonl')).filter(row => row.warmup === false);
  const summary = {
    planner: [...Map.groupBy(planner, row => row.operation)].map(([operation, rows]) => ({ operation, duration: stats(rows.map(row => row.elapsedMs)),
      errors: rows.filter(row => row.status !== 'ok').length, commands: commands(rows), cpuMicros: total(rows.map(row => row.cpuMicros)),
      peakRss: Math.max(...rows.map(row => row.peakRss)) })),
  };
  for (const scenario of ['queue', 'assessment_queue']) {
    const bursts = (await jsonl(queueDir, `${scenario}.jsonl`)).filter(row => row.operation === 'burst' && !row.warmup);
    summary[scenario] = [...Map.groupBy(bursts, row => row.concurrency)].map(([concurrency, rows]) => {
      const admissions = rows.flatMap(row => row.admissions);
      const jobs = rows.flatMap(row => row.jobs);
      const accepted = admissions.filter(row => row.status === 202);
      const rejected = admissions.filter(row => row.status === 409 && row.code === 'capacity_unavailable');
      return { concurrency, jobs: jobs.length, accepted: accepted.length, expectedCapacityRejections: rejected.length,
        unexpectedAdmissions: admissions.length - accepted.length - rejected.length,
        admission: stats(accepted.map(row => row.elapsedMs)), wait: stats(jobs.map(row => row.waitMs)), completion: stats(jobs.map(row => row.completionMs)),
        provider: stats(rows.flatMap(row => row.providerMs)), jobsPerSecond: jobs.length * 1000 / total(rows.map(row => row.completionElapsedMs)),
        commands: commands(rows), pollProbes: total(rows.map(row => row.pollProbes)), queuedClaims: total(rows.map(row => row.queuedClaims)),
        admissionBytes: stats(accepted.map(row => row.bytes)), statusBytes: stats(rows.flatMap(row => row.statuses).map(status => status.bytes)),
        cpuMicros: total(rows.map(row => row.cpuMicros)), peakRss: Math.max(...rows.map(row => row.peakRss)), accounting: rows.map(row => row.accounting) };
    });
  }
  return summary;
}

const mixed = { baseline: await mixedSummary(beforeDirs[0]), optimized: await mixedSummary(afterDirs[0]) };
const writes = { baseline: await writeSummary(beforeDirs[0]), optimized: await writeSummary(afterDirs[0], workerDir) };
await writeFile(path.join(evidence, comparisonName), JSON.stringify({ reads, allResponses, mixed, writes }, null, 2), { flag: 'wx' });
console.log(JSON.stringify({ timed: reads.map(row => ({ id: row.id, scenario: row.scenario, route: row.route,
  before: row.baseline.measured, after: row.optimized.measured, p50Improvement: row.p50Improvement,
  p95Improvement: row.p95Improvement, sameResponse: row.sameResponse, errors: row.baseline.errors + row.optimized.errors,
  commandsBefore: row.baseline.commandsPerRequest, commandsAfter: row.optimized.commandsPerRequest })),
  responseChecks: allResponses.length, matching: allResponses.filter(row => row.sameHash && row.beforeStatus === row.afterStatus && !row.beforeErrors.length && !row.afterErrors.length).length }, null, 2));
