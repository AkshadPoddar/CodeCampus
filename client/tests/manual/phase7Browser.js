import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, writeFile } from 'node:fs/promises';
import { build, preview } from 'vite';
import { chromium, browserOptions } from './browserRuntime.js';
import mongoose from '../../../server/node_modules/mongoose/index.js';
import { createApp } from '../../../server/src/app.js';
import { readConfig } from '../../../server/src/config/env.js';
import { createUser } from '../../../server/src/services/auth.service.js';
import { Institution } from '../../../server/src/models/institution.model.js';
import { Assessment } from '../../../server/src/models/assessment.model.js';
import { AssessmentAttempt } from '../../../server/src/models/assessmentAttempt.model.js';
import { AssessmentRoster } from '../../../server/src/models/assessmentRoster.model.js';
import { Execution } from '../../../server/src/models/execution.model.js';
import { Problem } from '../../../server/src/models/problem.model.js';
import { TestCase } from '../../../server/src/models/testCase.model.js';
import { ensureInstitutionIndexes } from '../../../server/src/services/institutions/scope.js';
import { createAssessment, ensureAssessmentIndexes } from '../../../server/src/services/assessments/authoring.js';
import { publishAssessment } from '../../../server/src/services/assessments/lifecycle.js';
import { claimExecution, initializeJudge } from '../../../server/src/services/judge/queue.js';
import { createMockProvider, executionResult } from '../../../server/src/services/judge/providers.js';
import { judgeExecution } from '../../../server/src/workers/judge.worker.js';
import { authEnvironment } from '../../../server/tests/helpers/authConfig.js';
import { istInput } from '../../src/utils/phase7.js';
import { verifyDeferredRoute } from './routeLoading.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.match(port ?? '', /^\d{4,5}$/);
assert.ok(Number(port) <= 65535);
const uri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
const dbName = `codecampus_phase77_browser_${randomBytes(8).toString('hex')}`;
const output = `.cache/phase77-browser-${randomBytes(5).toString('hex')}`;
const site = 'http://127.0.0.1:5197';
const api = 'http://127.0.0.1:5097/api/v1';
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: site,
  BCRYPT_SALT_ROUNDS: '10', JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'true', JUDGE_REQUEST_TIMEOUT_MS: '500', JUDGE_JOB_TIMEOUT_MS: '60000' });
