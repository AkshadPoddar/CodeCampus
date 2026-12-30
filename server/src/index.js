import dotenv from 'dotenv';
import { createServer } from 'node:http';
import { createApp } from './app.js';
import { readConfig } from './config/env.js';
import { connectDatabase, disconnectDatabase, isDatabaseReady, provisionDatabaseIndexes } from './config/database.js';
import { configureDns } from './config/dns.js';
import { startJudgeWorker } from './workers/judge.worker.js';

// Hosted and test processes receive their entire configuration from the launching environment.
if (!process.env.NODE_ENV || process.env.NODE_ENV === 'development') {
  dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });
}

try {
  const config = readConfig();
  configureDns(config);
  let indexesReady = false;
  let stopWorker;
  let shuttingDown = false;
  let startup;
  const databaseReady = () => !shuttingDown && indexesReady && isDatabaseReady();
  const app = createApp({ config, databaseReady });
  const server = createServer(app);
  // Express's listen callback also receives bind errors. Only the actual
  // listening event may start database and worker initialization.
  server.once('listening', () => {
    if (shuttingDown) return;
    console.info(`[api] CodeCampus is listening on port ${config.port} (${config.nodeEnv}).`);
    startup = initialize();
  });

  async function initialize() {
    try {
      const connected = await connectDatabase(config.mongodbUri, console, { nodeEnv: config.nodeEnv });
      if (!connected || shuttingDown) return;
      await provisionDatabaseIndexes({ requireReplicaSet: config.nodeEnv === 'production' });
      if (shuttingDown) return;
      indexesReady = true;
      console.info('[database] Index provisioning complete.');
      stopWorker = startJudgeWorker(config.judge, { databaseReady });
      console.info(config.judge.provider !== 'disabled' && config.judge.worker
        ? '[judge] Worker started.' : '[judge] Worker disabled.');
    } catch {
      indexesReady = false;
      console.error('[api] Startup initialization failed. Check database topology and indexes, then restart.');
    }
  }

  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE'
      ? '[api] Port is already in use. Stop the other process or change PORT.'
      : '[api] HTTP server failed to start.');
    process.exitCode = 1;
    void shutdown();
  });

  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info('[api] Shutting down.');
    const deadline = setTimeout(() => process.exit(1), 10000);
    deadline.unref();
    try {
      const listenerClosed = new Promise((resolve, reject) => server.close((error) => {
        if (error && error.code !== 'ERR_SERVER_NOT_RUNNING') reject(error);
        else resolve();
      }));
      // A connection or index operation already in progress must settle before disconnecting.
      const settled = await Promise.allSettled([listenerClosed, startup, Promise.resolve().then(() => stopWorker?.())]);
      await disconnectDatabase();
      if (settled.some((result) => result.status === 'rejected')) {
        throw new Error('Shutdown resource cleanup failed.');
      }
      console.info('[api] Shutdown complete.');
      clearTimeout(deadline);
    } catch {
      console.error('[api] Shutdown could not complete cleanly.');
      process.exitCode = 1;
    }
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  server.listen(config.port);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
