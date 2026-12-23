import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { DailyStudyPlan } from '../src/models/dailyStudyPlan.model.js';
import { Execution, JudgeUsage } from '../src/models/execution.model.js';
import { PlacementTrack } from '../src/models/placementTrack.model.js';
import { StudentTrackEnrollment } from '../src/models/studentTrackEnrollment.model.js';
import { Problem } from '../src/models/problem.model.js';
import { RevisionReview } from '../src/models/revisionReview.model.js';
import { RevisionSchedule } from '../src/models/revisionSchedule.model.js';
import { User } from '../src/models/user.model.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { ensureTrackIndexes } from '../src/services/tracks/admin.js';
import { ensureEnrollmentIndexes, enrollStudent, updateEnrollment } from '../src/services/tracks/enrollments.js';
import { ensureProblemIndexes } from '../src/services/problem.service.js';
import { initializeJudge } from '../src/services/judge/queue.js';
import { ensureRevisionIndexes } from '../src/services/revisions/schedules.js';
import { ensureReviewIndexes, recordRevisionReview } from '../src/services/revisions/reviews.js';
import { firstCompletionPipeline } from '../src/services/revisions/completions.js';
import { dueCandidatesPipeline } from '../src/services/revisions/queue.js';
import { readAnalyticsBreakdown } from '../src/services/analytics/overview.js';
import { recommendProblems } from '../src/services/analytics/recommendations.js';
import { primaryEnrollment } from '../src/services/planning/views.js';
import { ensurePlanIndexes, mutateTodayPlan, todayPlan } from '../src/services/planning/plans.js';
import { getPreferences, updatePreferences } from '../src/services/planning/preferences.js';
import { resolveCalendar, windowForDay } from '../src/services/planning/calendar.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase66_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test' });
const actors = {};
const base = '/api/v1/student';
const prefs = `${base}/practice-preferences`;
const plan = `${base}/study-plan/today`;
const oid = () => new mongoose.Types.ObjectId();
let app, catalog, disposable;
const call = (method, path, actor = 'alice') => {
  const req = request(app)[method](path);
  return actor ? req.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : req;
};
const change = (fields, actor) => call('patch', prefs, actor).send(fields);
const generate = (actor) => call('post', `${plan}/generate`, actor).send({});
const refresh = (expectedVersion) => call('post', `${plan}/refresh`).send({ expectedVersion });
const clockAt = (date) => () => new Date(date);
const fixed = new Date('2025-06-15T10:00:00Z');
const oneDay = 86400000;

async function solve(problem, completedAt, extra = {}) {
  const execution = { _id: oid(), userId: actors.alice._id, problemId: problem._id, problemSlug: problem.slug,
    difficulty: problem.difficulty, problemNumber: problem.problemNumber, problemTitle: problem.title, language: 'java', revision: 0,
    type: 'submission', operation: 'submission', provider: 'jdoodle', status: 'completed', verdict: 'accepted_output_based',
    gradingMethod: 'output_based', countsForProgress: false, totalCases: 5, executedCases: 5, comparedCases: 5, matchedCases: 5,
    verifiedCases: 0, createdAt: new Date(completedAt.getTime() - 1000), completedAt, idempotencyKey: String(oid()),
    sourceCode: 'PRIVATE-SOURCE', snapshot: [{ input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }], ...extra };
  await Execution.collection.insertOne(execution);
  return execution;
}
async function schedule(problem, now = fixed, student = 'alice') {
  const firstCompletedAt = new Date(now.getTime() - 2 * oneDay);
  const execution = await solve(problem, firstCompletedAt, { userId: actors[student]._id });
  return RevisionSchedule.create({ studentId: actors[student]._id, problemId: problem._id, originatingSubmissionId: execution._id,
    firstCompletedAt, nextReviewAt: new Date(now.getTime() - oneDay) });
}
async function makeTrack(slug, problems) {
  return PlacementTrack.create({ slug, title: `Track ${slug}`, status: 'published', version: 1, description: 'Independent practice',
    objectives: ['Practice'], modules: [{ title: 'Arrays', problems: problems.map(({ id }) => ({ problemId: id })) }],
    createdBy: actors.admin._id, updatedBy: actors.admin._id });
}

