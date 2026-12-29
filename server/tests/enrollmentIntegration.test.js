import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { PlacementTrack } from '../src/models/placementTrack.model.js';
import { StudentTrackEnrollment } from '../src/models/studentTrackEnrollment.model.js';
import { Problem } from '../src/models/problem.model.js';
import { Execution } from '../src/models/execution.model.js';
import { User } from '../src/models/user.model.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { ensureTrackIndexes, transitionTrack } from '../src/services/tracks/admin.js';
import { ensureEnrollmentIndexes } from '../src/services/tracks/enrollments.js';
import { ensureProblemIndexes } from '../src/services/problem.service.js';
import { firstCompletionPipeline } from '../src/services/revisions/completions.js';
import { initializeJudge } from '../src/services/judge/queue.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase65_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test' });
const actors = {};
const base = '/api/v1/student/placement-tracks';
const catalogBase = '/api/v1/placement-tracks';
let app, catalog, tracks, disposable;
const call = (method, path, actor = 'alice') => {
  const req = request(app)[method](path);
  return actor ? req.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : req;
};
const enroll = (track = tracks[0], body = {}, actor) => call('post', `${base}/${track.id}/enroll`, actor).send(body);
const patch = (track, body, actor) => call('patch', `${base}/${track.id}`, actor).send(body);
const progress = (track = tracks[0], actor) => call('get', `${base}/${track.id}/progress`, actor);
const now = new Date();
const earlier = new Date(now.getTime() - 86400000);
async function solve(problem, overrides = {}) {
  await Execution.collection.insertOne({ userId: actors.alice._id, problemId: problem._id, problemSlug: problem.slug,
    difficulty: problem.difficulty, problemNumber: problem.problemNumber, problemTitle: problem.title, language: 'java', revision: 0,
    type: 'submission', operation: 'submission', provider: 'jdoodle', status: 'completed', verdict: 'accepted_output_based',
    gradingMethod: 'output_based', countsForProgress: false, totalCases: 5, executedCases: 5, comparedCases: 5, matchedCases: 5,
    verifiedCases: 0, createdAt: earlier, completedAt: earlier, idempotencyKey: String(new mongoose.Types.ObjectId()),
    sourceCode: 'PRIVATE-SOURCE', snapshot: [{ input: 'PRIVATE-CASE', expectedOutput: 'PRIVATE-ANSWER' }], ...overrides });
}

