import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { build, preview } from 'vite';
import { chromium } from '../../../.cache/qa/node_modules/playwright/index.mjs';
import mongoose from '../../../server/node_modules/mongoose/index.js';
import { createApp } from '../../../server/src/app.js';
import { readConfig } from '../../../server/src/config/env.js';
import { createUser } from '../../../server/src/services/auth.service.js';
import { Execution, JudgeUsage } from '../../../server/src/models/execution.model.js';
import { Problem } from '../../../server/src/models/problem.model.js';
import { RevisionSchedule } from '../../../server/src/models/revisionSchedule.model.js';
import { RevisionReview } from '../../../server/src/models/revisionReview.model.js';
import { DailyStudyPlan } from '../../../server/src/models/dailyStudyPlan.model.js';
import { StudentTrackEnrollment } from '../../../server/src/models/studentTrackEnrollment.model.js';
import { PlacementTrack } from '../../../server/src/models/placementTrack.model.js';
import { ensureRevisionIndexes } from '../../../server/src/services/revisions/schedules.js';
import { ensureReviewIndexes } from '../../../server/src/services/revisions/reviews.js';
import { initializeJudge } from '../../../server/src/services/judge/queue.js';
import { seedStarterProblems } from '../../../server/scripts/data/seed-starter.js';
import { seedPlacementTracks } from '../../../server/scripts/data/seed-tracks.js';
import { authEnvironment } from '../../../server/tests/helpers/authConfig.js';
import { issueAccessToken } from '../../../server/src/services/token.service.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
if (!/^\d{4,5}$/.test(port ?? '') || Number(port) > 65535) throw new Error('Set CODECAMPUS_TEST_MONGO_PORT to an isolated loopback replica-set primary.');
const dbName = `codecampus_phase67_browser_${randomBytes(5).toString('hex')}`;
const uri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
const output = '.cache/phase67-browser-evidence';
const site = 'http://127.0.0.1:5197';
const api = 'http://127.0.0.1:5097/api/v1';
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', MONGODB_URI: uri, CORS_ORIGIN: site, BCRYPT_SALT_ROUNDS: '10', JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false' });
const password = randomBytes(15).toString('hex');
const trace = [];
const errors = [];
const widths = [320, 375, 768, 1024, 1440];
let browser, apiServer, frontend, disposable = false;

async function signedIn(page, account, role) {
  await page.goto(`${site}/login`);
  await page.getByLabel('Email address').fill(`${account}@example.test`);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL(`**/${role}/dashboard`);
  await page.getByRole('heading', { level: 1 }).waitFor();
}
async function responsive(page, name, dialog = false) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 850 });
    await page.evaluate(() => document.fonts.ready);
    const dimensions = await page.evaluate(() => ({ width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
    assert.ok(dimensions.scroll <= dimensions.width + 2, `${name} overflow at ${width}: ${dimensions.scroll}`);
    if (dialog) {
      const rect = await page.locator('dialog[open]').boundingBox();
      assert.ok(rect && rect.width <= width && rect.x >= 0 && rect.x + rect.width <= width + 1, `Dialog clipped at ${width}`);
      const actions = page.locator('dialog[open] button:not(:disabled)');
      assert.ok(await actions.count() > 0, `No interactive dialog controls at ${width}`);
    }
    if ([375, 1440].includes(width)) {
      if (!dialog) await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: `${output}/${name}-${width}.png`, fullPage: !dialog });
    }
  }
  trace.push(`${name}: responsive widths ${widths.join(', ')}`);
}
function watch(page) {
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('dialog', (dialog) => dialog.accept());
  return page;
}
async function solve(student, problem, when, extra = {}) {
  const id = new mongoose.Types.ObjectId();
  await Execution.collection.insertOne({ _id: id, userId: new mongoose.Types.ObjectId(student.id), problemId: problem._id,
    problemSlug: problem.slug, problemTitle: problem.title, difficulty: problem.difficulty, problemNumber: problem.problemNumber, language: 'java', revision: problem.revision ?? 0,
    type: 'submission', operation: 'submission', provider: 'jdoodle', status: 'completed', verdict: 'accepted_output_based', gradingMethod: 'output_based',
    countsForProgress: false, totalCases: 7, executedCases: 7, comparedCases: 7, matchedCases: 7, verifiedCases: 0,
    createdAt: new Date(when.getTime() - 1000), completedAt: when, idempotencyKey: String(id), sourceCode: 'SYNTHETIC-PRIVATE-SOURCE',
    snapshot: [{ input: 'SYNTHETIC-PRIVATE-CASE', expectedOutput: 'SYNTHETIC-PRIVATE-ANSWER' }], ...extra });
  return id;
}
async function openRevision(page, problemTitle) {
  const queue = page.getByRole('region', { name: 'Revision queue' });
  await queue.getByRole('combobox', { name: 'Queue category' }).selectOption('overdue');
  await queue.getByRole('listitem').filter({ hasText: problemTitle }).getByRole('button', { name: 'Review', exact: true }).click();
  await page.getByRole('dialog', { name: 'Record revision' }).waitFor();
  return page.getByRole('dialog');
}

