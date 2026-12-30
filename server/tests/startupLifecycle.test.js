import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';

const lifecycle = vi.hoisted(() => ({
  server: null,
  connect: vi.fn(),
  provision: vi.fn(),
  disconnect: vi.fn(),
  worker: vi.fn(),
}));

vi.mock('node:http', () => ({ createServer: () => lifecycle.server }));
vi.mock('../src/app.js', () => ({ createApp: vi.fn() }));
vi.mock('../src/config/env.js', () => ({ readConfig: () => ({ port: 5000, nodeEnv: 'test', judge: {} }) }));
vi.mock('../src/config/dns.js', () => ({ configureDns: vi.fn() }));
vi.mock('../src/config/database.js', () => ({
  connectDatabase: lifecycle.connect,
  provisionDatabaseIndexes: lifecycle.provision,
  disconnectDatabase: lifecycle.disconnect,
  isDatabaseReady: () => true,
}));
vi.mock('../src/workers/judge.worker.js', () => ({ startJudgeWorker: lifecycle.worker }));

const signals = ['SIGINT', 'SIGTERM'];
const originalListeners = new Map(signals.map((signal) => [signal, process.listeners(signal)]));
const originalExitCode = process.exitCode;

afterEach(() => {
  for (const signal of signals) {
    for (const listener of process.listeners(signal)) {
      if (!originalListeners.get(signal).includes(listener)) process.removeListener(signal, listener);
    }
  }
  process.exitCode = originalExitCode;
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.resetModules();
});

it('settles an in-flight database connection after a fatal listener error without starting indexes or a worker', async () => {
  let finishConnection;
  lifecycle.connect.mockReturnValue(new Promise((resolve) => { finishConnection = resolve; }));
  lifecycle.disconnect.mockResolvedValue(undefined);
  const server = new EventEmitter();
  server.listen = vi.fn();
  server.close = vi.fn((callback) => callback(Object.assign(new Error(), { code: 'ERR_SERVER_NOT_RUNNING' })));
  lifecycle.server = server;
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  await import('../src/index.js');
  server.emit('listening');
  expect(lifecycle.connect).toHaveBeenCalledOnce();
  server.emit('error', Object.assign(new Error(), { code: 'EADDRINUSE' }));
  server.emit('error', new Error());
  expect(lifecycle.disconnect).not.toHaveBeenCalled();
  finishConnection(true);
  await vi.waitFor(() => expect(lifecycle.disconnect).toHaveBeenCalledOnce());
  expect(lifecycle.provision).not.toHaveBeenCalled();
  expect(lifecycle.worker).not.toHaveBeenCalled();
  expect(server.close).toHaveBeenCalledOnce();
  expect(process.exitCode).toBe(1);
  await vi.waitFor(() => expect(console.info).toHaveBeenCalledWith('[api] Shutdown complete.'));
});
