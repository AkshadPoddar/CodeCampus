import assert from 'node:assert/strict';
import { test } from 'node:test';
import viteConfig from '../vite.config.js';
import { ApiConfigurationError, resolveApiBaseUrl } from '../src/config/apiConfig.js';
import { createApiClient } from '../src/services/api.js';
import { authRequestError } from '../src/utils/auth.js';

const site = 'https://app.example.test/login';
const crossOrigin = 'https://api.example.test/api/v1';
const local = 'http://127.0.0.1:5000/api/v1';
const configurationMessage = new ApiConfigurationError().message;

for (const value of [crossOrigin, 'https://127.0.0.1:5090/api/v1', '/api/v1']) {
  test(`release accepts ${value}`, () => assert.equal(resolveApiBaseUrl(value, 'release'), value));
}

for (const [name, value] of [
  ['missing', undefined], ['blank', ''], ['whitespace', ' '], ['loopback HTTP', local],
  ['remote HTTP', 'http://api.example.test/api/v1'], ['protocol-relative', '//api.example.test/api/v1'],
  ['relative path', 'api/v1'], ['wrong version', '/api/v2'], ['credentials', 'https://synthetic-user:synthetic-password@api.example.test/api/v1'],
  ['query', `${crossOrigin}?token=synthetic-secret`], ['empty query', `${crossOrigin}?`], ['fragment', `${crossOrigin}#secret`],
  ['malformed URL', 'https:api.example.test/api/v1'], ['backslash', 'https:\\api.example.test\\api/v1'],
  ['unexpected path', 'https://api.example.test/elsewhere'], ['noncanonical URL', 'https://API.example.test/api/v1'],
]) {
  test(`release rejects ${name} without exposing the value`, () => {
    assert.throws(() => resolveApiBaseUrl(value, 'release'), { name: 'ApiConfigurationError', message: configurationMessage });
  });
}

test('Vite release builds enforce TLS regardless of standard or custom build mode', () => {
  const saved = process.env.VITE_API_BASE_URL;
  try {
    for (const mode of ['production', 'development', 'test', 'staging']) {
      process.env.VITE_API_BASE_URL = local;
      assert.throws(() => viteConfig({ command: 'build', mode }), { message: configurationMessage });
      process.env.VITE_API_BASE_URL = '';
      assert.throws(() => viteConfig({ command: 'build', mode }), { message: configurationMessage });
      process.env.VITE_API_BASE_URL = crossOrigin;
      const config = viteConfig({ command: 'build', mode });
      assert.equal(config.define.__CODECAMPUS_API_MODE__, '"release"');
      assert.equal(config.define.__CODECAMPUS_API_BASE_URL__, JSON.stringify(crossOrigin));
    }
    process.env.VITE_API_BASE_URL = local;
    assert.equal(viteConfig({ command: 'build', mode: 'local-preview' }).define.__CODECAMPUS_API_MODE__, '"local-preview"');
    assert.equal(viteConfig({ command: 'serve', mode: 'development' }).define.__CODECAMPUS_API_MODE__, '"development"');
  } finally {
    if (saved === undefined) delete process.env.VITE_API_BASE_URL;
    else process.env.VITE_API_BASE_URL = saved;
  }
});

test('local configurations preserve HTTP development and explicit loopback previews', () => {
  assert.equal(resolveApiBaseUrl(undefined, 'development'), 'http://localhost:5000/api/v1');
  assert.equal(resolveApiBaseUrl(local, 'local-preview'), local);
  assert.equal(resolveApiBaseUrl('/api/v1', 'local-preview'), '/api/v1');
  assert.throws(() => resolveApiBaseUrl('http://remote.example.test/api/v1', 'local-preview'), ApiConfigurationError);
});