try {
  await mkdir(output, { recursive: true });
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 4000 });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  assert.ok(hello.setName && hello.isWritablePrimary, 'Require a disposable writable replica-set primary');
  disposable = true;
  await Promise.all([ensureRevisionIndexes(), ensureReviewIndexes(), initializeJudge()]);
  const admin = await createUser({ fullName: 'Browser Admin', email: 'admin@example.test', password }, 'admin', 10);
  const student = await createUser({ fullName: 'Browser Student', email: 'student@example.test', password }, 'student', 10);
  await createUser({ fullName: 'Fresh Student', email: 'fresh@example.test', password }, 'student', 10);
  assert.equal((await seedStarterProblems(admin.id)).inserted, 30);
  assert.equal((await seedPlacementTracks(admin.id)).inserted, 1);
  const problems = await Problem.find({ slug: { $in: ['largest-array-element', 'reverse-an-array', 'check-palindrome-string'] } }).select('+revision').sort({ problemNumber: 1 });
  assert.equal(problems.length, 3);
  const now = Date.now();
  const due = new Date(now - 86400000);
  const firstCompletedAt = new Date(now - 2 * 86400000);
  for (const [index, problem] of problems.entries()) {
    const executionId = await solve(student, problem, firstCompletedAt);
    await RevisionSchedule.create({ studentId: student.id, problemId: problem._id, originatingSubmissionId: executionId,
      firstCompletedAt, nextReviewAt: index === 2 ? new Date(now + 86400000) : due });
  }
  await solve(student, problems[1], new Date(now - 300000));
  apiServer = createApp({ config }).listen(5097, '127.0.0.1'); await once(apiServer, 'listening');
  assert.equal((await fetch(`${api}/health/ready`)).status, 200);
  process.env.VITE_API_BASE_URL = api;
  const viteConfig = { root: 'client', mode: 'local-preview', build: { outDir: `../${output}/dist`, emptyOutDir: true } };
  await build(viteConfig);
  frontend = await preview({ ...viteConfig, preview: { host: '127.0.0.1', port: 5197, strictPort: true } });
  browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
  const page = watch(await browser.newPage({ viewport: { width: 1440, height: 850 } }));
  let generations = 0;
  page.on('request', (request) => { if (request.url() === `${api}/student/study-plan/today/generate` && request.method() === 'POST') generations++; });
  await signedIn(page, 'student', 'student');
  await page.getByRole('heading', { name: 'Your study plan' }).waitFor();
  assert.equal(generations, 0);
  assert.equal(await DailyStudyPlan.countDocuments(), 0);
  await page.getByRole('link', { name: 'Revisions', exact: true }).click();
  await page.getByRole('heading', { name: 'Revision queue', exact: true }).waitFor();
  const firstTitle = problems[0].title;
  const secondTitle = problems[1].title;
  let modal = await openRevision(page, firstTitle);
  await modal.getByRole('button', { name: 'Close' }).focus();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab');
    assert.ok(await page.evaluate(() => document.querySelector('dialog[open]').contains(document.activeElement)), 'Keyboard focus escaped the modal');
    assert.ok(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'), 'Keyboard focus indicator is missing');
  }
  await page.keyboard.press('Escape'); await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Review');
  modal = await openRevision(page, firstTitle);
  await modal.getByLabel('Notes (optional)').fill('Browser conceptual recall.');
  await responsive(page, 'revision-dialog', true);
  const keys = [];
  const reviewRoute = (url) => url.pathname.endsWith('/review');
  await page.route(reviewRoute, async (route) => {
    keys.push(route.request().headers()['idempotency-key']);
    if (keys.length === 1) { await route.fetch(); await route.abort(); }
    else await route.continue();
  });
  await modal.getByRole('button', { name: 'Record review' }).evaluate((button) => { button.click(); button.click(); });
  await modal.getByText('Could not reach CodeCampus. Check your connection and try again.').waitFor();
  await modal.getByRole('button', { name: 'Record review' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  assert.equal(keys.length, 2); assert.ok(keys[0] && keys[0] === keys[1]);
  await page.unroute(reviewRoute);
  assert.equal(await RevisionReview.countDocuments({ studentId: student.id }), 1);
  trace.push('conceptual review, duplicate-click suppression, lost-response replay');

  modal = await openRevision(page, secondTitle);
  await modal.getByLabel('Official practice', { exact: true }).check();
  await modal.getByRole('radio', { name: /Accepted \(Output-based\)/ }).check();
  await modal.getByRole('button', { name: 'Record review' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.getByText('Submission evidence · Successful').waitFor();
  assert.equal(await RevisionReview.countDocuments({ studentId: student.id, reviewType: 'official-practice' }), 1);
  await page.getByLabel('Queue category').selectOption('upcoming');
  await page.getByRole('region', { name: 'Revision queue' }).getByText(problems[2].title, { exact: true }).waitFor();
  await responsive(page, 'revisions');
  await page.getByRole('button', { name: 'Check practice history' }).click();
  await page.getByText(/Scanned .* · Created/).waitFor();
  trace.push('official-practice review and immutable history');
  trace.push('keyboard focus containment and Escape restoration; explicit reconciliation');

  await page.getByRole('link', { name: 'Placement Tracks', exact: true }).click();
  await page.getByRole('heading', { name: 'Discover tracks' }).waitFor();
  await page.getByRole('button', { name: 'View DSA Foundations', exact: true }).first().click();
  modal = page.getByRole('dialog'); await modal.getByRole('button', { name: 'Enroll in track' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Set as primary' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear primary' }).waitFor();
  await page.getByRole('dialog').getByText('3 of 3 required problems completed').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Pause', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Resume' }).waitFor();
  assert.ok(await page.getByRole('dialog').getByRole('button', { name: 'Set as primary' }).isDisabled());
  await page.getByRole('dialog').getByRole('button', { name: 'Resume' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Set as primary' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear primary' }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'View DSA Foundations', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enroll in track' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear primary' }).waitFor();
  assert.equal(await StudentTrackEnrollment.countDocuments({ studentId: student.id }), 1);
  await page.getByRole('dialog').getByLabel('Target completion date', { exact: true }).fill('2099-01-01');
  await page.getByRole('dialog').getByRole('button', { name: 'Save target date' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Save target date' }).waitFor();
  assert.equal(await page.getByRole('dialog').getByLabel('Target completion date', { exact: true }).inputValue(), '2099-01-01');
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await responsive(page, 'student-tracks');
  trace.push('published discovery, first/repeated enrollment, primary selection, pause/resume, target and authoritative progress');

  // Six further due schedules support an actual advisory backlog suggestion without judge execution.
  const backlog = await Problem.find({ _id: { $nin: problems.map(({ _id }) => _id) } }).select('+revision').limit(6);
  for (const problem of backlog) {
    const executionId = await solve(student, problem, firstCompletedAt);
    await RevisionSchedule.create({ studentId: student.id, problemId: problem._id, originatingSubmissionId: executionId, firstCompletedAt, nextReviewAt: due });
  }
  await page.getByRole('link', { name: 'Study Planner', exact: true }).click();
  await page.getByRole('heading', { name: "Today's study plan", exact: true }).waitFor();
  assert.equal(generations, 1);
  assert.equal(await DailyStudyPlan.countDocuments({ studentId: student.id }), 1);
  await page.getByRole('heading', { name: 'Suggested preference adjustment' }).waitFor();
  const settingsUrl = `${api}/student/practice-preferences`;
  const studentHeaders = { Authorization: `Bearer ${issueAccessToken(config, student.id)}`, 'Content-Type': 'application/json' };
  assert.equal((await (await fetch(settingsUrl, { headers: studentHeaders })).json()).data.version, 0);
  await page.getByRole('button', { name: 'Apply suggestion' }).click();
  await page.getByText('Practice preferences saved.').waitFor();
  assert.equal((await (await fetch(settingsUrl, { headers: studentHeaders })).json()).data.version, 1);
  await page.getByRole('button', { name: 'Practice preferences', exact: true }).click();
  const minutes = page.getByLabel('Available minutes', { exact: true });
  await minutes.waitFor();
  const changedElsewhere = await fetch(settingsUrl, { method: 'PATCH', headers: studentHeaders, body: JSON.stringify({ expectedVersion: 1, preferredTopics: ['arrays'] }) });
  assert.equal(changedElsewhere.status, 200);
  await minutes.fill('90');
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await page.getByText('Practice preferences changed. Reload and try again.', { exact: true }).waitFor();
  assert.equal(await minutes.inputValue(), '90');
  await page.getByRole('button', { name: 'Reload current data' }).click();
  await minutes.waitFor();
  await minutes.fill('90');
  await page.getByLabel('Timezone', { exact: true }).fill('America/New_York');
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await page.getByText('Practice preferences saved.').waitFor();
  await page.getByText('Pending timezone:', { exact: false }).waitFor();
  await page.getByRole('heading', { name: "Today's study plan", exact: true }).waitFor();
  assert.equal(generations, 1);
  const issuedPlan = await DailyStudyPlan.findOne({ studentId: student.id }).lean();
  const practiceItem = issuedPlan.items.find(({ activityType }) => activityType === 'new-practice');
  assert.ok(practiceItem, 'Fixture should have a new-practice task');
  const practicedProblem = await Problem.findById(practiceItem.problemId).select('+revision');
  await solve(student, practicedProblem, new Date());
  await page.getByRole('button', { name: 'Reload plan' }).click();
  await page.getByRole('listitem').filter({ hasText: practicedProblem.title }).getByText('Completed', { exact: true }).waitFor();
  await responsive(page, 'study-plan');
  trace.push('plan issued once, adaptive suggestion consent, stale preference conflict, versioned settings and pending timezone notice');

  const adminPage = watch(await browser.newPage({ viewport: { width: 1440, height: 850 } }));
  await signedIn(adminPage, 'admin', 'admin');
  await adminPage.getByRole('link', { name: 'Placement Tracks', exact: true }).click();
  await adminPage.getByRole('button', { name: 'Create track' }).click();
  modal = adminPage.getByRole('dialog');
  await modal.getByLabel('Title', { exact: true }).fill('Browser Practice Track');
  await modal.getByLabel('Slug', { exact: true }).fill('browser-practice-track');
  await modal.getByLabel('Description', { exact: true }).fill('Independent practice resource.');
  await modal.getByLabel('Objectives (one per line, up to 10)').fill('Practice arrays');
  await modal.getByRole('button', { name: 'Add module', exact: true }).click();
  await modal.getByLabel('Module 1 title').fill('Arrays');
  await modal.getByRole('button', { name: 'Add problem', exact: true }).click();
  await modal.getByLabel('Search problem titles').fill(firstTitle);
  await modal.getByRole('button', { name: 'Search problems' }).click();
  await modal.getByRole('button', { name: `Add ${firstTitle}`, exact: true }).click();
  assert.ok(await modal.getByRole('button', { name: `Add ${firstTitle}`, exact: true }).isDisabled());
  await modal.getByRole('button', { name: 'Done selecting' }).click();
  await responsive(adminPage, 'admin-editor', true);
  await modal.getByRole('button', { name: 'Save draft' }).click();
  await modal.getByText('Ready to publish.', { exact: true }).waitFor();
  await modal.getByRole('button', { name: 'Edit draft' }).click();
  await modal.getByLabel('Module description').fill('Practice array traversal');
  const saved = await PlacementTrack.findOne({ slug: 'browser-practice-track' }).lean();
  const competingEdit = await fetch(`${api}/admin/placement-tracks/${saved._id}`, { method: 'PATCH', headers: { Authorization: `Bearer ${issueAccessToken(config, admin.id)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expectedVersion: saved.editVersion, description: 'Changed in another session.' }) });
  assert.equal(competingEdit.status, 200);
  await modal.getByRole('button', { name: 'Save draft' }).click();
  await modal.getByRole('button', { name: 'Reload current data' }).waitFor();
  assert.equal(await modal.getByLabel('Module description').inputValue(), 'Practice array traversal');
  await modal.getByRole('button', { name: 'Reload current data' }).click();
  await modal.getByText('Changed in another session.', { exact: true }).waitFor();
  await modal.getByRole('button', { name: 'Edit draft' }).click();
  await modal.getByLabel('Module description').fill('Practice array traversal');
  await modal.getByRole('button', { name: 'Save draft' }).click();
  await modal.getByText('Practice array traversal', { exact: true }).waitFor();
  await modal.getByRole('button', { name: 'Publish', exact: true }).click();
  await modal.getByText('Track status: Published.', { exact: true }).waitFor();
  assert.equal((await PlacementTrack.findOne({ slug: 'browser-practice-track' })).status, 'published');
  await modal.getByRole('button', { name: 'Close' }).click();
  await responsive(adminPage, 'admin-tracks');
  trace.push('administrator creates, selects problems, validates, handles stale edits without discarding them, previews and publishes a track');

  // The real API enforces the persisted cooldown. Playwright waits for the button to become enabled.
  await page.getByRole('button', { name: 'Refresh plan', exact: true }).click({ timeout: 75000 });
  await page.getByText('Plan refreshed.', { exact: true }).waitFor();
  assert.equal((await DailyStudyPlan.findOne({ studentId: student.id })).refreshCount, 1);
  await page.getByRole('listitem').filter({ hasText: practicedProblem.title }).getByText('Completed', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Study plan history' }).waitFor();
  assert.equal(generations, 1);
  await page.getByRole('link', { name: 'Placement Tracks', exact: true }).click();
  await page.getByRole('button', { name: 'View Browser Practice Track', exact: true }).first().waitFor();
  trace.push('refresh after persisted cooldown, goals/history, newly published student discovery');
  await page.getByRole('button', { name: 'View Browser Practice Track', exact: true }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Enroll in track' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Set as primary' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Clear primary' }).waitFor();
  const secondEnrollment = await StudentTrackEnrollment.findOne({ studentId: student.id, trackId: (await PlacementTrack.findOne({ slug: 'browser-practice-track' }))._id });
  assert.notEqual(String(issuedPlan.primaryEnrollmentId), String(secondEnrollment._id));
  assert.equal(String((await DailyStudyPlan.findById(issuedPlan._id)).primaryEnrollmentId), String(issuedPlan.primaryEnrollmentId));
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  trace.push('earned practice completion survives refresh; changing primary preserves issued plan snapshot');
  await adminPage.getByRole('button', { name: 'Manage Browser Practice Track' }).click();
  modal = adminPage.getByRole('dialog');
  await modal.getByRole('button', { name: 'Revise', exact: true }).click();
  await modal.getByText('Track status: Draft.', { exact: true }).waitFor();
  await modal.getByRole('button', { name: 'Publish', exact: true }).click();
  await modal.getByText('Track status: Published.', { exact: true }).waitFor();
  await modal.getByRole('button', { name: 'Archive', exact: true }).click();
  await modal.getByText('Track status: Archived.', { exact: true }).waitFor();
  assert.equal(await modal.getByRole('button', { name: 'Publish', exact: true }).count(), 0);
  await modal.getByRole('button', { name: 'Close' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Manage Browser Practice Track' }).click();
  await page.getByRole('dialog').getByText('Your enrolled curriculum', { exact: false }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  assert.equal(await page.getByRole('button', { name: 'View Browser Practice Track', exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Manage DSA Foundations', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Leave track' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Resume' }).waitFor();
  await page.getByRole('dialog').getByText('3 of 3 required problems completed').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Resume' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Pause' }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  trace.push('revise, republish, archive and terminal lifecycle; leave and resume retain progress');

  await page.route(`${api}/student/daily-goals`, (route) => route.fulfill({ status: 503, headers: { 'Access-Control-Allow-Origin': site }, json: { success: false, message: 'Database is unavailable' } }), { times: 1 });
  await page.goto(`${site}/student/dashboard`);
  await page.getByText('CodeCampus is temporarily unavailable. Try again shortly.', { exact: true }).waitFor();
  await page.getByText('Practice readiness', { exact: true }).first().waitFor();
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Daily goals', exact: true }) }).getByRole('button', { name: 'Retry' }).click();
  await page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Daily goals', exact: true }) }).getByRole('progressbar', { name: 'New problems' }).waitFor();
  await responsive(page, 'dashboard');
  trace.push('dashboard partial failure remains localized and retry restores daily goals');
  const exposed = await page.evaluate(() => {
    const storageText = [...Object.entries(localStorage), ...Object.entries(sessionStorage)].map(([key, value]) => `${key}=${value}`).join('\n');
    return /eyJ[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+/.test(storageText) || /SYNTHETIC-PRIVATE-(SOURCE|CASE|ANSWER)/.test(document.body.innerText);
  });
  assert.equal(exposed, false, 'Private fixture output or token found in browser storage/markup');

  await page.goto(`${site}/admin/placement-tracks`); await page.waitForURL('**/unauthorized');
  let responseReady, releaseResponse;
  const held = new Promise((resolve) => { releaseResponse = resolve; });
  const received = new Promise((resolve) => { responseReady = resolve; });
  await page.route(`${api}/student/revisions/overview`, async (route) => {
    const response = await route.fetch(); responseReady(); await held;
    try { await route.fulfill({ response }); } catch { /* The old account's cancelled request may already be gone. */ }
  }, { times: 1 });
  await page.getByRole('link', { name: 'Revisions', exact: true }).click();
  await received;
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.waitForURL('**/login');
  await signedIn(page, 'fresh', 'student');
  releaseResponse();
  await page.getByRole('link', { name: 'Revisions', exact: true }).click();
  await page.getByText('No revision history yet.', { exact: false }).waitFor();
  assert.equal(await page.getByText('Browser conceptual recall.', { exact: true }).count(), 0);
  await page.getByRole('link', { name: 'Placement Tracks', exact: true }).click();
  await page.getByText('You haven’t enrolled in a track yet.', { exact: false }).waitFor();
  await page.setViewportSize({ width: 375, height: 850 });
  await page.getByRole('button', { name: 'Open navigation' }).focus(); await page.keyboard.press('Enter');
  assert.equal(await page.getByRole('button', { name: 'Close navigation' }).getAttribute('aria-expanded'), 'true');
  await page.getByRole('link', { name: 'Revisions', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: 'Open navigation' }).getAttribute('aria-expanded'), 'false');
  trace.push('direct role rejection, cancelled old-account response after account switch, browser storage privacy and keyboard mobile navigation');
  assert.equal(await JudgeUsage.countDocuments(), 0);
  assert.equal(errors.length, 0, `Browser exceptions: ${errors.join('; ')}`);
  console.info(JSON.stringify({ checks: trace, browserExceptions: errors.length, judgeUsageRecords: 0 }, null, 2));
} finally {
  await browser?.close();
  if (frontend?.httpServer) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (apiServer) await new Promise((resolve) => apiServer.close(resolve));
  if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
