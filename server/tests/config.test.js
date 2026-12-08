import { describe, expect, it } from 'vitest';
import { readConfig } from '../src/config/env.js';

describe('environment configuration', () => {
  it('permits a development foundation without MongoDB credentials', () => {
    expect(readConfig({})).toEqual({
      port: 5000, mongodbUri: '', corsOrigin: 'http://localhost:5173', nodeEnv: 'development', dnsServers: [],
    });
  });

  it.each([
    { PORT: 'abc' }, { PORT: '0' }, { NODE_ENV: 'staging' },
    { CORS_ORIGIN: 'http://localhost:5173/path' },
    { CORS_ORIGIN: 'not-a-url' },
    { CORS_ORIGIN: 'file:///tmp' }, { MONGODB_URI: 'not-a-uri' },
    { NODE_ENV: 'production', MONGODB_URI: '' },
  ])('rejects invalid configuration: %j', (environment) => {
    expect(() => readConfig(environment)).toThrow('Invalid environment configuration');
  });

  it('does not include supplied secrets in configuration errors', () => {
    expect(() => readConfig({ MONGODB_URI: 'SECRET_PASSWORD' })).toThrow('Check: MONGODB_URI');
    try { readConfig({ MONGODB_URI: 'SECRET_PASSWORD' }); } catch (error) {
      expect(error.message).not.toContain('SECRET_PASSWORD');
    }
  });

  it('parses comma-separated resolver IPs, including IPv6 and whitespace', () => {
    expect(readConfig({ DNS_SERVERS: ' 192.0.2.1, 2001:db8::1 ' }).dnsServers)
      .toEqual(['192.0.2.1', '2001:db8::1']);
    expect(readConfig({ DNS_SERVERS: '  ' }).dnsServers).toEqual([]);
  });

  it.each(['resolver.example', 'https://192.0.2.1', '192.0.2.1,', ',192.0.2.1', '999.0.0.1', '192.0.2.1:53'])('rejects invalid DNS_SERVERS without printing its value', (value) => {
    expect(() => readConfig({ DNS_SERVERS: value })).toThrow('Check: DNS_SERVERS');
    try { readConfig({ DNS_SERVERS: value }); } catch (error) {
      expect(error.message).not.toContain(value);
    }
  });
});
