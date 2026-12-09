import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config/env.js';
import { authEnvironment } from './helpers/authConfig.js';

const readTestConfig = (environment = {}) => readConfig({ ...authEnvironment, ...environment });

describe('environment configuration', () => {
  it('permits a development foundation without MongoDB credentials', () => {
    expect(readTestConfig()).toMatchObject({
      port: 5000, mongodbUri: '', corsOrigin: 'http://localhost:5173', nodeEnv: 'development', dnsServers: [],
      jwtAccessSeconds: 900, jwtRefreshSeconds: 604800, bcryptSaltRounds: 12,
    });
  });

  it.each([
    { PORT: 'abc' }, { PORT: '0' }, { NODE_ENV: 'staging' },
    { CORS_ORIGIN: 'http://localhost:5173/path' },
    { CORS_ORIGIN: 'not-a-url' },
    { CORS_ORIGIN: 'file:///tmp' }, { MONGODB_URI: 'not-a-uri' },
    { NODE_ENV: 'production', MONGODB_URI: '' },
  ])('rejects invalid configuration: %j', (environment) => {
    expect(() => readTestConfig(environment)).toThrow('Invalid environment configuration');
  });

  it('does not include supplied secrets in configuration errors', () => {
    expect(() => readTestConfig({ MONGODB_URI: 'SECRET_PASSWORD' })).toThrow('Check: MONGODB_URI');
    try { readTestConfig({ MONGODB_URI: 'SECRET_PASSWORD' }); } catch (error) {
      expect(error.message).not.toContain('SECRET_PASSWORD');
    }
  });

  it('parses comma-separated resolver IPs, including IPv6 and whitespace', () => {
    expect(readTestConfig({ DNS_SERVERS: ' 192.0.2.1, 2001:db8::1 ' }).dnsServers)
      .toEqual(['192.0.2.1', '2001:db8::1']);
    expect(readTestConfig({ DNS_SERVERS: '  ' }).dnsServers).toEqual([]);
  });

  it.each(['resolver.example', 'https://192.0.2.1', '192.0.2.1,', ',192.0.2.1', '999.0.0.1', '192.0.2.1:53'])('rejects invalid DNS_SERVERS without printing its value', (value) => {
    expect(() => readTestConfig({ DNS_SERVERS: value })).toThrow('Check: DNS_SERVERS');
    try { readTestConfig({ DNS_SERVERS: value }); } catch (error) {
      expect(error.message).not.toContain(value);
    }
  });

  it('requires both secrets without using defaults', () => {
    expect(() => readConfig({})).toThrow('Check: JWT_ACCESS_SECRET, JWT_REFRESH_SECRET');
  });

  it('rejects identical secrets even if their hexadecimal casing differs', () => {
    expect(() => readTestConfig({ JWT_REFRESH_SECRET: authEnvironment.JWT_ACCESS_SECRET.toUpperCase() }))
      .toThrow('Check: JWT_REFRESH_SECRET');
  });

  it.each([
    ['JWT_ACCESS_SECRET', 'a'.repeat(64)], ['JWT_REFRESH_SECRET', 'sensitive-value'],
    ['JWT_ACCESS_EXPIRES_IN', '900'], ['JWT_ACCESS_EXPIRES_IN', '2h'], ['JWT_ACCESS_EXPIRES_IN', '0s'],
    ['JWT_REFRESH_EXPIRES_IN', '32d'], ['JWT_REFRESH_EXPIRES_IN', '15m'],
    ['BCRYPT_SALT_ROUNDS', '9'], ['BCRYPT_SALT_ROUNDS', '16'], ['BCRYPT_SALT_ROUNDS', '12.5'],
  ])('rejects invalid or unsafe %s', (field, value) => {
    expect(() => readTestConfig({ [field]: value })).toThrow(`Check: ${field}.`);
  });
});
