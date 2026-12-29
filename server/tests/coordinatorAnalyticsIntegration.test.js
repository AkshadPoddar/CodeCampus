import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { authEnvironment } from './helpers/authConfig.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { User } from '../src/models/user.model.js';
import { Institution } from '../src/models/institution.model.js';
import { InstitutionMembership } from '../src/models/institutionMembership.model.js';
import { BatchMembership } from '../src/models/batchMembership.model.js';
import { Assessment } from '../src/models/assessment.model.js';
import { AssessmentRoster } from '../src/models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../src/models/assessmentAttempt.model.js';
import { AssessmentResult } from '../src/models/assessmentResult.model.js';
import { Execution } from '../src/models/execution.model.js';
import { Problem } from '../src/models/problem.model.js';
import { cohortProblemFactsPipeline } from '../src/services/analytics/queries.js';
import { cohortPracticeIndex } from '../src/services/analytics/coordinatorPractice.js';
import { assessmentEventFilter } from '../src/services/analytics/coordinatorAssessments.js';
import { analyticsIndexes, analyticsNow, createAnalyticsFixtures, readAnalyticsFacts } from './helpers/coordinatorAnalyticsFixtures.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = 'codecampus_phase76_test_' + new mongoose.Types.ObjectId();
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', JUDGE_PROVIDER: 'mock', JUDGE_ENABLED: 'false' });
const clock = () => analyticsNow;
let fixture, app, disposable;
const id = (value) => String(value._id);
const route = (path, institution = fixture.org) => `/api/v1/coordinator/institutions/${id(institution)}/${path}`;
const read = (path, name = 'coordinator', institution = fixture.org) => {
  const req = request(app).get(route(path, institution));
  return name ? req.auth(issueAccessToken(config, id(fixture.actors[name])), { type: 'bearer' }) : req;
};
const data = async (path, query = {}, institution = fixture.org) => (await read(path, 'coordinator', institution).query(query).expect(200)).body.data;
const topic = (result, tag = 'arrays') => result.items.find((row) => row.topic === tag);
const mode = (result, value = 'simulated') => result.modeTotals.find((row) => row.gradingMode === value);
const paths = ['dashboard/overview', 'analytics/topics', 'analytics/difficulty', 'analytics/readiness', 'analytics/assessments', 'analytics/batches'];

