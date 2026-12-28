import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import path from 'node:path';
import mongoose from 'mongoose';
import { createApp } from '../../src/app.js';
import { readConfig } from '../../src/config/env.js';
import { issueAccessToken } from '../../src/services/token.service.js';

const evidence = path.resolve(process.argv[2] ?? '');
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
const owner = JSON.parse((await readFile(path.join(evidence, 'ownership.json'), 'utf8')).replace(/^\uFEFF/, ''));
const fixtures = JSON.parse(await readFile(path.join(evidence, 'fixtures.json'), 'utf8'));
const scenario = process.argv[3] ?? 'history';
const fixture = fixtures.scenarios[scenario];
assert.equal(fixture.dbName, `b83_${owner.run}_${scenario}`);
assert.equal(owner.port, 27984);
assert.equal(owner.set, 'phase83bench');
const uri = `mongodb://127.0.0.1:27984/${fixture.dbName}?directConnection=true`;
const config = readConfig({ NODE_ENV: 'test', PORT: '50984', MONGODB_URI: uri, CORS_ORIGIN: 'http://127.0.0.1:51984', JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false', JUDGE_WORKER_ENABLED: 'false', JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), JWT_REFRESH_SECRET: randomBytes(32).toString('hex') });
await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000, monitorCommands: true, autoCreate: false, autoIndex: false });
let server;
try {
  const admin = mongoose.connection.db.admin();
  const hello = await admin.command({ hello: 1 });
  const { parsed } = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(hello.setName, owner.set); assert.equal(hello.isWritablePrimary, true);
  assert.deepEqual(hello.hosts, ['127.0.0.1:27984']); assert.equal(parsed.storage.dbPath, owner.data);
  assert.equal(parsed.net.bindIp, '127.0.0.1'); assert.equal(parsed.net.port, owner.port);
  assert.equal((await admin.command({ serverStatus: 1 })).pid, owner.pid);
  assert.equal(mongoose.connection.name, fixture.dbName);
  const app = createApp({ config });
  if (scenario === 'assessment_queue') app.locals.assessmentClock = () => new Date(fixture.expected.clock);
  server = app.listen(config.port, '127.0.0.1');
  await once(server, 'listening');
  const client = mongoose.connection.getClient();
  const { maxPoolSize, minPoolSize, maxConnecting, waitQueueTimeoutMS, serverSelectionTimeoutMS } = client.options;
  const base = `http://127.0.0.1:${config.port}/api/v1`;
  const checks = [];
  const check = async (route, actor, expectedStatus = 200) => {
    const headers = actor ? { Authorization: `Bearer ${issueAccessToken(config, String(fixture.expected.actors[actor]))}` } : {};
    const response = await fetch(base + route, { headers });
    const body = await response.json();
    checks.push({ route, actor, status: response.status, expectedStatus, success: body.success, message: body.message });
    assert.equal(response.status, expectedStatus, JSON.stringify(body));
    return body;
  };
  await check('/health'); await check('/health/ready');
  if (scenario === 'history') {
    const catalog = await check('/problems?page=1&limit=50', 'student');
    assert.equal(catalog.data.pagination.totalItems, 248);
    assert.equal(catalog.data.items.length, 50);
    const emptyPage = await check('/problems?page=100&limit=50', 'student');
    assert.equal(emptyPage.data.items.length, 0);
    await check('/student/dashboard', 'student');
    const history = await check('/submissions?page=1&limit=50', 'student');
    assert.equal(history.data.pagination.totalItems, 1200);
    assert.equal(history.data.items.length, 50);
    const noHistory = await check('/submissions?page=1&limit=50', 'empty');
    assert.equal(noHistory.data.pagination.totalItems, 0);
    const recent = await check('/student/analytics/recent-activity?limit=8', 'student');
    assert.equal(recent.data.recentActivity.length, 8);
    for (const route of ['/student/analytics/overview', '/student/analytics/topics', '/student/analytics/difficulty', '/student/analytics/activity?period=90', '/student/progress/summary', '/student/progress/problems?page=1&limit=50', '/problems/bench-1/submissions?page=1&limit=50']) await check(route, 'student');
  }
  if (scenario === 'tracks') {
    await check('/placement-tracks?page=1&limit=25', 'student');
    await check('/student/placement-tracks?page=1&limit=25', 'student');
  }
  if (scenario === 'planner') {
    for (const route of ['/student/revisions/overview', '/student/revisions?page=1&limit=25', '/student/revisions/history?page=1&limit=25', '/student/practice-preferences', '/student/study-plan/today', '/student/study-plan/history?page=1&limit=25', '/student/daily-goals']) await check(route, 'student');
  }
  if (scenario === 'institutions') {
    const scope = `/coordinator/institutions/${fixture.expected.institution}`;
    const event = fixture.expected.events.released;
    for (const route of ['/batches', '/students', '/assessments', `/assessments/${event.id}/participants`, `/assessments/${event.id}/results`, `/assessments/${event.id}/leaderboard`]) await check(scope + route, 'coordinator');
    await check('/student/assessments', 'member-0');
    await check(`/student/assessments/${event.id}`, 'member-0');
    await check(`/student/assessments/${event.id}/leaderboard`, 'member-0');
    await check(`/student/assessment-attempts/${event.attempt}/result`, 'member-0');
  }
  if (scenario === 'assessment_queue') {
    await check('/student/assessments', 'queue-0');
    await check(`/student/assessments/${fixture.expected.events.open.id}`, 'queue-0');
  }
  if (scenario === 'coord_overflow') {
    await check(`/coordinator/institutions/${fixture.expected.institution}/analytics/topics`, 'coordinator', 409);
  } else if (scenario.startsWith('coord')) {
    const scope = `/coordinator/institutions/${fixture.expected.institution}`;
    const data = await check(scope + '/analytics/readiness', 'coordinator');
    assert.equal(data.data.cohortCount, fixture.expected.cohort);
    assert.equal(data.data.assessedCount, fixture.expected.cohort - 1);
    for (const route of ['/dashboard/overview', '/analytics/topics', '/analytics/difficulty', '/analytics/assessments?page=1&limit=25', `/students/${fixture.expected.actors.alice}/analytics`, '/analytics/batches?page=1&limit=25']) await check(scope + route, 'coordinator');
  }
  const output = { scenario, pid: process.pid, listener: server.address(), configuration: { nodeEnv: config.nodeEnv, uri, cors: config.corsOrigin, judge: config.judge, pool: { maxPoolSize, minPoolSize, maxConnecting, waitQueueTimeoutMS, serverSelectionTimeoutMS } }, checks };
  await writeFile(path.join(evidence, `http-${scenario}.json`), JSON.stringify(output, null, 2));
  console.log(JSON.stringify(output));
} finally {
  if (server?.listening) await new Promise(resolve => server.close(resolve));
  await mongoose.disconnect();
}
