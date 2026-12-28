import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomBytes, createHash } from 'node:crypto';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import path from 'node:path';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { issueAccessToken } from '../../src/services/token.service.js';

const [root, scenario] = process.argv.slice(2);
const evidence = path.resolve(root);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
const owner = JSON.parse((await readFile(evidence + '/ownership.json', 'utf8')).replace(/^\uFEFF/, ''));
const fixtures = JSON.parse(await readFile(evidence + '/fixtures.json', 'utf8'));
const fixture = fixtures.scenarios[scenario];
const settings = JSON.parse(await readFile(new URL('./measurement.json', import.meta.url), 'utf8'));
assert.equal(fixture.dbName, `b83_${owner.run}_${scenario}`);
assert.equal(owner.port, 27984);
assert.equal(owner.set, 'phase83bench');
assert.equal(owner.data, path.resolve('.cache', 'phase83-mongo-' + owner.run));
const uri = `mongodb://127.0.0.1:27984/${fixture.dbName}?directConnection=true`;
const config = readConfig({ ...settings.readConfig, PORT: '50984', MONGODB_URI: uri, CORS_ORIGIN: settings.corsOrigin,
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex') });
const started = performance.now();
await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, monitorCommands: true, autoCreate: false, autoIndex: false });
const client = mongoose.connection.getClient();
const admin = mongoose.connection.db.admin();
const hello = await admin.command({ hello: 1 });
const { parsed } = await admin.command({ getCmdLineOpts: 1 });
assert.equal(hello.setName, owner.set); assert.equal(hello.isWritablePrimary, true);
assert.deepEqual(hello.hosts, ['127.0.0.1:27984']); assert.equal(parsed.storage.dbPath, owner.data);
assert.equal(parsed.net.bindIp, '127.0.0.1'); assert.equal(parsed.net.port, 27984);
assert.equal((await admin.command({ serverStatus: 1 })).pid, owner.pid);
assert.equal(mongoose.connection.name, fixture.dbName);
const app = createApp({ config, logger: { info() {}, warn() {}, error() {} } });
app.locals.assessmentClock = () => new Date(settings.referenceClock);
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
assert.equal((await fetch(base + '/health/ready')).status, 200);
const tokens = Object.fromEntries(Object.entries(fixture.expected.actors).map(([key, id]) => [key, issueAccessToken(config, String(id))]));
let current;
const shapes = new Map();
const volatile = new Set(['asOf', 'computedAt', 'generatedAt', 'serverNow', 'serverTime', 'now', 'retryAfter', 'remainingSeconds', 'remainingMs', 'timeRemainingSeconds']);
function normalized(value) {
  if (Array.isArray(value)) return value.map(normalized);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(key => !volatile.has(key)).map(key => [key, normalized(value[key])]));
  return value;
}
const privateKeys = new Set(['passwordHash', 'refreshTokenHash', 'hiddenCases', 'expectedOutputHidden', 'clientSecret', 'leaseToken', 'sourceCode', 'providerResponse', 'privateOutput']);
function privateKey(value) {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) => privateKeys.has(key) || privateKey(child));
}
client.on('commandStarted', event => {
  if (!current) return;
  const name = event.commandName;
  current.counts[name] = (current.counts[name] ?? 0) + 1;
  if (!['find', 'aggregate', 'count', 'distinct'].includes(name) || !current.capture) return;
  const cmd = event.command;
  const fields = ['find', 'aggregate', 'count', 'distinct', 'filter', 'pipeline', 'query', 'key', 'sort', 'projection', 'skip', 'limit', 'hint', 'collation', 'allowDiskUse'];
  const shape = Object.fromEntries(fields.filter(key => cmd[key] !== undefined).map(key => [key, cmd[key]]));
  const encoded = mongoose.mongo.BSON.EJSON.stringify(shape, { relaxed: false });
  shapes.set(encoded, shape);
});
const warmupDetails = new Map();
async function request(op) {
  const start = performance.now();
  const response = await fetch(base + op.path, { headers: { Authorization: 'Bearer ' + tokens[op.actor] } });
  const bodyText = await response.text();
  const elapsed = performance.now() - start;
  let body;
  try { body = JSON.parse(bodyText); } catch { body = {}; }
  const data = body.data;
  const expected = op.expectedStatus ?? 200;
  const errors = [];
  if (response.status !== expected) errors.push('status');
  if (body.success !== (expected < 400)) errors.push('success');
  if (privateKey(data)) errors.push('privateField');
  if (data?.pagination && data.items && data.items.length > data.pagination.limit) errors.push('pageSize');
  if (scenario === 'history' && op.path === '/submissions?page=1&limit=50' && data?.pagination?.totalItems !== 1200) errors.push('historyCount');
  if (op.path === '/problems?page=1&limit=50' && fixture.expected.published != null && data?.pagination?.totalItems !== fixture.expected.published) errors.push('catalogCount');
  if (response.status === 200 && op.path.includes('recent-activity') && data?.recentActivity?.length !== (op.actor === 'empty' ? 0 : 8)) errors.push('recentCount');
  if (response.status === 200 && scenario.startsWith('coord_') && op.path.endsWith('/analytics/readiness') && (data?.cohortCount !== fixture.expected.cohort || data?.assessedCount !== fixture.expected.cohort - 1)) errors.push('cohortCount');
  const hash = createHash('sha256').update(JSON.stringify(normalized(data ?? body))).digest('hex');
  const key = op.actor + ':' + op.path;
  if (!warmupDetails.has(key)) warmupDetails.set(key, { hash, data: normalized(data ?? body) });
  const stable = warmupDetails.get(key).hash === hash;
  return { path: op.path, actor: op.actor, elapsedMs: elapsed, status: response.status, bytes: Buffer.byteLength(bodyText), errors, stable, hash,
    rateLimit: response.headers.get('ratelimit'), retryAfter: response.headers.get('retry-after') };
}
process.send({ ready: true, pid: process.pid, port: server.address().port, startupMs: performance.now() - started, asOf: new Date().toISOString(), pool: { maxPoolSize: client.options.maxPoolSize, minPoolSize: client.options.minPoolSize, maxConnecting: client.options.maxConnecting } });
process.on('message', async message => {
  try {
    if (message.action === 'close') {
      await new Promise(resolve => server.close(resolve));
      await mongoose.disconnect();
      process.send({ closed: true });
      process.disconnect();
      return;
    }
    if (message.action === 'details') {
      process.send({ data: [...warmupDetails], shapes: [...shapes.keys()] });
      return;
    }
    if (message.action === 'explain') {
      const plans = [];
      for (const encoded of message.shapes) {
        const command = mongoose.mongo.BSON.EJSON.parse(encoded);
        if (command.aggregate) command.cursor = {};
        try {
          const explanation = await mongoose.connection.db.command({ explain: command, verbosity: 'executionStats' });
          plans.push({ shape: encoded, explanation });
        } catch (error) { plans.push({ shape: encoded, error: error.codeName ?? error.message }); }
      }
      process.send({ plans }); return;
    }
    // Fresh synthetic access sessions are prepared outside the timed requests. Long paced blocks can outlive a token.
    for (const actor of new Set(message.operations.map(operation => operation.actor))) {
      tokens[actor] = issueAccessToken(config, String(fixture.expected.actors[actor]));
    }
    const cpu = process.cpuUsage();
    const start = performance.now();
    let peakRss = process.memoryUsage().rss;
    const sampler = setInterval(() => { peakRss = Math.max(peakRss, process.memoryUsage().rss); }, 250);
    current = { counts: {}, capture: message.capture };
    const beforeShapes = new Set(shapes.keys());
    let samples;
    try {
      if (message.concurrency > 1) {
        samples = await Promise.all(message.operations.map(request));
      } else {
        samples = [];
        for (const operation of message.operations) {
          const prior = { ...current.counts };
          const sample = await request(operation);
          sample.commands = Object.fromEntries(Object.entries(current.counts).map(([name, count]) => [name, count - (prior[name] ?? 0)]).filter(([, count]) => count));
          samples.push(sample);
        }
      }
    } finally { clearInterval(sampler); }
    const counts = current.counts;
    current = null;
    const usage = process.cpuUsage(cpu);
    process.send({ samples, counts, elapsedMs: performance.now() - start, cpuMicros: usage.user + usage.system, peakRss: Math.max(peakRss, process.memoryUsage().rss),
      shapes: [...shapes.keys()].filter(key => !beforeShapes.has(key)) });
  } catch (error) { process.send({ error: error.message }); }
});