const password = randomBytes(15).toString('hex');
const trace = [];
const errors = [];
const consoleMessages = [];
const failedRequests = [];
const httpErrors = [];
const widths = [320, 375, 768, 1024, 1440];
const logger = { info() {}, warn() {}, error() {} };
let browser, apiServer, frontend, disposable = false, simulatedCalls = 0;
let now = new Date();
const provider = createMockProvider(({ stdin }) => {
  simulatedCalls++;
  return executionResult('success', { stdout: stdin === 'PRIVATE-CASE' ? 'PRIVATE-ANSWER' : '1' });
});
function record(message) { trace.push(message); console.info(message); }
async function signedIn(page, name, role) {
  await page.goto(`${site}/login`);
  await page.getByLabel('Email address').fill(`${name}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(`**/${role}/dashboard`);
  await page.getByRole('heading', { level: 1 }).first().waitFor();
}
async function go(page, path) { await page.goto(site + path); await page.getByRole('heading', { level: 1 }).first().waitFor(); }
async function click(page, name) { await page.getByRole('button', { name, exact: true }).click(); }
async function confirm(page, name, reason) {
  const dialog = page.getByRole('dialog');
  await dialog.waitFor();
  if (reason) await dialog.getByLabel('Reason').fill(reason);
  await dialog.getByRole('button', { name, exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });
}
async function responsive(page, name) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 850 });
    await page.evaluate(() => document.fonts.ready);
    const size = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
    assert.ok(size[1] <= size[0] + 2, `${name} overflow at ${width}: ${size}`);
    if ([375, 1440].includes(width)) await page.screenshot({ path: `${output}/${name}-${width}.png`, fullPage: true });
  }
  record(`${name}: widths ${widths.join(', ')}`);
}
async function readinessResize(page) {
  await page.locator('.recharts-wrapper').first().waitFor();
  for (const width of [1440, 320, 375, 768, 1024, 1440, 320]) {
    await page.setViewportSize({ width, height: 850 });
    const samples = await page.evaluate(async () => {
      const measure = () => ({
        width: document.documentElement.clientWidth,
        scroll: document.documentElement.scrollWidth,
      });
      const result = [measure()];
      for (let frame = 0; frame < 8; frame++) {
        await new Promise(requestAnimationFrame);
        result.push(measure());
      }
      return result;
    });
    assert.ok(samples.every(({ width: client, scroll }) => client === width && scroll <= client + 2),
      `Readiness chart overflow at ${width}: ${JSON.stringify(samples)}`);
    record(`Readiness resize ${width}: ${JSON.stringify(samples)}`);
  }
  await page.screenshot({ path: `${output}/readiness-320.png`, fullPage: true });
  await page.setViewportSize({ width: 1440, height: 850 });
}
async function settle(type) {
  let job;
  for (let index = 0; index < 30 && !job; index++) {
    job = await claimExecution(config.judge, { clock: () => now });
    if (!job) await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(job?.provider, 'mock');
  assert.equal(job.type, type);
  assert.equal(await judgeExecution(job, config.judge, provider, new AbortController().signal, logger, { clock: () => now }), true);
}
async function newPage() {
  const page = await browser.newPage({ viewport: { width: 1440, height: 850 } });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (['warning', 'error'].includes(message.type())) consoleMessages.push({ type: message.type(), text: message.text() });
  });
  page.on('requestfailed', (request) => failedRequests.push({ path: new URL(request.url()).pathname, error: request.failure()?.errorText }));
  page.on('response', (response) => {
    if (response.status() >= 400) httpErrors.push({ path: new URL(response.url()).pathname, status: response.status() });
  });
  page.on('request', (request) => {
    if (request.url().includes('jdoodle.com')) errors.push('Unexpected live provider request');
  });
  return page;
}

try {
  await mkdir(output, { recursive: true });
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 5000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  const expectedReplica = process.env.CODECAMPUS_TEST_REPLICA_SET || 'phase77qa';
  assert.ok(hello.setName === expectedReplica && hello.isWritablePrimary && hello.hosts.length === 1
    && hello.hosts[0] === `127.0.0.1:${port}`);
  disposable = true;
  await Promise.all([ensureInstitutionIndexes(), ensureAssessmentIndexes(), initializeJudge(), Problem.createIndexes(), TestCase.createIndexes()]);
  const actors = {};
  for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', student: 'student', other: 'student' })) {
    actors[name] = await createUser({ fullName: `Browser ${name}`, email: `${name}@example.test`, password }, role, 10);
  }
  for (const [index, title] of ['Synthetic echo', 'Synthetic second'].entries()) {
    const problem = await Problem.create({ problemNumber: index + 1, title, slug: title.toLowerCase().replaceAll(' ', '-'),
      difficulty: 'easy', status: 'published', revision: 1, topics: ['arrays'], description: 'Echo one value.', inputFormat: 'One integer.',
      outputFormat: 'One integer.', constraints: ['1 <= n <= 10'], starterCode: { java: 'class Main {}' },
      createdBy: actors.admin.id, updatedBy: actors.admin.id });
    await TestCase.insertMany([{ problemId: problem.id, order: 1, visibility: 'sample', input: '1', expectedOutput: '1' },
      { problemId: problem.id, order: 2, visibility: 'hidden', input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }]);
  }
  const foreign = await Institution.create({ name: 'Foreign institution', normalizedName: 'foreign institution', reference: 'foreign-institution',
    createdBy: actors.admin.id, updatedBy: actors.admin.id, verifiedBy: actors.admin.id, verifiedAt: now, verificationNote: 'Synthetic' });
  const app = createApp({ config, logger });
  app.locals.assessmentClock = () => now;
  apiServer = app.listen(5097, '127.0.0.1'); await once(apiServer, 'listening');
  assert.equal((await fetch(`${api}/health/ready`)).status, 200);
  process.env.VITE_API_BASE_URL = api;
  const viteConfig = { root: 'client', mode: 'local-preview', build: { outDir: `../${output}/dist`, emptyOutDir: true } };
  await build(viteConfig);
  frontend = await preview({ ...viteConfig, preview: { host: '127.0.0.1', port: 5197, strictPort: true } });
  browser = await chromium.launch(browserOptions);
  for (const [path, chunk, heading] of [
    ['/login', '**/assets/LoginPage-*.js', 'Sign in'],
    ['/register', '**/assets/RegisterPage-*.js', 'Create your student account'],
  ]) {
    const probe = await newPage();
    try {
      await verifyDeferredRoute(probe, site, path, chunk, heading);
      record(`Deferred route ${path} revealed with browser timers frozen`);
    } finally {
      await probe.close();
    }
  }
  const protectedProbe = await newPage();
  try {
    await signedIn(protectedProbe, 'other', 'student');
    await verifyDeferredRoute(protectedProbe, site, '/problems', '**/assets/ProblemsPage-*.js', 'Problem Library');
    record('Protected library revealed with browser timers frozen');
  } finally {
    await protectedProbe.close();
  }
  const admin = await newPage(), coordinator = await newPage(), student = await newPage();
  await signedIn(admin, 'admin', 'admin');
  const favicon = await admin.request.get(`${site}/favicon.svg`);
  assert.equal(favicon.status(), 200);
  assert.match(favicon.headers()['content-type'], /image\/svg\+xml/);
  await admin.getByRole('link', { name: 'Institutions', exact: true }).click();
  await click(admin, 'Create institution');
  await admin.getByLabel('Institution name').fill('Browser institution');
  await admin.getByLabel('Institution reference').fill('browser-institution');
  await admin.getByLabel('Verification note').fill('Synthetic browser verification');
  await admin.getByRole('button', { name: 'Create institution', exact: true }).last().click();
  await admin.getByRole('link', { name: 'Browser institution' }).click();
  const institution = await Institution.findOne({ reference: 'browser-institution' });
  const adminScope = `/admin/institutions/${institution.id}`;
  const scope = `/coordinator/institutions/${institution.id}`;
  await admin.getByLabel('Coordinator email').fill('coordinator@example.test');
  await admin.getByLabel('Assignment reason').fill('Synthetic approved assignment');
  await click(admin, 'Assign coordinator');
  await admin.getByText('Browser coordinator', { exact: true }).waitFor();
  await responsive(admin, 'admin-institution');
  await signedIn(student, 'student', 'student');
  await student.getByRole('link', { name: 'Institutions', exact: true }).click();
  await student.getByLabel('Institution reference').fill('browser-institution');
  await click(student, 'Request membership');
  await student.getByRole('article').getByText('Pending', { exact: true }).waitFor();
  await click(admin, 'Memberships');
  await click(admin, 'Approve');
  await confirm(admin, 'Approve Browser student', 'Synthetic approved membership');
  await admin.getByRole('row').filter({ hasText: 'Browser student' }).getByText('Approved', { exact: true }).waitFor();
  record('Administrator creation, assignment and student membership approval');
  await signedIn(coordinator, 'coordinator', 'coordinator');
  await click(coordinator, 'Browser institution');
  await coordinator.getByText('As of', { exact: false }).first().waitFor();
  await responsive(coordinator, 'coordinator-overview');
  await coordinator.getByRole('link', { name: 'Batches', exact: true }).click();
  await click(coordinator, 'Create batch');
  await coordinator.getByLabel('Batch name').fill('Browser batch');
  await coordinator.getByRole('button', { name: 'Create batch', exact: true }).click();
  await coordinator.getByRole('link', { name: 'Browser batch' }).click();
  await click(coordinator, 'Add approved student');
  await click(coordinator, 'Add');
  await confirm(coordinator, 'Add student');
  await coordinator.getByText('Browser student', { exact: true }).first().waitFor();
  await responsive(coordinator, 'coordinator-batch');
  await coordinator.getByRole('link', { name: 'Assessments', exact: true }).click();
  await coordinator.getByRole('link', { name: 'Create assessment' }).click();
  const start = new Date(); start.setUTCDate(start.getUTCDate() + 1); start.setUTCHours(10, 0, 0, 0);
  const end = new Date(+start + 3600000);
  await coordinator.getByLabel('Title', { exact: true }).fill('Browser assessment');
  await coordinator.getByLabel('Description', { exact: true }).fill('Synthetic assessment');
  await coordinator.getByLabel('Instructions', { exact: true }).fill('Submit Java solutions.');
  await coordinator.getByLabel('Start (IST)', { exact: true }).fill(istInput(start));
  await coordinator.getByLabel('End (IST)', { exact: true }).fill(istInput(end));
  await coordinator.getByLabel('Result visibility').selectOption('manual-release');
  await coordinator.getByLabel('Leaderboard visibility').selectOption('after-release');
  await click(coordinator, 'Add Synthetic echo');
  await click(coordinator, 'Add Synthetic second');
  await responsive(coordinator, 'assessment-authoring');
  await click(coordinator, 'Save draft');
  await coordinator.getByRole('heading', { name: 'Publication capacity' }).waitFor();
  await coordinator.getByText('The saved draft can be published.', { exact: true }).waitFor();
  await coordinator.getByLabel(/^Description/).fill('Unsaved lifecycle regression draft');
  const capacityRefresh = coordinator.waitForResponse((response) => response.url().endsWith('/capacity') && response.status() === 200, { timeout: 20000 });
  await coordinator.evaluate(() => window.dispatchEvent(new Event('focus')));
  await capacityRefresh;
  assert.equal(await coordinator.getByLabel(/^Description/).inputValue(), 'Unsaved lifecycle regression draft');
  assert.equal(await coordinator.getByRole('button', { name: 'Publish assessment', exact: true }).isEnabled(), false);
  await click(coordinator, 'Save draft');
  await coordinator.getByText('The saved draft can be published.', { exact: true }).waitFor();
  await click(coordinator, 'Publish assessment');
  await confirm(coordinator, 'Publish assessment');
  await coordinator.getByRole('heading', { name: 'Browser assessment' }).waitFor();
  const event = await Assessment.findOne({ title: 'Browser assessment' });
  assert.equal(event.status, 'published');
  await go(student, '/student/assessments');
  await student.getByRole('link', { name: 'Browser assessment' }).click();
  await student.waitForURL(`**/student/assessments/${event.id}`);
  await student.locator('.problem-badge').filter({ hasText: /^Upcoming$/ }).waitFor();
  assert.equal(await student.getByRole('button', { name: 'Start assessment' }).count(), 0);
  now = start;
  await student.reload();
  await click(student, 'Start assessment');
  await confirm(student, 'Start assessment');
  await student.getByRole('heading', { name: 'Java editor' }).waitFor();
  const attempt = await AssessmentAttempt.findOne({ assessmentId: event.id });
  const attemptUrl = `/student/assessment-attempts/${attempt.id}`;
  assert.ok((await student.getByRole('timer').textContent()).startsWith('00:29') || (await student.getByRole('timer').textContent()).startsWith('00:30'));
  await student.locator('.monaco-editor').first().waitFor();
  await student.locator('.monaco-editor').first().click();
  await student.keyboard.press('Control+a');
  await student.keyboard.insertText('class Main { /* browser-only draft */ }');
  await student.waitForFunction(() => Object.keys(localStorage).some((key) => key.startsWith('codecampus:assessment-draft:') && localStorage.getItem(key).includes('browser-only draft')));
  await student.getByRole('button', { name: /2\. Synthetic second/ }).click();
  await student.getByRole('heading', { name: '2. Synthetic second' }).waitFor();
  await student.getByRole('button', { name: /1\. Synthetic echo/ }).click();
  await student.getByRole('heading', { name: '1. Synthetic echo' }).waitFor();
  await student.reload();
  await student.locator('.monaco-editor').first().waitFor();
  assert.ok(await student.evaluate(() => Object.values(localStorage).some((value) => value.includes('browser-only draft'))));
  await student.locator('.monaco-editor .view-lines').getByText('/* browser-only draft */', { exact: false }).first().waitFor();
  const timerBefore = await student.getByRole('timer').textContent();
  await student.evaluate(() => {
    const realNow = Date.now;
    Date.now = () => realNow() + 86400000;
    setTimeout(() => { Date.now = realNow; }, 500);
  });
  assert.match(await student.getByRole('timer').textContent(), /^00:29:|^00:30:/);
  assert.match(timerBefore, /^00:29:|^00:30:/);
  assert.ok(!(await student.locator('body').innerText()).includes('PRIVATE-CASE'));
  await responsive(student, 'student-workspace');
  await click(student, 'Run sample'); await settle('sample-run');
  await student.getByText('Simulated execution', { exact: true }).waitFor();
  await student.getByRole('button', { name: 'Submit solution' }).waitFor();
  await click(student, 'Submit solution'); await settle('submission');
  await student.getByText('Accepted', { exact: false }).first().waitFor();
  await click(student, 'Finish assessment');
  await student.getByRole('dialog').waitFor();
  await student.keyboard.press('Escape');
  assert.equal(await student.getByRole('dialog').count(), 0);
  assert.equal(await student.locator(':focus').textContent(), 'Finish assessment');
  await click(student, 'Finish assessment');
  await confirm(student, 'Finish assessment');
  await student.getByText('Results are not available yet.', { exact: true }).waitFor();
  assert.equal(await student.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('codecampus:assessment-draft:')).length), 0);
  record('Student discovery, deadline, editor, navigation, reload, sample, submission, finish and unreleased result');
  await go(coordinator, `${scope}/assessments/${event.id}/edit`);
  await coordinator.getByRole('button', { name: 'Cancel assessment', exact: true }).waitFor();
  await click(coordinator, 'Cancel assessment');
  await coordinator.getByRole('dialog').waitFor();
  const monitoring = await newPage();
  await signedIn(monitoring, 'coordinator', 'coordinator');
  await go(monitoring, `${scope}/assessments/${event.id}/results`);
  await monitoring.getByText('Browser student', { exact: true }).waitFor();
  now = end;
  await monitoring.evaluate(() => window.dispatchEvent(new Event('focus')));
  await monitoring.getByRole('button', { name: 'Finalize results', exact: true }).waitFor({ timeout: 20000 });
  await monitoring.close();
  await coordinator.evaluate(() => window.dispatchEvent(new Event('focus')));
  await coordinator.getByRole('button', { name: 'Finalize results', exact: true }).waitFor({ timeout: 20000 });
  await coordinator.waitForFunction(() => [...document.querySelectorAll('button')].some((button) => button.textContent === 'Finalize results' && !button.disabled));
  assert.equal(await coordinator.getByRole('button', { name: 'Cancel assessment', exact: true }).count(), 0);
  assert.equal(await coordinator.getByRole('dialog').count(), 0);
  await responsive(coordinator, 'published-configuration-closed');
  record('Published configuration reconciles closure and invalidates stale cancellation without reload');
  await go(coordinator, `${scope}/assessments/${event.id}/results`);
  await click(coordinator, 'Results');
  await click(coordinator, 'Finalize results');
  await confirm(coordinator, 'Finalize');
  await click(coordinator, 'Release results');
  await confirm(coordinator, 'Release results');
  await student.reload();
  await student.getByText('Problem results', { exact: true }).waitFor();
  await go(student, `/student/assessments/${event.id}/leaderboard`);
  await student.getByText('Browser student (you)', { exact: true }).waitFor();
  await responsive(student, 'student-leaderboard');
  await go(admin, `${adminScope}/assessments/${event.id}/results`);
  await click(admin, 'Results');
  await admin.getByText('Browser student', { exact: true }).waitFor();
  record('Coordinator finalization, release and student leaderboard; administrator oversight');
  const firstProblem = await Problem.findOne({ slug: 'synthetic-echo' });
  const actor = { id: actors.coordinator.id, role: 'coordinator' };
  async function futureEvent(title, offset) {
    const startsAt = new Date(+start + offset * 86400000);
    const endsAt = new Date(+startsAt + 600000);
    const draft = await createAssessment(actor, institution.id, { title, instructions: 'Synthetic deadline scenario',
      startAt: startsAt, endAt: endsAt, durationMinutes: 5, problems: [{ problemId: firstProblem.id, points: 100 }] });
    const published = await publishAssessment(actor, institution.id, draft.id, { version: draft.version }, config.judge, 'test');
    return { published, startsAt, endsAt };
  }
  const late = await futureEvent('Browser late start', 1);
  const cancelled = await futureEvent('Browser cancellation', 2);
  now = new Date(+late.endsAt - 60000);
  await go(student, `/student/assessments/${late.published.id}`);
  await click(student, 'Start assessment'); await confirm(student, 'Start assessment');
  await student.getByRole('heading', { name: 'Java editor' }).waitFor();
  const lateTime = await student.getByRole('timer').textContent();
  assert.match(lateTime, /^00:(00:5\d|01:00)$/);
  now = late.endsAt;
  await student.evaluate(() => window.dispatchEvent(new Event('focus')));
  await student.getByText('Attempt Expired.', { exact: true }).waitFor();
  assert.equal(await student.getByRole('button', { name: 'Submit solution' }).count(), 0);
  await go(admin, `${adminScope}/assessments/${cancelled.published.id}/results`);
  await click(admin, 'Cancel assessment'); await confirm(admin, 'Cancel', 'Synthetic cancellation scenario');
  await admin.locator('.problem-badge').filter({ hasText: /^Cancelled$/ }).first().waitFor();
  await go(student, `/student/assessments/${cancelled.published.id}`);
  await student.getByText('Cancelled', { exact: true }).first().waitFor();
  assert.equal(await student.getByRole('button', { name: 'Start assessment' }).count(), 0);
  record('Late-start deadline, exact server expiry and administrative cancellation');
  // The preceding multi-tab lifecycle checks share the coordinator's real per-minute read budget.
  // Leave protected polling before starting the independent analytics workflow.
  await go(coordinator, '/problems');
  await coordinator.waitForTimeout(60000);
  await go(coordinator, `/coordinator/dashboard?institutionId=${institution.id}`);
  for (const tab of ['Overview', 'Topics', 'Difficulty', 'Readiness', 'Assessments', 'Batches']) {
    await coordinator.getByRole('navigation', { name: 'Analytics views' }).getByRole('button', { name: tab, exact: true }).click();
    await coordinator.getByText('As of', { exact: false }).first().waitFor();
    if (tab === 'Readiness') {
      await coordinator.getByRole('table', { name: 'Readiness bands' }).waitFor();
      await readinessResize(coordinator);
    }
  }
  await go(coordinator, `${scope}/students/${actors.student.id}`);
  await coordinator.getByRole('heading', { name: 'Browser student' }).waitFor();
  await responsive(coordinator, 'student-analytics');
  await go(coordinator, `/coordinator/institutions/${foreign.id}/batches`);
  await coordinator.getByRole('alert').waitFor();
  await go(admin, `/admin/institutions/${foreign.id}`);
  await admin.getByLabel('Coordinator email').fill('coordinator@example.test');
  await admin.getByLabel('Assignment reason').fill('Synthetic second institution');
  await click(admin, 'Assign coordinator');
  await admin.getByText('Browser coordinator', { exact: true }).waitFor();
  await go(coordinator, '/coordinator/dashboard');
  await click(coordinator, 'Foreign institution');
  await coordinator.getByText('As of', { exact: false }).first().waitFor();
  await coordinator.waitForFunction(() => document.querySelector('.p7-metrics')?.innerText.includes('Approved Students\n0'));
  assert.ok((await coordinator.locator('.p7-metrics').first().innerText()).includes('Approved Students\n0'));
  await click(coordinator, 'Browser institution');
  await coordinator.getByText('As of', { exact: false }).first().waitFor();
  await coordinator.waitForFunction(() => document.querySelector('.p7-metrics')?.innerText.includes('Approved Students\n1'));
  assert.ok((await coordinator.locator('.p7-metrics').first().innerText()).includes('Approved Students\n1'));
  await click(admin, 'Revoke');
  await confirm(admin, 'Revoke Browser coordinator', 'Synthetic assignment revocation');
  await go(coordinator, `/coordinator/institutions/${foreign.id}/batches`);
  await coordinator.getByRole('alert').waitFor();
  await go(admin, adminScope);
  await click(admin, 'Memberships');
  await click(admin, 'Revoke');
  await confirm(admin, 'Revoke Browser student', 'Synthetic historical result verification');
  await go(student, attemptUrl + '/result');
  await student.getByText('Problem results', { exact: true }).waitFor();
  await go(student, `/student/assessments/${event.id}/leaderboard`);
  await student.getByRole('alert').waitFor();
  await go(student, '/problems/synthetic-echo');
  await student.locator('.monaco-editor').first().waitFor();
  await go(student, '/student/revisions');
  await student.getByText('No revisions are due today. Keep practicing to build your revision schedule.', { exact: true }).waitFor();
  await go(student, '/student/placement-tracks');
  await student.getByText('You haven’t enrolled in a track yet. Explore the catalog below.', { exact: true }).waitFor();
  await go(student, '/student/study-plan');
  await student.getByRole('heading', { name: "Today's study plan", exact: true }).waitFor();
  record('Multiple assigned institutions, revocation, historical own result, and existing practice/revision/track/planner routes');
  await go(student, '/admin/institutions');
  await student.waitForURL('**/unauthorized');
  await student.getByRole('button', { name: 'Sign out' }).click(); await student.waitForURL('**/login').catch(() => {});
  await signedIn(student, 'other', 'student');
  await go(student, attemptUrl + '/result');
  await student.getByRole('alert').waitFor();
  await student.getByRole('button', { name: 'Sign out' }).click();
  await student.waitForURL('**/login');
  await signedIn(student, 'coordinator', 'coordinator');
  assert.equal(await student.getByRole('link', { name: 'Submissions', exact: true }).count(), 0);
  await student.getByRole('button', { name: 'Sign out' }).click();
  await student.waitForURL('**/login');
  await signedIn(student, 'admin', 'admin');
  await student.getByRole('link', { name: 'Institutions', exact: true }).waitFor();
  record('Seven analytics endpoints, cross-institution denial, role denial and cross-account result denial');
  assert.equal(await Execution.countDocuments({ provider: { $ne: 'mock' } }), 0);
  assert.equal(await AssessmentRoster.countDocuments({ assessmentId: event.id }), 1);
  assert.equal(simulatedCalls, 3);
  assert.deepEqual(errors, []);
  record(`Mock calls ${simulatedCalls}; live requests 0; Atlas operations 0; page errors 0`);
} catch (error) {
  record(`FAIL: ${error.message}`);
  if (browser) {
    for (const [index, context] of browser.contexts().entries()) {
      for (const page of context.pages()) await page.screenshot({ path: `${output}/failure-${index}.png`, fullPage: true }).catch(() => {});
    }
  }
  throw error;
} finally {
  if (browser) await browser.close();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (apiServer) await new Promise((resolve) => apiServer.close(resolve));
  if (disposable && mongoose.connection.name === dbName) {
    await mongoose.connection.dropDatabase();
    assert.ok(!(await mongoose.connection.db.admin().listDatabases()).databases.some(({ name }) => name === dbName));
    record(`Dropped owned database ${dbName}`);
  }
  await mongoose.disconnect();
  await writeFile(`${output}/verification.json`, JSON.stringify({ trace, errors, consoleMessages, failedRequests, httpErrors, simulatedCalls, dbName }, null, 2));
  console.info(`Evidence: ${output}`);
}
