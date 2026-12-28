import { createHash, randomUUID } from 'node:crypto';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { authorizeRoles } from '../src/middleware/authorizeRoles.js';
import { RefreshSession } from '../src/models/refreshSession.model.js';
import { User } from '../src/models/user.model.js';
import { issueAccessToken, issueRefreshToken } from '../src/services/token.service.js';
import { authEnvironment } from './helpers/authConfig.js';

const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', BCRYPT_SALT_ROUNDS: '10' });
const password = 'a test-only passphrase';
const email = 'student@example.test';
const registration = { fullName: 'Test Student', email, password };
const subject = new Types.ObjectId().toString();
let passwordHash;
let app;
let users;
let sessions;

beforeAll(async () => { passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds); });

function findUser(filter) {
  return [...users.values()].find((user) => Object.entries(filter).every(([key, value]) => user[key] === value));
}

beforeEach(() => {
  users = new Map();
  sessions = new Map();
  vi.spyOn(User, 'createIndexes').mockResolvedValue();
  vi.spyOn(User, 'exists').mockImplementation(async (filter) => findUser(filter));
  vi.spyOn(User, 'create').mockImplementation(async (fields) => {
    const user = { _id: new Types.ObjectId().toString(), isActive: true, ...fields };
    users.set(user._id, user);
    return user;
  });
  vi.spyOn(User, 'findOne').mockImplementation((filter) => {
    const result = Promise.resolve(findUser(filter));
    result.select = () => result;
    return result;
  });
  vi.spyOn(User, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
    const user = findUser(filter);
    return user && Object.assign(user, update.$set);
  });
  vi.spyOn(RefreshSession, 'createIndexes').mockResolvedValue();
  vi.spyOn(RefreshSession, 'create').mockImplementation(async (fields) => {
    sessions.set(fields._id, { revokedAt: null, ...fields });
  });
  vi.spyOn(RefreshSession, 'updateOne').mockImplementation(async (filter, update) => {
    const row = sessions.get(filter._id);
    const matched = row && Object.entries(filter).every(([key, value]) => {
      if (value?.$gt) return row[key] > value.$gt;
      if (value?.$ne) return row[key] !== value.$ne;
      return row[key] === value;
    });
    if (matched) Object.assign(row, update.$set);
    return { matchedCount: matched ? 1 : 0 };
  });
  app = createApp({ config, databaseReady: () => true, logger: { error: vi.fn() } });
});

afterEach(() => vi.restoreAllMocks());

function seedUser(fields = {}) {
  const user = { _id: subject, fullName: 'Test User', email, role: 'student', passwordHash, isActive: true, ...fields };
  users.set(user._id, user);
  return user;
}

function post(path, body, cookie) {
  const call = request(app).post(`/api/v1/auth/${path}`).set('Origin', config.corsOrigin);
  if (cookie) call.set('Cookie', cookie);
  return body ? call.send(body) : call;
}

function access(path, token) {
  const call = request(app).get(`/api/v1/${path}`);
  return token ? call.set('Authorization', `Bearer ${token}`) : call;
}

const cookieFrom = (response) => response.headers['set-cookie'][0].split(';')[0];
const sessionCookie = (token) => `codecampus_refresh=${token}`;

