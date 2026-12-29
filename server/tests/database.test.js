import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('mongoose', async (importOriginal) => ({
  default: {
    mongo: (await importOriginal()).default.mongo,
    set: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    connection: { readyState: 0, on: vi.fn() },
  },
}));

import mongoose from 'mongoose';
import { checkServerIdentity } from 'node:tls';
import { connectDatabase, disconnectDatabase, isDatabaseReady } from '../src/config/database.js';

describe('database lifecycle (mocked, not Atlas integration)', () => {
  let logger;
  beforeEach(() => {
    vi.clearAllMocks();
    mongoose.connection.readyState = 0;
    logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  });

  it('skips an empty URI without claiming a connection', async () => {
    expect(await connectDatabase('', logger)).toBe(false);
    expect(mongoose.connect).not.toHaveBeenCalled();
    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('bounds the initial connection attempt and logs success only after resolution', async () => {
    mongoose.connect.mockResolvedValueOnce(mongoose);
    expect(await connectDatabase('mongodb://placeholder.invalid/test', logger)).toBe(true);
    expect(mongoose.connect).toHaveBeenCalledWith('mongodb://placeholder.invalid/test', { serverSelectionTimeoutMS: 5000 });
    expect(logger.info).toHaveBeenCalledWith('[database] Connected successfully.');
  });

  it('handles failed credentials without logging exception contents', async () => {
    mongoose.connect.mockRejectedValueOnce(new Error('sensitive-password'));
    expect(await connectDatabase('mongodb://placeholder.invalid/test', logger)).toBe(false);
    expect(logger.info).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledOnce();
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('sensitive-password');
  });

  it('logs only sanitized selected fields for initial development failures', async () => {
    const uri = 'mongodb+srv://private-user:private-password@private-host.example/test';
    mongoose.connect.mockRejectedValueOnce(Object.assign(new Error(`Authentication failed ${uri}`), {
      name: 'MongoServerError', code: 8000,
    }));
    expect(await connectDatabase(uri, logger, { nodeEnv: 'development' })).toBe(false);
    expect(logger.error.mock.calls[0][1]).toMatchObject({ name: 'MongoServerError', code: 8000 });
    const output = JSON.stringify(logger.error.mock.calls);
    for (const secret of [uri, 'private-user', 'private-password', 'private-host.example']) {
      expect(output).not.toContain(secret);
    }
  });

  it('sanitizes connection error events as well as initial rejection', async () => {
    mongoose.connect.mockResolvedValueOnce(mongoose);
    await connectDatabase('mongodb://private-user:private-password@host.invalid/test', logger, { nodeEnv: 'development' });
    const listener = mongoose.connection.on.mock.calls.find(([event]) => event === 'error')[1];
    listener(Object.assign(new Error('Authentication failed private-password'), { code: 'AUTH_FAILED' }));
    expect(logger.error.mock.calls[0][1].code).toBe('AUTH_FAILED');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('private-password');
  });

  it.each(['production', 'test', undefined])('keeps detailed diagnostics disabled in %s mode', async (nodeEnv) => {
    mongoose.connect.mockRejectedValueOnce(new Error('private-password'));
    await connectDatabase('mongodb://host.invalid/test?tls=true', logger, { nodeEnv });
    expect(logger.error.mock.calls[0]).toHaveLength(1);
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('private-password');
  });

  it('keeps connection error events generic in production', async () => {
    mongoose.connect.mockResolvedValueOnce(mongoose);
    await connectDatabase('mongodb://host.invalid/test?tls=true', logger, { nodeEnv: 'production' });
    expect(mongoose.connect).toHaveBeenCalledWith('mongodb://host.invalid/test?tls=true', {
      serverSelectionTimeoutMS: 5000, tls: true, rejectUnauthorized: true, checkServerIdentity,
    });
    const listener = mongoose.connection.on.mock.calls.find(([event]) => event === 'error')[1];
    listener(Object.assign(new Error('private-password'), { code: 'PRIVATE_CODE' }));
    expect(logger.error.mock.calls[0]).toHaveLength(1);
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('PRIVATE_CODE');
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain('private-password');
  });

  it('is ready only in the connected state', () => {
    for (const state of [0, 2, 3]) {
      mongoose.connection.readyState = state;
      expect(isDatabaseReady()).toBe(false);
    }
    mongoose.connection.readyState = 1;
    expect(isDatabaseReady()).toBe(true);
  });

  it('closes the Mongoose connection', async () => {
    await disconnectDatabase();
    expect(mongoose.disconnect).toHaveBeenCalledOnce();
  });
});