describe.skipIf(!port)('Milestone 7.6 coordinator analytics with isolated MongoDB', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw Error('Choose a disposable loopback port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 5000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.isWritablePrimary || !hello.setName || !hello.hosts.every((host) => host === `127.0.0.1:${port}`)) throw Error('Require writable disposable replica');
    disposable = true;
    await analyticsIndexes(); fixture = await createAnalyticsFixtures();
  });
  beforeEach(() => { app = createApp({ config, logger: { info() {}, error() {}, warn() {} } }); app.locals.assessmentClock = clock; });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('authorizes every coordinator route and rejects anonymous, wrong role, unrelated and revoked assignments', async () => {
    for (const path of [...paths, `students/${id(fixture.actors.alice)}/analytics`]) {
      await read(path).expect(200);
      await read(path, null).expect(401);
      await read(path, 'alice').expect(403);
      await read(path, 'admin').expect(403);
      await read(path, 'other').expect(404);
      await read(path, 'stale').expect(404);
    }
  });

  it('rejects foreign, revoked and inactive student scope; foreign and archived batch scope; stale account tokens', async () => {
    for (const name of ['foreign', 'former', 'suspended']) await read(`students/${id(fixture.actors[name])}/analytics`).expect(404);
    for (const batch of [fixture.archivedBatch, fixture.foreignBatch]) await read('analytics/topics').query({ batchId: id(batch) }).expect(404);
    const token = issueAccessToken(config, id(fixture.actors.coordinator));
    try {
      await User.updateOne({ _id: fixture.actors.coordinator._id }, { isActive: false });
      await request(app).get(route('dashboard/overview')).auth(token, { type: 'bearer' }).expect(401);
      await User.updateOne({ _id: fixture.actors.coordinator._id }, { isActive: true });
      await Institution.updateOne({ _id: fixture.org._id }, { status: 'suspended' });
      await read('analytics/readiness').expect(404);
    } finally {
      await User.updateOne({ _id: fixture.actors.coordinator._id }, { isActive: true });
      await Institution.updateOne({ _id: fixture.org._id }, { status: 'active' });
    }
  });

  it('rejects unsupported parameters, malformed IDs, invalid UTC windows, mode, pagination and operator injection', async () => {
    for (const query of [{ batchId: 'bad' }, { 'batchId[$ne]': 'x' }, { unexpected: 'true' }, { from: '2026-02-30T00:00:00Z' },
      { from: '2026-01-01T00:00:00Z', to: '2026-12-27T00:00:00Z' }, { from: '2027-01-01T00:00:00Z' },
      { from: '2026-12-26T00:00:00Z', to: '2026-12-25T00:00:00Z' }, { gradingMode: 'mixed' }, { limit: '26' }, { page: '0' }, { page: '1001' }]) {
      await read('analytics/assessments').query(query).expect(400);
    }
    await read('analytics/topics').query({ from: '2026-12-10T00:00:00Z' }).expect(400);
    await read('students/bad/analytics').expect(400);
  });

  it('retains current topics for archived practice facts and omits unavailable problem topics without losing lifetime completions', async () => {
    const path = `students/${id(fixture.actors.alice)}/analytics`;
    const problem = fixture.problems[0];
    const archivedId = problem._id;
    const missingExecutionId = new mongoose.Types.ObjectId();
    const before = (await data(path)).practice;
    const getTopic = (practice, tag) => practice.topics.find((row) => row.topic === tag);
    try {
      await Problem.updateOne({ _id: archivedId }, { $set: { status: 'archived', topics: ['strings'] } });
      const archived = (await data(path)).practice;
      expect(archived.completedProblems).toBe(before.completedProblems);
      expect(getTopic(archived, 'arrays').availableProblems).toBe(getTopic(before, 'arrays').availableProblems - 1);
      expect(getTopic(archived, 'arrays').eligibleSubmissions).toBe(getTopic(before, 'arrays').eligibleSubmissions - 4);
      expect(getTopic(archived, 'strings').eligibleSubmissions).toBe(getTopic(before, 'strings').eligibleSubmissions + 4);
      expect(getTopic(archived, 'strings').publishedCompletedProblems).toBe(0);

      const original = await Execution.collection.findOne({ userId: fixture.actors.alice._id, problemId: archivedId, verdict: 'accepted_output_based' });
      await Execution.collection.insertOne({ ...original, _id: missingExecutionId, problemId: new mongoose.Types.ObjectId(), idempotencyKey: String(missingExecutionId) });
      const missing = (await data(path)).practice;
      expect(missing.completedProblems).toBe(archived.completedProblems + 1);
      expect(missing.topics).toEqual(archived.topics);
    } finally {
      await Execution.deleteOne({ _id: missingExecutionId });
      await Problem.updateOne({ _id: archivedId }, { $set: { status: problem.status, topics: problem.topics } });
    }
  });

  it('returns zero counts and null undefined ratios for empty institutions', async () => {
    const overview = await data('dashboard/overview', {}, fixture.emptyOrg);
    expect(overview).toMatchObject({ cohortCount: 0, approvedStudents: 0, activeStudents: 0, inactiveStudents: 0,
      activeBatches: 0, conductedAssessments: 0, cancelledAssessments: 0, upcomingAssessments: 0, insufficientAssessmentEvidenceCount: 0 });
    expect(overview.scoreByMode.every((row) => row.meanPercentage === null)).toBe(true);
    expect(overview.participationByMode.every((row) => row.participationRate === null)).toBe(true);
    expect(topic(await data('analytics/topics', {}, fixture.emptyOrg))).toMatchObject({ assessedCount: 0, unassessedCount: 0, weakShare: null, assessmentCoverage: null, pooledPracticeAccuracy: null });
    const readiness = await data('analytics/readiness', {}, fixture.emptyOrg);
    expect(readiness.distribution.every(({ count }) => count === 0)).toBe(true);
    expect((await data('analytics/assessments', {}, fixture.emptyOrg)).pagination.totalItems).toBe(0);
  });

  it('reuses Phase 5 per-student scores, pooled practice evidence, unique completions and suppressed sparse cohorts', async () => {
    const result = await data('analytics/topics');
    expect(result).toMatchObject({ cohortCount: 4, methodologyVersion: 'phase7-v1+1' });
    expect(topic(result)).toMatchObject({ assessedCount: 3, unassessedCount: 1, weakShare: expect.any(Number), assessmentCoverage: 75,
      eligibleSubmissions: 32, successfulSubmissions: 17, pooledPracticeAccuracy: 53.125, suppressed: false });
    expect(topic(result, 'hashing')).toEqual({ ...topic(result), topic: 'hashing' });
    const difficulty = await data('analytics/difficulty');
    expect(difficulty.items.find((row) => row.difficulty === 'easy')).toMatchObject({ uniqueCompletions: 6, verifiedCompletions: 1, assessedCount: 3, unassessedCount: 1 });
    const ready = await data('analytics/readiness');
    expect(ready).toMatchObject({ assessedCount: 3, unassessedCount: 1 });
    expect(ready.distribution.reduce((n, row) => n + row.count, 0)).toBe(4);
    const filtered = await data('analytics/topics', { batchId: id(fixture.batch) });
    expect(topic(filtered)).toMatchObject({ assessedCount: 2, suppressed: true, weakShare: null, pooledPracticeAccuracy: null });
    const individual = await data(`students/${id(fixture.actors.alice)}/analytics`);
    const personal = (await request(app).get('/api/v1/student/analytics/overview').auth(issueAccessToken(config, id(fixture.actors.alice)), { type: 'bearer' }).expect(200)).body.data;
    expect(individual.practice.completedProblems).toBe(personal.overview.completedProblems);
    expect(individual.practice.topics.map(({ score }) => score)).toEqual(personal.topics.map(({ score }) => score));
    expect(individual.batches).toHaveLength(2);
    expect(individual.primaryTrack).toEqual({ title: 'Synthetic placement track', requiredCompleted: 2, requiredTotal: 2, progressPercentage: 100 });
    expect(JSON.stringify(individual)).not.toMatch(/PRIVATE-|@example\.test|passwordHash|sourceCode|hiddenCases|snapshotId|providerResponse/);
    expect(individual.institutionalAssessments.find(({ gradingMode }) => gradingMode === 'simulated').latestResults[0].totalScore).toBe(0);
  });

  it('deduplicates overlapping current membership and keeps historical batch denominators after membership changes', async () => {
    const overview = await data('dashboard/overview');
    expect(overview).toMatchObject({ approvedStudents: 4, activeStudents: 3, inactiveStudents: 1, activeBatches: 2,
      upcomingAssessments: 1, conductedAssessments: 4, cancelledAssessments: 1, insufficientAssessmentEvidenceCount: 1 });
    const batches = await data('analytics/batches');
    expect(batches.items.map(({ approvedStudents }) => approvedStudents)).toEqual([2, 3]);
    expect(batches.cohortCount).toBe(4);
    const before = await data('analytics/assessments', { batchId: id(fixture.batch) });
    const historical = before.items.find(({ title }) => title === 'Simulated historical');
    expect(historical).toMatchObject({ eligibleCount: 4, startedCount: 3, rankableCount: 3, unassessedCount: 1, participationRate: 75, meanPercentage: null, suppressed: true });
    expect(historical.scoreBins.map(({ count }) => count)).toEqual([null, null, null, null]);
    const row = await BatchMembership.findOne({ batchId: fixture.batch._id, studentId: fixture.actors.bob._id }).lean();
    try {
      await BatchMembership.updateOne({ _id: row._id }, { status: 'removed' });
      expect((await data('analytics/topics', { batchId: id(fixture.batch) })).cohortCount).toBe(1);
      const after = await data('analytics/assessments', { batchId: id(fixture.batch) });
      expect(after.items).toEqual(before.items);
    } finally { await BatchMembership.updateOne({ _id: row._id }, { status: 'active' }); }
  });

  it('uses frozen roster and score evidence with separate modes, exact bins, pending and cancellation counts', async () => {
    // The original numeric fixture remains exact when all four ranked rows are currently
    // authorized. Revoked singleton disclosure is tested separately.
    const former = fixture.approvals['former' + id(fixture.org)];
    await InstitutionMembership.collection.updateOne({ _id: former._id }, { $set: { status: 'approved' } });
    try {
      const all = await data('analytics/assessments');
      const historical = all.items.find(({ title }) => title === 'Simulated historical');
      expect(historical).toMatchObject({ eligibleCount: 5, startedCount: 4, submittedCount: 4, rankableCount: 4, unassessedCount: 1,
        participationRate: 80, completionRate: 100, meanPercentage: 50 });
      expect(historical.scoreBins.map(({ count }) => count)).toEqual([1, 1, 0, 2]);
      expect(historical.topicPerformance).toEqual([{ topic: 'arrays', earnedPoints: 200, assessablePoints: 400, affectedRows: 4, percentage: 50, assessedCount: 4, suppressed: false },
        { topic: 'hashing', earnedPoints: 75, assessablePoints: 100, affectedRows: 4, percentage: 75, assessedCount: 4, suppressed: false }]);
      const pending = all.items.find(({ title }) => title === 'Pending');
      expect(pending).toMatchObject({ startedCount: 2, expiredCount: 1, cancelledCount: 1, withdrawnCount: 1, pendingCount: 1, rankableCount: 0, completionRate: 50 });
      expect(all.items.find(({ title }) => title === 'Cancelled')).toMatchObject({ cancelled: true, participationRate: null, meanPercentage: null });
      expect(mode(all, 'verified')).toMatchObject({ assessedStudentCount: 3, rankableCount: 3, meanPercentage: 75 });
      expect(mode(all, 'output-based-practice')).toMatchObject({ rankableCount: 1, incompleteCount: 1, unassessedCount: 2, meanPercentage: null, suppressed: true });
      expect(mode(all)).toMatchObject({ eligibleCount: 7, startedCount: 6, rankableCount: 4, cancelledAssessmentCount: 1, participationRate: 85.71 });
      const filtered = await data('analytics/assessments', { gradingMode: 'verified' });
      expect(filtered.items).toHaveLength(1); expect(filtered.modeTotals).toHaveLength(1);
      const page = await data('analytics/assessments', { page: 2, limit: 1 });
      expect(page.items).toEqual([all.items[1]]); expect(page.modeTotals).toEqual(all.modeTotals);
      const boundary = await data('analytics/assessments', { from: fixture.events['Simulated historical'].endAt.toISOString(), to: fixture.events['Verified fixture'].endAt.toISOString() });
      expect(boundary.items.map(({ title }) => title)).toEqual(['Output based', 'Simulated historical']);
      expect(JSON.stringify(all)).not.toMatch(/PRIVATE-|sourceCode|hiddenCases|studentId|displayName/);
    } finally { await InstitutionMembership.collection.updateOne({ _id: former._id }, { $set: { status: 'revoked' } }); }
  });

  it('keeps historical evidence stable through post-end revocation and current problem edits', async () => {
    const before = await data('analytics/assessments');
    const approval = fixture.approvals['bob' + id(fixture.org)];
    const problem = fixture.problems[0];
    const immutable = await AssessmentResult.collection.find({}).sort({ _id: 1 }).toArray();
    try {
      await InstitutionMembership.updateOne({ _id: approval._id }, { status: 'revoked' });
      await Problem.updateOne({ _id: problem._id }, { topics: ['strings'], difficulty: 'hard' });
      expect((await data('analytics/topics')).cohortCount).toBe(3);
      await read(`students/${id(fixture.actors.bob)}/analytics`).expect(404);
      const after = await data('analytics/assessments');
      const historicalCounts = (items) => items.map(({ meanPercentage, topicPerformance, scoreBins, suppressed, ...counts }) => ({
        ...counts, topics: topicPerformance.map(({ topic, affectedRows, assessedCount }) => ({ topic, affectedRows, assessedCount })) }));
      expect(historicalCounts(after.items)).toEqual(historicalCounts(before.items));
      expect(mode(before, 'verified').meanPercentage).toBe(75);
      expect(mode(after, 'verified')).toMatchObject({ rankableCount: 3, meanPercentage: null, suppressed: true });
      expect(await AssessmentResult.collection.find({}).sort({ _id: 1 }).toArray()).toEqual(immutable);
    } finally {
      await InstitutionMembership.updateOne({ _id: approval._id }, { status: 'approved' });
      await Problem.updateOne({ _id: problem._id }, { topics: ['arrays', 'hashing'], difficulty: 'easy' });
    }
  });

  it('counts academically eligible nonsimulated assessment activity at the Kolkata calendar boundary only', async () => {
    const job = { userId: fixture.actors.sparse._id, problemId: fixture.problems[0]._id, type: 'submission', operation: 'submission', provider: 'jdoodle',
      status: 'completed', verdict: 'accepted_output_based', gradingMethod: 'output_based', totalCases: 2, executedCases: 2, comparedCases: 2, matchedCases: 2,
      idempotencyKey: 'synthetic-active-analytics', assessmentContext: { institutionId: fixture.org._id, gradingMode: 'output-based-practice',
        eligibleAtAdmission: true, receivedAt: new Date('2026-11-27T18:30:00Z') }, completedAt: new Date('2026-11-27T18:30:01Z') };
    const { insertedId } = await Execution.collection.insertOne(job);
    try {
      expect((await data('dashboard/overview')).activeStudents).toBe(4);
      expect((await data('analytics/readiness')).assessedCount).toBe(3);
      await Execution.collection.updateOne({ _id: insertedId }, { $set: { 'assessmentContext.receivedAt': new Date('2026-11-27T18:29:59.999Z') } });
      expect((await data('dashboard/overview')).activeStudents).toBe(3);
      await Execution.collection.updateOne({ _id: insertedId }, { $set: { 'assessmentContext.receivedAt': analyticsNow, 'assessmentContext.gradingMode': 'simulated', provider: 'mock' } });
      expect((await data('dashboard/overview')).activeStudents).toBe(3);
    } finally { await Execution.collection.deleteOne({ _id: insertedId }); }
  });

  it('does not mutate stored assessment, judge, revision, track or planner records', async () => {
    const before = await readAnalyticsFacts();
    for (const path of [...paths, `students/${id(fixture.actors.alice)}/analytics`]) await data(path);
    expect(await readAnalyticsFacts()).toEqual(before);
  });

  it('7.6-F-01 removes reconstructable practice accuracy inputs for sparse assessed batches', async () => {
    const query = { batchId: id(fixture.batch) };
    const smallTopic = topic(await data('analytics/topics', query));
    const smallDifficulty = (await data('analytics/difficulty', query)).items.find(({ difficulty }) => difficulty === 'easy');
    console.info('F-01 two assessed', JSON.stringify({ topic: [smallTopic.pooledPracticeAccuracy, smallTopic.successfulSubmissions, smallTopic.eligibleSubmissions],
      difficulty: [smallDifficulty.pooledAccuracy, smallDifficulty.successfulSubmissions, smallDifficulty.eligibleSubmissions] }));
    expect(smallTopic).toMatchObject({ assessedCount: 2, suppressed: true, pooledPracticeAccuracy: null, successfulSubmissions: null, eligibleSubmissions: null });
    expect(smallDifficulty).toMatchObject({ assessedCount: 2, suppressed: true, pooledAccuracy: null, successfulSubmissions: null, eligibleSubmissions: null });
    const membership = await BatchMembership.findOne({ batchId: fixture.batch._id, studentId: fixture.actors.bob._id }).lean();
    try {
      await BatchMembership.updateOne({ _id: membership._id }, { status: 'removed' });
      expect(topic(await data('analytics/topics', query))).toMatchObject({ assessedCount: 1, pooledPracticeAccuracy: null, eligibleSubmissions: null, successfulSubmissions: null });
      expect((await data('analytics/difficulty', query)).items[0]).toMatchObject({ assessedCount: 1, pooledAccuracy: null, eligibleSubmissions: null, successfulSubmissions: null });
    } finally { await BatchMembership.updateOne({ _id: membership._id }, { status: 'active' }); }
    expect(topic(await data('analytics/topics', {}, fixture.emptyOrg))).toMatchObject({ assessedCount: 0, pooledPracticeAccuracy: null, successfulSubmissions: 0, eligibleSubmissions: 0 });
    const whole = topic(await data('analytics/topics'));
    expect(whole).toMatchObject({ assessedCount: 3, eligibleSubmissions: 32, successfulSubmissions: 17, pooledPracticeAccuracy: 53.125, suppressed: false });
    expect(topic(await data('analytics/topics'), 'strings')).toMatchObject({ assessedCount: 0, pooledPracticeAccuracy: null, eligibleSubmissions: 0, successfulSubmissions: 0 });
    const extra = (await Execution.collection.find({ userId: fixture.actors.alice._id, assessmentContext: null, provider: 'jdoodle' }).sort({ _id: 1 }).limit(10).toArray())
      .map((row) => ({ ...row, _id: new mongoose.Types.ObjectId(), userId: fixture.actors.sparse._id, idempotencyKey: String(new mongoose.Types.ObjectId()) }));
    await Execution.collection.insertMany(extra);
    try {
      expect(topic(await data('analytics/topics'))).toMatchObject({ assessedCount: 4, eligibleSubmissions: 42, successfulSubmissions: 27, pooledPracticeAccuracy: 100 * 27 / 42, suppressed: false });
      expect((await data('analytics/difficulty')).items[0]).toMatchObject({ assessedCount: 4, suppressed: false, uniqueCompletions: 9 });
    } finally { await Execution.collection.deleteMany({ _id: { $in: extra.map(({ _id }) => _id) } }); }
  });

  it('7.6-F-02 protects a historical singleton in date, institution and overlapping batch comparisons', async () => {
    const original = fixture.events['Simulated historical'];
    const former = fixture.actors.former._id;
    const [roster, attempt, result] = await Promise.all([
      AssessmentRoster.collection.findOne({ assessmentId: original._id, studentId: former }),
      AssessmentAttempt.collection.findOne({ assessmentId: original._id, studentId: former }),
      AssessmentResult.collection.findOne({ assessmentId: original._id, studentId: fixture.actors.bob._id }),
    ]);
    const oid = () => new mongoose.Types.ObjectId();
    const event = { ...original, _id: oid(), title: 'F-02 former singleton', eligibleCount: 1,
      startAt: new Date(+analyticsNow - 7 * 86400000 - 3600000), endAt: new Date(+analyticsNow - 7 * 86400000) };
    const selected = { ...roster, _id: oid(), assessmentId: event._id, analyticsBatchIds: [fixture.batch._id, fixture.secondBatch._id] };
    const started = { ...attempt, _id: oid(), assessmentId: event._id, rosterId: selected._id, startedAt: event.startAt,
      deadlineAt: new Date(+event.startAt + 1800000), finishedAt: new Date(+event.startAt + 1800000) };
    const scored = { ...result, _id: oid(), assessmentId: event._id, attemptId: started._id, rosterId: selected._id, studentId: former, rank: 1, finalizedAt: event.endAt };
    await Assessment.collection.insertOne(event);
    await AssessmentRoster.collection.insertOne(selected);
    await AssessmentAttempt.collection.insertOne(started);
    await AssessmentResult.collection.insertOne(scored);
    try {
      const before = await readAnalyticsFacts();
      const broad = await data('analytics/assessments', { gradingMode: 'simulated' });
      const narrowQuery = { from: new Date(+analyticsNow - 6 * 86400000).toISOString() };
      const narrow = await data('analytics/assessments', { ...narrowQuery, gradingMode: 'simulated' });
      const batch = (await data('analytics/batches')).items.find(({ batchId }) => batchId === id(fixture.batch));
      const batchNarrow = (await data('analytics/batches', narrowQuery)).items.find(({ batchId }) => batchId === id(fixture.batch));
      const score = (rows) => rows.find(({ gradingMode }) => gradingMode === 'simulated');
      console.info('F-02 complement', JSON.stringify({ broad: [mode(broad).rankableCount, mode(broad).meanPercentage], narrow: [mode(narrow).rankableCount, mode(narrow).meanPercentage],
        batch: [score(batch.scoreByMode).rankableCount, score(batch.scoreByMode).meanPercentage], batchNarrow: [score(batchNarrow.scoreByMode).rankableCount, score(batchNarrow.scoreByMode).meanPercentage] }));
      expect(broad.items.find(({ assessmentId }) => assessmentId === id(event))).toMatchObject({ rankableCount: 1, meanPercentage: null, suppressed: true });
      expect(mode(broad)).toMatchObject({ rankableCount: 5, meanPercentage: null, suppressed: true });
      expect(mode(broad).scoreBins.map(({ count }) => count)).toEqual([null, null, null, null]);
      expect(score(batch.scoreByMode)).toMatchObject({ rankableCount: 4, meanPercentage: null, suppressed: true });
      expect(score(batch.scoreByMode).scoreBins.map(({ count }) => count)).toEqual([null, null, null, null]);
      expect(score((await data('dashboard/overview')).scoreByMode).meanPercentage).toBeNull();
      expect(score((await data('dashboard/overview', { batchId: id(fixture.batch) })).scoreByMode).meanPercentage).toBeNull();
      const overlap = await data('analytics/assessments', { batchId: id(fixture.secondBatch), to: new Date(+analyticsNow - 2 * 86400000).toISOString() });
      expect(mode(overlap).meanPercentage).toBeNull();
      const paged = await data('analytics/assessments', { gradingMode: 'simulated', page: 2, limit: 1 });
      expect(paged.modeTotals).toEqual(broad.modeTotals);
      await read(`students/${id(fixture.actors.former)}/analytics`).expect(404);
      expect(mode(await data('analytics/assessments', { gradingMode: 'verified' }), 'verified')).toMatchObject({ rankableCount: 3, meanPercentage: 75, suppressed: false });
      // With no former-member complement the narrower four-score event is legitimately
      // visible, but adding the singleton still suppresses the combined total.
      const approval = fixture.approvals['former' + id(fixture.org)];
      await InstitutionMembership.collection.updateOne({ _id: approval._id }, { $set: { status: 'approved' } });
      try {
        const safeNarrow = await data('analytics/assessments', { ...narrowQuery, gradingMode: 'simulated' });
        expect(mode(safeNarrow)).toMatchObject({ rankableCount: 4, meanPercentage: 50, suppressed: false });
        expect(mode(await data('analytics/assessments', { gradingMode: 'simulated' }))).toMatchObject({ rankableCount: 5, meanPercentage: null, suppressed: true });
        const properBatch = await data('analytics/assessments', { ...narrowQuery, batchId: id(fixture.batch) });
        expect(properBatch.items.find(({ assessmentId }) => assessmentId === id(original))).toMatchObject({ rankableCount: 3, meanPercentage: null, suppressed: true });
      } finally { await InstitutionMembership.collection.updateOne({ _id: approval._id }, { $set: { status: 'revoked' } }); }
      expect(await readAnalyticsFacts()).toEqual(before);
    } finally {
      await AssessmentResult.collection.deleteOne({ _id: scored._id });
      await AssessmentAttempt.collection.deleteOne({ _id: started._id });
      await AssessmentRoster.collection.deleteOne({ _id: selected._id });
      await Assessment.collection.deleteOne({ _id: event._id });
    }
  });

  it('7.6-F-02 releases exact safe overlapping batch cells with at least three students each', async () => {
    const oid = () => new mongoose.Types.ObjectId();
    const source = fixture.events['Verified fixture'];
    const [roster, attempt, result] = await Promise.all([
      AssessmentRoster.collection.findOne({ assessmentId: source._id }),
      AssessmentAttempt.collection.findOne({ assessmentId: source._id }),
      AssessmentResult.collection.findOne({ assessmentId: source._id }),
    ]);
    const former = fixture.approvals['former' + id(fixture.org)];
    const newcomers = Array.from({ length: 3 }, (_, index) => ({ _id: oid(), fullName: `Synthetic safe cell ${index}`,
      email: `safe-cell-${index}@example.test`, passwordHash: 'synthetic', role: 'student', isActive: true }));
    const newApprovals = newcomers.map((user) => ({ _id: oid(), institutionId: fixture.org._id, userId: user._id, membershipRole: 'student',
      status: 'approved', generation: 1, approvedAt: new Date(+analyticsNow - 40 * 86400000) }));
    const event = { ...source, _id: oid(), title: 'Safe overlapping historical cells', eligibleCount: 9,
      startAt: new Date(+analyticsNow - 8 * 86400000 - 3600000), endAt: new Date(+analyticsNow - 8 * 86400000) };
    const sparseTopicEvent = { ...event, _id: oid(), title: 'Protected topic complement', eligibleCount: 3,
      startAt: new Date(+event.startAt - 86400000), endAt: new Date(+event.endAt - 86400000) };
    const ids = ['alice', 'bob', 'carol', 'sparse', 'former', 'suspended'].map((name) => fixture.actors[name]._id).concat(newcomers.map(({ _id }) => _id));
    const approvals = ['alice', 'bob', 'carol', 'sparse', 'former', 'suspended'].map((name) => fixture.approvals[name + id(fixture.org)]._id).concat(newApprovals.map(({ _id }) => _id));
    const scores = [0, 25, 50, 50, 75, 100, 25, 50, 75];
    const tags = [[fixture.batch._id], [fixture.secondBatch._id], [fixture.batch._id, fixture.secondBatch._id]];
    const rosters = ids.map((studentId, i) => ({ ...roster, _id: oid(), assessmentId: event._id, studentId, membershipId: approvals[i], analyticsBatchIds: tags[Math.floor(i / 3)] }));
    const attempts = rosters.map((row) => ({ ...attempt, _id: oid(), assessmentId: event._id, studentId: row.studentId, rosterId: row._id,
      startedAt: event.startAt, deadlineAt: new Date(+event.startAt + 1800000), finishedAt: new Date(+event.startAt + 1800000) }));
    const results = attempts.map((row, i) => ({ ...result, _id: oid(), assessmentId: event._id, studentId: row.studentId, rosterId: row.rosterId, attemptId: row._id,
      knownPoints: scores[i], totalScore: scores[i], percentage: scores[i], rank: 1 + scores.filter((points) => points > scores[i]).length,
      finalizedAt: event.endAt, problems: result.problems.map((problem, index) => ({ ...problem, earnedPoints: index < scores[i] / 25 ? 25 : 0 })) }));
    try {
      await InstitutionMembership.collection.updateOne({ _id: former._id }, { $set: { status: 'approved' } });
      await User.collection.updateOne({ _id: fixture.actors.suspended._id }, { $set: { isActive: true } });
      await User.collection.insertMany(newcomers); await InstitutionMembership.collection.insertMany(newApprovals);
      await Assessment.collection.insertOne(event); await AssessmentRoster.collection.insertMany(rosters);
      await AssessmentAttempt.collection.insertMany(attempts); await AssessmentResult.collection.insertMany(results);
      const before = await readAnalyticsFacts();
      const window = { from: event.endAt.toISOString(), to: new Date(+event.endAt + 1).toISOString() };
      const overall = await data('analytics/assessments', { ...window, gradingMode: 'verified' });
      expect(overall.items[0]).toMatchObject({ rankableCount: 9, meanPercentage: 50, suppressed: false });
      expect(mode(overall, 'verified')).toMatchObject({ rankableCount: 9, meanPercentage: 50, suppressed: false });
      for (const [batch, mean] of [[fixture.batch, 37.5], [fixture.secondBatch, 62.5]]) {
        const selected = await data('analytics/assessments', { ...window, gradingMode: 'verified', batchId: id(batch) });
        expect(selected.items[0]).toMatchObject({ eligibleCount: 6, rankableCount: 6, meanPercentage: mean, suppressed: false });
        expect(selected.items[0].scoreBins.reduce((sum, bin) => sum + bin.count, 0)).toBe(6);
      }
      const batches = await data('analytics/batches', window);
      expect(batches.items.map(({ scoreByMode }) => scoreByMode.find(({ gradingMode }) => gradingMode === 'verified').meanPercentage)).toEqual([37.5, 62.5]);
      expect(await readAnalyticsFacts()).toEqual(before);

      // Three known scores but only one observed multi-tag problem result. Publish a
      // fresh synthetic fact set, so no historical result is rewritten for this case.
      const sparseRosters = rosters.slice(0, 3).map((row) => ({ ...row, _id: oid(), assessmentId: sparseTopicEvent._id }));
      const sparseAttempts = attempts.slice(0, 3).map((row, i) => ({ ...row, _id: oid(), assessmentId: sparseTopicEvent._id, rosterId: sparseRosters[i]._id,
        startedAt: sparseTopicEvent.startAt, deadlineAt: new Date(+sparseTopicEvent.startAt + 1800000), finishedAt: new Date(+sparseTopicEvent.startAt + 1800000) }));
      const sparseResults = results.slice(0, 3).map((row, i) => ({ ...row, _id: oid(), assessmentId: sparseTopicEvent._id, rosterId: sparseRosters[i]._id,
        attemptId: sparseAttempts[i]._id, rank: 3 - i, finalizedAt: sparseTopicEvent.endAt, problems: row.problems.map((problem, index) => ({ ...problem,
          evidenceStatus: index === 0 && i > 0 ? 'no-evidence' : 'assessable', earnedPoints: index > 0 && index <= i ? 25 : 0 })) }));
      await Assessment.collection.insertOne(sparseTopicEvent); await AssessmentRoster.collection.insertMany(sparseRosters);
      await AssessmentAttempt.collection.insertMany(sparseAttempts); await AssessmentResult.collection.insertMany(sparseResults);
      const sparseBefore = await readAnalyticsFacts();
      const sparseWindow = { from: sparseTopicEvent.endAt.toISOString(), to: new Date(+sparseTopicEvent.endAt + 1).toISOString() };
      for (const query of [sparseWindow, { ...sparseWindow, batchId: id(fixture.batch) }]) {
        const summary = (await data('analytics/assessments', query)).items[0];
        expect(summary).toMatchObject({ rankableCount: 3, meanPercentage: 25, suppressed: false });
        expect(summary.topicPerformance.map(({ topic, assessedCount, earnedPoints, assessablePoints, percentage, suppressed }) =>
          [topic, assessedCount, earnedPoints, assessablePoints, percentage, suppressed])).toEqual([
          ['arrays', 3, null, null, null, true], ['hashing', 1, null, null, null, true]]);
      }
      expect(await readAnalyticsFacts()).toEqual(sparseBefore);
    } finally {
      const eventIds = [event._id, sparseTopicEvent._id];
      await AssessmentResult.collection.deleteMany({ assessmentId: { $in: eventIds } }); await AssessmentAttempt.collection.deleteMany({ assessmentId: { $in: eventIds } });
      await AssessmentRoster.collection.deleteMany({ assessmentId: { $in: eventIds } }); await Assessment.collection.deleteMany({ _id: { $in: eventIds } });
      await InstitutionMembership.collection.deleteMany({ _id: { $in: newApprovals.map(({ _id }) => _id) } });
      await User.collection.deleteMany({ _id: { $in: newcomers.map(({ _id }) => _id) } });
      await InstitutionMembership.collection.updateOne({ _id: former._id }, { $set: { status: 'revoked' } });
      await User.collection.updateOne({ _id: fixture.actors.suspended._id }, { $set: { isActive: false } });
    }
  });

  it('7.6-F-04 rejects duplicated, missing, foreign and contradictory frozen result evidence without automatic repair', async () => {
    const event = fixture.events['Simulated historical'];
    const original = await AssessmentResult.collection.findOne({ assessmentId: event._id, studentId: fixture.actors.former._id });
    const first = original.problems[0];
    const variants = [
      [...original.problems, first],
      [...original.problems, { ...first, earnedPoints: 0 }],
      [first, first, ...original.problems.slice(2)],
      original.problems.slice(1),
      [{ ...first, snapshotId: new mongoose.Types.ObjectId() }, ...original.problems.slice(1)],
      [{ ...first, problemId: new mongoose.Types.ObjectId() }, ...original.problems.slice(1)],
      [{ ...first, revision: first.revision + 1 }, ...original.problems.slice(1)],
      [{ ...first, earnedPoints: 1 }, ...original.problems.slice(1)],
      [{ ...first, points: 26 }, ...original.problems.slice(1)],
    ];
    try {
      for (const problems of variants) {
        await AssessmentResult.collection.updateOne({ _id: original._id }, { $set: { problems } });
        const before = await readAnalyticsFacts();
        const response = await read('analytics/assessments');
        const inflated = response.body.data?.items.find(({ assessmentId }) => assessmentId === id(event))?.topicPerformance.find(({ topic }) => topic === 'arrays');
        console.info('F-04 corrupted evidence', JSON.stringify({ status: response.status, earned: inflated?.earnedPoints, denominator: inflated?.assessablePoints }));
        expect(response.status).toBe(409);
        expect(response.body).toMatchObject({ code: 'invalid_transition', message: 'Assessment evidence is inconsistent.' });
        expect(await readAnalyticsFacts()).toEqual(before);
      }
    } finally { await AssessmentResult.collection.updateOne({ _id: original._id }, { $set: { problems: original.problems } }); }
  });

  it('uses the maximum authorized cohort, rejects overflow and captures indexed execution statistics', async () => {
    const additions = Array.from({ length: 197 }, (_, index) => ({ _id: new mongoose.Types.ObjectId(), fullName: `Synthetic max ${index}`,
      email: `max-${index}@example.test`, role: 'student', isActive: true, passwordHash: 'synthetic' }));
    try {
      await User.collection.insertMany(additions.slice(0, 196));
      const approval = (user) => ({ institutionId: fixture.org._id, userId: user._id, membershipRole: 'student', status: 'approved', generation: 1, approvedAt: analyticsNow });
      await InstitutionMembership.collection.insertMany(additions.slice(0, 196).map(approval));
      const full = await data('analytics/readiness');
      expect(full).toMatchObject({ cohortCount: 200, assessedCount: 3, unassessedCount: 197 });
      const history = additions.slice(0, 196).flatMap((user) => fixture.problems.flatMap((problem) => [0, 1].map((attempt) => ({
        userId: user._id, problemId: problem._id, difficulty: problem.difficulty, provider: 'jdoodle', operation: 'submission', type: 'submission',
        createdAt: new Date(+analyticsNow - 86400000 - attempt), completedAt: new Date(+analyticsNow - 86400000), status: 'completed',
        verdict: 'accepted_output_based', gradingMethod: 'output_based', totalCases: 2, executedCases: 2, comparedCases: 2, matchedCases: 2,
        idempotencyKey: String(new mongoose.Types.ObjectId()), sourceCode: 'SYNTHETIC' }))));
      await Execution.collection.insertMany(history);
      const started = performance.now();
      const populated = await data('analytics/readiness');
      const elapsedMs = Math.round(performance.now() - started);
      expect(populated).toMatchObject({ cohortCount: 200, assessedCount: 199, unassessedCount: 1 });
      await User.collection.insertOne(additions[196]); await InstitutionMembership.collection.insertOne(approval(additions[196]));
      await read('analytics/topics').expect(409);
      const pipeline = cohortProblemFactsPipeline([fixture.actors.alice._id, fixture.actors.bob._id, fixture.actors.carol._id, ...additions.slice(0, 22).map(({ _id }) => _id)], analyticsNow, '2026-11-28', { includeTopics: false });
      expect(pipeline.some((stage) => '$lookup' in stage)).toBe(false);
      const explain = await Execution.aggregate(pipeline).hint(cohortPracticeIndex).allowDiskUse(false).explain('executionStats');
      const cursor = explain.stages.find((stage) => stage.$cursor).$cursor;
      const stats = cursor.executionStats;
      expect(stats.totalDocsExamined).toBeLessThanOrEqual(252);
      expect(JSON.stringify(cursor.queryPlanner.winningPlan)).toMatch(/userId_1_type_1_createdAt/);
      const eventExplain = await Assessment.find(assessmentEventFilter(fixture.org._id, { from: new Date(+analyticsNow - 30 * 86400000), to: analyticsNow }, analyticsNow, { upcoming: true })).explain('executionStats');
      expect(JSON.stringify(eventExplain.queryPlanner.winningPlan)).toMatch(/institutionId_1_status_1_(endAt|startAt)/);
      const rosterExplain = await AssessmentRoster.find({ institutionId: fixture.org._id, assessmentId: { $in: Object.values(fixture.events).map(({ _id }) => _id) } }).explain('executionStats');
      const membershipExplain = await InstitutionMembership.find({ institutionId: fixture.org._id, membershipRole: 'student', status: 'approved' }).explain('executionStats');
      const indexNames = (plan) => [...new Set(JSON.stringify(plan).match(/"indexName":"[^"]+"/g)?.map((value) => value.split('"')[3]) ?? [])];
      const planStats = (explain) => ({ indexes: indexNames(explain.queryPlanner.winningPlan), returned: explain.executionStats.nReturned,
        examined: explain.executionStats.totalDocsExamined, keys: explain.executionStats.totalKeysExamined, ms: explain.executionStats.executionTimeMillis });
      expect(planStats(rosterExplain).indexes.length).toBeGreaterThan(0);
      expect(planStats(membershipExplain).indexes.length).toBeGreaterThan(0);
      console.info('Coordinator execution plans', JSON.stringify({ maxCohort: { count: 200, populatedAttempts: history.length, elapsedMs }, practice: { indexes: indexNames(cursor.queryPlanner.winningPlan), returned: stats.nReturned, examined: stats.totalDocsExamined, keys: stats.totalKeysExamined, ms: stats.executionTimeMillis },
        events: planStats(eventExplain), rosters: planStats(rosterExplain), memberships: planStats(membershipExplain) }));
    } finally {
      const ids = additions.map(({ _id }) => _id);
      await Execution.deleteMany({ userId: { $in: ids } });
      await InstitutionMembership.deleteMany({ institutionId: fixture.org._id, userId: { $in: ids } }); await User.deleteMany({ _id: { $in: ids } });
    }
  });
});
