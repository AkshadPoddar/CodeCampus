import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fork } from 'node:child_process';
import path from 'node:path';
import mongoose from 'mongoose';

const evidence = path.resolve(process.argv[2]);
const out = path.join(evidence, process.argv[3] ?? 'stage-b');
assert.equal(path.dirname(out), evidence);
assert.match(path.basename(out), /^stage-b(?:-[a-z0-9-]+)?$/);
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
const read = async file => JSON.parse(await readFile(file, 'utf8'));
const fixtures = await read(evidence + '/fixtures.json');
const ops = await read(out + '/operations.json');
const snapshots = {};
const dataByScenario = {};
for (const scenario of new Set(ops.map(op => op.scenario))) {
  snapshots[scenario] = mongoose.mongo.BSON.EJSON.parse(await readFile(evidence + '/snapshot-' + scenario + '.ejson', 'utf8'));
  dataByScenario[scenario] = new Map(await read(out + '/correctness-' + scenario + '.json'));
}
const id = value => String(value);
const desc = (a, b) => +b.createdAt - +a.createdAt || id(b._id).localeCompare(id(a._id));
const checkResults = [];
function check(op, label, callback) {
  try { callback(); checkResults.push({ scenario: op.scenario, operation: op.path, actor: op.actor, label, pass: true }); }
  catch (error) { checkResults.push({ scenario: op.scenario, operation: op.path, actor: op.actor, label, pass: false, error: error.message }); }
}
function official(row) {
  return row.assessmentContext == null && row.type === 'submission' && row.operation === 'submission' && row.provider === 'jdoodle';
}
function eligible(row) {
  if (!official(row) || row.status !== 'completed' || !(row.completedAt instanceof Date) || row.failureReason != null || row.quotaCode != null) return false;
  return (row.countsForProgress === true && ['accepted', 'wrong_answer', 'compilation_error', 'runtime_error', 'time_limit_exceeded', 'memory_limit_exceeded', 'output_limit_exceeded'].includes(row.verdict))
    || (['accepted_output_based', 'wrong_answer_output_based'].includes(row.verdict) && row.gradingMethod === 'output_based' && row.totalCases > 0 && row.totalCases === row.executedCases && row.totalCases === row.comparedCases
      && (row.verdict === 'accepted_output_based' ? row.totalCases === row.matchedCases : row.matchedCases >= 0 && row.matchedCases < row.totalCases))
    || (['inferred_compilation_error', 'inferred_runtime_error', 'output_limit_exceeded'].includes(row.verdict) && row.executedCases > 0);
}
const won = row => ['accepted', 'accepted_output_based'].includes(row.verdict);
function privacy(value) {
  if (!value || typeof value !== 'object') return;
  if (value.suppressed === true) for (const key of ['pooledPracticeAccuracy', 'weakShare']) if (key in value) assert.equal(value[key], null);
  for (const child of Object.values(value)) privacy(child);
}
for (const op of ops) {
  const found = dataByScenario[op.scenario].get(op.actor + ':' + op.path);
  assert.ok(found, op.path);
  const data = found.data;
  const scenario = snapshots[op.scenario];
  const expected = fixtures.scenarios[op.scenario].expected;
  const url = new URL(op.path, 'http://127.0.0.1');
  const page = Number(url.searchParams.get('page') ?? 1), limit = Number(url.searchParams.get('limit') ?? 20);
  const actorId = expected.actors[op.actor];
  const owned = (scenario.executions?.documents ?? []).filter(row => id(row.userId) === actorId && row.assessmentContext == null);
  if (url.pathname === '/problems') {
    check(op, 'catalog filter, exact page, stable order and metadata', () => {
      let rows = scenario.problems.documents.filter(row => row.status === 'published');
      for (const key of ['difficulty', 'topic', 'search']) if (url.searchParams.has(key)) {
        const value = url.searchParams.get(key);
        rows = rows.filter(row => key === 'topic' ? row.topics.includes(value) : key === 'search' ? row.title.toLowerCase().includes(value.toLowerCase()) : row.difficulty === value);
      }
      const sort = url.searchParams.get('sort') ?? 'problemNumber', order = url.searchParams.get('order') === 'desc' ? -1 : 1;
      rows.sort((a,b) => (a[sort] < b[sort] ? -1 : a[sort] > b[sort] ? 1 : a.problemNumber - b.problemNumber) * order);
      assert.equal(data.pagination.totalItems, rows.length);
      assert.deepEqual(data.items.map(row => row.slug), rows.slice((page-1)*limit, page*limit).map(row => row.slug));
    });
  }
  if (url.pathname === '/submissions' || /\/problems\/[^/]+\/submissions/.test(url.pathname)) {
    check(op, 'owned submission IDs, ordering, metadata', () => {
      let rows = owned.filter(row => row.type === 'submission');
      if (url.pathname !== '/submissions') rows = rows.filter(row => row.problemSlug === url.pathname.split('/')[2]);
      rows.sort(desc);
      assert.equal(data.pagination.totalItems, rows.length);
      assert.deepEqual(data.items.map(row => row.submissionId), rows.slice((page-1)*limit, page*limit).map(row => id(row._id)));
    });
  }
  if (url.pathname === '/student/dashboard') check(op, 'current dashboard identity', () => assert.equal(data.user.id, actorId));
  if (url.pathname.includes('/student/analytics/')) {
    const rows = owned.filter(eligible);
    const successes = rows.filter(won);
    if (data.overview) {
      check(op, 'eligible denominator, successes, unique completions, accuracy, recommendations', () => {
        assert.equal(data.overview.eligibleSubmissions, rows.length);
        assert.equal(data.overview.successfulSubmissions, successes.length);
        assert.equal(data.overview.completedProblems, new Set(successes.map(row => id(row.problemId))).size);
        assert.equal(data.overview.attemptedProblems, new Set(rows.map(row => id(row.problemId))).size);
        if (!rows.length) assert.equal(data.overview.practiceAccuracy, null);
        const completed = new Set(successes.map(row => id(row.problemId)));
        const published = new Set(scenario.problems.documents.filter(row => row.status === 'published').map(row => id(row._id)));
        assert.ok(data.recommendations.every(row => published.has(row.problemId) && !completed.has(row.problemId)));
        assert.equal(new Set(data.recommendations.map(row => row.problemId)).size, data.recommendations.length);
      });
    }
    if (data.difficulty) check(op, 'published difficulty counts and practice denominators', () => {
      for (const item of data.difficulty) {
        const available = scenario.problems.documents.filter(row => row.status === 'published' && row.difficulty === item.difficulty);
        const availableIds = new Set(available.map(row => id(row._id)));
        assert.equal(item.availableProblems, available.length);
        assert.equal(item.eligibleSubmissions, rows.filter(row => availableIds.has(id(row.problemId))).length);
      }
    });
    if (data.topics) check(op, 'topic eligible and successful counts including historical facts', () => {
      for (const topic of data.topics) {
        const ids = new Set(scenario.problems.documents.filter(row => row.topics.includes(topic.topic)).map(row => id(row._id)));
        assert.equal(topic.eligibleSubmissions, rows.filter(row => ids.has(id(row.problemId))).length);
        assert.equal(topic.successfulSubmissions, successes.filter(row => ids.has(id(row.problemId))).length);
      }
    });
    if (data.recentActivity) check(op, 'eight newest official submissions and eligibility markers', () => {
      const recent = owned.filter(official).sort(desc).slice(0,8);
      assert.deepEqual(data.recentActivity.map(row => row.submissionId), recent.map(row => id(row._id)));
      for (const [i, row] of data.recentActivity.entries()) assert.equal(row.eligibleForAnalytics, eligible(recent[i]));
    });
    if (data.verdicts) check(op, 'activity eligible total', () => assert.equal(data.verdicts.total, rows.length));
  }
  if (op.scenario === 'tracks' && url.pathname === '/placement-tracks') check(op, 'track count and page size', () => assert.equal(data.pagination.totalItems, 300));
  if (op.scenario === 'tracks' && url.pathname === '/student/placement-tracks') check(op, 'owner enrollment count', () => assert.equal(data.pagination.totalItems, 201));
  if (op.scenario === 'tracks' && url.pathname.endsWith('/progress')) check(op, 'primary curriculum total', () => {
    assert.equal(data.progress.requiredTotal + data.progress.optionalTotal, 80);
  });
  if (op.scenario === 'planner' && url.pathname === '/student/study-plan/history') check(op, 'owner historical plan count', () => assert.equal(data.pagination.totalItems, 30));
  if (op.scenario === 'planner' && url.pathname === '/student/revisions' && url.searchParams.get('category') === 'unavailable') check(op, 'two archived schedules for this owner', () => assert.equal(data.pagination.totalItems, 2));
  if (op.scenario === 'institutions' && url.pathname.endsWith('/participants')) check(op, 'frozen roster total', () => assert.equal(data.pagination.totalItems, 20));
  if (op.scenario === 'institutions' && url.pathname.endsWith('/leaderboard')) check(op, 'exact shared ranking and scope-private student board', () => {
    assert.equal(data.pagination.totalItems, 20);
    assert.deepEqual(data.items.map(row => row.rank), [...Array(10).fill(1), ...Array(10).fill(11)]);
    if (op.actor === 'member-0') assert.ok(data.items.every(row => !('studentId' in row)));
  });
  if (op.scenario.startsWith('coord_') && op.expectedStatus === 200) check(op, 'coordinator privacy suppression', () => privacy(data));
  if (op.scenario.startsWith('coord_') && url.pathname.endsWith('/analytics/readiness') && !url.searchParams.has('batchId')) check(op, 'cohort readiness counts', () => {
    assert.equal(data.cohortCount, expected.cohort); assert.equal(data.assessedCount, expected.cohort - 1);
  });
}
function reply(child) {
  return new Promise((resolve, reject) => {
    const exited = code => { child.off('message', ready); reject(new Error('worker exit ' + code)); };
    const ready = msg => { child.off('exit', exited); msg.error ? reject(new Error(msg.error)) : resolve(msg); };
    child.once('exit', exited); child.once('message', ready);
  });
}
async function send(child, message) {
  const result = reply(child);
  child.send(message);
  return result;
}
const boundary = [];
for (const scenario of ['history', 'institutions', 'coord_large']) {
  const child = fork(new URL('./read-worker.js', import.meta.url), [evidence, scenario], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  try {
    await reply(child);
    const expected = fixtures.scenarios[scenario].expected;
    const probes = [];
    if (scenario === 'history') {
      const foreign = snapshots.history.executions.documents.find(row => id(row.userId) === expected.actors.foreign);
      probes.push({ path: '/submissions/' + id(foreign._id), actor: 'student', expectedStatus: 404 });
      probes.push({ path: '/student/analytics/overview', actor: 'admin', expectedStatus: 403 });
    } else if (scenario === 'institutions') {
      probes.push({ path: '/student/assessment-attempts/' + expected.events.released.attempt + '/result', actor: 'member-1', expectedStatus: 404 });
      probes.push({ path: '/coordinator/institutions/' + expected.foreignInstitution + '/students', actor: 'coordinator', expectedStatus: 404 });
    } else {
      probes.push({ path: '/coordinator/institutions/' + expected.institution + '/analytics/readiness', actor: 'other', expectedStatus: 404 });
    }
    const result = await send(child, { operations: probes, concurrency: 1, capture: false });
    boundary.push({ scenario, probes, samples: result.samples });
    if (scenario === 'history') {
      const operation = { actor: 'student', path: '/student/analytics/recent-activity?limit=8', expectedStatus: 200 };
      const limited = await send(child, { operations: [...Array(30).fill(operation), { ...operation, expectedStatus: 429 }], concurrency: 1, capture: false });
      boundary.push({ scenario, rateLimitCheck: true, samples: limited.samples });
    }
  } finally { await send(child, { action: 'close' }).catch(() => child.kill()); }
}
await writeFile(out + '/semantic-correctness.json', JSON.stringify({ checks: checkResults, boundary }, null, 2));
console.log('Semantic checks', checkResults.filter(check => check.pass).length, '/', checkResults.length, 'failures', checkResults.filter(check => !check.pass));
console.log('Boundary checks', boundary.flatMap(row => row.samples).filter(sample => !sample.errors.length).length, '/', boundary.flatMap(row => row.samples).length, 'failures', boundary.flatMap(row => row.samples).filter(sample => sample.errors.length));