describe.skipIf(!port)('Milestone 6.6 isolated study planner', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a disposable loopback port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 4000, monitorCommands: true });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('Require disposable writable primary');
    disposable = true;
    await Promise.all([User.createIndexes(), ensureProblemIndexes(), ensureTrackIndexes(), ensureEnrollmentIndexes(), ensureRevisionIndexes(), ensureReviewIndexes(), ensurePlanIndexes(), initializeJudge()]);
    for (const [name, role] of Object.entries({ alice: 'student', bob: 'student', admin: 'admin', coordinator: 'coordinator' })) actors[name] = await User.create({
      fullName: `Fixture ${name}`, email: `${name}@example.test`, passwordHash: 'fixture', role,
    });
    catalog = await Problem.insertMany(Array.from({ length: 12 }, (_, i) => ({ slug: `problem-${i}`, title: `Problem ${i}`,
      problemNumber: i + 1, status: 'published', topics: [i % 2 ? 'strings' : 'arrays'], createdBy: actors.admin._id, updatedBy: actors.admin._id })));
  });
  beforeEach(async () => {
    app = createApp({ config });
    await Promise.all([DailyStudyPlan.deleteMany({}), StudentTrackEnrollment.deleteMany({}), PlacementTrack.deleteMany({}), Execution.deleteMany({}),
      RevisionSchedule.deleteMany({}), RevisionReview.collection.deleteMany({}), JudgeUsage.deleteMany({}),
      User.updateMany({}, { $unset: { primaryEnrollmentId: 1, practicePreferences: 1, planningCalendar: 1 } }), Problem.updateMany({}, { $set: { status: 'published' } })]);
  });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  it('requires authentication and the correct role on all 25 Phase 6 endpoints', async () => {
    const id = String(oid());
    const revision = `${base}/revisions`;
    const enrollment = `${base}/placement-tracks`;
    const administration = '/api/v1/admin/placement-tracks';
    const studentRoutes = [
      ['get', `${revision}/overview`], ['get', revision], ['get', `${revision}/history`],
      ['post', `${revision}/reconcile`], ['post', `${revision}/${id}/review`],
      ['get', '/api/v1/placement-tracks'], ['get', '/api/v1/placement-tracks/fixture'],
      ['get', enrollment], ['get', `${enrollment}/${id}/progress`], ['post', `${enrollment}/${id}/enroll`], ['patch', `${enrollment}/${id}`],
      ['get', prefs], ['patch', prefs], ['get', plan], ['post', `${plan}/generate`],
      ['post', `${plan}/refresh`], ['get', `${base}/study-plan/history`], ['get', `${base}/daily-goals`],
    ];
    const adminRoutes = [
      ['get', administration], ['post', administration], ['get', `${administration}/${id}`], ['patch', `${administration}/${id}`],
      ...['publish', 'revise', 'archive'].map((action) => ['post', `${administration}/${id}/${action}`]),
    ];
    for (const [routes, wrongRole] of [[studentRoutes, 'admin'], [adminRoutes, 'alice']]) {
      for (const [method, path] of routes) {
        for (const [actor, code] of [[null, 401], [wrongRole, 403], ['coordinator', 403]]) {
          await call(method, path, actor).expect(code);
        }
      }
    }
    expect(await Promise.all([RevisionSchedule.countDocuments(), RevisionReview.countDocuments(), PlacementTrack.countDocuments(),
      StudentTrackEnrollment.countDocuments(), DailyStudyPlan.countDocuments(), JudgeUsage.countDocuments()])).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it('returns lazy defaults and read-only null plan and protects roles and private DTOs', async () => {
    for (const [actor, status] of [[null, 401], ['admin', 403], ['coordinator', 403]]) {
      await call('get', plan, actor).expect(status);
      await generate(actor).expect(status);
    }
    await User.updateOne({ _id: actors.alice._id }, { $set: { isActive: false } });
    try { await call('get', plan).expect(401); } finally { await User.updateOne({ _id: actors.alice._id }, { $set: { isActive: true } }); }
    const response = await call('get', prefs).expect(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body.data).toMatchObject({ availableMinutes: 60, newProblems: 2, revisions: 3, timezone: 'Asia/Kolkata', version: 0, pendingTimezone: null });
    expect((await call('get', plan).expect(200)).body.data.plan).toBeNull();
    expect((await call('get', `${base}/daily-goals`).expect(200)).body.data.goals.newProblemsCompleted).toBe(0);
    expect(await DailyStudyPlan.countDocuments()).toBe(0);
    const stored = await User.collection.findOne({ _id: actors.alice._id });
    expect(stored.practicePreferences).toBeUndefined();
    expect(stored.planningCalendar).toBeUndefined();
    await call('get', `${plan}?studentId=${actors.bob.id}`).expect(400);
    await call('post', `${plan}/generate`).send({ studentId: actors.bob.id }).expect(400);
    await refresh(0).expect(409);
  });
  it('validates merged preferences and published interests, serializes stale concurrent edits', async () => {
    const track = await makeTrack('foundation', catalog.slice(0, 2));
    await change({ expectedVersion: 0, placementInterests: ['missing'] }).expect(400);
    await change({ expectedVersion: 0, newProblems: 0, revisions: 0 }).expect(400);
    const results = await Promise.all([change({ expectedVersion: 0, availableMinutes: 45, placementInterests: [track.slug] }), change({ expectedVersion: 0, availableMinutes: 90 })]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const view = (await call('get', prefs).expect(200)).body.data;
    expect(view.version).toBe(1);
    await change({ expectedVersion: 1, timezone: 'Pacific/Pago_Pago' }).expect(200);
    const pending = (await call('get', prefs).expect(200)).body.data;
    expect(pending).toMatchObject({ version: 2, timezone: 'Asia/Kolkata', pendingTimezone: 'Pacific/Pago_Pago' });
    expect(pending.effectiveAt).not.toBeNull();
    await change({ expectedVersion: 2, timezone: 'Asia/Kolkata' }).expect(200);
    expect((await call('get', prefs).expect(200)).body.data.pendingTimezone).toBeNull();
    const profile = await call('get', '/api/v1/auth/me').expect(200);
    expect(profile.text).not.toMatch(/practicePreferences|planningCalendar|primaryEnrollmentId|pendingTimezone/);
  });
  it('converges on one issued plan, uses Easy fallback, and preserves settings across requests', async () => {
    const results = await Promise.all([generate(), generate()]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 201]);
    const first = results[0].body.data.plan;
    expect(first.items).toHaveLength(2);
    expect(first.items.every(({ problem, activityType }) => problem.difficulty === 'easy' && activityType === 'new-practice')).toBe(true);
    expect(first.progress).toMatchObject({ plannedCount: 2, completedCount: 0, percentage: 0, estimatedMinutes: 30 });
    expect(await DailyStudyPlan.countDocuments()).toBe(1);
    expect(await JudgeUsage.countDocuments()).toBe(0);
    await refresh(0).expect(429);
    await change({ expectedVersion: 0, availableMinutes: 120, newProblems: 4 }).expect(200);
    const existing = (await generate().expect(200)).body.data.plan;
    expect(existing).toEqual(first);
    expect((await call('get', plan, 'bob').expect(200)).body.data.plan).toBeNull();
    expect(results[0].text).not.toMatch(/PRIVATE|planningCalendar|displacedItems|passwordHash|studentId/);
  });
  it('allocates due reviews and new practice, and counts explicit review evidence and out-of-plan completions', async () => {
    const schedules = [];
    for (const problem of catalog.slice(0, 3)) schedules.push(await schedule(problem));
    const generated = await mutateTodayPlan(actors.alice.id, { clock: clockAt(fixed) });
    expect(generated.data.plan.items).toHaveLength(5);
    expect(generated.data.plan.progress.estimatedMinutes).toBe(60);
    const newItem = generated.data.plan.items.find(({ activityType }) => activityType === 'new-practice');
    const outside = catalog.find(({ id }) => !generated.data.plan.items.some(({ problemId }) => problemId === id));
    await solve(catalog.find(({ id }) => id === newItem.problemId), fixed);
    await solve(outside, fixed);
    await solve(outside, fixed);
    await solve(catalog[0], fixed);
    await recordRevisionReview(actors.alice.id, schedules[0].id, 'review-1', { expectedVersion: 0, reviewType: 'self-reported', outcome: 'good' }, { clock: clockAt(fixed) });
    const secondEvidence = await solve(catalog[1], fixed, { createdAt: new Date(fixed.getTime() - 1000) });
    await recordRevisionReview(actors.alice.id, schedules[1].id, 'review-2', { expectedVersion: 0, reviewType: 'official-practice', outcome: 'good', submissionId: String(secondEvidence._id) }, { clock: clockAt(fixed) });
    await Problem.updateOne({ _id: newItem.problemId }, { $set: { status: 'archived' } });
    const view = await todayPlan(actors.alice.id, fixed);
    expect(view.goals).toMatchObject({ newProblemsCompleted: 2, revisionsCompleted: 2, officialPracticeReviewed: 1, selfReportedReviewed: 1, newProblemsPercentage: 100 });
    expect(view.plan.progress.completedCount).toBe(3);
    expect(view.plan.items.find(({ problemId }) => problemId === newItem.problemId).status).toBe('completed');
  });
  it('records conceptual revision credit without changing official analytics, track progress or execution history', async () => {
    const now = new Date();
    const due = await schedule(catalog[0], now);
    const track = await makeTrack('audit-track', catalog.slice(0, 2));
    await enrollStudent(actors.alice.id, track.id, { targetCompletionDate: null });
    const progressPath = `${base}/placement-tracks/${track.id}/progress`;
    const beforeProgress = (await call('get', progressPath).expect(200)).body.data.progress;
    const beforeAnalytics = (await call('get', `${base}/analytics/overview`).expect(200)).body.data.overview;
    const beforeExecutions = await Execution.collection.find({}).toArray();
    const reviewed = await call('post', `${base}/revisions/${due.id}/review`).set('Idempotency-Key', 'conceptual-audit')
      .send({ expectedVersion: 0, reviewType: 'self-reported', outcome: 'good' }).expect(201);
    expect(reviewed.body.data.review).toMatchObject({ reviewType: 'self-reported', submissionId: null, submissionSuccessful: null });
    expect(beforeAnalytics).toMatchObject({ completedProblems: 1, verifiedCompletedProblems: 0, outputBasedCompletedProblems: 1 });
    expect(beforeProgress).toMatchObject({ requiredCompleted: 1, requiredTotal: 2, requiredPercentage: 50 });
    expect((await call('get', `${base}/analytics/overview`).expect(200)).body.data.overview).toEqual(beforeAnalytics);
    expect((await call('get', progressPath).expect(200)).body.data.progress).toEqual(beforeProgress);
    expect((await call('get', `${base}/daily-goals`).expect(200)).body.data.goals).toMatchObject({
      newProblemsCompleted: 0, revisionsCompleted: 1, selfReportedReviewed: 1, officialPracticeReviewed: 0,
    });
    expect(await Execution.collection.find({}).toArray()).toEqual(beforeExecutions);
    expect(await JudgeUsage.countDocuments()).toBe(0);
  });
  it('retains current window, primary and completed items through refresh, cooldown and cap', async () => {
    const a = await makeTrack('alpha', catalog.slice(0, 3));
    const b = await makeTrack('beta', catalog.slice(3, 6));
    await enrollStudent(actors.alice.id, a.id, { targetCompletionDate: null }, clockAt(fixed));
    await enrollStudent(actors.alice.id, b.id, { targetCompletionDate: null }, clockAt(fixed));
    const primary = await updateEnrollment(actors.alice.id, a.id, { expectedVersion: 0, primary: true }, clockAt(fixed));
    const first = (await mutateTodayPlan(actors.alice.id, { clock: clockAt(fixed) })).data.plan;
    expect(first.primaryEnrollmentId.toString()).toBe(primary.id);
    await updateEnrollment(actors.alice.id, b.id, { expectedVersion: 0, primary: true }, clockAt(fixed));
    const solved = catalog.find(({ id }) => id === first.items[0].problemId);
    await solve(solved, fixed);
    await updatePreferences(actors.alice.id, { expectedVersion: 0, newProblems: 1, availableMinutes: 30 }, clockAt(fixed));
    const moment = (i) => new Date(fixed.getTime() + i * 61000);
    const client = mongoose.connection.getClient();
    const commands = [];
    const observer = ({ commandName }) => commands.push(commandName);
    client.on('commandStarted', observer);
    let results;
    try { results = await Promise.allSettled([mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: 0, clock: clockAt(moment(1)) }),
      mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: 0, clock: clockAt(moment(1)) })]); }
    finally { client.off('commandStarted', observer); }
    console.info('Refresh race', JSON.stringify({ aborts: commands.filter((name) => name === 'abortTransaction').length, commits: commands.filter((name) => name === 'commitTransaction').length, commands: commands.length }));
    expect(results.filter(({ status }) => status === 'fulfilled')).toHaveLength(1);
    expect(results.find(({ status }) => status === 'rejected').reason.statusCode).toBe(409);
    const refreshed = results.find(({ status }) => status === 'fulfilled').value.data.plan;
    expect(results.find(({ status }) => status === 'fulfilled').value.data.goals.trackProblemsCompleted).toBe(1);
    expect(refreshed).toMatchObject({ planVersion: 1, refreshCount: 1, primaryEnrollmentId: first.primaryEnrollmentId, windowStartAt: first.windowStartAt, windowEndAt: first.windowEndAt });
    expect(refreshed.items.find(({ problemId }) => problemId === solved.id).status).toBe('completed');
    expect((await DailyStudyPlan.findById(first.id)).displacedItems).toHaveLength(1);
    await expect(mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: 1, clock: clockAt(moment(1)) })).rejects.toMatchObject({ statusCode: 429 });
    for (let i = 2; i <= 3; i++) await mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: i - 1, clock: clockAt(moment(i)) });
    await updatePreferences(actors.alice.id, { expectedVersion: 1, revisions: 4 }, clockAt(moment(4)));
    await expect(mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: 3, clock: clockAt(moment(4)) })).rejects.toMatchObject({ statusCode: 429 });
    expect((await DailyStudyPlan.findById(first.id)).refreshCount).toBe(3);
  });
  it('keeps completion racing with refresh through displaced evidence', async () => {
    const first = (await mutateTodayPlan(actors.alice.id, { clock: clockAt(fixed) })).data.plan;
    const problem = catalog.find(({ id }) => id === first.items[0].problemId);
    await updatePreferences(actors.alice.id, { expectedVersion: 0, newProblems: 0, revisions: 1, availableMinutes: 15 }, clockAt(fixed));
    const now = new Date(fixed.getTime() + 61000);
    let raced = false;
    const original = DailyStudyPlan.updateOne.bind(DailyStudyPlan);
    const spy = vi.spyOn(DailyStudyPlan, 'updateOne').mockImplementation((...args) => {
      if (!raced) { raced = true; return solve(problem, now).then(() => original(...args)); }
      return original(...args);
    });
    let refreshed;
    try { refreshed = (await mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: 0, clock: clockAt(now) })).data.plan; }
    finally { spy.mockRestore(); }
    expect(raced).toBe(true);
    expect(refreshed.items).toHaveLength(1);
    expect(refreshed.items[0]).toMatchObject({ problemId: problem.id, status: 'completed' });
    expect(refreshed.progress).toMatchObject({ plannedCount: 1, completedCount: 1, percentage: 100 });
    expect((await DailyStudyPlan.findById(first.id)).displacedItems).toHaveLength(2);
  });
  it('preserves unavailable items until refresh and suppresses selection from a paused captured primary', async () => {
    const track = await makeTrack('primary-practice', catalog.slice(6, 9));
    await enrollStudent(actors.alice.id, track.id, { targetCompletionDate: null }, clockAt(fixed));
    await updateEnrollment(actors.alice.id, track.id, { expectedVersion: 0, primary: true }, clockAt(fixed));
    const first = (await mutateTodayPlan(actors.alice.id, { clock: clockAt(fixed) })).data.plan;
    expect(first.items.some(({ source }) => source === 'primary-track')).toBe(true);
    const unavailable = first.items[0];
    await Problem.updateOne({ _id: unavailable.problemId }, { $set: { status: 'archived' } });
    const read = await todayPlan(actors.alice.id, fixed);
    expect(read.plan.items.find(({ problemId }) => problemId === unavailable.problemId)).toMatchObject({ status: 'unavailable' });
    await updateEnrollment(actors.alice.id, track.id, { expectedVersion: 1, status: 'paused' }, clockAt(fixed));
    const result = await mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: 0, clock: clockAt(new Date(fixed.getTime() + 61000)) });
    expect(result.data.plan.primaryEnrollmentId).toEqual(first.primaryEnrollmentId);
    expect(result.data.plan.items.every(({ source }) => source !== 'primary-track')).toBe(true);
    expect(result.data.plan.items.every(({ problemId }) => problemId !== unavailable.problemId)).toBe(true);
    expect((await DailyStudyPlan.findById(first.id)).displacedItems.some(({ problemId }) => String(problemId) === unavailable.problemId)).toBe(true);
  });
  it('issues nonoverlapping bridge plans, counts a boundary solve once, and uses effective review timezone', async () => {
    const original = (await mutateTodayPlan(actors.alice.id, { clock: clockAt(fixed) })).data;
    await updatePreferences(actors.alice.id, { expectedVersion: 0, timezone: 'Pacific/Pago_Pago' }, clockAt(fixed));
    const settings = await getPreferences(actors.alice.id, fixed);
    const cutover = new Date(original.plan.windowEndAt);
    const second = (await mutateTodayPlan(actors.alice.id, { clock: clockAt(cutover) })).data;
    expect(second.plan.windowStartAt).toEqual(original.plan.windowEndAt);
    expect(second.plan.timezone).toBe('Asia/Kolkata');
    const boundary = new Date(second.plan.windowEndAt);
    expect(boundary).toEqual(settings.effectiveAt);
    await solve(catalog[0], boundary);
    const third = (await mutateTodayPlan(actors.alice.id, { clock: clockAt(boundary) })).data;
    expect(third.plan.windowStartAt).toEqual(second.plan.windowEndAt);
    expect(third.plan.timezone).toBe('Pacific/Pago_Pago');
    expect(third.goals.newProblemsCompleted).toBe(1);
    const history = await call('get', `${base}/study-plan/history`).expect(200);
    expect(history.body.data.items.map(({ goals }) => goals.newProblemsCompleted)).toEqual([1, 0, 0]);
    const due = await schedule(catalog[1], boundary);
    const before = due.nextReviewAt;
    const review = await recordRevisionReview(actors.alice.id, due.id, 'timezone-review', { expectedVersion: 0, reviewType: 'self-reported', outcome: 'good' }, { clock: clockAt(boundary) });
    expect(review.review.previousDueAt).toEqual(before);
    expect(review.schedule.scheduleTimezone).toBe('Pacific/Pago_Pago');
  });
  it('measures plan generation, indexed history and first-completion/due reads', async () => {
    for (const problem of catalog.slice(0, 4)) await schedule(problem);
    const extra = await Problem.insertMany(Array.from({ length: 240 }, (_, i) => ({ slug: `measured-problem-${i}`, title: `Measured Problem ${i}`,
      status: 'published', problemNumber: i + 100, topics: [i % 2 ? 'strings' : 'arrays'],
      createdBy: actors.admin._id, updatedBy: actors.admin._id })));
    const original = await Execution.collection.findOne({ userId: actors.alice._id });
    const origins = extra.map((problem, index) => ({ ...original, _id: oid(), idempotencyKey: String(oid()), problemId: problem._id,
      problemSlug: problem.slug, problemTitle: problem.title, problemNumber: problem.problemNumber,
      userId: index < 120 ? actors.alice._id : actors.bob._id }));
    await Execution.collection.insertMany(origins);
    await Execution.collection.insertMany(Array.from({ length: 1600 }, (_, i) => ({ ...origins[i % origins.length], _id: oid(), idempotencyKey: String(oid()) })));
    await RevisionSchedule.insertMany(origins.map((origin) => ({ studentId: origin.userId, problemId: origin.problemId,
      originatingSubmissionId: origin._id, firstCompletedAt: origin.completedAt, nextReviewAt: new Date(fixed.getTime() - oneDay) })));
    const track = await makeTrack('measured-track', catalog.slice(4, 8));
    await enrollStudent(actors.alice.id, track.id, { targetCompletionDate: null }, clockAt(fixed));
    const enrollment = await updateEnrollment(actors.alice.id, track.id, { expectedVersion: 0, primary: true }, clockAt(fixed));
    const targets = { availableMinutes: 60, newProblems: 2, revisions: 3 };
    const historyRows = Array.from({ length: 30 }, (_, i) => {
      const historical = new Date(fixed.getTime() - (i + 1) * oneDay);
      return { studentId: actors.alice._id, ...windowForDay('Asia/Kolkata', historical), targets,
        preferenceSnapshot: {}, primaryEnrollmentId: enrollment.id, generatedAt: historical };
    });
    await DailyStudyPlan.insertMany([...historyRows, ...historyRows.map((row) => ({ ...row, studentId: actors.bob._id, primaryEnrollmentId: null }))]);
    const commands = [];
    const client = mongoose.connection.getClient();
    const observe = ({ commandName }) => commands.push(commandName);
    client.on('commandStarted', observe);
    const start = performance.now();
    try { await mutateTodayPlan(actors.alice.id, { clock: clockAt(fixed) }); } finally { client.off('commandStarted', observe); }
    const generationMs = performance.now() - start;
    const window = windowForDay('Asia/Kolkata', fixed);
    const history = await DailyStudyPlan.find({ studentId: actors.alice._id }).sort({ localDate: -1 }).limit(20).explain('executionStats');
    const first = await Execution.collection.aggregate(firstCompletionPipeline(actors.alice._id, null, fixed)).explain('executionStats');
    const due = await RevisionSchedule.collection.aggregate(dueCandidatesPipeline(actors.alice._id, { end: window.windowEndAt })).explain('executionStats');
    const metrics = (value) => {
      const cursor = value.stages?.find((stage) => stage.$cursor)?.$cursor ?? value;
      const indexes = new Set();
      const visit = (node) => { if (node && typeof node === 'object') { if (node.indexName) indexes.add(node.indexName); Object.values(node).forEach(visit); } };
      visit(cursor.queryPlanner.winningPlan);
      return { indexes: [...indexes], keys: cursor.executionStats.totalKeysExamined, docs: cursor.executionStats.totalDocsExamined, ms: cursor.executionStats.executionTimeMillis };
    };
    const measure = async (operation) => {
      commands.length = 0;
      const started = performance.now();
      client.on('commandStarted', observe);
      try { const result = await operation(); return { result, ms: performance.now() - started, commands: [...commands] }; }
      finally { client.off('commandStarted', observe); }
    };
    const generation = { generationMs, commands: [...commands] };
    const windowTiming = await measure(async () => resolveCalendar({}, fixed));
    const breakdown = await measure(() => readAnalyticsBreakdown(actors.alice.id, fixed));
    const ranking = await measure(async () => recommendProblems(breakdown.result.catalog, breakdown.result.facts, breakdown.result.topics, 20));
    const primaryTiming = await measure(() => primaryEnrollment(actors.alice.id, enrollment.id));
    const progress = await measure(() => todayPlan(actors.alice.id, fixed));
    const refreshTiming = await measure(() => mutateTodayPlan(actors.alice.id, { refresh: true, expectedVersion: 0, clock: clockAt(new Date(fixed.getTime() + 61000)) }));
    const summary = ({ ms, commands }) => ({ ms, commands });
    console.info('Planner measurements', JSON.stringify({ ...generation, history: metrics(history), first: metrics(first), due: metrics(due),
      window: summary(windowTiming), assessment: summary(breakdown), recommendation: summary(ranking), primary: summary(primaryTiming),
      progress: summary(progress), refresh: summary(refreshTiming) }));
    expect(history.executionStats.totalDocsExamined).toBe(20);
    expect(await JudgeUsage.countDocuments()).toBe(0);
    expect((await User.collection.findOne({ _id: actors.alice._id })).planningCalendar).toMatchObject({ localDate: resolveCalendar({}, fixed).localDate });
  });
  it('serves track, preference, generation, goals and history on a real loopback HTTP listener', async () => {
    const track = await makeTrack('live-fixture', catalog.slice(0, 2));
    const server = app.listen(0, '127.0.0.1');
    try {
      await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
      const url = `http://127.0.0.1:${server.address().port}/api/v1`;
      const headers = { Authorization: `Bearer ${issueAccessToken(config, actors.alice.id)}`, 'Content-Type': 'application/json' };
      expect((await fetch(`${url}/health/ready`)).status).toBe(200);
      expect((await fetch(`${url}/placement-tracks/${track.slug}`, { headers })).status).toBe(200);
      expect((await fetch(`${url}/student/placement-tracks/${track.id}/enroll`, { method: 'POST', headers, body: '{}' })).status).toBe(201);
      expect((await fetch(`${url}/student/practice-preferences`, { headers })).status).toBe(200);
      expect((await fetch(`${url}/student/study-plan/today/generate`, { method: 'POST', headers, body: '{}' })).status).toBe(201);
      expect((await fetch(`${url}/student/daily-goals`, { headers })).status).toBe(200);
      expect((await fetch(`${url}/student/study-plan/history`, { headers })).status).toBe(200);
      expect(await JudgeUsage.countDocuments()).toBe(0);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});
