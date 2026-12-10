import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { AxiosError } from 'axios';
import { api, installAuthInterceptors, protectedApi } from '../src/services/api.js';
import { logIn, logOut, refreshSession, registerStudent } from '../src/services/authService.js';
import { passwordError, authRequestError } from '../src/utils/auth.js';

const originalApiAdapter = api.defaults.adapter;
const originalProtectedAdapter = protectedApi.defaults.adapter;
let eject;

afterEach(() => {
  eject?.();
  eject = undefined;
  api.defaults.adapter = originalApiAdapter;
  protectedApi.defaults.adapter = originalProtectedAdapter;
});

function fail(config, status) {
  throw new AxiosError(`HTTP ${status}`, undefined, config, undefined, { status });
}

test('login and registration validation measure the bcrypt byte limit and allow passphrases', () => {
  assert.match(passwordError('short'), /at least 8/);
  assert.match(passwordError('😀😀😀😀'), /at least 8/);
  assert.match(passwordError('é'.repeat(37)), /72 UTF-8 bytes/);
  assert.equal(passwordError('é'.repeat(36)), '');
  assert.equal(passwordError('correct horse battery staple'), '');
});

test('validation errors and connection errors render actionable messages', () => {
  const error = { response: { data: { errors: [{ field: 'email', message: 'Invalid email address' }] } } };
  assert.equal(authRequestError(error, 'Try again'), 'email: Invalid email address');
  assert.equal(authRequestError(new Error('network error'), 'Try again'), 'Try again');
});

test('refresh is single-flight and serialized with logout', async () => {
  const calls = [];
  api.defaults.adapter = async (config) => {
    calls.push({ url: config.url, withCredentials: config.withCredentials });
    return { data: { data: { accessToken: 'test-fixture' } }, status: 200, config };
  };
  const refresh = refreshSession();
  assert.equal(refresh, refreshSession());
  await Promise.all([refresh, logOut()]);
  assert.deepEqual(calls, [
    { url: '/auth/refresh', withCredentials: true },
    { url: '/auth/logout', withCredentials: true },
  ]);
});

test('two expired protected requests refresh once and retry with the new token', async () => {
  let accessToken = 'expired-fixture';
  let refreshRequests = 0;
  const headers = [];
  api.defaults.adapter = async (config) => {
    refreshRequests += 1;
    return { data: { data: { accessToken: 'rotated-fixture' } }, status: 200, config };
  };
  eject = installAuthInterceptors({
    getAuth: () => ({ accessToken, generation: 0 }),
    refresh: async () => { ({ accessToken } = await refreshSession()); },
  });
  protectedApi.defaults.adapter = async (config) => {
    const header = config.headers.get('Authorization');
    headers.push(header);
    if (header === 'Bearer expired-fixture') fail(config, 401);
    return { data: {}, status: 200, config };
  };
  await Promise.all([protectedApi.get('/auth/me'), protectedApi.get('/student/dashboard')]);
  assert.equal(refreshRequests, 1);
  assert.deepEqual(headers, ['Bearer expired-fixture', 'Bearer expired-fixture', 'Bearer rotated-fixture', 'Bearer rotated-fixture']);
});

test('a protected request retries once and a 403 does not refresh', async () => {
  let refreshes = 0;
  let attempts = 0;
  eject = installAuthInterceptors({
    getAuth: () => ({ accessToken: `fixture-${refreshes}`, generation: 0 }),
    refresh: async () => { refreshes += 1; },
  });
  protectedApi.defaults.adapter = async (config) => {
    attempts += 1;
    fail(config, config.url === '/admin/dashboard' ? 403 : 401);
  };
  await assert.rejects(protectedApi.get('/student/dashboard'), /HTTP 401/);
  assert.equal(attempts, 2);
  await assert.rejects(protectedApi.get('/admin/dashboard'), /HTTP 403/);
  assert.equal(attempts, 3);
  assert.equal(refreshes, 1);
});

test('login and registration errors never enter the protected request retry path', async () => {
  const paths = [];
  eject = installAuthInterceptors({
    getAuth: () => ({ accessToken: 'fixture', generation: 0 }),
    refresh: async () => assert.fail('Public requests cannot refresh'),
  });
  api.defaults.adapter = async (config) => {
    paths.push(config.url);
    fail(config, 401);
  };
  await assert.rejects(logIn({}), /HTTP 401/);
  await assert.rejects(registerStudent({}), /HTTP 401/);
  assert.deepEqual(paths, ['/auth/login', '/auth/register']);
});

test('a request from a previous sign-in cannot retry with a new account', async () => {
  let generation = 0;
  let attempts = 0;
  eject = installAuthInterceptors({
    getAuth: () => ({ accessToken: `fixture-${generation}`, generation }),
    refresh: async () => assert.fail('A previous sign-in cannot refresh'),
  });
  protectedApi.defaults.adapter = async (config) => {
    attempts += 1;
    generation += 1;
    fail(config, 401);
  };
  await assert.rejects(protectedApi.get('/auth/me'), /HTTP 401/);
  assert.equal(attempts, 1);
});
