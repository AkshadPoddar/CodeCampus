import mongoose from 'mongoose';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { Problem } from '../src/models/problem.model.js';
import { TestCase } from '../src/models/testCase.model.js';
import { publicationChecklist } from '../src/services/problem.service.js';
import { createProblemSchema, listProblemsSchema, updateProblemSchema } from '../src/validators/problem.validator.js';
import { createTestCaseSchema, updateTestCaseSchema } from '../src/validators/testCase.validator.js';
import { starterProblems } from '../scripts/data/starter-problems.js';
import { validateStarterDataset } from '../scripts/data/validate-starter.js';
import { authEnvironment } from './helpers/authConfig.js';

const id = new mongoose.Types.ObjectId();
const authConfig = () => readConfig({ ...authEnvironment, NODE_ENV: 'test', BCRYPT_SALT_ROUNDS: '10' });
const fields = { problemNumber: 1, title: 'Working title', slug: 'working-title', createdBy: id, updatedBy: id };

describe('problem models and request boundaries', () => {
  it('normalizes an immutable slug and supplies draft defaults', async () => {
    const model = new Problem({ ...fields, slug: ' Working-TITLE ' });
    await expect(model.validate()).resolves.toBeUndefined();
    expect(model).toMatchObject({ slug: 'working-title', status: 'draft', supportedLanguages: ['java'] });
  });

  it.each([
    ['difficulty', 'intermediate'], ['topics', ['dp']], ['timeLimitMs', 0], ['memoryLimitMb', 1025],
    ['problemNumber', 1.2], ['slug', 'some unsafe url'],
  ])('rejects invalid model field %s', async (key, value) => {
    await expect(new Problem({ ...fields, [key]: value }).validate()).rejects.toThrow(key);
  });

  it('permits empty streams and preserves whitespace across Zod and Mongoose', async () => {
    const testCase = createTestCaseSchema.parse({ input: '  a\r\n\nb\n  ', expectedOutput: '', visibility: 'sample', order: 1 });
    const model = new TestCase({ ...testCase, problemId: id });
    await model.validate();
    expect(model.input).toBe('  a\r\n\nb\n  ');
    expect(model.expectedOutput).toBe('');
  });

  it.each([
    { title: 'Draft', status: 'published' }, { title: 'Draft', createdBy: id }, { title: 'Draft', slug: 'override' },
    { title: 'Draft', starterCode: { java: '', python: '' } }, { title: 'Draft', topics: ['arrays', 'arrays'] },
  ])('disallows invalid draft input %j', (input) => {
    expect(createProblemSchema.safeParse(input).success).toBe(false);
  });

  it('allows an incomplete draft and rejects no-op or protected-field patches', () => {
    expect(createProblemSchema.parse({ title: ' Draft ' })).toEqual({ title: 'Draft' });
    expect(updateProblemSchema.safeParse({}).success).toBe(false);
    expect(updateProblemSchema.safeParse({ problemNumber: 7 }).success).toBe(false);
    expect(updateTestCaseSchema.safeParse({ input: 3 }).success).toBe(false);
    expect(updateTestCaseSchema.safeParse({ problemId: String(id) }).success).toBe(false);
  });

  it('requires a Java entry point outside comments in the default package', () => {
    const check = (java) => publicationChecklist(new Problem({ ...fields, starterCode: { java } }), { sample: 2, hidden: 3 })
      .checks.find(({ field }) => field === 'starterCode.java').complete;
    expect(check('/* public class Main { public static void main(String[] args) {} } */')).toBe(false);
    expect(check('package other; public class Main { public static void main(String[] args) {} }')).toBe(false);
    expect(check('public class Main { static public void main(java.lang.String... args) {} }')).toBe(true);
  });

  it.each([
    { page: '0' }, { limit: '51' }, { page: '1e2' }, { difficulty: 'expert' }, { topic: 'DP' },
    { sort: 'description' }, { search: ['abc', 'xyz'] }, { 'difficulty[$ne]': 'easy' }, { status: 'draft' },
  ])('rejects malformed query %j', (query) => {
    expect(listProblemsSchema.safeParse(query).success).toBe(false);
  });

  it('requires auth and enforces both non-admin roles before accessing storage', async () => {
    const app = createApp({ config: authConfig(), databaseReady: () => false, logger: { error: vi.fn() } });
    expect((await request(app).get('/api/v1/problems')).status).toBe(401);
    expect((await request(app).post('/api/v1/admin/problems')).status).toBe(401);
    app.locals.auth.authenticate = async (role) => ({ id: String(id), role });
    for (const role of ['student', 'coordinator']) {
      const headers = { Authorization: `Bearer ${role}` };
      expect((await request(app).get('/api/v1/admin/problems').set(headers)).status).toBe(403);
      const cases = await request(app).get(`/api/v1/admin/problems/${id}/test-cases`).set(headers);
      expect(cases.status).toBe(403);
      expect(cases.headers['cache-control']).toBe('no-store');
      const topics = await request(app).get('/api/v1/problems/topics').set(headers);
      expect(topics.status).toBe(200);
      expect(topics.body.data.topics).toHaveLength(24);
    }
  });

  it('returns a sanitized 503 with a valid token when the database is unavailable', async () => {
    const config = authConfig();
    const { issueAccessToken } = await import('../src/services/token.service.js');
    const app = createApp({ config, databaseReady: () => false, logger: { error: vi.fn() } });
    const response = await request(app).get('/api/v1/problems').auth(issueAccessToken(config, String(id)), { type: 'bearer' });
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ success: false, message: 'Database is unavailable' });
  });
});

describe('starter dataset verification', () => {
  it('checks all 30 entries, fixture constraints, expected outputs, and randomized references', async () => {
    await expect(validateStarterDataset()).resolves.toEqual({ problems: 30, samples: 60, hidden: 150, crossChecks: 1000 });
  });

  it('detects a changed expected output before seeding', async () => {
    const dataset = structuredClone(starterProblems);
    dataset[0].cases[0].expectedOutput = '13';
    await expect(validateStarterDataset(dataset)).rejects.toThrow('Expected output mismatch in case 1');
  });
});
