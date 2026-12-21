import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { PlacementTrack } from '../src/models/placementTrack.model.js';
import { Problem } from '../src/models/problem.model.js';
import { User } from '../src/models/user.model.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { ensureTrackIndexes } from '../src/services/tracks/admin.js';
import { ensureProblemIndexes, transitionProblem } from '../src/services/problem.service.js';
import { seedPlacementTracks } from '../scripts/data/seed-tracks.js';
import { seedStarterProblems } from '../scripts/data/seed-starter.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase64_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test' });
const actors = {};
const base = '/api/v1/admin/placement-tracks';
let app, catalog, disposable;
const call = (method, path = '', actor = 'admin') => {
  const req = request(app)[method](base + path);
  return actor ? req.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : req;
};
const body = () => ({ title: 'DSA Practice', slug: 'dsa-practice', description: 'Independent practice',
  objectives: ['Traverse arrays'], modules: [{ title: 'Arrays', problems: catalog.map(({ id }) => ({ problemId: id })) }] });
async function create(fields = {}) { return (await call('post').send({ ...body(), ...fields }).expect(201)).body.data; }
const transition = (track, action, version = track.editVersion) => call('post', `/${track.id}/${action}`).send({ expectedVersion: version });

describe.skipIf(!port)('Milestone 6.4 isolated placement tracks', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a disposable loopback port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 4000, monitorCommands: true });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('Require disposable writable primary');
    disposable = true;
    await Promise.all([User.createIndexes(), ensureProblemIndexes(), ensureTrackIndexes()]);
    for (const role of ['admin', 'student', 'coordinator']) actors[role] = await User.create({
      fullName: `Fixture ${role}`, email: `${role}@example.test`, passwordHash: 'fixture', role,
    });
    catalog = await Problem.insertMany(['largest-array-element', 'reverse-an-array', 'check-palindrome-string'].map((slug, i) => ({
      slug, title: slug, problemNumber: i + 1, status: 'published', topics: ['arrays'], starterCode: { java: 'PRIVATE-STARTER' },
      description: 'PRIVATE-DESCRIPTION', createdBy: actors.admin._id, updatedBy: actors.admin._id,
    })));
  });
  beforeEach(async () => {
    app = createApp({ config });
    await PlacementTrack.deleteMany({});
    await Problem.updateMany({}, { $set: { status: 'published', supportedLanguages: ['java'] } });
  });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  it('enforces admin access and strict IDs, inputs and list filters', async () => {
    for (const [actor, status] of [[null, 401], ['student', 403], ['coordinator', 403]]) {
      await call('get', '', actor).expect(status);
      await call('post', '', actor).send(body()).expect(status);
    }
    await User.updateOne({ _id: actors.admin._id }, { $set: { isActive: false } });
    try { await call('get').expect(401); } finally { await User.updateOne({ _id: actors.admin._id }, { $set: { isActive: true } }); }
    await call('get', '/invalid').expect(400);
    await call('get', '?limit=26').expect(400);
    await call('get', '?page=1&page=2').expect(400);
    await call('post').send({ ...body(), version: 1 }).expect(400);
    await call('post').send({ ...body(), modules: [{ title: 'Missing', problems: [{ problemId: String(new mongoose.Types.ObjectId()) }] }] }).expect(400);
    const track = await create();
    const preview = await call('get', `/${track.id}`).expect(200);
    expect(preview.headers['cache-control']).toBe('no-store');
    expect(preview.text).not.toMatch(/PRIVATE|trackCoordination|coordination|starterCode|expectedOutput/);
  });
  it('enforces slug uniqueness and immutability and stable listing indexes', async () => {
    const track = await create();
    await call('post').send(body()).expect(409);
    await call('patch', `/${track.id}`).send({ expectedVersion: 0, slug: 'changed' }).expect(400);
    await PlacementTrack.updateOne({ _id: track.id }, { $set: { slug: 'changed' } });
    expect((await PlacementTrack.findById(track.id)).slug).toBe(track.slug);
    await create({ slug: 'second-track', title: 'AAA Foundations' });
    const list = await call('get', '?status=draft&limit=1').expect(200);
    expect(list.body.data.items[0].title).toBe('AAA Foundations');
    expect(list.body.data.pagination.totalItems).toBe(2);
    expect(await PlacementTrack.collection.indexes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: { slug: 1 }, unique: true }), expect.objectContaining({ key: { status: 1, title: 1, _id: 1 } }),
    ]));
  });
  it('edits drafts, publishes, revises, republishes and archives with version checks', async () => {
    let track = await create();
    expect(track).toMatchObject({ status: 'draft', version: 0, editVersion: 0, publicationIssues: [] });
    track = (await call('patch', `/${track.id}`).send({ expectedVersion: 0, title: 'Updated practice' }).expect(200)).body.data;
    expect(track.modules).toHaveLength(1);
    await call('patch', `/${track.id}`).send({ expectedVersion: 0, title: 'Stale title' }).expect(409);
    track = (await transition(track, 'publish').expect(200)).body.data;
    expect(track).toMatchObject({ status: 'published', version: 1, editVersion: 2 });
    await call('patch', `/${track.id}`).send({ expectedVersion: 2, title: 'Blocked edit' }).expect(409);
    track = (await transition(track, 'revise').expect(200)).body.data;
    expect(track).toMatchObject({ status: 'draft', version: 1, editVersion: 3 });
    track = (await transition(track, 'publish').expect(200)).body.data;
    track = (await transition(track, 'archive').expect(200)).body.data;
    expect(track).toMatchObject({ status: 'archived', version: 2, editVersion: 5 });
    await transition(track, 'publish').expect(409);
    await transition(track, 'revise').expect(409);
    await transition(track, 'archive').expect(429);
    app = createApp({ config });
    await transition(track, 'archive').expect(409);
  });
  it('rejects incomplete and unavailable publication and permits terminal draft archive', async () => {
    const draft = await create({ description: '', objectives: [], modules: [] });
    const fail = await transition(draft, 'publish').expect(400);
    expect(fail.body.errors.map(({ field }) => field)).toEqual(expect.arrayContaining(['description', 'objectives', 'modules']));
    await transition(draft, 'archive').expect(200);
    const track = await create({ slug: 'other-track' });
    await transitionProblem(catalog[0]._id, 'archive', actors.admin._id);
    await transition(track, 'publish').expect(400);
    expect(await PlacementTrack.findById(track.id)).toMatchObject({ status: 'draft', editVersion: 0, version: 0 });
  });
  it('serializes parallel publication and problem archival', async () => {
    const track = await create();
    const results = await Promise.all([transition(track, 'publish'), transition(track, 'publish')]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    const other = await create({ slug: 'race-track' });
    const original = Problem.bulkWrite.bind(Problem);
    let raced = false;
    const commands = [];
    const observer = ({ commandName }) => commands.push(commandName);
    const client = mongoose.connection.getClient();
    client.on('commandStarted', observer);
    const spy = vi.spyOn(Problem, 'bulkWrite').mockImplementation((...args) => {
      if (!raced && args[0][0].updateOne.update.$inc?.trackCoordination) {
        raced = true;
        return transitionProblem(args[0][0].updateOne.filter._id, 'archive', actors.admin._id).then(() => original(...args));
      }
      return original(...args);
    });
    try { await transition(other, 'publish').expect(400); }
    finally { spy.mockRestore(); client.off('commandStarted', observer); }
    console.info('Publication race', JSON.stringify({ aborts: commands.filter((name) => name === 'abortTransaction').length, commands }));
    expect(raced).toBe(true);
    expect(await PlacementTrack.findById(other.id)).toMatchObject({ status: 'draft', version: 0 });
  });
  it('seeds only valid starter slugs, makes dry-run read-only, and preserves edits', async () => {
    const before = await Problem.collection.find({}).toArray();
    expect(await seedPlacementTracks(null, { dryRun: true })).toMatchObject({ eligible: 1, inserted: 0 });
    expect(await PlacementTrack.countDocuments()).toBe(0);
    expect(await Problem.collection.find({}).toArray()).toEqual(before);
    await Problem.updateOne({ _id: catalog[0]._id }, { $set: { status: 'archived' } });
    expect(await seedPlacementTracks(null, { dryRun: true })).toMatchObject({ eligible: 0, invalidReferences: [catalog[0].slug] });
    await Problem.collection.updateOne({ _id: catalog[0]._id }, { $set: { status: 'published', slug: 'missing-starter' } });
    expect(await seedPlacementTracks(null, { dryRun: true })).toMatchObject({ missingSlugs: [catalog[0].slug] });
    await Problem.collection.updateOne({ _id: catalog[0]._id }, { $set: { slug: catalog[0].slug } });
    expect(await seedPlacementTracks(actors.admin._id)).toMatchObject({ inserted: 1 });
    await PlacementTrack.updateOne({ slug: 'dsa-foundations' }, { $set: { title: 'Admin changed practice' } });
    expect(await seedPlacementTracks(actors.admin._id)).toMatchObject({ existingSkipped: 1, inserted: 0 });
    expect((await PlacementTrack.findOne({ slug: 'dsa-foundations' })).title).toBe('Admin changed practice');
  });
  it('measures the indexed status/title scan with a representative local catalog', async () => {
    await PlacementTrack.insertMany(Array.from({ length: 300 }, (_, i) => ({ ...body(), title: `Practice ${i}`, slug: `track-${i}`,
      status: i % 2 ? 'published' : 'draft', createdBy: actors.admin._id, updatedBy: actors.admin._id })));
    const plan = await PlacementTrack.find({ status: 'published' }).sort({ title: 1, _id: 1 }).limit(20).explain('executionStats');
    const adminPlan = await PlacementTrack.find().sort({ title: 1, _id: 1 }).limit(20).explain('executionStats');
    console.info('Track list queries', JSON.stringify({ published: { keys: plan.executionStats.totalKeysExamined,
      docs: plan.executionStats.totalDocsExamined, ms: plan.executionStats.executionTimeMillis, plan: plan.queryPlanner.winningPlan },
    admin: { keys: adminPlan.executionStats.totalKeysExamined, docs: adminPlan.executionStats.totalDocsExamined,
      ms: adminPlan.executionStats.executionTimeMillis, plan: adminPlan.queryPlanner.winningPlan } }));
    expect(plan.executionStats.totalDocsExamined).toBeLessThanOrEqual(25);
    const extra = await Problem.insertMany(Array.from({ length: 80 }, (_, i) => ({ slug: `measure-problem-${i}`, title: `Measured Problem ${i}`,
      problemNumber: i + 100, topics: ['arrays'], status: 'published', createdBy: actors.admin._id, updatedBy: actors.admin._id })));
    const track = await create({ slug: 'full-curriculum', modules: Array.from({ length: 4 }, (_, i) => ({ title: `Module ${i}`, problems: extra.slice(i * 20, (i + 1) * 20).map(({ id }) => ({ problemId: id })) })) });
    const query = await Problem.find({ _id: { $in: extra.map(({ _id }) => _id) } }).select('title slug difficulty topics status supportedLanguages').explain('executionStats');
    const commands = [];
    const observer = ({ commandName }) => commands.push(commandName);
    const client = mongoose.connection.getClient();
    client.on('commandStarted', observer);
    const start = performance.now();
    try { await transition(track, 'publish').expect(200); } finally { client.off('commandStarted', observer); }
    console.info('Publication measurement', JSON.stringify({ keys: query.executionStats.totalKeysExamined, docs: query.executionStats.totalDocsExamined,
      ms: query.executionStats.executionTimeMillis, elapsedMs: performance.now() - start, commands }));
  });
  it('seeds the foundation track using the actual isolated starter problem dataset', async () => {
    await Problem.deleteMany({});
    const seeded = await seedStarterProblems(actors.admin._id);
    expect(seeded).toMatchObject({ inserted: 30, failed: 0, conflicting: 0 });
    const result = await seedPlacementTracks(actors.admin._id);
    expect(result).toMatchObject({ inserted: 1, eligible: 1 });
    const track = await PlacementTrack.findOne({ slug: 'dsa-foundations' }).lean();
    expect(track.status).toBe('published');
    const ids = track.modules.flatMap(({ problems }) => problems.map(({ problemId }) => problemId));
    expect(await Problem.countDocuments({ _id: { $in: ids }, status: 'published', supportedLanguages: 'java' })).toBe(3);
  });
});
