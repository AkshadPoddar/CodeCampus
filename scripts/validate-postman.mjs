import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const collection = JSON.parse(await readFile(new URL('../postman/CodeCampus.postman_collection.json', import.meta.url), 'utf8'));
const environment = JSON.parse(await readFile(new URL('../postman/CodeCampus.local.postman_environment.json', import.meta.url), 'utf8'));

assert.equal(collection.info.name, 'CodeCampus API');
assert.equal(collection.info.schema, 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json');
assert.equal(collection.item.length, 26);
assert.equal(environment._postman_variable_scope, 'environment');
assert.equal(environment.values.find((value) => value.key === 'baseUrl').value, 'http://localhost:5000');

for (const role of ['student', 'coordinator', 'admin']) {
  assert.match(environment.values.find((value) => value.key === `${role}Email`).value, /@example\.test$/);
}
for (const key of [
  'accessToken', 'studentPassword', 'coordinatorPassword', 'adminPassword',
  'studentAccessToken', 'coordinatorAccessToken', 'adminAccessToken',
  'secondStudentPassword', 'secondStudentAccessToken',
]) {
  const variable = environment.values.find((value) => value.key === key);
  assert.equal(variable.type, 'secret');
  assert.equal(variable.value, '');
}

function validateRequest(item, method, path) {
  assert.equal(item.request.method, method);
  const query = (item.request.url.query ?? []).map(({ key, value }) => `${key}=${value}`).join('&');
  assert.equal(item.request.url.raw, `{{baseUrl}}/api/v1/${path}${query ? `?${query}` : ''}`);
  assert.equal(item.request.url.path.join('/'), `api/v1/${path}`);
  assert.ok(item.event.find(({ listen }) => listen === 'test')?.script.exec.length > 0);
  for (const { script } of item.event) new vm.Script(script.exec.join('\n'));
}

validateRequest(collection.item[0], 'GET', 'health');
validateRequest(collection.item[1], 'GET', 'health/ready');

const folder = collection.item[2];
assert.equal(folder.name, 'Authentication');
const expected = [
  ['Register student', 'POST', 'auth/register'],
  ['Duplicate registration', 'POST', 'auth/register'],
  ['Invalid registration', 'POST', 'auth/register'],
  ['Attempted privileged public registration', 'POST', 'auth/register'],
  ['Invalid login', 'POST', 'auth/login'],
  ['Unauthorized request', 'GET', 'auth/me'],
  ['Login student', 'POST', 'auth/login'],
  ['Get current user', 'GET', 'auth/me'],
  ['Student dashboard access', 'GET', 'student/dashboard'],
  ['Forbidden role access', 'GET', 'admin/dashboard'],
  ['Refresh access token', 'POST', 'auth/refresh'],
  ['Logout', 'POST', 'auth/logout'],
  ['Login coordinator', 'POST', 'auth/login'],
  ['Coordinator dashboard access', 'GET', 'coordinator/dashboard'],
  ['Login admin', 'POST', 'auth/login'],
  ['Administrator dashboard access', 'GET', 'admin/dashboard'],
];
assert.equal(folder.item.length, expected.length);
for (const [name, method, path] of expected) {
  const item = folder.item.find((entry) => entry.name === name);
  assert.ok(item, name);
  validateRequest(item, method, path);
  if (['auth/login', 'auth/refresh', 'auth/logout'].includes(path)) {
    assert.equal(item.request.header.find(({ key }) => key === 'Origin')?.value, '{{frontendOrigin}}');
  }
}

const problemFolders = [
  ['Problem Library', 9], ['Administrator Problems', 10],
  ['Administrator Test Cases', 9], ['Problem Authorization Tests', 8],
];
for (const [index, [name, count]] of problemFolders.entries()) {
  const problemFolder = collection.item[index + 3];
  assert.equal(problemFolder.name, name);
  assert.equal(problemFolder.item.length, count);
  assert.equal(new Set(problemFolder.item.map((item) => item.name)).size, count);
  for (const item of problemFolder.item) {
    const { method, url, auth } = item.request;
    assert.ok(['GET', 'POST', 'PATCH', 'DELETE'].includes(method));
    const path = url.path.slice(2).join('/');
    validateRequest(item, method, path);
    if (auth.type === 'noauth') {
      assert.equal(item.name, 'Anonymous access is rejected');
    } else {
      assert.equal(auth.type, 'bearer');
      const token = auth.bearer.find(({ key }) => key === 'token').value;
      assert.match(token, /^\{\{(student|admin|coordinator)AccessToken\}\}$/);
      if (name.startsWith('Administrator')) assert.equal(token, '{{adminAccessToken}}');
      if (name === 'Problem Authorization Tests') assert.notEqual(token, '{{adminAccessToken}}');
    }
  }
}
const judgeFolders = [
  ['Judge Availability', 2], ['Sample Code Execution', 3], ['Custom Code Execution', 2],
  ['Code Submissions', 4], ['Submission History', 2], ['Student Progress', 2],
  ['Judge Usage', 1], ['Execution Authorization Tests', 5], ['Execution Validation Tests', 10],
];
for (const [index, [name, count]] of judgeFolders.entries()) {
  const judgeFolder = collection.item[7 + index];
  assert.equal(judgeFolder.name, name);
  assert.equal(judgeFolder.item.length, count);
  assert.equal(new Set(judgeFolder.item.map((item) => item.name)).size, count);
  for (const item of judgeFolder.item) {
    const { method, url, auth, header } = item.request;
    const path = url.path.slice(2).join('/');
    assert.ok(['GET', 'POST'].includes(method));
    validateRequest(item, method, path);
    if (auth.type === 'bearer') {
      assert.match(auth.bearer[0].value, /^\{\{(student|secondStudent|coordinator|admin)AccessToken\}\}$/);
    } else {
      assert.equal(auth.type, 'noauth');
    }
    if (method === 'POST' && path.startsWith('problems/')) {
      assert.ok(header.some(({ key }) => key === 'Idempotency-Key'));
      const guard = item.event.find(({ listen }) => listen === 'prerequest').script.exec.join('\n');
      assert.match(guard, /judgeMode.*pm\.execution\.skipRequest/);
    }
  }
}
assert.equal(environment.values.find(({ key }) => key === 'judgeAllowMockWrites').value, 'false');
const analytics = collection.item[16];
assert.equal(analytics.name, 'Phase 5 • Student Analytics');
assert.equal(analytics.item.length, 21);
assert.equal(new Set(analytics.item.map(({ name }) => name)).size, analytics.item.length);
for (const [name, route] of [
  ['Student analytics overview', 'overview'],
  ['Difficulty analytics', 'difficulty'],
  ['Topic analytics', 'topics'],
  ['Topic assessments for a new student', 'topics'],
  ['Reject anonymous topic assessment', 'topics'],
  ['Recent activity', 'recent-activity'],
  ['Performance trends', 'activity'],
]) {
  assert.equal(analytics.item.find((item) => item.name === name)?.request.url.path.at(-1), route);
}
for (const item of analytics.item) {
  const { url, auth } = item.request;
  const path = url.path.slice(2).join('/');
  assert.match(path, /^student\/analytics\/(overview|difficulty|topics|recent-activity|activity)$/);
  validateRequest(item, 'GET', path);
  if (auth.type === 'bearer') assert.match(auth.bearer[0].value, /^\{\{(student|secondStudent|coordinator)AccessToken\}\}$/);
  else assert.equal(auth.type, 'noauth');
}
const phase6 = collection.item[17];
assert.equal(phase6.name, 'Phase 6');
assert.equal(new Set(phase6.item.map(({ name }) => name)).size, phase6.item.length);
const phase6Guard = phase6.event.find(({ listen }) => listen === 'prerequest').script.exec.join('\n');
new vm.Script(phase6Guard);
assert.match(phase6Guard, /phase6FixtureMode.*pm\.execution\.skipRequest/);
const phase6Routes = new Set([
  'GET student/revisions/overview', 'GET student/revisions', 'GET student/revisions/history',
  'POST student/revisions/reconcile', 'POST student/revisions/:id/review',
  'GET admin/placement-tracks', 'POST admin/placement-tracks', 'GET admin/placement-tracks/:id',
  'PATCH admin/placement-tracks/:id', 'POST admin/placement-tracks/:id/publish',
  'POST admin/placement-tracks/:id/revise', 'POST admin/placement-tracks/:id/archive',
  'GET placement-tracks', 'GET placement-tracks/:slug', 'GET student/placement-tracks',
  'GET student/placement-tracks/:id/progress', 'POST student/placement-tracks/:id/enroll', 'PATCH student/placement-tracks/:id',
  'GET student/practice-preferences', 'PATCH student/practice-preferences', 'GET student/study-plan/today',
  'POST student/study-plan/today/generate', 'POST student/study-plan/today/refresh',
  'GET student/study-plan/history', 'GET student/daily-goals',
]);
const successfulRoutes = new Set();
for (const item of phase6.item) {
  const { method, url, auth, header, body } = item.request;
  const path = url.path.slice(2).join('/');
  validateRequest(item, method, path);
  if (auth.type === 'bearer') assert.match(auth.bearer[0].value, /^\{\{(student|secondStudent|coordinator|admin)AccessToken\}\}$/);
  else assert.equal(auth.type, 'noauth');
  if (body) JSON.parse(body.raw);
  if (path.endsWith('/review')) assert.ok(header.some(({ key }) => key === 'Idempotency-Key'));
  if (item.event.find(({ listen }) => listen === 'test').script.exec.some((line) => /have\.status\(20[01]\)/.test(line))) {
    const normalized = path.replace(/\{\{phase6\w+Id\}\}/g, ':id').replace(/placement-tracks\/phase6-synthetic-preparation$/, 'placement-tracks/:slug');
    successfulRoutes.add(`${method} ${normalized}`);
  }
}
assert.deepEqual(successfulRoutes, phase6Routes);
for (const variable of environment.values.filter(({ key }) => key.startsWith('phase6'))) assert.equal(variable.value, '');
const phase72 = collection.item[18];
assert.equal(phase72.name, 'Milestone 7.2');
assert.deepEqual(phase72.item.map(({ name }) => name), [
  'Institution Management', 'Coordinator Assignment', 'Institutional Membership', 'Batch Management',
  'Batch Student Membership', 'Authorization and Negative Tests',
]);
const phase72Guard = phase72.event.find(({ listen }) => listen === 'prerequest').script.exec.join('\n');
new vm.Script(phase72Guard);
assert.match(phase72Guard, /phase72FixtureMode.*pm\.execution\.skipRequest/);
const phase72Routes = new Set([
  'GET admin/institutions', 'POST admin/institutions', 'GET admin/institutions/:id', 'PATCH admin/institutions/:id',
  'GET admin/institutions/:id/coordinators', 'POST admin/institutions/:id/coordinators', 'PATCH admin/institutions/:id/coordinators/:id',
  'GET admin/institutions/:id/memberships', 'PATCH admin/institutions/:id/memberships/:id',
  'GET admin/institutions/:id/audit', 'GET admin/institutions/:id/activity',
  'GET coordinator/institutions', 'GET student/institutions', 'POST student/institutions/membership-requests',
  'GET student/institutions/:id/batches',
  'GET coordinator/institutions/:id/batches', 'POST coordinator/institutions/:id/batches',
  'GET coordinator/institutions/:id/batches/:id', 'PATCH coordinator/institutions/:id/batches/:id',
  'GET coordinator/institutions/:id/students',
  'GET coordinator/institutions/:id/batches/:id/students', 'POST coordinator/institutions/:id/batches/:id/students',
  'PATCH coordinator/institutions/:id/batches/:id/students/:id',
]);
const phase72SuccessfulRoutes = new Set();
const phase72Requests = phase72.item.flatMap(({ item }) => item);
assert.equal(new Set(phase72Requests.map(({ name }) => name)).size, phase72Requests.length);
for (const item of phase72Requests) {
  const { method, url, auth, header, body } = item.request;
  const path = url.path.slice(2).join('/');
  validateRequest(item, method, path);
  if (path === 'auth/login') {
    assert.equal(auth.type, 'noauth');
    assert.equal(body.raw, '{{authBody}}');
    assert.equal(header.find(({ key }) => key === 'Origin')?.value, '{{frontendOrigin}}');
    continue;
  }
  if (body) JSON.parse(body.raw);
  const normalized = path.replace(/\{\{phase72\w+Id\}\}/g, ':id');
  assert.ok(phase72Routes.has(`${method} ${normalized}`), `Unexpected Milestone 7.2 route: ${path}`);
  if (auth.type === 'bearer') assert.match(auth.bearer[0].value, /^\{\{(student|secondStudent|coordinator|admin|phase72OtherCoordinator)AccessToken\}\}$/);
  else assert.equal(auth.type, 'noauth');
  if (item.event.find(({ listen }) => listen === 'test').script.exec.some((line) => /have\.status\(20[01]\)/.test(line))) {
    phase72SuccessfulRoutes.add(`${method} ${normalized}`);
  }
}
assert.deepEqual(phase72SuccessfulRoutes, phase72Routes);
for (const variable of environment.values.filter(({ key }) => key.startsWith('phase72'))) {
  assert.equal(variable.value, '');
  if (/Password|AccessToken/.test(variable.key)) assert.equal(variable.type, 'secret');
}
const phase73 = collection.item[19];
assert.equal(phase73.name, 'Assessment Management');
const phase73Guard = phase73.event.find(({ listen }) => listen === 'prerequest').script.exec.join('\n');
new vm.Script(phase73Guard);
assert.match(phase73Guard, /phase73FixtureMode.*pm\.execution\.skipRequest/);
const phase73Routes = new Set([
  'GET coordinator/institutions/:id/assessments', 'POST coordinator/institutions/:id/assessments',
  'GET coordinator/institutions/:id/assessments/:id', 'PATCH coordinator/institutions/:id/assessments/:id',
  'GET coordinator/institutions/:id/assessments/:id/capacity', 'POST coordinator/institutions/:id/assessments/:id/publish',
  'POST coordinator/institutions/:id/assessments/:id/cancel', 'POST coordinator/institutions/:id/assessments/:id/archive',
  'GET admin/institutions/:id/assessments', 'GET admin/institutions/:id/assessments/:id',
  'POST admin/institutions/:id/assessments/:id/cancel', 'POST admin/institutions/:id/assessments/:id/archive',
  'POST admin/institutions/:id/capacity-confirmations',
]);
const verifiedRoutes = new Set();
assert.equal(new Set(phase73.item.map(({ name }) => name)).size, phase73.item.length);
for (const item of phase73.item) {
  const { method, url, auth, header, body } = item.request;
  const path = url.path.slice(2).join('/');
  validateRequest(item, method, path);
  if (path === 'auth/login') {
    assert.equal(auth.type, 'noauth');
    assert.equal(body.raw, '{{authBody}}');
    assert.equal(header.find(({ key }) => key === 'Origin')?.value, '{{frontendOrigin}}');
    continue;
  }
  if (body) JSON.parse(body.raw);
  if (auth.type === 'bearer') assert.match(auth.bearer[0].value, /^\{\{(student|coordinator|admin|phase72OtherCoordinator)AccessToken\}\}$/);
  else assert.equal(auth.type, 'noauth');
  const normalized = `${method} ${path.replace(/\{\{phase73\w+Id\}\}/g, ':id')}`;
  const test = item.event.find(({ listen }) => listen === 'test').script.exec;
  if (phase73Routes.has(normalized) && test.some((line) => /have\.status\(20[01]\)/.test(line) ||
    (normalized.endsWith('/capacity-confirmations') && /have\.status\(409\)/.test(line)))) verifiedRoutes.add(normalized);
}
assert.deepEqual(verifiedRoutes, phase73Routes);
for (const { value } of environment.values.filter(({ key }) => key.startsWith('phase73'))) assert.equal(value, '');
const phase74Routes = new Set([
  'GET student/assessments', 'GET student/assessments/:id', 'POST student/assessments/:id/start',
  'GET student/assessment-attempts/:id', 'GET student/assessment-attempts/:id/problems/:id',
  'POST student/assessment-attempts/:id/run', 'POST student/assessment-attempts/:id/submit',
  'GET student/assessment-attempts/:id/executions', 'GET student/assessment-attempts/:id/executions/:id',
  'POST student/assessment-attempts/:id/finish', 'GET coordinator/institutions/:id/assessments/:id/participants',
  'GET admin/institutions/:id/assessments/:id/participants',
]);
const phase74Verified = new Set();
function validateAssessmentFolder(folder) {
  const guard = folder.event.find(({ listen }) => listen === 'prerequest').script.exec.join('\n');
  new vm.Script(guard);
  assert.match(guard, /phase74FixtureMode.*pm\.execution\.skipRequest/);
  for (const item of folder.item) {
    if (item.item) { validateAssessmentFolder(item); continue; }
    const { method, url, auth, header, body } = item.request;
    const path = url.path.slice(2).join('/');
    validateRequest(item, method, path);
    if (path === 'auth/login') {
      assert.equal(auth.type, 'noauth');
      assert.equal(body.raw, '{{authBody}}');
      assert.equal(header.find(({ key }) => key === 'Origin')?.value, '{{frontendOrigin}}');
      continue;
    }
    if (body) JSON.parse(body.raw);
    if (auth.type === 'bearer') assert.match(auth.bearer[0].value, /^\{\{(student|secondStudent|coordinator|admin|phase72OtherCoordinator)AccessToken\}\}$/);
    else assert.equal(auth.type, 'noauth');
    const normalized = method + ' ' + path.replace(/\{\{phase74\w+Id\}\}/g, ':id');
    if (normalized.endsWith('/run') || normalized.endsWith('/submit')) assert.match(header.find(({ key }) => key === 'Idempotency-Key')?.value, /^[A-Za-z0-9._-]{8,128}$/);
    const test = item.event.find(({ listen }) => listen === 'test').script.exec;
    if (phase74Routes.has(normalized) && test.some((line) => /have\.status\(20[012]\)/.test(line))) phase74Verified.add(normalized);
  }
}
for (const [index, name] of ['Assessment Discovery', 'Assessment Participation', 'Assessment Execution'].entries()) {
  const folder = collection.item[20 + index];
  assert.equal(folder.name, name);
  validateAssessmentFolder(folder);
}
assert.deepEqual(phase74Verified, phase74Routes);
assert.equal(environment.values.filter(({ key }) => key.startsWith('phase74')).length, 10);
for (const { value } of environment.values.filter(({ key }) => key.startsWith('phase74'))) assert.equal(value, '');
const phase75Routes = new Set([
  'GET coordinator/institutions/:id/assessments/:id/results', 'GET admin/institutions/:id/assessments/:id/results',
  'POST coordinator/institutions/:id/assessments/:id/finalize', 'POST admin/institutions/:id/assessments/:id/finalize',
  'POST coordinator/institutions/:id/assessments/:id/release-results', 'POST admin/institutions/:id/assessments/:id/release-results',
  'GET coordinator/institutions/:id/assessments/:id/leaderboard', 'GET admin/institutions/:id/assessments/:id/leaderboard',
  'GET student/assessment-attempts/:id/result', 'GET student/assessments/:id/leaderboard',
]);
const phase75Verified = new Set();
function validateResultFolder(folder) {
  const guard = folder.event.find(({ listen }) => listen === 'prerequest').script.exec.join('\n');
  new vm.Script(guard);
  assert.match(guard, /phase75FixtureMode.*pm\.execution\.skipRequest/);
  for (const item of folder.item) {
    if (item.item) { validateResultFolder(item); continue; }
    const { method, url, auth, header, body } = item.request;
    const path = url.path.slice(2).join('/');
    validateRequest(item, method, path);
    if (path === 'auth/login') {
      assert.equal(auth.type, 'noauth'); assert.equal(body.raw, '{{authBody}}');
      assert.equal(header.find(({ key }) => key === 'Origin')?.value, '{{frontendOrigin}}');
      continue;
    }
    if (body) JSON.parse(body.raw);
    if (auth.type === 'bearer') assert.match(auth.bearer[0].value, /^\{\{(student|secondStudent|coordinator|admin|phase72OtherCoordinator|phase75ThirdStudent)AccessToken\}\}$/);
    else assert.equal(auth.type, 'noauth');
    const normalized = method + ' ' + path.replace(/\{\{phase75\w+Id\}\}/g, ':id');
    assert.ok(phase75Routes.has(normalized), `Unexpected Milestone 7.5 route: ${path}`);
    if (item.event.find(({ listen }) => listen === 'test').script.exec.some((line) => /have\.status\(200\)/.test(line))) phase75Verified.add(normalized);
  }
}
for (const [index, name] of ['Assessment Results', 'Leaderboards'].entries()) {
  const folder = collection.item[23 + index]; assert.equal(folder.name, name); validateResultFolder(folder);
}
assert.deepEqual(phase75Verified, phase75Routes);
const phase75Variables = environment.values.filter(({ key }) => key.startsWith('phase75'));
assert.equal(phase75Variables.length, 9);
for (const variable of phase75Variables) {
  assert.equal(variable.value, '');
  if (/Password|AccessToken/.test(variable.key)) assert.equal(variable.type, 'secret');
}
const phase76Routes = new Set([
  'GET coordinator/institutions/:id/dashboard/overview', 'GET coordinator/institutions/:id/analytics/topics',
  'GET coordinator/institutions/:id/analytics/difficulty', 'GET coordinator/institutions/:id/analytics/readiness',
  'GET coordinator/institutions/:id/analytics/assessments', 'GET coordinator/institutions/:id/students/:id/analytics',
  'GET coordinator/institutions/:id/analytics/batches',
]);
const phase76Folder = collection.item[25];
assert.equal(phase76Folder.name, 'Coordinator Analytics');
const phase76Guard = phase76Folder.event.find(({ listen }) => listen === 'prerequest').script.exec.join('\n');
new vm.Script(phase76Guard);
assert.match(phase76Guard, /phase76FixtureMode.*pm\.execution\.skipRequest/);
const phase76Verified = new Set();
for (const item of phase76Folder.item) {
  const { method, url, auth, header, body } = item.request;
  const path = url.path.slice(2).join('/');
  validateRequest(item, method, path);
  if (path === 'auth/login') {
    assert.equal(auth.type, 'noauth'); assert.equal(body.raw, '{{authBody}}');
    assert.equal(header.find(({ key }) => key === 'Origin')?.value, '{{frontendOrigin}}');
    continue;
  }
  if (auth.type === 'bearer') assert.match(auth.bearer[0].value, /^\{\{(coordinator|student|phase76Revoked|phase76Inactive)AccessToken\}\}$/);
  else assert.equal(auth.type, 'noauth');
  const normalized = method + ' ' + path.replace(/\{\{phase76\w+Id\}\}/g, ':id');
  assert.ok(phase76Routes.has(normalized), `Unexpected Milestone 7.6 route: ${path}`);
  if (item.event.find(({ listen }) => listen === 'test').script.exec.some((line) => /have\.status\(200\)/.test(line))) phase76Verified.add(normalized);
}
assert.deepEqual(phase76Verified, phase76Routes);
const phase76Variables = environment.values.filter(({ key }) => key.startsWith('phase76'));
assert.equal(phase76Variables.length, 14);
for (const variable of phase76Variables) {
  assert.equal(variable.value, '');
  if (variable.key.endsWith('AccessToken')) assert.equal(variable.type, 'secret');
}
const countRequests = (items) => items.reduce((count, item) => count + (item.item ? countRequests(item.item) : 1), 0);
const requestCount = countRequests(collection.item);
console.info(`Postman export check passed for ${requestCount} requests, all scripts, all ${phase6Routes.size} Phase 6, ${phase72Routes.size} Milestone 7.2, ${phase73Routes.size} Milestone 7.3, ${phase74Routes.size} Milestone 7.4, ${phase75Routes.size} Milestone 7.5 and ${phase76Routes.size} Milestone 7.6 routes.`);
