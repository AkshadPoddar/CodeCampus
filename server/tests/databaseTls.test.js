import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, checkServerIdentity } from 'node:tls';
import { get } from 'node:https';
import mongoose from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { readConfig } from '../src/config/env.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { productionTlsOptions } from '../src/config/databaseTls.js';
import { authEnvironment } from './helpers/authConfig.js';

const uri = 'mongodb+srv://synthetic-user:synthetic-password@cluster.example.test/db';
const environment = { ...authEnvironment, NODE_ENV: 'production', CORS_ORIGIN: 'https://app.example.test', MONGODB_URI: uri };
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const gitOpenSsl = join(process.env.ProgramFiles || 'C:/Program Files', 'Git', 'usr', 'bin', 'openssl.exe');
const openssl = process.env.CODECAMPUS_TEST_OPENSSL || (process.platform === 'win32' && existsSync(gitOpenSsl) ? gitOpenSsl : 'openssl');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe('A-01 and F-02 production database TLS', () => {
  it.each([uri, `${uri}?tls=true`, `${uri}?ssl=true`, `${uri}?tlsInsecure=false`,
    `${uri}?tlsAllowInvalidCertificates=false&tlsAllowInvalidHostnames=false`,
    'mongodb://127.0.0.1:27999/db?tls=true'])('accepts secure URI %s', (mongodbUri) => {
    expect(readConfig({ ...environment, MONGODB_URI: mongodbUri }).mongodbUri).toBe(mongodbUri);
    const options = new mongoose.mongo.MongoClient(mongodbUri, productionTlsOptions).options;
    expect(options).toMatchObject({ tls: true, rejectUnauthorized: true, checkServerIdentity });
  });

  it.each(['TLS=false', 'ssl=false', '%74ls=false', 'tlsAllowInvalidCertificates=%74rue',
    'tlsAllowInvalidHostnames=true', 'tlsInsecure=true', 'tls=true&tls=false', 'tls=false&tls=true',
    'ssl=false&tls=true', 'tlsAllowInvalidCertificates=false&tlsAllowInvalidCertificates=true',
    'tlsAllowInvalidHostnames=false&TLSAllowInvalidHostnames=true', 'tlsInsecure=false&tlsInsecure=true',
    'tlsInsecure=true&rejectUnauthorized=true', 'rejectUnauthorized=false',
    'checkServerIdentity=synthetic-secret', 'servername=wrong.example.test'])('rejects unsafe URI option %s before connecting', async (query) => {
    const mongodbUri = `${uri}?${query}`;
    expect(() => readConfig({ ...environment, MONGODB_URI: mongodbUri }))
      .toThrow(new Error('Invalid environment configuration. Check: MONGODB_URI.'));
    expect(await connectDatabase(mongodbUri, logger, { nodeEnv: 'production' })).toBe(false);
    expect(logger.error).toHaveBeenCalledWith('[database] Validated TLS required in production. Check MONGODB_URI.');
    expect(JSON.stringify(logger.error.mock.calls)).not.toMatch(/synthetic-|cluster\.example/);
  });

  it('rejects the process TLS override at both configuration and connection boundaries', async () => {
    vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
    expect(() => readConfig({ ...environment, NODE_TLS_REJECT_UNAUTHORIZED: '0' }))
      .toThrow('Check: NODE_TLS_REJECT_UNAUTHORIZED.');
    expect(await connectDatabase(uri, logger, { nodeEnv: 'production' })).toBe(false);
    expect(logger.error).toHaveBeenCalledWith('[database] TLS verification required. Check NODE_TLS_REJECT_UNAUTHORIZED.');
    expect(readConfig({ ...environment, NODE_TLS_REJECT_UNAUTHORIZED: '1' }).nodeEnv).toBe('production');
  });

  it('preserves local development and test configurations', () => {
    for (const nodeEnv of ['development', 'test']) {
      expect(readConfig({ ...environment, NODE_ENV: nodeEnv, NODE_TLS_REJECT_UNAUTHORIZED: '0',
        MONGODB_URI: 'mongodb://127.0.0.1:27999/db?directConnection=true' }).nodeEnv).toBe(nodeEnv);
    }
  });

  it.each([
    [{ NODE_TLS_REJECT_UNAUTHORIZED: '0' }, 'NODE_TLS_REJECT_UNAUTHORIZED'],
    [{ MONGODB_URI: `${uri}?tlsInsecure=true` }, 'MONGODB_URI'],
  ])('fails actual production startup before listening with unsafe TLS configuration', (overrides, field) => {
    // Suppress dotenv loading so the subprocess uses only the synthetic environment.
    const result = spawnSync(process.execPath, ['--input-type=module', '-e',
      "import dotenv from 'dotenv'; dotenv.config = () => ({}); await import('./src/index.js');"], {
      cwd: new URL('../', import.meta.url), encoding: 'utf8', timeout: 10000,
      env: { SystemRoot: process.env.SystemRoot, ...environment, ...overrides,
        JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false', JUDGE_WORKER_ENABLED: 'false' },
    });
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toBe(`Invalid environment configuration. Check: ${field}.`);
    expect(result.stdout).toBe('');
  });

  it('rejects an untrusted certificate and a trusted certificate for the wrong hostname using real connections', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'codecampus-a01-'));
    const keyPath = join(directory, 'key.pem');
    const certPath = join(directory, 'cert.pem');
    let listener;
    const sockets = new Set();
    let bytes = 0;
    try {
      const generated = spawnSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048',
        '-nodes', '-keyout', keyPath, '-out', certPath, '-days', '1', '-subj', '/CN=localhost',
        '-addext', 'subjectAltName=DNS:localhost'], { encoding: 'utf8', timeout: 10000 });
      expect(generated.error).toBeUndefined();
      expect(generated.status).toBe(0);
      const cert = await readFile(certPath);
      listener = createServer({ key: await readFile(keyPath), cert }, (socket) => {
        sockets.add(socket);
        socket.on('data', (data) => { bytes += data.length; socket.end(); });
        socket.on('error', () => {});
        socket.on('close', () => sockets.delete(socket));
      });
      listener.on('tlsClientError', () => {});
      listener.listen(0, '127.0.0.1');
      await once(listener, 'listening');
      const port = listener.address().port;
      const localUri = `mongodb://127.0.0.1:${port}/synthetic?tls=true&directConnection=true`;
      vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', '0');
      expect(await connectDatabase(localUri, logger, { nodeEnv: 'production' })).toBe(false);
      expect(bytes).toBe(0);
      vi.stubEnv('NODE_TLS_REJECT_UNAUTHORIZED', undefined);
      expect(await connectDatabase(localUri, logger, { nodeEnv: 'production' })).toBe(false);
      await disconnectDatabase();
      expect(bytes).toBe(0);
      expect(await connectDatabase(`${localUri}&tlsCAFile=${encodeURIComponent(certPath)}`, logger, { nodeEnv: 'production' })).toBe(false);
      await disconnectDatabase();
      expect(bytes).toBe(0);
      await expect(new Promise((resolve, reject) => {
        get(`https://127.0.0.1:${port}`, reject).on('error', resolve);
      })).resolves.toMatchObject({ code: 'DEPTH_ZERO_SELF_SIGNED_CERT' });
      expect(bytes).toBe(0);
      // A trusted certificate with a matching hostname permits protocol traffic.
      // The listener deliberately never answers as MongoDB, so the connection still fails.
      const trustedUri = localUri.replace('127.0.0.1', 'localhost');
      expect(await connectDatabase(`${trustedUri}&tlsCAFile=${encodeURIComponent(certPath)}`, logger, { nodeEnv: 'production' })).toBe(false);
      await disconnectDatabase();
      expect(bytes).toBeGreaterThan(0);
    } finally {
      await disconnectDatabase();
      for (const socket of sockets) socket.destroy();
      if (listener?.listening) await new Promise((resolve) => listener.close(resolve));
      await rm(directory, { recursive: true, force: true });
    }
  }, 30000);

  it.skipIf(!process.env.CODECAMPUS_TEST_MONGO_PORT)('connects to a disposable local MongoDB in development and test modes', async () => {
    const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
    expect(port).toMatch(/^\d{4,5}$/);
    const localUri = `mongodb://127.0.0.1:${port}/?directConnection=true`;
    for (const nodeEnv of ['development', 'test']) {
      try {
        expect(await connectDatabase(localUri, logger, { nodeEnv })).toBe(true);
        expect(await mongoose.connection.db.admin().command({ hello: 1 })).toMatchObject({ isWritablePrimary: true });
      } finally {
        await disconnectDatabase();
      }
    }
  }, 15000);
});