describe('registration', () => {
  it('normalizes email, hashes the password, and only returns allowlisted fields', async () => {
    const res = await post('register', { ...registration, email: ' STUDENT@Example.TEST ', college: 'Test College', graduationYear: 2028 });
    expect(res.status).toBe(201);
    const stored = [...users.values()][0];
    expect(res.body).toEqual({ success: true, message: 'Student account created', data: {
      user: { id: stored._id, fullName: registration.fullName, email, role: 'student', college: 'Test College', graduationYear: 2028 },
    } });
    expect(stored.passwordHash).not.toBe(password);
    expect(await bcrypt.compare(password, stored.passwordHash)).toBe(true);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it.each([
    { email: 'broken' }, { password: 'short' }, { password: 'é'.repeat(37) }, { password: undefined },
    { fullName: undefined }, { graduationYear: '2028' }, { department: ' ' }, { email: { $ne: null } },
    { role: 'admin' }, { role: 'coordinator' }, { role: 'student' }, { passwordHash: 'injected' }, { isActive: false },
  ])('rejects invalid input or mass assignment %#', async (fields) => {
    const response = await post('register', { ...registration, ...fields });
    expect(response.status).toBe(400);
    expect(response.body.message).toBe('Validation failed');
    expect(User.create).not.toHaveBeenCalled();
  });

  it('returns 409 for existing normalized emails', async () => {
    seedUser();
    expect((await post('register', { ...registration, email: 'STUDENT@example.test' })).status).toBe(409);
  });

  it('handles a duplicate inserted between the email check and write', async () => {
    User.create.mockRejectedValueOnce(Object.assign(new Error('private database data'), { code: 11000, keyPattern: { email: 1 } }));
    const response = await post('register', registration);
    expect(response.status).toBe(409);
    expect(response.body.message).toBe('An account with this email already exists');
  });
});

describe('login and request boundaries', () => {
  it('issues a valid access token and stores only the hash of the refresh cookie', async () => {
    const user = seedUser();
    const res = await post('login', { email, password });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['access-control-allow-origin']).toBe(config.corsOrigin);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['set-cookie'][0]).toMatch(/Path=\/api\/v1\/auth; Expires=.*; HttpOnly; SameSite=Lax/);
    expect(res.headers['set-cookie'][0]).not.toContain('; Secure');
    const raw = cookieFrom(res).slice('codecampus_refresh='.length);
    expect(res.body.data).toEqual({ accessToken: expect.any(String), user: { id: subject, fullName: user.fullName, email, role: 'student' } });
    expect(user.lastLoginAt).toBeInstanceOf(Date);
    const session = [...sessions.values()][0];
    expect(session.tokenHash).toBe(createHash('sha256').update(raw).digest('hex'));
    expect(JSON.stringify(session)).not.toContain(raw);
    expect((await access('auth/me', res.body.data.accessToken)).body.data.user).toEqual(res.body.data.user);
  });

  it.each(['wrong password', 'unknown account', 'inactive account'])('responds generically for %s', async (scenario) => {
    if (scenario !== 'unknown account') seedUser({ isActive: scenario !== 'inactive account' });
    const res = await post('login', { email, password: scenario === 'wrong password' ? 'incorrect password' : password });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ success: false, message: 'Invalid email or password' });
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('rejects missing credentials', async () => {
    expect((await post('login', { email })).status).toBe(400);
  });

  it('rate-limits repeated login attempts', async () => {
    for (let attempt = 0; attempt < 10; attempt += 1) expect((await post('login', {})).status).toBe(400);
    const response = await post('login', {});
    expect(response.status).toBe(429);
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });

  it.each(['login', 'refresh', 'logout'])('requires the trusted Origin for %s', async (endpoint) => {
    const path = `/api/v1/auth/${endpoint}`;
    expect((await request(app).post(path)).status).toBe(403);
    const untrusted = await request(app).post(path).set('Origin', 'https://untrusted.example');
    expect(untrusted.status).toBe(403);
    expect(untrusted.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('sets Secure on both the production refresh and clearing cookies', async () => {
    const origin = 'https://app.example.test';
    app = createApp({ config: { ...config, nodeEnv: 'production', corsOrigin: origin,
      trustedProxyIps: ['127.0.0.1'] }, databaseReady: () => true });
    seedUser();
    const loginResponse = await request(app).post('/api/v1/auth/login').set('Origin', origin)
      .set('X-Forwarded-Proto', 'https').send({ email, password });
    expect(loginResponse.status).toBe(200);
    expect(loginResponse.headers['set-cookie'][0]).toContain('; Secure');
    expect(loginResponse.headers['set-cookie'][0]).toContain('HttpOnly');
    expect(loginResponse.headers['set-cookie'][0]).toContain('SameSite=Lax');
    const refreshResponse = await request(app).post('/api/v1/auth/refresh').set('Origin', origin)
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookieFrom(loginResponse));
    expect(refreshResponse.status).toBe(200);
    expect(refreshResponse.headers['set-cookie'][0]).toContain('; Secure');
    const logoutResponse = await request(app).post('/api/v1/auth/logout').set('Origin', origin)
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookieFrom(refreshResponse));
    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.headers['set-cookie'][0]).toContain('; Secure');
  });

  it('returns a safe 503 when persistence is required and unavailable', async () => {
    app = createApp({ config, databaseReady: () => false, logger: { error: vi.fn() } });
    const response = await post('register', registration);
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ success: false, message: 'Database is unavailable' });
    expect((await access('auth/me', issueAccessToken(config, subject))).status).toBe(503);
    expect((await access('auth/me')).status).toBe(401);
  });
});