describe.skipIf(!port)('Milestone 6.5 isolated enrollment and progress', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a disposable loopback port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 4000, monitorCommands: true });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('Require disposable writable primary');
    disposable = true;
    await Promise.all([User.createIndexes(), ensureProblemIndexes(), ensureTrackIndexes(), ensureEnrollmentIndexes(), initializeJudge()]);
    for (const [name, role] of Object.entries({ alice: 'student', bob: 'student', admin: 'admin', coordinator: 'coordinator' })) actors[name] = await User.create({
      fullName: `Fixture ${name}`, email: `${name}@example.test`, passwordHash: 'fixture', role,
    });
    catalog = await Problem.insertMany(Array.from({ length: 4 }, (_, i) => ({ slug: `problem-${i}`, title: `Problem ${i}`,
      problemNumber: i + 1, status: 'published', topics: ['arrays'], createdBy: actors.admin._id, updatedBy: actors.admin._id })));
  });
  beforeEach(async () => {
    app = createApp({ config });
    await Promise.all([StudentTrackEnrollment.deleteMany({}), PlacementTrack.deleteMany({}), Execution.deleteMany({}),
      User.updateMany({}, { $unset: { primaryEnrollmentId: 1 } }), Problem.updateMany({}, { $set: { status: 'published' } })]);
    const modules = [{ title: 'Required', problems: catalog.slice(0, 3).map(({ id }) => ({ problemId: id })) },
      { title: 'Optional', problems: [{ problemId: catalog[3].id, required: false }] }];
    tracks = await PlacementTrack.insertMany(['alpha', 'beta', 'draft', 'archived'].map((slug, i) => ({ title: `Track ${slug}`, slug,
      status: i < 2 ? 'published' : slug, version: i < 2 ? 1 : 0, description: 'Practice', objectives: ['Practice'], modules,
      createdBy: actors.admin._id, updatedBy: actors.admin._id })));
  });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  it('protects discovery and enrollment by student role and scopes owned resources', async () => {
    for (const [actor, code] of [[null, 401], ['admin', 403], ['coordinator', 403]]) {
      await call('get', catalogBase, actor).expect(code);
      await enroll(tracks[0], {}, actor).expect(code);
    }
    await enroll().expect(201);
    await progress(tracks[0], 'bob').expect(404);
    await patch(tracks[0], { expectedVersion: 0, primary: true }, 'bob').expect(404);
    await call('get', `${base}/invalid/progress`).expect(400);
    await call('get', `${catalogBase}?recommendations=1`).expect(400);
    await enroll(tracks[1], { studentId: actors.bob.id }).expect(400);
    expect((await call('get', base).expect(200)).body.data.items).toHaveLength(1);
  });
  it('lists published tracks, hides drafts and archived tracks and rechecks availability', async () => {
    const result = await call('get', `${catalogBase}?recommendations=true`).expect(200);
    expect(result.body.data.items.map(({ slug }) => slug)).toEqual(['alpha', 'beta']);
    expect(result.body.data.recommended).toHaveLength(2);
    expect(result.text).not.toMatch(/assessed topics|PRIVATE|coordination/);
    for (const track of tracks.slice(2)) {
      await call('get', `${catalogBase}/${track.slug}`).expect(404);
      await enroll(track).expect(404);
    }
    await Problem.updateOne({ _id: catalog[0]._id }, { $set: { status: 'archived' } });
    const detail = await call('get', `${catalogBase}/alpha`).expect(200);
    expect(detail.body.data.modules[0].problems[0].availability).toBe('unavailable');
    expect(detail.body.data.independentPracticeNotice).toContain('Independent CodeCampus');
  });
  it('creates one enrollment under concurrency and preserves its immutable snapshot and status on repeat', async () => {
    const commands = [];
    const observer = ({ commandName }) => commands.push(commandName);
    const client = mongoose.connection.getClient();
    client.on('commandStarted', observer);
    let responses;
    try { responses = await Promise.all([enroll(), enroll()]); } finally { client.off('commandStarted', observer); }
    console.info('Enrollment race', JSON.stringify({ aborts: commands.filter((name) => name === 'abortTransaction').length, commits: commands.filter((name) => name === 'commitTransaction').length, commands: commands.length }));
    expect(responses.map(({ status }) => status).sort()).toEqual([200, 201]);
    const first = responses[0].body.data;
    expect(first).toMatchObject({ enrolledTrackVersion: 1, status: 'active', version: 0, targetCompletionDate: null });
    await patch(tracks[0], { expectedVersion: 0, status: 'paused' }).expect(200);
    await transitionTrack(tracks[0].id, 'revise', 0, actors.admin.id);
    await PlacementTrack.updateOne({ _id: tracks[0]._id }, { $set: { title: 'Edited curriculum' } });
    await transitionTrack(tracks[0].id, 'publish', 1, actors.admin.id);
    const again = (await enroll(tracks[0], { targetCompletionDate: '2099-01-01' }).expect(200)).body.data;
    expect(again).toMatchObject({ enrolledTrackVersion: 1, status: 'paused', version: 1, targetCompletionDate: null, enrolledAt: first.enrolledAt });
    expect(again.curriculum).toEqual(first.curriculum);
    await expect(StudentTrackEnrollment.updateOne({ _id: first.id }, { $set: { 'curriculum.title': 'Unauthorized replacement', enrolledTrackVersion: 99 } })).rejects.toThrow('immutable');
    const stored = await StudentTrackEnrollment.findById(first.id);
    expect(stored.curriculum.title).toBe(first.curriculum.title);
    expect(stored.enrolledTrackVersion).toBe(1);
    await patch(tracks[0], { expectedVersion: 1, status: 'active' }).expect(200);
    expect(await StudentTrackEnrollment.countDocuments()).toBe(1);
    expect(await StudentTrackEnrollment.collection.indexes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: { studentId: 1, trackId: 1 }, unique: true }),
      expect.objectContaining({ key: { studentId: 1, status: 1, enrolledAt: -1, _id: -1 } }),
      expect.objectContaining({ key: { studentId: 1, enrolledAt: -1, _id: -1 } }),
    ]));
  });
  it('rejects archive winning between track validation and enrollment lock', async () => {
    const original = PlacementTrack.updateOne.bind(PlacementTrack);
    let raced = false;
    const spy = vi.spyOn(PlacementTrack, 'updateOne').mockImplementation((...args) => {
      if (!raced && args[1].$inc?.coordination) {
        raced = true;
        return transitionTrack(tracks[0].id, 'archive', 0, actors.admin.id).then(() => original(...args));
      }
      return original(...args);
    });
    try { await enroll().expect(404); } finally { spy.mockRestore(); }
    expect(raced).toBe(true);
    expect(await StudentTrackEnrollment.countDocuments()).toBe(0);
  });
  it('validates target dates and enrollment versions', async () => {
    await enroll(tracks[0], { targetCompletionDate: '2025-02-30' }).expect(400);
    await enroll(tracks[0], { targetCompletionDate: '2000-01-01' }).expect(400);
    await enroll(tracks[0], { targetCompletionDate: '2099-01-01' }).expect(201);
    await patch(tracks[0], { expectedVersion: 0, targetCompletionDate: null }).expect(200);
    await patch(tracks[0], { expectedVersion: 0, status: 'left' }).expect(409);
  });
  it('atomically selects one primary and clears it on pause/leave', async () => {
    await enroll(tracks[0]).expect(201);
    await enroll(tracks[1]).expect(201);
    const results = await Promise.all(tracks.slice(0, 2).map((track) => patch(track, { expectedVersion: 0, primary: true })));
    expect(results.map(({ status }) => status)).toEqual([200, 200]);
    const list = (await call('get', base).expect(200)).body.data.items;
    expect(list.filter(({ isPrimary }) => isPrimary)).toHaveLength(1);
    const primary = list.find(({ isPrimary }) => isPrimary);
    const track = tracks.find(({ id }) => id === primary.trackId);
    await patch(track, { expectedVersion: 1, status: 'paused', primary: true }).expect(409);
    await patch(track, { expectedVersion: 1, status: 'paused' }).expect(200);
    await patch(track, { expectedVersion: 2, primary: true }).expect(409);
    await patch(track, { expectedVersion: 2, status: 'active', primary: true }).expect(200);
    app = createApp({ config });
    await patch(track, { expectedVersion: 3, status: 'left' }).expect(200);
    expect((await User.findById(actors.alice.id).select('+primaryEnrollmentId')).primaryEnrollmentId).toBeNull();
    await patch(track, { expectedVersion: 4, status: 'active' }).expect(200);
  });
  it('derives required and optional progress from first successes and retains archive credit', async () => {
    await solve(catalog[0]); await solve(catalog[0]);
    await solve(catalog[1], { verdict: 'accepted', countsForProgress: true, gradingMethod: 'verified', verifiedCases: 5 });
    await solve(catalog[3]);
    await solve(catalog[2], { provider: 'mock' });
    await solve(catalog[2], { userId: actors.bob._id });
    const response = await enroll().expect(201);
    expect(response.body.data.progress).toMatchObject({ requiredCompleted: 2, requiredTotal: 3, requiredPercentage: 66.7, optionalCompleted: 1, optionalTotal: 1, completedAt: null });
    expect(response.body.data.progress.modules[1].requiredPercentage).toBeNull();
    await Problem.updateOne({ _id: catalog[0]._id }, { $set: { status: 'archived' } });
    await Problem.updateOne({ _id: catalog[2]._id }, { $set: { status: 'archived' } });
    expect((await progress().expect(200)).body.data.progress.requiredPercentage).toBe(66.7);
    const completedAt = new Date();
    await solve(catalog[2], { completedAt });
    const completed = await progress().expect(200);
    expect(completed.body.data.progress).toMatchObject({ requiredCompleted: 3, requiredPercentage: 100, completedAt: completedAt.toISOString() });
    await transitionTrack(tracks[0].id, 'archive', 0, actors.admin.id);
    expect((await enroll().expect(200)).body.data.progress.requiredCompleted).toBe(3);
    expect(completed.text).not.toMatch(/PRIVATE|sourceCode|passwordHash|coordination/);
  });
  it('derives completion at enrollment for already solved required problems', async () => {
    for (const problem of catalog.slice(0, 3)) await solve(problem);
    const result = (await enroll().expect(201)).body.data;
    expect(result.progress.requirementsMetAt).toBe(earlier.toISOString());
    expect(result.progress.completedAt).toBe(result.enrolledAt);
  });
  it('retains a missing problem label and earned credit, with an unavailable unfinished denominator', async () => {
    await solve(catalog[0]);
    await enroll().expect(201);
    await Problem.collection.deleteMany({ _id: { $in: [catalog[0]._id, catalog[1]._id] } });
    try {
      const result = (await progress().expect(200)).body.data;
      expect(result.curriculum.modules[0].problems[0]).toMatchObject({ title: catalog[0].title, availability: 'unavailable' });
      expect(result.curriculum.modules[0].problems[1]).toMatchObject({ title: catalog[1].title, availability: 'unavailable' });
      expect(result.progress).toMatchObject({ requiredTotal: 3, requiredCompleted: 1, requiredPercentage: 33.3 });
    } finally { await Problem.insertMany(catalog.slice(0, 2).map((problem) => problem.toObject())); }
  });
  it('measures owner-scoped enrollment and completion queries', async () => {
    const commands = [];
    const client = mongoose.connection.getClient();
    const observe = ({ commandName }) => commands.push(commandName);
    client.on('commandStarted', observe);
    const started = performance.now();
    try { await enroll().expect(201); } finally { client.off('commandStarted', observe); }
    const enrollmentMs = performance.now() - started;
    const template = (await StudentTrackEnrollment.findOne({ studentId: actors.alice._id }).lean());
    const additionalTracks = await PlacementTrack.insertMany(Array.from({ length: 200 }, (_, i) => ({
      title: `Measured track ${i}`, slug: `measured-track-${i}`, status: 'published', version: 1,
      description: 'Practice', objectives: ['Practice'], modules: tracks[0].modules, createdBy: actors.admin._id, updatedBy: actors.admin._id,
    })));
    await StudentTrackEnrollment.insertMany(additionalTracks.flatMap((track) => ['alice', 'bob'].map((name) => ({
      studentId: actors[name]._id, trackId: track._id, enrolledTrackVersion: 1, enrolledAt: earlier,
      curriculum: { ...template.curriculum, title: track.title, slug: track.slug },
    }))));
    for (const problem of catalog) await solve(problem);
    const originals = await Execution.collection.find({ userId: actors.alice._id }).toArray();
    await Execution.collection.insertMany(Array.from({ length: 1200 }, (_, i) => ({ ...originals[i % originals.length],
      _id: new mongoose.Types.ObjectId(), idempotencyKey: String(new mongoose.Types.ObjectId()), userId: i % 2 ? actors.alice._id : actors.bob._id,
    })));
    const plan = await StudentTrackEnrollment.find({ studentId: actors.alice._id, status: 'active' })
      .sort({ enrolledAt: -1, _id: -1 }).limit(20).explain('executionStats');
    console.info('Enrollment query', JSON.stringify({ keys: plan.executionStats.totalKeysExamined, docs: plan.executionStats.totalDocsExamined,
      ms: plan.executionStats.executionTimeMillis, plan: plan.queryPlanner.winningPlan, enrollmentMs, commands }));
    expect(plan.executionStats.totalDocsExamined).toBe(20);
    const first = await Execution.collection.aggregate(firstCompletionPipeline(actors.alice._id, catalog.map(({ _id }) => _id), now)).explain('executionStats');
    const cursor = first.stages?.find((stage) => stage.$cursor)?.$cursor ?? first;
    commands.length = 0;
    const progressStart = performance.now();
    client.on('commandStarted', observe);
    try { expect((await call('get', `${base}?status=active`).expect(200)).body.data.items).toHaveLength(20); }
    finally { client.off('commandStarted', observe); }
    console.info('Batched enrollment progress', JSON.stringify({ keys: cursor.executionStats.totalKeysExamined, docs: cursor.executionStats.totalDocsExamined,
      ms: cursor.executionStats.executionTimeMillis, winningPlan: cursor.queryPlanner.winningPlan, elapsedMs: performance.now() - progressStart, commands }));
    await progress().expect(200);
  });
});
