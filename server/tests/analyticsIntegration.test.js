import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { Execution, JudgeUsage } from '../src/models/execution.model.js';
import { Problem } from '../src/models/problem.model.js';
import { User } from '../src/models/user.model.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { authEnvironment } from './helpers/authConfig.js';
import { addExcludedWeaknessFixtures, createWeaknessFixtures } from './helpers/weaknessFixtures.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase5_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test' });
const app = createApp({ config });
const endpoints = {
  overview: '/api/v1/student/analytics/overview',
  activity: '/api/v1/student/analytics/activity',
  difficulty: '/api/v1/student/analytics/difficulty',
  topics: '/api/v1/student/analytics/topics',
  recent: '/api/v1/student/analytics/recent-activity',
};
const actors = {};
const catalog = {};
let pending;
let sampleDay;

function read(endpoint, actor = 'alice', target = app) {
  const call = request(target).get(endpoint);
  return actor ? call.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : call;
}

function attempt(key, problem, verdict, options = {}) {
  const { actor = 'alice', date = sampleDay, ...extra } = options;
  const outputGrading = ['accepted_output_based', 'wrong_answer_output_based'].includes(verdict);
  return {
    _id: new mongoose.Types.ObjectId(), userId: actors[actor]._id, operation: 'submission', type: 'submission', provider: 'jdoodle',
    problemId: problem._id, problemNumber: problem.problemNumber, problemTitle: problem.title, problemSlug: problem.slug,
    difficulty: problem.difficulty, language: 'java', revision: 2, status: 'completed', verdict,
    ...(outputGrading && { gradingMethod: 'output_based' }),
    sourceCode: 'PRIVATE-SOURCE', snapshot: [{ input: 'PRIVATE-INPUT', expectedOutput: 'PRIVATE-ANSWER' }],
    publicCases: [{ output: 'PRIVATE-OUTPUT' }], rawResponse: 'PRIVATE-PROVIDER',
    createdAt: date, completedAt: date, idempotencyKey: key, totalCases: 5, executedCases: 5, comparedCases: 5,
    matchedCases: verdict === 'accepted_output_based' ? 5 : 2, verifiedCases: 0, countsForProgress: false,
    ...extra,
  };
}