test('release rejects unexpected public Vite variables without revealing their values', () => {
  const api = process.env.VITE_API_BASE_URL;
  const secret = process.env.VITE_JWT_ACCESS_SECRET;
  try {
    process.env.VITE_API_BASE_URL = '/api/v1';
    process.env.VITE_JWT_ACCESS_SECRET = 'synthetic-private-value';
    assert.throws(() => viteConfig({ command: 'build', mode: 'production' }),
      { message: 'Unexpected public Vite environment variable. Only VITE_API_BASE_URL is supported.' });
    delete process.env.VITE_JWT_ACCESS_SECRET;
    const config = viteConfig({ command: 'build', mode: 'production' });
    assert.deepEqual(config.envPrefix, []);
    assert.equal(config.define.__CODECAMPUS_API_BASE_URL__, '"/api/v1"');
  } finally {
    if (api === undefined) delete process.env.VITE_API_BASE_URL;
    else process.env.VITE_API_BASE_URL = api;
    if (secret === undefined) delete process.env.VITE_JWT_ACCESS_SECRET;
    else process.env.VITE_JWT_ACCESS_SECRET = secret;
  }
});

for (const value of [crossOrigin, '/api/v1']) {
  test(`release API supports authentication and protected requests using ${value}`, async () => {
    const client = createApiClient(value, 'release', () => site);
    assert.equal(client.defaults.adapter, 'fetch');
    assert.equal(client.defaults.fetchOptions.redirect, 'error');
    const calls = [];
    client.defaults.adapter = async (config) => {
      calls.push([config.baseURL, config.url, config.withCredentials, config.headers.get('Authorization')]);
      return { status: 200, data: {}, config };
    };
    await client.post('/auth/register', {});
    for (const path of ['/auth/login', '/auth/refresh', '/auth/logout']) await client.post(path, {}, { withCredentials: true });
    await client.get('/auth/me', { headers: { Authorization: 'Bearer synthetic-token' } });
    assert.deepEqual(calls.map(([base, path, credentials, authorization]) => [base, path, credentials, authorization]), [
      [value, '/auth/register', undefined, undefined], [value, '/auth/login', true, undefined],
      [value, '/auth/refresh', true, undefined], [value, '/auth/logout', true, undefined],
      [value, '/auth/me', undefined, 'Bearer synthetic-token'],
    ]);
  });
}

for (const [name, value, mode, page] of [
  ['HTTP release page', crossOrigin, 'release', 'http://localhost:4173/login'],
  ['HTTP release same-origin page', '/api/v1', 'release', 'http://localhost:4173/login'],
  ['HTTPS page with HTTP preview API', local, 'local-preview', 'https://localhost:4173/login'],
  ['non-loopback preview page', local, 'local-preview', 'http://app.example.test/login'],
  ['HTTPS development page with HTTP API', local, 'development', 'https://localhost:5173/login'],
]) {
  test(`${name} blocks all credential operations before the adapter`, async () => {
    const client = createApiClient(value, mode, () => page);
    client.defaults.adapter = async () => assert.fail('Blocked request reached network adapter');
    for (const path of ['/auth/register', '/auth/login', '/auth/refresh', '/auth/logout']) {
      await assert.rejects(client.post(path, { password: 'synthetic-secret' }, { withCredentials: true }),
        (error) => error instanceof ApiConfigurationError && authRequestError(error, 'fallback') === configurationMessage);
    }
  });
}

test('request URL and base overrides cannot escape the configured API', async () => {
  const client = createApiClient(crossOrigin, 'release', () => site);
  client.defaults.adapter = async () => assert.fail('Unapproved destination reached network adapter');
  for (const config of [
    { url: 'http://127.0.0.1:5000/api/v1/auth/login' }, { url: '//api.example.test/auth/login' },
    { url: '/../../auth/login' }, { url: '/auth/login', baseURL: local },
    { url: '/auth/login', baseURL: 'https://other.example.test/api/v1' },
  ]) await assert.rejects(client.request(config), ApiConfigurationError);
});

test('HTTP loopback preview can make authentication requests', async () => {
  const client = createApiClient(local, 'local-preview', () => 'http://127.0.0.1:4173/login');
  client.defaults.adapter = async (config) => ({ status: 200, data: {}, config });
  assert.equal((await client.post('/auth/login', {}, { withCredentials: true })).status, 200);
});
