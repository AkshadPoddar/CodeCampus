import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { once } from 'node:events';
import { chromium } from '../../../.cache/qa/node_modules/playwright/index.mjs';
import { createApp } from '../../../server/src/app.js';
import { readConfig } from '../../../server/src/config/env.js';
import { connectDatabase, disconnectDatabase, isDatabaseReady } from '../../../server/src/config/database.js';
import { RevisionSchedule } from '../../../server/src/models/revisionSchedule.model.js';
import { Execution } from '../../../server/src/models/execution.model.js';
import { Problem } from '../../../server/src/models/problem.model.js';
import { TestCase } from '../../../server/src/models/testCase.model.js';
import { createUser } from '../../../server/src/services/auth.service.js';
import { createJDoodleProvider } from '../../../server/src/services/judge/providers.js';
import { startJudgeWorker } from '../../../server/src/workers/judge.worker.js';
import { ensureProblemIndexes } from '../../../server/src/services/problem.service.js';
import { authEnvironment } from '../../../server/tests/helpers/authConfig.js';
const require = createRequire(new URL('../../../server/package.json', import.meta.url));
const mongoose = require('mongoose');
const { build, preview } = await import('vite');
const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
assert.ok(/^\d{4,5}$/.test(port ?? '') && Number(port) <= 65535, 'Select a disposable loopback replica-set port');
const dbName = 'codecampus_phase68_judge_browser_' + new mongoose.Types.ObjectId();
const uri = 'mongodb://127.0.0.1:' + port + '/' + dbName + '?directConnection=true';
const site = 'http://localhost:5194';
const api = 'http://localhost:5094/api/v1';
const config = readConfig({
  ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: site, BCRYPT_SALT_ROUNDS: '10',
  JUDGE_PROVIDER: 'jdoodle', JUDGE_ENABLED: 'true', JDOODLE_JAVA_VERSION_INDEX: '4',
  JDOODLE_CLIENT_ID: randomBytes(12).toString('hex'), JDOODLE_CLIENT_SECRET: randomBytes(16).toString('hex'),
  JUDGE_DAILY_CREDIT_LIMIT: '20', JUDGE_USER_DAILY_CREDIT_LIMIT: '19', JUDGE_POLL_INTERVAL_MS: '500',
  JUDGE_RUN_REQUESTS_PER_MINUTE: '10',
});
const requests = [];
const appErrors = [];
const trace = [];
const password = randomBytes(15).toString('hex');
const source = 'public class Main { public static void main(String[] args) {} }';
const path = '/problems/repair-browser-fixture';
let browser;
let http;
let frontend;
let stop;
let disposable = false;
try {
  assert.equal(await connectDatabase(uri), true);
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary, 'Require disposable writable primary');
  disposable = true;
  await ensureProblemIndexes();
  const admin = await createUser({ fullName: 'Test Admin', email: 'admin-repair@example.test', password }, 'admin', 10);
  await createUser({ fullName: 'Test Student', email: 'student-repair@example.test', password }, 'student', 10);
  const problem = await Problem.create({
    problemNumber: 1, slug: 'repair-browser-fixture', title: 'Repair Browser Fixture', status: 'published',
    revision: 1, difficulty: 'easy', inputFormat: 'Read two integers.', outputFormat: 'Print the sum.',
    description: 'Synthetic test fixture.', constraints: ['Valid integers.'], topics: ['arrays'],
    createdBy: admin.id, updatedBy: admin.id, starterCode: { java: source },
  });
  await TestCase.insertMany([
    { order: 1, input: '5 7', expectedOutput: '12', visibility: 'sample' },
    { order: 2, input: '6 6', expectedOutput: '12', visibility: 'sample' },
    { order: 3, input: 'HIDDEN_BROWSER_INPUT', expectedOutput: '12', visibility: 'hidden' },
    ...[4, 5, 6, 7].map((order) => ({ order, input: 'HIDDEN_BROWSER_' + order, expectedOutput: '12', visibility: 'hidden' })),
  ].map((test) => ({ ...test, problemId: problem.id })));

  let sampledRuntime = false;
  const provider = createJDoodleProvider(config.judge, async (url, options) => {
    if (url.endsWith('/credit-spent')) return Response.json({ used: 0 });
    const { stdin, script } = JSON.parse(options.body);
    requests.push({ stdin, script });
    if (stdin === 'offline') return Response.json({ statusCode: 200, output: "Main.java:3: error: ';' expected\n    int value = 2\n                 ^\n1 error" });
    if (!sampledRuntime && script.includes('wrong fixture')) {
      sampledRuntime = true;
      return Response.json({ statusCode: 200, output: 'Exception in thread "main" java.lang.ArithmeticException: / by zero\n\tat Main.main(Main.java:10)' });
    }
    await sleep(275, undefined, { signal: options.signal });
    return Response.json({
      statusCode: 200, output: stdin === '10 20' ? '30\n' : script.includes('wrong fixture') ? '10\n' : '12\n',
      cpuTime: '0.11', memory: '33912',
    });
  });
  http = createApp({ config }).listen(5094, 'localhost');
  await once(http, 'listening');
  stop = startJudgeWorker(config.judge, { databaseReady: isDatabaseReady, provider });
  assert.equal((await fetch(api + '/health/ready')).status, 200);

  process.env.VITE_API_BASE_URL = api;
  const viteConfig = { root: 'client', mode: 'local-preview', build: { outDir: '../.cache/phase4/phase68-diagnostic-dist', emptyOutDir: true } };
  await build(viteConfig);
  frontend = await preview({ ...viteConfig, preview: { host: 'localhost', port: 5194, strictPort: true } });

  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 960 } });
  page.on('pageerror', (error) => appErrors.push(error.message));
  page.on('request', (request) => {
    if (request.url().startsWith(api) && /\/(run|submit|runs\/[^/]+)$/.test(request.url())) {
      trace.push({ method: request.method(), url: request.url(), payload: request.postDataJSON() });
    }
  });
  await page.goto(site + '/login');
  await page.getByLabel('Email address').fill('student-repair@example.test');
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/student/dashboard');
  await page.goto(site + path);
  await page.locator('.monaco-editor .view-lines').getByText('Main', { exact: true }).waitFor();
  const run = () => page.getByRole('button', { name: 'Run Code', exact: true });
  const result = page.getByRole('button', { name: 'Results', exact: true });
  await page.route(api + path + '/run', async (route) => {
    await sleep(400);
    await route.continue();
  }, { times: 1 });
  await run().evaluate((button) => { button.click(); button.click(); });
  await page.getByRole('button', { name: 'Queueing run…' }).waitFor();
  assert(await page.getByRole('button', { name: 'Submit Code' }).isDisabled());
  await page.getByText('Output Matched', { exact: true }).waitFor();
  assert.deepEqual(requests.map(({ stdin }) => stdin), ['5 7']);
  assert.equal(trace.filter(({ method }) => method === 'POST').length, 1);
  assert(trace.some(({ method }) => method === 'GET'));
  await page.getByText('0.11', { exact: true }).waitFor();
  await page.getByText('33912', { exact: true }).waitFor();
  await page.getByText('Submit Code reserves 7 credits.', { exact: false }).waitFor(); await page.getByText('JDoodle remaining (reported)', { exact: true }).waitFor();
  assert(await page.getByText('Expected output', { exact: true }).count());
  assert(await page.getByText('Actual output', { exact: true }).count());

  await page.locator('.view-lines .view-line').first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(source + ' // wrong fixture');
  await run().click();
  await page.getByText('Runtime Error (Inferred)', { exact: true }).waitFor(); await page.getByText('Provider diagnostic', { exact: true }).waitFor();
  assert.match(await page.locator('.view-lines').textContent(), /wrong\s+fixture/);
  await page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Reset code' }).click();
  await page.getByRole('button', { name: 'Custom Input' }).click();
  await page.getByLabel('Standard input', { exact: true }).fill('10 20');
  await run().click();
  await page.getByText('Output Received — Execution Unverified', { exact: true }).waitFor();
  assert(await result.getAttribute('aria-pressed') === 'true');
  assert.equal(await page.locator('.judge-results').getByText('Expected output', { exact: true }).count(), 0);
  await page.locator('.judge-results').getByText('30', { exact: true }).waitFor();

  await page.getByRole('button', { name: 'Custom Input' }).click();
  await page.getByLabel('Standard input', { exact: true }).fill('offline');
  await run().click();
  await page.getByText('Compilation Error (Inferred)', { exact: true }).waitFor();
  await page.getByText('Inferred from JDoodle’s Java compiler diagnostics.').waitFor();

  await page.getByRole('button', { name: 'Submit Code', exact: true }).click();
  await page.getByText('Accepted (Output-based)', { exact: true }).waitFor();
  await page.getByText(/7 of 7 outputs matched/).waitFor();
  await page.getByRole('link', { name: 'Submission details' }).click();
  await page.getByRole('button', { name: 'Copy Submitted source code' }).waitFor();
  await page.getByText('Output-based practice', { exact: true }).waitFor();
  await page.getByText('Unavailable', { exact: true }).waitFor();
  assert.equal(await page.getByText('HIDDEN_BROWSER_INPUT').count(), 0);
  await page.getByRole('link', { name: 'Back to submission history' }).click();
  await page.getByRole('table').getByText('Accepted (Output-based)', { exact: true }).waitFor();
  await page.getByLabel('Verdict').selectOption('accepted_output_based');
  await page.getByText('7 / 7 outputs matched', { exact: true }).waitFor();
  await page.goto(site + path);
  await page.locator('.monaco-editor .view-lines').getByText('Main', { exact: true }).waitFor();
  await page.locator('.view-lines .view-line').first().click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(source + ' // wrong fixture');
  await page.getByRole('button', { name: 'Submit Code', exact: true }).click();
  await page.getByText('Wrong Answer (Output-based)', { exact: true }).waitFor();
  await page.getByText(/0 of 7 outputs matched/).waitFor();
  await page.goto(site + '/student/dashboard');
  await page.locator('.analytics-metric').first().getByText('1', { exact: true }).waitFor();
  await page.locator('.analytics-grading').getByText(/2 eligible submissions · 1 output-based completion.*0 verified completions/).waitFor();
  await page.locator('.analytics-metric').getByText('50%', { exact: true }).waitFor();
  await page.goto(site + '/problems'); await page.getByText('Solved (Practice)', { exact: true }).waitFor();

  await page.goto(site + path);
  await page.getByRole('button', { name: 'Custom Input' }).click();
  await page.getByLabel('Standard input', { exact: true }).fill('10 20');
  await run().click();
  await page.getByText('Output Received — Execution Unverified', { exact: true }).waitFor();
  await run().click();
  await page.getByText(/You have reached your CodeCampus student credit limit for today/).waitFor();
  assert.equal(requests.length, 19);
  assert.equal(await Execution.countDocuments(), 7);
  assert.equal(await RevisionSchedule.countDocuments(), 1);
  assert.deepEqual(appErrors, []);
  console.log('Edge production browser passed: seven-case practice accept and mismatch, history and details, practice and verified totals, library badge, runs, duplicate clicks, inferred runtime and compilation errors, and quota.');
} finally {
  await browser?.close();
  await stop?.();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (http) await new Promise((resolve) => http.close(resolve));
  if (disposable && mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await disconnectDatabase();
}