describe.skipIf(!port)('Phase 5 authenticated analytics with isolated MongoDB', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a loopback replica set port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 4000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('The loopback database must be a replica set primary');
    await Promise.all([User.createIndexes(), Problem.createIndexes(), Execution.createIndexes()]);
    for (const [name, role] of Object.entries({
      alice: 'student', bob: 'student', admin: 'admin', coordinator: 'coordinator', empty: 'student', limited: 'student', policy: 'student',
      validation: 'student',
    })) {
      actors[name] = await User.create({ fullName: `Synthetic ${name}`, email: `${name}@example.test`, role, passwordHash: 'unused-synthetic-hash' });
    }
    const definitions = {
      one: ['easy', 'published', ['arrays', 'hashing']], two: ['easy', 'published', ['arrays']],
      three: ['medium', 'published', ['arrays']], four: ['easy', 'archived', ['arrays']],
      five: ['easy', 'draft', ['arrays']], six: ['hard', 'published', ['arrays']],
      seven: ['easy', 'published', ['strings']], eight: ['easy', 'published', ['arrays']],
      nine: ['easy', 'published', ['strings']], ten: ['easy', 'published', ['arrays']],
    };
    let problemNumber = 0;
    for (const [slug, [difficulty, status, topics]] of Object.entries(definitions)) {
      catalog[slug] = await Problem.create({
        slug, title: `Synthetic ${slug}`, problemNumber: ++problemNumber, difficulty, status, topics,
        createdBy: actors.admin._id, updatedBy: actors.admin._id,
      });
    }
    await Problem.collection.updateOne({ _id: catalog.nine._id }, { $set: { supportedLanguages: [] } });
    sampleDay = new Date(Date.now() - 26 * 60 * 60 * 1000);
    const old = new Date('2024-02-29T08:00:00Z');
    pending = attempt('waiting', catalog.three, null, { status: 'queued', completedAt: null });
    await Execution.collection.insertMany([
      attempt('early-wrong', catalog.one, 'wrong_answer_output_based', { date: old }),
      attempt('repeated-success-1', catalog.one, 'accepted_output_based'),
      attempt('repeated-success-2', catalog.one, 'accepted_output_based'),
      attempt('inferred', catalog.two, 'inferred_runtime_error', { executedCases: 1 }),
      attempt('verified-error', catalog.two, 'compilation_error', { countsForProgress: true, verifiedCases: 1, gradingMethod: 'verified_execution' }),
      attempt('verified-success', catalog.four, 'accepted', { date: old, countsForProgress: true, verifiedCases: 5 }),
      attempt('deleted-reference', { ...catalog.four.toObject(), _id: new mongoose.Types.ObjectId() }, 'accepted_output_based', { date: old }),
      attempt('wrong-owner', catalog.three, 'accepted_output_based', { actor: 'bob' }),
      attempt('mock', catalog.seven, 'accepted_output_based', { provider: 'mock' }),
      attempt('sample', catalog.seven, 'accepted_output_based', { operation: 'run', type: 'sample-run' }),
      attempt('custom', catalog.seven, 'accepted_output_based', { operation: 'run', type: 'custom-run' }),
      attempt('timeout', catalog.seven, 'judge_error', { status: 'failed', failureReason: 'provider_timeout' }),
      attempt('network', catalog.seven, 'judge_error', { status: 'failed', failureReason: 'provider_response' }),
      attempt('quota', catalog.seven, 'quota_exceeded', { status: 'failed', quotaCode: 'global_daily_credits' }),
      attempt('cancelled', catalog.seven, 'cancelled', { status: 'cancelled' }),
      attempt('old-unverified', catalog.seven, 'all_outputs_matched_unverified'),
      attempt('incomplete-accept', catalog.seven, 'accepted_output_based', { comparedCases: 4 }),
      attempt('ambiguous-execution', catalog.seven, 'execution_error'),
      attempt('running', catalog.seven, null, { status: 'running', completedAt: null }),
      attempt('untrusted-success', catalog.seven, 'accepted'),
      pending,
    ]);
  }, 15000);

  afterAll(async () => {
    if (mongoose.connection.name === dbName && mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('enforces student authentication, roles, ownership and private caching', async () => {
    for (const path of Object.values(endpoints)) {
      await read(path, null).expect(401).expect('Cache-Control', 'no-store');
      await read(path, 'admin').expect(403);
      await read(path, 'coordinator').expect(403);
      await read(`${path}?userId=${actors.bob._id}`).expect(400);
    }
    const { body } = await read(endpoints.overview, 'bob').expect(200);
    expect(body.data.overview).toMatchObject({ eligibleSubmissions: 1, completedProblems: 1 });
  });

  it('strictly bounds queries and signals safe database unavailability', async () => {
    for (const query of ['limit=21', 'limit=0', 'limit=2&limit=3', 'limit%5B%24gt%5D=0', 'topic=arrays']) {
      await read(`${endpoints.overview}?${query}`, 'validation').expect(400);
    }
    for (const query of ['period=91', 'period=7&period=30', 'timezone=Mars%2FOlympus', 'start=2020-01-01&end=2030-01-01']) {
      await read(`${endpoints.activity}?${query}`, 'validation').expect(400);
    }
    for (const path of [endpoints.difficulty, endpoints.topics]) {
      await read(`${path}?limit=1`, 'validation').expect(400);
    }
    for (const query of ['limit=0', 'limit=9', 'limit=2.5', 'limit=1&limit=2', 'limit%5B%24gt%5D=0']) {
      await read(`${endpoints.recent}?${query}`, 'validation').expect(400);
    }
    const unavailable = createApp({ config, databaseReady: () => false });
    for (const path of Object.values(endpoints)) await read(path, 'validation', unavailable).expect(503);
  });

  it('counts persisted eligible outcomes once per problem and preserves historical completions', async () => {
    const { body } = await read(endpoints.overview).expect(200);
    expect(body.data.overview).toMatchObject({
      completedProblems: 3, attemptedProblems: 4, eligibleSubmissions: 7, successfulSubmissions: 4, unsuccessfulSubmissions: 3,
      verifiedCompletedProblems: 1, outputBasedCompletedProblems: 2, lifetimeCompletedByDifficulty: { easy: 3, medium: 0, hard: 0 },
      practiceAccuracy: 4 / 7 * 100, excludedInfrastructureSubmissions: 3,
    });
    expect(body.data.difficulty[0]).toMatchObject({
      availableProblems: 5, attemptedProblems: 2, completedProblems: 1, remainingProblems: 4,
      eligibleSubmissions: 5, successfulSubmissions: 2, practiceAccuracy: 40, completionPercentage: 20,
    });
    expect(body.data.topics.find(({ topic }) => topic === 'arrays')).toMatchObject({
      completedProblems: 2, publishedCompletedProblems: 1, attemptedProblems: 3, eligibleSubmissions: 6,
      averageAttemptsToFirstSuccess: 1.5, status: 'weak',
    });
    expect(body.data.topics.find(({ topic }) => topic === 'hashing')).toMatchObject({ completedProblems: 1, eligibleSubmissions: 3 });
    expect(body.data.recommendations.map(({ slug }) => slug)).toEqual(expect.arrayContaining(['two', 'eight', 'seven']));
    for (const { slug } of body.data.recommendations) expect(['one', 'four', 'five', 'six', 'nine']).not.toContain(slug);
    expect(await read(`${endpoints.overview}?limit=1`).expect(200).then((result) => result.body.data.recommendations)).toHaveLength(1);
  });

  it('serves difficulty and topic breakdowns using the same owner-scoped calculations as the overview', async () => {
    const [overview, difficulty, topics, otherTopics] = await Promise.all([
      read(endpoints.overview).expect(200), read(endpoints.difficulty).expect(200), read(endpoints.topics).expect(200),
      read(endpoints.topics, 'bob').expect(200),
    ]);
    expect(difficulty.body.data).toMatchObject({
      difficulty: overview.body.data.difficulty, lifetimeCompletedByDifficulty: { easy: 3, medium: 0, hard: 0 },
    });
    expect(topics.body.data).toMatchObject({ topics: overview.body.data.topics, recentDays: 30, timezone: 'Asia/Kolkata' });
    expect(otherTopics.body.data.topics.find(({ topic }) => topic === 'arrays')).toMatchObject({
      attemptedProblems: 1, completedProblems: 1, eligibleSubmissions: 1, accuracy: 100,
    });
    expect(otherTopics.body.data.topics.find(({ topic }) => topic === 'hashing')).toMatchObject({
      attemptedProblems: 0, completedProblems: 0, eligibleSubmissions: 0, accuracy: null,
    });
  });

  it('applies the same eligibility rules to practice totals and the verdict distribution', async () => {
    const verified = { countsForProgress: true, gradingMethod: 'verified_execution' };
    const cases = [
      ['accepted_output_based', {}],
      ['accepted', { ...verified, verifiedCases: 5, matchedCases: 5 }],
      ['wrong_answer_output_based', {}],
      ['wrong_answer', { ...verified, executedCases: 1, comparedCases: 1, matchedCases: 0, verifiedCases: 1 }],
      ['compilation_error', { ...verified, executedCases: 1, comparedCases: 0, matchedCases: 0, verifiedCases: 1 }],
      ['runtime_error', { ...verified, executedCases: 1, comparedCases: 0, matchedCases: 0, verifiedCases: 1 }],
      ['inferred_compilation_error', { executedCases: 1, comparedCases: 0, matchedCases: 0 }],
      ['inferred_runtime_error', { executedCases: 1, comparedCases: 0, matchedCases: 0 }],
      ['output_limit_exceeded', { executedCases: 1, comparedCases: 0, matchedCases: 0 }],
      ['accepted_output_based', { completedAt: null }],
      ['accepted_output_based', { quotaCode: 'provider_quota' }],
      ['accepted_output_based', { failureReason: 'provider_response' }],
      ['accepted_output_based', { matchedCases: 4 }],
      ['wrong_answer_output_based', { comparedCases: 1 }],
      ['wrong_answer_output_based', { matchedCases: 5 }],
      ['inferred_runtime_error', { executedCases: 0, comparedCases: 0, matchedCases: 0 }],
      ['accepted_output_based', { operation: 'run' }],
      ['all_outputs_matched_unverified', { matchedCases: 5 }],
    ];
    await Execution.collection.insertMany(cases.map(([verdict, fields], index) => (
      attempt(`policy-${index}`, catalog.one, verdict, { actor: 'policy', ...fields })
    )));

    const [overview, activity] = await Promise.all([
      read(endpoints.overview, 'policy').expect(200), read(endpoints.activity, 'policy').expect(200),
    ]);
    expect(overview.body.data.overview).toMatchObject({
      eligibleSubmissions: 9, successfulSubmissions: 2, unsuccessfulSubmissions: 7,
      completedProblems: 1, outputBasedCompletedProblems: 1, verifiedCompletedProblems: 1,
    });
    const verdicts = activity.body.data.verdicts;
    expect(verdicts.total).toBe(9);
    expect(Object.fromEntries(verdicts.distribution.map(({ verdict, count }) => [verdict, count]))).toEqual({
      accepted: 1, accepted_output_based: 1, wrong_answer: 1, wrong_answer_output_based: 1,
      compilation_error: 1, runtime_error: 1, inferred_compilation_error: 1, inferred_runtime_error: 1,
      output_limit_exceeded: 1,
    });
  });

  it('returns bounded activity, safe verdicts, distinct first completions and no judge usage', async () => {
    const executions = await Execution.countDocuments();
    const { body } = await read(`${endpoints.activity}?period=7`).expect(200);
    const { heatmap, trends, streaks, verdicts, recentActivity } = body.data;
    expect(heatmap).toHaveLength(365);
    expect(trends).toHaveLength(7);
    expect(trends.find(({ attempts }) => attempts > 0)).toMatchObject({
      attempts: 4, successes: 2, firstTimeCompletions: 1, cumulativeCompletions: 3, accuracy: 50,
    });
    expect(heatmap.find(({ attempts }) => attempts > 0)).toMatchObject({ level: 2, completedProblems: 1 });
    expect(streaks).toMatchObject({ activeDays: 2, longestStreak: 1 });
    expect(verdicts).toMatchObject({ total: 7, excluded: { infrastructure: 3, cancelled: 1, queued: 1, running: 1, other: 4 } });
    expect(verdicts.distribution.find(({ verdict }) => verdict === 'inferred_runtime_error').count).toBe(1);
    expect(recentActivity).toHaveLength(8);
    expect(JSON.stringify(body)).not.toMatch(/PRIVATE-|sourceCode|passwordHash|failureReason|quotaCode|snapshot|publicCases/);
    expect(await JudgeUsage.countDocuments()).toBe(0);
    expect(await Execution.countDocuments()).toBe(executions);
  });

  it('limits recent results in submission order and discloses only safe fields to the owner', async () => {
    const [activity, recent, shortened, other] = await Promise.all([
      read(endpoints.activity).expect(200), read(endpoints.recent).expect(200).expect('Cache-Control', 'no-store'),
      read(`${endpoints.recent}?limit=3`).expect(200), read(`${endpoints.recent}?limit=1`, 'bob').expect(200),
    ]);
    const { recentActivity } = recent.body.data;
    expect(recentActivity).toHaveLength(8);
    expect(recentActivity).toEqual(activity.body.data.recentActivity);
    expect(shortened.body.data.recentActivity).toEqual(recentActivity.slice(0, 3));
    const [bob] = other.body.data.recentActivity;
    expect(bob).toMatchObject({
      problemTitle: catalog.three.title, difficulty: 'medium', createdAt: sampleDay.toISOString(),
      verdict: 'accepted_output_based', gradingMethod: 'output_based', practiceCompleted: true, eligibleForAnalytics: true,
      reportedMetrics: { cpuTime: null, memory: null },
    });
    expect(bob.submissionId).toMatch(/^[a-f\d]{24}$/);
    expect(recentActivity.map(({ submissionId }) => submissionId)).not.toContain(bob.submissionId);
    expect(JSON.stringify([shortened.body, recent.body, other.body])).not.toMatch(/PRIVATE-|sourceCode|snapshot|publicCases|rawResponse|quotaCode|failureReason|passwordHash|clientSecret/);
    expect(await JudgeUsage.countDocuments()).toBe(0);
  });

  it('serves honest empty states and Easy cold-start recommendations', async () => {
    const overview = (await read(endpoints.overview, 'empty').expect(200)).body.data;
    expect(overview.overview).toMatchObject({ completedProblems: 0, practiceAccuracy: null, excludedInfrastructureSubmissions: 0 });
    expect(overview.readiness.score).toBeNull();
    expect(overview.topicAssessment.strongest).toBeNull();
    expect(overview.recommendations.every(({ difficulty }) => difficulty === 'easy')).toBe(true);
    const activity = (await read(endpoints.activity, 'empty').expect(200)).body.data;
    expect(activity.recentActivity).toEqual([]);
    expect(activity.trends).toHaveLength(90);
    expect(activity.trends.every(({ attempts, accuracy }) => attempts === 0 && accuracy === null)).toBe(true);
    const { body } = await read(endpoints.recent, 'empty').expect(200);
    expect(body.data.recentActivity).toEqual([]);
  });

  it('represents an empty published catalog without discarding a student’s history', async () => {
    const published = await Problem.find({ status: 'published' }).select('_id').lean();
    const filter = { _id: { $in: published.map(({ _id }) => _id) } };
    await Problem.updateMany(filter, { $set: { status: 'draft' } });
    try {
      const [current, topics] = await Promise.all([
        read(endpoints.difficulty, 'bob').expect(200), read(endpoints.topics, 'bob').expect(200),
      ]);
      expect(current.body.data.lifetimeCompletedByDifficulty).toEqual({ easy: 0, medium: 1, hard: 0 });
      expect(current.body.data.difficulty).toHaveLength(3);
      for (const row of current.body.data.difficulty) {
        expect(row).toMatchObject({
          availableProblems: 0, attemptedProblems: 0, completedProblems: 0, remainingProblems: 0,
          completionPercentage: null, practiceAccuracy: null,
        });
      }
      expect(topics.body.data.topics.find(({ topic }) => topic === 'arrays')).toMatchObject({
        availableProblems: 0, attemptedProblems: 1, completedProblems: 1, coverage: null, accuracy: 100,
      });
    } finally {
      await Problem.updateMany(filter, { $set: { status: 'published' } });
    }
  });

  it('reflects terminal progress immediately and uses current difficulty after a catalog change', async () => {
    const terminal = { status: 'completed', verdict: 'accepted_output_based', gradingMethod: 'output_based', matchedCases: 5, completedAt: sampleDay };
    await Promise.all([
      Execution.collection.updateOne({ _id: pending._id }, { $set: terminal }),
      Problem.updateOne({ _id: catalog.three._id }, { $set: { difficulty: 'hard' } }),
    ]);
    try {
      const { body } = await read(endpoints.overview).expect(200);
      expect(body.data.overview).toMatchObject({
        completedProblems: 4, eligibleSubmissions: 8, lifetimeCompletedByDifficulty: { easy: 3, medium: 1, hard: 0 },
      });
      expect(body.data.difficulty[2]).toMatchObject({ availableProblems: 2, completedProblems: 1, completionPercentage: 50 });
      expect(body.data.recommendations.some(({ slug }) => slug === 'three')).toBe(false);
    } finally {
      await Promise.all([
        Execution.collection.replaceOne({ _id: pending._id }, pending),
        Problem.updateOne({ _id: catalog.three._id }, { $set: { difficulty: 'medium' } }),
      ]);
    }
  });

  it('retains lifetime progress after archiving and attributes old attempts to current tags', async () => {
    const { _id, topics } = catalog.one;
    await Problem.updateOne({ _id }, { $set: { status: 'archived', topics: ['strings'] } });
    try {
      const { body } = await read(endpoints.overview).expect(200);
      expect(body.data.overview.completedProblems).toBe(3);
      expect(body.data.difficulty[0]).toMatchObject({ availableProblems: 4, completedProblems: 0, completionPercentage: 0 });
      expect(body.data.topics.find(({ topic }) => topic === 'hashing')).toMatchObject({ eligibleSubmissions: 0, status: 'not-started' });
      expect(body.data.topics.find(({ topic }) => topic === 'strings')).toMatchObject({
        attemptedProblems: 1, completedProblems: 1, eligibleSubmissions: 3, publishedCompletedProblems: 0,
      });
    } finally {
      await Problem.updateOne({ _id }, { $set: { status: 'published', topics } });
    }
  });

  it('rate limits repeat reads per student', async () => {
    for (let i = 0; i < 30; i += 1) await read(`${endpoints.activity}?period=7`, 'limited').expect(200);
    await read(endpoints.overview, 'limited').expect(429);
    await read(endpoints.overview, 'empty').expect(200);
  });

  it('returns deterministic weakness scenarios without counting infrastructure or exposing private records', async () => {
    const { actors: fixtures, problems } = await createWeaknessFixtures(actors.admin.id);
    async function readAssessment(actor) {
      const { body } = await request(app).get(endpoints.topics)
        .auth(issueAccessToken(config, actor.id), { type: 'bearer' }).expect(200).expect('Cache-Control', 'no-store');
      expect(JSON.stringify(body)).not.toMatch(/WEAKNESS-PRIVATE|sourceCode|snapshot|publicCases|rawResponse|clientSecret|jwtSecret/);
      return { graph: body.data.topics.find(({ topic }) => topic === 'graph'), summary: body.data.topicAssessment };
    }

    const [fresh, sparse, weak, strong, older] = await Promise.all(
      ['fresh', 'sparse', 'weak', 'strong', 'older'].map((scenario) => readAssessment(fixtures[scenario])),
    );
    expect(fresh.graph).toMatchObject({ eligibleSubmissions: 0, score: null, status: 'not-started' });
    expect(fresh.summary).toMatchObject({ assessedCount: 0, strongest: null, lowestAssessed: null });
    expect(sparse.graph).toMatchObject({
      attemptedProblems: 1, eligibleSubmissions: 5, score: null, status: 'insufficient-data',
      evidenceRequirements: { attemptedProblems: 3, eligibleSubmissions: 5 },
    });
    expect(weak.graph).toMatchObject({
      attemptedProblems: 3, successfulSubmissions: 0, unsuccessfulSubmissions: 5, score: 0, status: 'weak',
    });
    expect(weak.summary.groups.weak).toEqual(['graph']);
    expect(strong.graph).toMatchObject({ eligibleSubmissions: 5, completedProblems: 4, score: 100, status: 'strong' });
    expect(strong.summary).toMatchObject({ strongest: 'graph', lowestAssessed: 'graph', assessedCount: 1, groups: { weak: [] } });
    expect(older.graph).toMatchObject({
      recentAttempts: 0, recentAccuracy: null, score: 100, status: 'strong', effectiveWeights: { recentAccuracy: 0 },
    });
    expect(older.graph.effectiveWeights.accuracy).toBeCloseTo(0.40 / 0.85);
    await addExcludedWeaknessFixtures(fixtures.weak, problems[0]);
    expect(await readAssessment(fixtures.weak)).toEqual(weak);
    expect(await JudgeUsage.countDocuments()).toBe(0);
  });
});