describe('token validation and role enforcement', () => {
  function signedAccess({ expiresIn = 900, ...options } = {}, claims = { tokenType: 'access' }) {
    return jwt.sign(claims, config.jwtAccessSecret, {
      algorithm: 'HS256', issuer: 'codecampus-api', audience: 'codecampus-api', subject,
      jwtid: randomUUID(), ...(expiresIn === null ? {} : { expiresIn }), ...options,
    });
  }

  it.each([
    ['missing token', () => undefined], ['garbled token', () => 'invalid'],
    ['expired token', () => signedAccess({ expiresIn: -1 })],
    ['missing expiration', () => signedAccess({ expiresIn: null })],
    ['wrong type', () => signedAccess({}, { tokenType: 'refresh' })],
    ['refresh secret and audience', () => issueRefreshToken(config, subject, randomUUID(), new Date(Date.now() + 30000)).token],
    ['wrong issuer', () => signedAccess({ issuer: 'wrong' })], ['wrong audience', () => signedAccess({ audience: 'wrong' })],
    ['wrong algorithm', () => signedAccess({ algorithm: 'HS384' })],
  ])('rejects an access request with %s', async (scenario, getToken) => {
    seedUser();
    expect((await access('auth/me', getToken())).status).toBe(401);
  });

  it.each(['student', 'coordinator', 'admin'])('grants %s only the matching dashboard', async (role) => {
    seedUser({ role });
    const token = issueAccessToken(config, subject);
    for (const target of ['student', 'coordinator', 'admin']) {
      const response = await access(`${target}/dashboard`, token);
      expect(response.status).toBe(role === target ? 200 : 403);
      if (role === target) expect(response.body.data.user.role).toBe(role);
    }
  });

  it('rejects unauthenticated, inactive and deleted users at the protected endpoint', async () => {
    seedUser({ isActive: false });
    const token = issueAccessToken(config, subject);
    expect((await access('student/dashboard')).status).toBe(401);
    expect((await access('student/dashboard', token)).status).toBe(401);
    users.delete(subject);
    expect((await access('student/dashboard', token)).status).toBe(401);
  });

  it('reflects a database role change with the original access token', async () => {
    const user = seedUser();
    const token = issueAccessToken(config, subject);
    user.role = 'coordinator';
    expect((await access('student/dashboard', token)).status).toBe(403);
    expect((await access('coordinator/dashboard', token)).status).toBe(200);
  });

  it('supports multiple allowed roles and requires prior authentication', () => {
    const next = vi.fn();
    const authorize = authorizeRoles('admin', 'coordinator');
    authorize({ user: { role: 'coordinator' } }, {}, next);
    authorize({ user: { role: 'admin' } }, {}, next);
    authorize({ user: { role: 'student' } }, {}, next);
    authorize({}, {}, next);
    expect(next.mock.calls.map(([error]) => error?.statusCode)).toEqual([undefined, undefined, 403, 401]);
  });
});

describe('refresh and logout', () => {
  it('rotates the cookie, keeps the original expiration, and invalidates a family on reuse', async () => {
    seedUser();
    const original = await post('login', { email, password });
    const firstCookie = cookieFrom(original);
    const refreshed = await post('refresh', undefined, firstCookie);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).not.toBe(original.body.data.accessToken);
    expect(refreshed.headers['set-cookie'][0].split('; Expires=')[1]).toBe(original.headers['set-cookie'][0].split('; Expires=')[1]);
    expect(cookieFrom(refreshed)).not.toBe(firstCookie);
    expect(refreshed.body.data.refreshToken).toBeUndefined();
    expect((await post('refresh', undefined, firstCookie)).status).toBe(401);
    expect([...sessions.values()][0].revokedAt).toBeInstanceOf(Date);
    expect((await post('refresh', undefined, cookieFrom(refreshed))).status).toBe(401);
  });

  it('rejects expired, missing, invalid and wrong-type refresh tokens', async () => {
    seedUser();
    const expired = issueRefreshToken(config, subject, randomUUID(), new Date(Date.now() - 30000)).token;
    for (const token of [undefined, 'garbled', expired, issueAccessToken(config, subject)]) {
      expect((await post('refresh', undefined, token && sessionCookie(token))).status).toBe(401);
    }
    expect(RefreshSession.updateOne).not.toHaveBeenCalled();
  });

  it('fails closed on concurrent use and preserves other sessions', async () => {
    seedUser();
    const first = cookieFrom(await post('login', { email, password }));
    const second = cookieFrom(await post('login', { email, password }));
    const results = await Promise.all([post('refresh', undefined, first), post('refresh', undefined, first)]);
    expect(results.map((res) => res.status).sort()).toEqual([200, 401]);
    expect((await post('refresh', undefined, cookieFrom(results.find((res) => res.status === 200)))).status).toBe(401);
    expect((await post('refresh', undefined, second)).status).toBe(200);
  });

  it('rejects inactive users at refresh and revokes their session', async () => {
    const user = seedUser();
    const cookie = cookieFrom(await post('login', { email, password }));
    user.isActive = false;
    expect((await post('refresh', undefined, cookie)).status).toBe(401);
    expect([...sessions.values()][0].revokedAt).toBeInstanceOf(Date);
  });

  it('revokes and clears cookies on idempotent logout while existing access lasts until expiry', async () => {
    seedUser();
    const signedIn = await post('login', { email, password });
    const cookie = cookieFrom(signedIn);
    for (const candidate of [cookie, cookie, undefined]) {
      const response = await post('logout', undefined, candidate);
      expect(response.status).toBe(200);
      expect(response.headers['set-cookie'][0]).toMatch(/^codecampus_refresh=; Path=\/api\/v1\/auth; Expires=Thu, 01 Jan 1970.*HttpOnly; SameSite=Lax$/);
    }
    expect((await post('refresh', undefined, cookie)).status).toBe(401);
    expect((await access('auth/me', signedIn.body.data.accessToken)).status).toBe(200);
  });
});
