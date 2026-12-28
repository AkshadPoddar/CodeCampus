import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { readConfig } from '../src/config/env.js';
import { createApp } from '../src/app.js';
import { authEnvironment } from './helpers/authConfig.js';

const origin = 'https://app.example.test';
const environment = { ...authEnvironment, NODE_ENV: 'production',
  CORS_ORIGIN: origin, MONGODB_URI: 'mongodb+srv://cluster.example.test/codecampus' };
const config = readConfig(environment);
const makeApp = (overrides = {}) => createApp({ config: { ...config, ...overrides },
  databaseReady: () => false, logger: { error: vi.fn() } });

describe('production configuration security', () => {
  it('allows a TLS-validated connection and explicit HTTPS frontend with no implied proxy trust', () => {
    expect(config).toMatchObject({ corsOrigin: origin, trustedProxyIps: [] });
    expect(readConfig({ ...environment, MONGODB_URI: 'mongodb://cluster.example.test/db?tls=true' }).nodeEnv)
      .toBe('production');
  });

  it.each([undefined, 'http://localhost:5173', 'http://app.example.test'])('rejects insecure origin %s', (value) => {
    expect(() => readConfig({ ...environment, CORS_ORIGIN: value })).toThrow(/CORS_ORIGIN/);
  });

  it.each([
    'mongodb://cluster.example.test/db',
    'mongodb+srv://cluster.example.test/db?tls=false',
    'mongodb+srv://cluster.example.test/db?ssl=false',
    'mongodb+srv://cluster.example.test/db?tlsInsecure=true',
    'mongodb+srv://cluster.example.test/db?tlsAllowInvalidCertificates=true',
    'mongodb+srv://cluster.example.test/db?tlsAllowInvalidHostnames=true',
    'mongodb+srv://cluster.example.test/db?tls=true&ssl=false',
  ])('rejects insecure database options', (uri) => {
    expect(() => readConfig({ ...environment, MONGODB_URI: uri })).toThrow(/MONGODB_URI/);
  });

  it.each(['true', '1', '*', 'loopback', '10.0.0.0/8', '0.0.0.0', '::', '127.0.0.1,'])('rejects broad or malformed proxy setting %s', (value) => {
    expect(() => readConfig({ ...environment, TRUSTED_PROXY_IPS: value })).toThrow(/TRUSTED_PROXY_IPS/);
  });

  it('permits exact IPv4 and IPv6 ingress addresses', () => {
    expect(readConfig({ ...environment, TRUSTED_PROXY_IPS: '192.0.2.1, 2001:db8::1' }).trustedProxyIps)
      .toEqual(['192.0.2.1', '2001:db8::1']);
  });
});

describe('production HTTP boundary', () => {
  it('keeps health available to direct probes but rejects cleartext API access even with spoofed HTTPS headers', async () => {
    const app = makeApp();
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
    const response = await request(app).post('/api/v1/auth/login').set('Origin', origin)
      .set('X-Forwarded-Proto', 'https').set('Forwarded', 'proto=https').send({});
    expect(response.status).toBe(403);
    expect(response.body.message).toBe('HTTPS is required');
    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.headers['strict-transport-security']).toBeDefined();
    expect(response.headers['content-security-policy']).toBeDefined();
    expect(response.headers['x-content-type-options']).toBe('nosniff');
  });

  it('uses only explicitly trusted ingress and rejects ambiguous forwarded schemes', async () => {
    const app = makeApp({ trustedProxyIps: ['127.0.0.1'] });
    for (const scheme of ['http', 'https,http', 'https,https']) {
      expect((await request(app).get('/api/v1/auth/me').set('X-Forwarded-Proto', scheme)).status).toBe(403);
    }
    expect((await request(app).get('/api/v1/auth/me').set('X-Forwarded-Proto', 'https')).status).toBe(401);
    const unrelated = makeApp({ trustedProxyIps: ['192.0.2.1'] });
    expect((await request(unrelated).get('/api/v1/auth/me').set('X-Forwarded-Proto', 'https')).status).toBe(403);
  });

  it('does not allow spoofed client IPs to bypass direct login throttling', async () => {
    const app = makeApp({ nodeEnv: 'test' });
    for (let index = 1; index <= 11; index += 1) {
      const response = await request(app).post('/api/v1/auth/login').set('Origin', origin)
        .set('X-Forwarded-For', `192.0.2.${index}`).send({});
      expect(response.status).toBe(index <= 10 ? 400 : 429);
    }
  });

  it('limits the forwarded client at a single trusted hop, ignoring spoofed preceding addresses', async () => {
    const app = makeApp({ trustedProxyIps: ['127.0.0.1'] });
    for (let index = 1; index <= 11; index += 1) {
      const response = await request(app).post('/api/v1/auth/login').set('Origin', origin)
        .set('X-Forwarded-Proto', 'https').set('X-Forwarded-For', `198.51.100.${index}, 192.0.2.1`).send({});
      expect(response.status).toBe(index <= 10 ? 400 : 429);
    }
    expect((await request(app).post('/api/v1/auth/login').set('Origin', origin)
      .set('X-Forwarded-Proto', 'https').set('X-Forwarded-For', '192.0.2.2').send({})).status).toBe(400);
  });

  it('grants credentialed preflight only to the exact frontend origin', async () => {
    const app = makeApp();
    for (const candidate of [origin, 'null', 'https://app.example.test.evil.test', 'http://app.example.test']) {
      const response = await request(app).options('/api/v1/auth/refresh').set('Origin', candidate)
        .set('Access-Control-Request-Method', 'POST').set('Access-Control-Request-Headers', 'content-type');
      expect(response.headers['access-control-allow-origin']).toBe(candidate === origin ? origin : undefined);
      expect(response.headers['access-control-allow-credentials']).toBe(candidate === origin ? 'true' : undefined);
    }
  });

  it('rejects operator-shaped JSON, mass assignment and malformed input before persistence', async () => {
    const app = makeApp({ nodeEnv: 'test' });
    const register = { fullName: 'Test Student', email: 'student@example.test', password: 'test passphrase' };
    for (const body of [{ ...register, email: { $ne: null } }, { ...register, role: 'admin' },
      { ...register, password: { $regex: '.*' } }, { ...register, graduationYear: [] }]) {
      const response = await request(app).post('/api/v1/auth/register').send(body);
      expect(response.status).toBe(400);
      expect(response.headers['cache-control']).toBe('no-store');
    }
    const malformed = await request(app).post('/api/v1/auth/register').set('Content-Type', 'application/json').send('{broken');
    expect(malformed.status).toBe(400);
    expect(malformed.headers['cache-control']).toBe('no-store');
    const missing = await request(app).get('/api/v1/unknown');
    expect(missing.status).toBe(404);
    expect(missing.headers['cache-control']).toBe('no-store');
  });
});
