import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { Problem } from '../src/models/problem.model.js';
import { TestCase } from '../src/models/testCase.model.js';
import { createUser } from '../src/services/auth.service.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { seedStarterProblems } from '../scripts/data/seed-starter.js';
import { authEnvironment } from './helpers/authConfig.js';

const testPort = process.env.CODECAMPUS_TEST_MONGO_PORT;
const adminPath = '/api/v1/admin/problems';
const libraryPath = '/api/v1/problems';
const databaseName = `codecampus_phase3_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', BCRYPT_SALT_ROUNDS: '10' });
const actors = {};
let app;

function call(method, path, role = 'admin', body) {
  const operation = request(app)[method](path);
  if (role) operation.auth(issueAccessToken(config, actors[role].id), { type: 'bearer' });
  return body === undefined ? operation : operation.send(body);
}

const draftContent = {
  description: 'Return the value entered at the desk.',
  difficulty: 'medium',
  topics: ['arrays', 'strings'],
  constraints: ['0 ≤ n ≤ 100.'],
  inputFormat: 'Read one integer.',
  outputFormat: 'Print the same integer.',
  starterCode: { java: 'public class Main { public static void main(String[] args) {} }' },
};

async function createDraft(title, content = draftContent) {
  return (await call('post', adminPath, 'admin', { ...content, title }).expect(201)).body.data;
}

async function addCase(problem, order, visibility, overrides = {}) {
  const path = `${adminPath}/${problem.id}/test-cases`;
  return (await call('post', path, 'admin', {
    input: `${order}\n`, expectedOutput: `${order}\n`, visibility, order, ...overrides,
  }).expect(201)).body.data;
}

async function readyDraft(title) {
  const problem = await createDraft(title);
  for (const order of [32, 10]) await addCase(problem, order, 'sample');
  for (const order of [40, 50, 60]) await addCase(problem, order, 'hidden', {
    input: 'PRIVATE_INPUT', expectedOutput: 'PRIVATE_OUTPUT', explanation: 'PRIVATE_EXPLANATION',
  });
  return problem;
}

function transition(problem, action) {
  return call('post', `${adminPath}/${problem.id}/${action}`);
}

describe.skipIf(!testPort)('Phase 3 with an isolated MongoDB replica set', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(testPort) || Number(testPort) > 65535) throw new Error('Select a loopback replica set port');
    await mongoose.connect(`mongodb://127.0.0.1:${testPort}/?directConnection=true`, { dbName: databaseName, serverSelectionTimeoutMS: 4000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('Run the integration suite against a loopback replica set primary');
    app = createApp({ config, logger: { error: vi.fn() } });
    for (const role of ['admin', 'student', 'coordinator']) {
      actors[role] = await createUser({
        fullName: `Synthetic ${role}`, email: `${role}@example.test`, password: 'synthetic integration password',
      }, role, config.bcryptSaltRounds);
    }
  }, 10000);

  afterAll(async () => {
    if (mongoose.connection.name === databaseName && mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  });

  it('allocates distinct numbers concurrently and creates the required MongoDB indexes', async () => {
    const problems = await Promise.all(Array.from({ length: 12 }, (_, index) => createDraft(`Concurrent entry ${index}`, {})));
    expect(new Set(problems.map(({ problemNumber }) => problemNumber)).size).toBe(12);
    expect(problems.every(({ status }) => status === 'draft')).toBe(true);
    expect(await Problem.collection.indexes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: { problemNumber: 1 }, unique: true }),
      expect.objectContaining({ key: { slug: 1 }, unique: true }),
      expect.objectContaining({ key: { seedKey: 1 }, unique: true, sparse: true }),
      expect.objectContaining({ key: { status: 1, topics: 1, problemNumber: 1 } }),
    ]));
    expect(await TestCase.collection.indexes()).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: { problemId: 1, order: 1 }, unique: true }),
      expect.objectContaining({ key: { problemId: 1, visibility: 1, order: 1 } }),
    ]));
    const shared = {
      title: 'Duplicate direct insert', createdBy: actors.admin.id, updatedBy: actors.admin.id,
    };
    await expect(Problem.create({ ...shared, problemNumber: problems[0].problemNumber, slug: 'unused-direct' }))
      .rejects.toMatchObject({ code: 11000, keyPattern: { problemNumber: 1 } });
    await expect(Problem.create({ ...shared, problemNumber: 100000, slug: problems[0].slug }))
      .rejects.toMatchObject({ code: 11000, keyPattern: { slug: 1 } });
  });

  it('creates and edits a draft while keeping its public identity stable', async () => {
    const draft = await createDraft('  First Draft!  ', {});
    expect(draft).toMatchObject({ title: 'First Draft!', slug: 'first-draft', status: 'draft', createdBy: actors.admin.id });
    expect(draft.publication.ready).toBe(false);
    await call('post', adminPath, 'admin', { title: 'First draft' }).expect(409);
    await call('patch', `${adminPath}/${draft.id}`, 'admin', { status: 'published' }).expect(400);
    const updated = await call('patch', `${adminPath}/${draft.id}`, 'admin', { ...draftContent, title: 'Final title' }).expect(200);
    expect(updated.body.data).toMatchObject({ title: 'Final title', slug: draft.slug, problemNumber: draft.problemNumber });
    await call('get', `${adminPath}/bad-id`).expect(400);
    await call('get', `${adminPath}/${new mongoose.Types.ObjectId()}`).expect(404);
    await call('get', `${libraryPath}/${draft.slug}`, 'student').expect(404);
    await expect(createDraft('Topics', {})).resolves.toMatchObject({ slug: expect.stringMatching(/^topics-\d+$/) });
  });

  it.each(['student', 'coordinator', null])('blocks writes and administrator reads for %s', async (role) => {
    const draft = await createDraft(`Role boundary ${role}`);
    const status = role ? 403 : 401;
    await call('post', adminPath, role, { title: 'Forbidden draft' }).expect(status);
    await call('patch', `${adminPath}/${draft.id}`, role, { title: 'Forbidden update' }).expect(status);
    await call('post', `${adminPath}/${draft.id}/archive`, role).expect(status);
    await call('get', `${adminPath}/${draft.id}/preview`, role).expect(status);
    await call('get', `${adminPath}/${draft.id}/test-cases`, role).expect(status);
  });

  it('reports specific unmet publication checks and rolls back failed transitions', async () => {
    const empty = await createDraft('Incomplete admin draft', {});
    const missing = await transition(empty, 'publish').expect(400);
    expect(missing.body.errors.map(({ field }) => field)).toEqual(expect.arrayContaining([
      'description', 'topics', 'inputFormat', 'outputFormat', 'constraints', 'starterCode.java', 'sampleTestCases', 'hiddenTestCases',
    ]));
    const sampleOnly = await createDraft('Sample only draft');
    await addCase(sampleOnly, 1, 'sample');
    await addCase(sampleOnly, 2, 'sample');
    const missingHidden = await transition(sampleOnly, 'publish').expect(400);
    expect(missingHidden.body.errors.map(({ field }) => field)).toEqual(['hiddenTestCases']);
    const hiddenOnly = await createDraft('Hidden only draft');
    for (const order of [1, 2, 3]) await addCase(hiddenOnly, order, 'hidden');
    const missingSamples = await transition(hiddenOnly, 'publish').expect(400);
    expect(missingSamples.body.errors.map(({ field }) => field)).toEqual(['sampleTestCases']);
    const saved = await call('get', `${adminPath}/${empty.id}`).expect(200);
    expect(saved.body.data).toMatchObject({ status: 'draft', publishedAt: null });
  });

  it('runs each valid transition and blocks mismatched transitions and published edits', async () => {
    const draft = await readyDraft('Lifecycle practice');
    await transition(draft, 'restore').expect(409);
    const published = await transition(draft, 'publish').expect(200);
    expect(published.body.data).toMatchObject({ status: 'published', publication: { ready: true } });
    expect(published.body.data.publishedAt).toBeTruthy();
    await transition(draft, 'publish').expect(409);
    await call('patch', `${adminPath}/${draft.id}`, 'admin', { description: 'Restricted' }).expect(409);
    const collection = `${adminPath}/${draft.id}/test-cases`;
    const { items } = (await call('get', collection).expect(200)).body.data;
    await call('post', collection, 'admin', { input: '', expectedOutput: '', order: 80, visibility: 'sample' }).expect(409);
    await call('patch', `${collection}/${items[0].id}`, 'admin', { input: 'Restricted' }).expect(409);
    await call('delete', `${collection}/${items[0].id}`).expect(409);
    await transition(draft, 'unpublish').expect(200);
    await call('get', `${libraryPath}/${draft.slug}`, 'student').expect(404);
    await transition(draft, 'publish').expect(200);
    await transition(draft, 'archive').expect(200);
    await call('get', `${libraryPath}/${draft.slug}`, 'student').expect(404);
    await transition(draft, 'archive').expect(409);
    const restored = await transition(draft, 'restore').expect(200);
    expect(restored.body.data).toMatchObject({ slug: draft.slug, problemNumber: draft.problemNumber, status: 'draft' });
  });

  it('creates, reorders, edits and deletes draft cases while preserving exact streams', async () => {
    const problem = await createDraft('Case API practice');
    const second = await createDraft('Cross problem control');
    const collection = `${adminPath}/${problem.id}/test-cases`;
    const sample = await addCase(problem, 10, 'sample', { input: '  a\r\n\nb  ', expectedOutput: '' });
    expect(sample).toMatchObject({ input: '  a\r\n\nb  ', expectedOutput: '' });
    const hidden = await addCase(problem, 30, 'hidden', { input: '', expectedOutput: '  r\n\n ' });
    await call('post', collection, 'admin', { input: '', expectedOutput: '', order: 10, visibility: 'hidden' }).expect(409);
    await call('post', collection, 'admin', { input: '', expectedOutput: '', order: 11, visibility: 'private' }).expect(400);
    await call('post', `${adminPath}/${new mongoose.Types.ObjectId()}/test-cases`, 'admin',
      { input: '', expectedOutput: '', order: 1, visibility: 'sample' }).expect(404);
    await call('patch', `${adminPath}/${second.id}/test-cases/${sample.id}`, 'admin', { input: 'wrong problem' }).expect(404);
    await call('delete', `${adminPath}/${second.id}/test-cases/${sample.id}`).expect(404);
    await call('patch', `${collection}/${hidden.id}`, 'admin', { order: 5, expectedOutput: ' v\n ' }).expect(200);
    const cases = (await call('get', collection).expect(200)).body.data.items;
    expect(cases.map(({ order }) => order)).toEqual([5, 10]);
    expect(cases[0].expectedOutput).toBe(' v\n ');
    await call('delete', `${collection}/${hidden.id}`).expect(200);
    await call('delete', `${collection}/${hidden.id}`).expect(404);
  });

  it('returns only public fields and sample cases for both reader roles and admin preview', async () => {
    const draft = await readyDraft('Sample boundary practice');
    const preview = await call('get', `${adminPath}/${draft.id}/preview`).expect(200);
    expect(preview.body.data.sampleTestCases.map(({ order }) => order)).toEqual([10, 32]);
    expect(preview.text).not.toContain('PRIVATE_');
    await transition(draft, 'publish').expect(200);
    await Problem.collection.updateOne({ _id: new mongoose.Types.ObjectId(draft.id) }, {
      $set: { referenceSolution: 'PRIVATE_SOLUTION', privateNotes: 'PRIVATE_NOTES', 'starterCode.adminNote': 'PRIVATE_NOTE' },
    });
    for (const role of ['student', 'coordinator']) {
      const response = await call('get', `${libraryPath}/${draft.slug}`, role).expect(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.text).not.toContain('PRIVATE_');
      expect(Object.keys(response.body.data).sort()).toEqual([
        'problemNumber', 'title', 'slug', 'difficulty', 'topics', 'description', 'constraints', 'inputFormat',
        'outputFormat', 'hints', 'supportedLanguages', 'starterCode', 'timeLimitMs', 'memoryLimitMb', 'judgeMode', 'sampleTestCases',
        ...(role === 'student' ? ['id', 'revision'] : []),
      ].sort());
      expect(Object.keys(response.body.data.starterCode)).toEqual(['java']);
      expect(response.body.data.sampleTestCases).toHaveLength(2);
      if (role === 'student') {
        expect(response.body.data.id).toBe(draft.id);
        expect(response.body.data.revision).toBeGreaterThan(0);
        expect(response.body.data.sampleTestCases.every(({ id }) => /^[a-f\d]{24}$/.test(id))).toBe(true);
      } else {
        expect(response.body.data.sampleTestCases.every(({ id }) => id === undefined)).toBe(true);
      }
    }
    await call('get', `${libraryPath}/missing-slug`, 'student').expect(404);
    await call('get', `${libraryPath}/${draft.slug}`, null).expect(401);
  });

  it('combines literal, case-insensitive title search with topic and difficulty and paginates tied results', async () => {
    const titles = ['Filters xy [first]', 'Filters XY [second]', 'Filters xy [third]'];
    const [first, second, third] = await Promise.all(titles.map(readyDraft));
    for (const draft of [first, second, third]) await transition(draft, 'publish').expect(200);
    await transition(third, 'archive').expect(200);
    await createDraft('Filters xy [private]');
    const query = '?search=XY%20%5B&topic=arrays&difficulty=medium&limit=1&sort=difficulty';
    const a = await call('get', `${libraryPath}${query}`, 'student').expect(200);
    const b = await call('get', `${libraryPath}${query}&page=2`, 'coordinator').expect(200);
    expect(a.body.data.pagination).toEqual({
      page: 1, limit: 1, totalItems: 2, totalPages: 2, hasNextPage: true, hasPreviousPage: false,
    });
    expect(b.body.data.pagination).toMatchObject({ page: 2, hasPreviousPage: true, hasNextPage: false });
    expect([a.body.data.items[0].problemNumber, b.body.data.items[0].problemNumber]).toEqual(
      [first.problemNumber, second.problemNumber].sort((x, y) => x - y),
    );
    expect(Object.keys(a.body.data.items[0]).sort()).toEqual(['difficulty', 'problemNumber', 'progress', 'slug', 'title', 'topics']);
    expect(a.body.data.items[0].progress).toBe('not_attempted');
    expect(b.body.data.items[0]).not.toHaveProperty('progress');
    expect(b.body.data.items[0]).toMatchObject({ id: [first, second].find((row) => row.problemNumber === b.body.data.items[0].problemNumber).id });
    expect(Object.keys(b.body.data.items[0]).sort()).toEqual(['difficulty', 'id', 'problemNumber', 'slug', 'title', 'topics']);
    const admin = await call('get', `${adminPath}?status=archived&search=Filters%20xy`).expect(200);
    expect(admin.body.data.items).toEqual([expect.objectContaining({ title: third.title, status: 'archived' })]);
    await call('get', `${libraryPath}?topic=arrays&difficulty%5B%24ne%5D=hard`, 'student').expect(400);
    await call('get', `${libraryPath}?limit=51`, 'student').expect(400);
  });

  it('cannot commit a publication and a conflicting hidden-case deletion together', async () => {
    for (let index = 0; index < 5; index += 1) {
      const draft = await readyDraft(`Race boundary ${index}`);
      const collection = `${adminPath}/${draft.id}/test-cases`;
      const cases = (await call('get', collection)).body.data.items;
      const hidden = cases.find(({ visibility }) => visibility === 'hidden');
      const [publication, deletion] = await Promise.all([
        transition(draft, 'publish'), call('delete', `${collection}/${hidden.id}`),
      ]);
      const saved = (await call('get', `${adminPath}/${draft.id}`)).body.data;
      if (publication.status === 200) {
        expect(deletion.status).toBe(409);
        expect(saved).toMatchObject({ status: 'published', publication: { counts: { hidden: 3 } } });
      } else {
        expect(publication.status).toBe(400);
        expect(deletion.status).toBe(200);
        expect(saved).toMatchObject({ status: 'draft', publication: { counts: { hidden: 2 } } });
      }
    }
  });

  it('rolls back a seed transaction when case insertion fails after a partial write', async () => {
    const seedKey = 'starter-sum-of-two-integers';
    const countBefore = await TestCase.countDocuments();
    const insert = TestCase.insertMany.bind(TestCase);
    const attempt = vi.spyOn(TestCase, 'insertMany').mockImplementationOnce(async (documents, options) => {
      await insert(documents.slice(0, 1), options);
      throw new Error('Synthetic case write failure');
    });
    try {
      await expect(seedStarterProblems(actors.admin.id, { onResult: (key, outcome) => {
        expect(key).toBe(seedKey);
        expect(outcome).toBe('failed');
        throw new Error('Stop after the simulated failure');
      } })).rejects.toThrow('Stop after the simulated failure');
      expect(await Problem.exists({ seedKey })).toBeNull();
      expect(await TestCase.countDocuments()).toBe(countBefore);
    } finally {
      attempt.mockRestore();
    }
  });

  it('skips edited seeds, reports a slug conflict, and resumes after an interrupted run', async () => {
    const collision = await createDraft('Sum of Two Integers');
    let processed = 0;
    await expect(seedStarterProblems(actors.admin.id, { onResult: () => {
      if (++processed === 4) throw new Error('Synthetic interruption');
    } })).rejects.toThrow('Synthetic interruption');
    expect(await Problem.countDocuments({ seedKey: { $exists: true } })).toBe(3);
    const seeded = await Problem.findOne({ seedKey: 'starter-largest-array-element' });
    const existing = { id: String(seeded._id) };
    await transition(existing, 'unpublish').expect(200);
    await call('patch', `${adminPath}/${existing.id}`, 'admin', { title: 'Administrator maintained title' }).expect(200);
    expect(await seedStarterProblems(actors.admin.id)).toEqual({ inserted: 26, skipped: 3, conflicting: 1, failed: 0 });
    expect(await seedStarterProblems(actors.admin.id)).toEqual({ inserted: 0, skipped: 29, conflicting: 1, failed: 0 });
    expect(await Problem.findById(existing.id).lean()).toMatchObject({ title: 'Administrator maintained title', status: 'draft' });
    expect(await Problem.findById(collision.id).lean()).toMatchObject({ title: 'Sum of Two Integers', status: 'draft' });
    const realSeeds = await Problem.find({ seedKey: { $exists: true } }).select('_id');
    expect(await TestCase.countDocuments({ problemId: { $in: realSeeds.map(({ _id }) => _id) } })).toBe(203);
  }, 30000);

});
