import assert from 'node:assert/strict';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import mongoose from 'mongoose';

const evidence = path.resolve(process.argv[2]);
const out = path.join(evidence, process.argv[3] ?? 'stage-b');
assert.equal(path.dirname(out), evidence);
assert.match(path.basename(out), /^stage-b(?:-[a-z0-9-]+)?$/);
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const jsonl = async file => (await readFile(file, 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
const fixtures = await read(evidence + '/fixtures.json');
const hashes = await read(evidence + '/snapshot-hashes.json');
const operations = await read(out + '/operations.json');
const originalRecords = await jsonl(out + '/reads.jsonl');
let records = originalRecords;
let retryDisposition = null;
let retryRows;
try { retryRows = await jsonl(evidence + '/stage-b-retry/reads.jsonl'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
if (retryRows) {
  const failedBlocks = await read(out + '/failed-blocks.json');
  const keyOf = row => row.operationId + ':' + row.block;
  const affected = new Set(failedBlocks.map(keyOf));
  for (const key of affected) {
    const rows = retryRows.filter(row => keyOf(row) === key);
    assert.equal(rows.filter(row => row.warmup).reduce((n,row) => n + row.samples.length, 0), 5);
    assert.equal(rows.filter(row => !row.warmup).reduce((n,row) => n + row.samples.length, 0), 30);
    assert.ok(rows.flatMap(row=>row.samples).every(sample=>!sample.errors.length), key);
  }
  assert.ok(retryRows.every(row => affected.has(keyOf(row))));
  const discarded = originalRecords.filter(row => affected.has(keyOf(row)));
  records = [...originalRecords.filter(row => !affected.has(keyOf(row))), ...retryRows];
  retryDisposition = { blocksReplaced: affected.size, originalMeasuredErrors: originalRecords.filter(row=>!row.warmup).flatMap(row=>row.samples).filter(sample=>sample.errors.length).length,
    originalWarmupErrors: originalRecords.filter(row=>row.warmup).flatMap(row=>row.samples).filter(sample=>sample.errors.length).length,
    discardedMeasured: discarded.filter(row=>!row.warmup).reduce((n,row)=>n+row.samples.length,0), replacementMeasured: retryRows.filter(row=>!row.warmup).reduce((n,row)=>n+row.samples.length,0),
    reason: 'Synthetic access token expiry in original persistent worker. Fresh access token before measured batch; all raw original outcomes retained.' };
  await writeFile(out + '/reads-effective.jsonl', records.map(row=>JSON.stringify(row)).join('\n')+'\n');
  await writeFile(out + '/retry-disposition.json', JSON.stringify(retryDisposition,null,2));
}
const cold = await jsonl(out + '/cold.jsonl');
const mix = await jsonl(out + '/mixed.jsonl');
const percentile = (values, p) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.ceil(p * sorted.length) - 1] : null;
};
const stats = values => values.length ? { n: values.length, min: Math.min(...values), p50: percentile(values, .5), p95: percentile(values, .95), max: Math.max(...values), mean: values.reduce((a, b) => a + b, 0) / values.length } : { n: 0 };
function totalCommands(rows) {
  const all = {};
  for (const row of rows) for (const [key, n] of Object.entries(row.counts ?? row.commands ?? {})) all[key] = (all[key] ?? 0) + n;
  return all;
}
const summaries = operations.map(op => {
  const rows = records.filter(row => row.operationId === op.id && !row.warmup);
  const samples = rows.flatMap(row => row.samples);
  const successes = samples.filter(sample => !sample.errors.length && sample.status === 200);
  const expectedRejections = samples.filter(sample => !sample.errors.length && sample.status === op.expectedStatus && sample.status >= 400);
  const commands = totalCommands(rows);
  const totalMs = rows.reduce((sum, row) => sum + row.elapsedMs, 0);
  const blocks = Array.from({ length: 3 }, (_, block) => stats(rows.filter(row => row.block === block).flatMap(row => row.samples).map(sample => sample.elapsedMs)));
  const cpuMicros = rows.reduce((sum, row) => sum + row.cpuMicros, 0);
  const coldRows = cold.filter(row => row.operationId === op.id);
  const firstHash = samples[0]?.hash;
  const wallMs = rows.length ? Date.parse(rows.at(-1).measuredAt) - Date.parse(rows[0].measuredAt) + rows[0].elapsedMs : 0;
  return { ...op, duration: stats(samples.map(sample => sample.elapsedMs)), cold: stats(coldRows.flatMap(row => row.samples).map(sample => sample.elapsedMs)), coldStartup: stats(coldRows.map(row => row.startup.startupMs)),
    successes: successes.length, expectedRejections: expectedRejections.length, unexpected: samples.filter(sample => sample.errors.length).length,
    unstable: samples.filter(sample => !sample.stable).length, coldErrors: coldRows.flatMap(row => row.samples).filter(sample => sample.errors.length).length, coldMismatch: coldRows.flatMap(row => row.samples).filter(sample => sample.hash !== firstHash).length,
    commands, commandsPerRequest: Object.values(commands).reduce((sum, n) => sum + n, 0) / samples.length, responseBytes: stats(samples.map(sample => sample.bytes)),
    activeThroughput: successes.length / (totalMs / 1000), totalActiveMs: totalMs, wallMs, wallThroughput: wallMs ? successes.length / (wallMs / 1000) : null, cpuMicros, peakRss: Math.max(...rows.map(row => row.peakRss)),
    blocks, blockMedianRangeMs: Math.max(...blocks.map(row => row.p50)) - Math.min(...blocks.map(row => row.p50)),
    blockP95RangeMs: Math.max(...blocks.map(row => row.p95)) - Math.min(...blocks.map(row => row.p95)) };
});
const mixed = [1, 4, 8].map(concurrency => {
  const rows = mix.filter(row => row.concurrency === concurrency && !row.warmup);
  const samples = rows.flatMap(row => row.data.flatMap(worker => worker.samples));
  const active = rows.reduce((sum, row) => sum + row.elapsedMs, 0);
  const successes = samples.filter(sample => sample.status === 200 && !sample.errors.length).length;
  const errors = samples.filter(sample => sample.errors.length).length;
  const blocks = [0, 1, 2].map(block => {
    const selected = rows.filter(row => row.block === block);
    const blockSamples = selected.flatMap(row => row.data.flatMap(worker => worker.samples));
    return { ...stats(blockSamples.map(sample => sample.elapsedMs)), throughput: blockSamples.filter(sample => sample.status === 200 && !sample.errors.length).length / (selected.reduce((sum, row) => sum + row.elapsedMs, 0) / 1000) };
  });
  return { concurrency, successes, errors, latency: stats(samples.map(sample => sample.elapsedMs)), activeMs: active, throughput: successes / (active / 1000),
    pacingMs: rows.reduce((sum, row) => sum + row.pacingMs, 0), wallThroughput: successes / ((active + rows.reduce((sum, row) => sum + row.pacingMs, 0)) / 1000),
    commands: totalCommands(rows.flatMap(row => row.data)), cpuMicros: rows.flatMap(row => row.data).reduce((sum, worker) => sum + worker.cpuMicros, 0),
    peakRss: Math.max(...rows.flatMap(row => row.data).map(worker => worker.peakRss)), blocks };
});
const writeSummary = {};
for (const scenario of ['planner', 'queue', 'assessment_queue']) {
  let rows;
  try { rows = await jsonl(out + '/' + scenario + '.jsonl'); } catch { continue; }
  if (scenario === 'planner') {
    writeSummary[scenario] = Object.fromEntries(['generate', 'refresh', 'replay'].map(operation => {
      const selected = rows.filter(row => row.operation === operation && !row.warmup);
      return [operation, { timing: stats(selected.map(row => row.elapsedMs)), commands: totalCommands(selected), cpuMicros: selected.reduce((sum, row) => sum + row.cpuMicros, 0),
        peakRss: Math.max(...selected.map(row => row.peakRss)), blocks: [0, 1, 2].map(block => stats(selected.filter(row => row.block === block).map(row => row.elapsedMs))) }];
    }));
    writeSummary[scenario].race = rows.filter(row => row.operation === 'simultaneous-generation');
  } else {
    writeSummary[scenario] = {};
    for (const concurrency of [...new Set(rows.filter(row => row.operation === 'burst').map(row => row.concurrency))]) {
      const selected = rows.filter(row => row.operation === 'burst' && row.concurrency === concurrency && !row.warmup);
      const jobs = selected.flatMap(row => row.jobs);
      const admissions = selected.flatMap(row => row.admissions);
      const elapsedMs = selected.reduce((sum, row) => sum + row.elapsedMs, 0);
      writeSummary[scenario][concurrency] = { jobs: jobs.length, admissions: stats(admissions.filter(row => row.status === 202).map(row => row.elapsedMs)), expectedCapacityRejections: admissions.filter(row=>row.status===409&&row.code==='capacity_unavailable').length, capacityRejectionLatency: stats(admissions.filter(row=>row.status===409).map(row=>row.elapsedMs)), status: stats(selected.flatMap(row => row.statuses).map(row => row.elapsedMs)),
        wait: stats(jobs.map(row => row.waitMs)), completion: stats(jobs.map(row => row.completionMs)), provider: stats(selected.flatMap(row => row.providerMs)),
        throughput: jobs.length / (elapsedMs / 1000), commands: totalCommands(selected), elapsedMs, cpuMicros: selected.reduce((sum, row) => sum + row.cpuMicros, 0),
        peakRss: Math.max(...selected.map(row => row.peakRss)), blocks: selected.map(row => ({ admissions: stats(row.admissions.filter(a=>a.status===202).map(a => a.elapsedMs)), capacityRejections: row.admissions.filter(a=>a.status===409).length, completion: stats(row.jobs.map(a => a.completionMs)), elapsedMs: row.elapsedMs,
          pollProbes: row.pollProbes, queuedClaims: row.queuedClaims, accounting: row.accounting })) };
    }
    writeSummary[scenario].additional = rows.filter(row => !['burst', 'finish'].includes(row.operation));
  }
}
const plans = [];
function summarizePlan(explanation) {
  const indexNames = new Set(), stages = new Set(), rejected = new Set(), lookups = [], diskWork = [];
  const scan = (node, path = '') => {
    if (!node || typeof node !== 'object') return;
    if (typeof node.stage === 'string') stages.add(node.stage);
    if (typeof node.indexName === 'string') indexNames.add(node.indexName);
    if (node.$sort) stages.add('$sort');
    if (node.usedDisk !== undefined || node.spills !== undefined) diskWork.push({ stage: node.stage ?? Object.keys(node).find(key => key.startsWith('$')), usedDisk: node.usedDisk, spills: node.spills, spilledRecords: node.spilledRecords });
    if (node.$lookup) {
      stages.add('$lookup');
      lookups.push({ from: node.$lookup.from, docs: node.totalDocsExamined, keys: node.totalKeysExamined, returned: node.nReturned, collectionScans: node.collectionScans, indexes: node.indexesUsed });
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'rejectedPlans') { for (const item of value) rejected.add(JSON.stringify(item)); continue; }
      if (key === 'command' || key === 'serverInfo') continue;
      scan(value, path + '/' + key);
    }
  };
  scan(explanation);
  const cursor = explanation.executionStats ?? explanation.stages?.find(stage => stage.$cursor)?.$cursor?.executionStats;
  const lastStage = explanation.stages?.at(-1);
  return { indexes: [...indexNames], stages: [...stages], rejectedPlanCount: rejected.size, lookups, diskWork,
    docsExamined: cursor?.totalDocsExamined ?? null, keysExamined: cursor?.totalKeysExamined ?? null, cursorReturned: cursor?.nReturned ?? null,
    returned: lastStage?.nReturned ?? cursor?.nReturned ?? null, executionTimeMillis: cursor?.executionTimeMillis ?? null };
}
const declared = await read(evidence + '/declared-indexes.json');
const owner = JSON.parse((await readFile(evidence + '/ownership.json', 'utf8')).replace(/^\uFEFF/, ''));
const client = new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27984/?directConnection=true', { serverSelectionTimeoutMS: 5000 });
await client.connect();
const indexSizes = {};
const finalHashes = {};
try {
  const admin = client.db('admin');
  const h = await admin.command({ hello: 1 });
  const { parsed } = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(h.setName, owner.set); assert.equal(h.isWritablePrimary, true); assert.deepEqual(h.hosts, ['127.0.0.1:27984']);
  assert.equal(parsed.storage.dbPath, owner.data); assert.equal(parsed.net.bindIp, '127.0.0.1'); assert.equal(parsed.net.port, owner.port);
  assert.equal((await admin.command({ serverStatus: 1 })).pid, owner.pid);
  const inventory = (await admin.command({ listDatabases: 1, nameOnly: true })).databases.map(row => row.name).sort();
  assert.deepEqual(inventory, ['admin', 'config', 'local', ...Object.values(fixtures.scenarios).map(row => row.dbName)].sort());
  for (const [scenario, fixture] of Object.entries(fixtures.scenarios)) {
    const db = client.db(fixture.dbName);
    indexSizes[scenario] = {};
    const snapshot = {};
    for (const [name, info] of Object.entries(fixture.collections)) {
      const coll = db.collection(name);
      const indexes = await coll.listIndexes().toArray(), documents = await coll.find().sort({ _id: 1 }).toArray();
      assert.equal(documents.length, info.count);
      assert.deepEqual(indexes, info.indexes);
      snapshot[name] = { indexes, documents };
      const stats = await db.command({ collStats: name });
      indexSizes[scenario][name] = { count: stats.count, size: stats.size, indexSizes: stats.indexSizes, totalIndexSize: stats.totalIndexSize, declared: declared[name] ?? [] };
    }
    const hash = createHash('sha256').update(mongoose.mongo.BSON.EJSON.stringify(snapshot, { relaxed: false })).digest('hex');
    assert.equal(hash, hashes[scenario], 'Protected fixture changed: ' + scenario);
    finalHashes[scenario] = hash;
    const explainFile = out + '/explain-' + scenario + '.json';
    let rows;
    try { rows = await read(explainFile); } catch { continue; }
    const supplementalFile = out + '/explain-supplemental-' + scenario + '.json';
    let supplemental = [];
    try { supplemental = await read(supplementalFile); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    let changedSupplemental = false;
    const stored = new Map(supplemental.map(row => [row.shape, row.explanation]));
    for (const row of rows) {
      let explanation = row.explanation ?? stored.get(row.shape);
      let error = explanation ? undefined : row.error;
      if (!explanation) {
        // The raw captured command omits the aggregation cursor option, which explain may require.
        const command = mongoose.mongo.BSON.EJSON.parse(row.shape);
        if (command.aggregate) command.cursor = {};
        try {
          explanation = await db.command({ explain: command, verbosity: 'executionStats' });
          supplemental.push({ shape: row.shape, explanation }); changedSupplemental = true;
          error = undefined;
        } catch (e) { error = e.codeName ?? e.message; }
      }
      const shape = mongoose.mongo.BSON.EJSON.parse(row.shape);
      plans.push({ scenario, collection: shape.find ?? shape.aggregate ?? shape.count ?? shape.distinct, shape: row.shape,
        ...(explanation ? summarizePlan(explanation) : { error }) });
    }
    if (changedSupplemental) await writeFile(supplementalFile, JSON.stringify(supplemental, null, 2));
    if (retryRows) {
      let retryPlans = [];
      try { retryPlans = await read(evidence + '/stage-b-retry/explain-' + scenario + '.json'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      for (const row of retryPlans) { const shape = mongoose.mongo.BSON.EJSON.parse(row.shape); plans.push({ scenario, retry: true, collection: shape.find ?? shape.aggregate ?? shape.count ?? shape.distinct, shape: row.shape, ...(row.explanation ? summarizePlan(row.explanation) : { error: row.error }) }); }
    }
  }
} finally { await client.close(); }
const processRows = (await readFile(out + '/mongo-process.csv', 'utf8')).replace(/^\uFEFF/, '').trim().split(/\r?\n/).slice(1).map(line => { const [at, cpu, rss, privateBytes] = line.split(','); return { at, cpu: Number(cpu), rss: Number(rss), privateBytes: Number(privateBytes) }; }).filter(row => Number.isFinite(row.cpu) && Number.isFinite(row.rss));
const mongoResources = processRows.length ? { samples: processRows.length, from: processRows[0].at, to: processRows.at(-1).at, cpuSeconds: processRows.at(-1).cpu - processRows[0].cpu, peakRssBytes: Math.max(...processRows.map(row => row.rss)), peakPrivateBytes: Math.max(...processRows.map(row => row.privateBytes)) } : null;
await writeFile(out + '/summary.json', JSON.stringify({ reads: summaries, mixed, writes: writeSummary, plans, finalHashes, mongoResources, retryDisposition }, null, 2));
await writeFile(out + '/index-sizes.json', JSON.stringify(indexSizes, null, 2));
const num = n => Number.isFinite(n) ? n.toFixed(2) : 'N/A';
const table = ['| Scenario | Actor | Operation | n | Min ms | p50 ms | p95 ms | Max ms | Success / expected reject / errors | Active req/s | Commands/req | Response B p50 | Block p50 range ms | Cold p50 ms | CPU ms | RSS MiB |',
  '| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'];
for (const row of summaries) table.push(`| ${row.scenario} | ${row.actor} | \`${row.path}\` | ${row.duration.n} | ${num(row.duration.min)} | ${num(row.duration.p50)} | ${num(row.duration.p95)} | ${num(row.duration.max)} | ${row.successes}/${row.expectedRejections}/${row.unexpected} | ${num(row.activeThroughput)} | ${num(row.commandsPerRequest)} | ${row.responseBytes.p50} | ${num(row.blockMedianRangeMs)} | ${num(row.cold.p50)} | ${num(row.cpuMicros/1000)} | ${num(row.peakRss/1048576)} |`);
await writeFile(out + '/read-table.md', table.join('\n') + '\n');
const explainTable = ['| Scenario | Collection | Docs | Keys | Cursor rows | Returned | Indexes | Stages |', '| --- | --- | ---: | ---: | ---: | ---: | --- | --- |'];
for (const row of plans.filter(row => row.docsExamined != null).sort((a,b) => b.docsExamined - a.docsExamined)) explainTable.push(`| ${row.scenario} | ${row.collection} | ${row.docsExamined} | ${row.keysExamined} | ${row.cursorReturned} | ${row.returned} | ${row.indexes.join(', ')} | ${row.stages.join(', ')} |`);
await writeFile(out + '/explain-table.md', explainTable.join('\n') + '\n');
console.log(JSON.stringify({ operations: summaries.length, samples: summaries.reduce((sum, row) => sum + row.duration.n, 0), unexpected: summaries.reduce((sum, row) => sum + row.unexpected, 0),
  unstable: summaries.reduce((sum, row) => sum + row.unstable, 0), cold: cold.length, coldErrors: summaries.reduce((sum, row) => sum + row.coldErrors, 0), coldMismatch: summaries.reduce((sum, row) => sum + row.coldMismatch, 0), mongoResources, plans: plans.length, explainsFailed: plans.filter(row => row.error).length, mixed, writes: writeSummary, highest: summaries.slice().sort((a,b)=>b.duration.p95-a.duration.p95).slice(0,10).map(({scenario,path,duration,commandsPerRequest,blockMedianRangeMs})=>({scenario,path,duration,commandsPerRequest,blockMedianRangeMs})),
  largestScans: plans.filter(p=>p.docsExamined!=null).sort((a,b)=>b.docsExamined-a.docsExamined).slice(0,10).map(({shape,...row})=>row) },null,2));
