import dotenv from 'dotenv';
import { createApp } from './app.js';
import { readConfig } from './config/env.js';
import { connectDatabase, disconnectDatabase, isDatabaseReady } from './config/database.js';
import { configureDns } from './config/dns.js';
import { startJudgeWorker } from './workers/judge.worker.js';

dotenv.config({ path: new URL('../.env', import.meta.url), quiet: true });

try {
  const config = readConfig();
  configureDns(config);
  const app = createApp({ config });
  let stopWorker;
  let shuttingDown = false;
  const server = app.listen(config.port, () => {
    console.info(`[api] CodeCampus is listening on port ${config.port} (${config.nodeEnv}).`);
    void connectDatabase(config.mongodbUri, console, { nodeEnv: config.nodeEnv }).then((connected) => {
      if (connected && !shuttingDown) stopWorker = startJudgeWorker(config.judge, { databaseReady: isDatabaseReady });
    });
  });

  server.on('error', (error) => {
    console.error(error.code === 'EADDRINUSE'
      ? '[api] Port is already in use. Stop the other process or change PORT.'
      : '[api] HTTP server failed to start.');
    process.exitCode = 1;
  });

  async function shutdown() {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info('[api] Shutting down.');
    const deadline = setTimeout(() => process.exit(1), 10000);
    deadline.unref();
    try {
      await Promise.all([
        stopWorker?.(),
        new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve())),
      ]);
      await disconnectDatabase();
      clearTimeout(deadline);
    } catch {
      console.error('[api] Shutdown could not complete cleanly.');
      process.exitCode = 1;
    }
  }

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
