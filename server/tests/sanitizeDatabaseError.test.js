import { describe, expect, it } from 'vitest';
import { sanitizeDatabaseError } from '../src/utils/sanitizeDatabaseError.js';

const username = 'diagnostic-user';
const password = 'p@ss/word#%';
const encodedPassword = encodeURIComponent(password);
const host = 'private-cluster.example.test';
const uri = `mongodb+srv://${username}:${encodedPassword}@${host}/campus?appName=private-app&authSource=admin`;

describe('database diagnostic sanitization', () => {
  it('preserves the error name, useful message, and numeric code without exposing credentials', () => {
    const error = Object.assign(new Error(`Authentication failed for ${username}: ${password}; ${uri}`), {
      name: 'MongoServerError', code: 8000,
    });
    const result = sanitizeDatabaseError(error, uri, {});
    expect(result.name).toBe('MongoServerError');
    expect(result.message).toContain('Authentication failed');
    expect(result.code).toBe(8000);
    for (const secret of [uri, username, password, encodedPassword, host, 'private-app']) {
      expect(JSON.stringify(result)).not.toContain(secret);
    }
    expect(result).not.toHaveProperty('stack');
  });

  it('redacts encoded, decoded, and case-varied credentials and raw URI fragments', () => {
    const error = { message: `${encodedPassword.toLowerCase()} ${username.toUpperCase()} ${host}:27017 ${uri}` };
    const output = JSON.stringify(sanitizeDatabaseError(error, uri, {}));
    expect(output).not.toContain(encodedPassword.toLowerCase());
    expect(output).not.toContain(username.toUpperCase());
    expect(output).not.toContain(host);
    expect(output).not.toContain('mongodb+srv://');
  });

  it('redacts configured secrets even when they occur outside a connection URI', () => {
    const result = sanitizeDatabaseError({
      message: 'token=unconfigured-token password="unexpected password" known-other-secret',
    }, uri, { JWT_SECRET: 'known-other-secret' });
    expect(result.message).not.toContain('known-other-secret');
    expect(result.message).not.toContain('unconfigured-token');
    expect(result.message).not.toContain('unexpected password');
  });

  it('exposes nested driver error codes without dumping topology, stack, or arbitrary fields', () => {
    const nested = { name: 'MongoNetworkError', message: `connect ETIMEDOUT ${host}`, code: 'ETIMEDOUT', stack: password };
    const error = {
      name: 'MongooseServerSelectionError', message: 'Server selection timed out',
      reason: { servers: new Map([[host, { error: nested }]]), credentials: password },
      credential: password,
    };
    const result = sanitizeDatabaseError(error, uri, {});
    expect(result.causes).toEqual([{ name: 'MongoNetworkError', message: 'connect ETIMEDOUT [REDACTED]', code: 'ETIMEDOUT' }]);
    expect(JSON.stringify(result)).not.toContain(password);
    expect(result).not.toHaveProperty('reason');
  });

  it('keeps DNS error codes while masking other Atlas hostnames', () => {
    const result = sanitizeDatabaseError({
      name: 'Error', code: 'ECONNREFUSED', message: 'querySrv ECONNREFUSED _mongodb._tcp.other-cluster.mongodb.net',
    }, uri, {});
    expect(result.code).toBe('ECONNREFUSED');
    expect(result.message).toContain('querySrv ECONNREFUSED');
    expect(result.message).not.toContain('other-cluster.mongodb.net');
  });

  it('redacts quoted credential labels and database names in partial error messages', () => {
    const result = sanitizeDatabaseError({ message: 'Invalid campus namespace: {"password": "unknown-password", "username": "unknown-user"}' }, uri, {});
    expect(result.message).not.toContain('unknown-password');
    expect(result.message).not.toContain('unknown-user');
    expect(result.message).not.toContain('campus');
  });

  it('handles malformed URI escapes without revealing raw credentials', () => {
    const invalidUri = 'mongodb://odd-user:bad%escape@host.invalid/test';
    const result = sanitizeDatabaseError({ message: `Invalid password bad%escape for odd-user: ${invalidUri}` }, invalidUri, {});
    expect(result.message).not.toContain('bad%escape');
    expect(result.message).not.toContain('odd-user');
    expect(result.message).not.toContain(invalidUri);
  });

  it('does not mistake an email in a query value for the credential separator', () => {
    const queryUri = `mongodb+srv://${username}:${encodedPassword}@${host}/campus?appName=someone@example.com`;
    const output = JSON.stringify(sanitizeDatabaseError({ message: `${username} ${password} someone@example.com` }, queryUri, {}));
    for (const secret of [username, password, 'someone@example.com']) expect(output).not.toContain(secret);
  });

  it('preserves a nested network cause code without arbitrary error fields', () => {
    const result = sanitizeDatabaseError({
      message: 'Server selection failed',
      cause: { name: 'MongoNetworkError', message: 'Connection failed', cause: { name: 'Error', message: 'connect refused', code: 'ECONNREFUSED' } },
    }, uri, {});
    expect(result.causes[1].code).toBe('ECONNREFUSED');
  });

  it('handles a missing error, unsafe code fields, control characters, and long messages', () => {
    expect(sanitizeDatabaseError(undefined, '', {})).toEqual({ name: 'Error', message: 'Database operation failed' });
    const result = sanitizeDatabaseError({ message: `Failure\n\u001b${'x'.repeat(2000)}`, code: { secret: password } }, uri, {});
    expect(result.message.length).toBeLessThanOrEqual(1200);
    expect(result.message).not.toMatch(/[\n\u001b]/);
    expect(result).not.toHaveProperty('code');
  });
});
