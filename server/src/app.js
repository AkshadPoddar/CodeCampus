import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { readConfig } from './config/env.js';
import { isDatabaseReady } from './config/database.js';
import { healthRouter } from './routes/health.routes.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';

export function createApp({ config = readConfig(), databaseReady = isDatabaseReady, logger = console } = {}) {
  const app = express();
  app.set('env', config.nodeEnv);
  app.disable('x-powered-by');
  app.locals.isDatabaseReady = databaseReady;
  app.locals.logger = logger;

  app.use(helmet());
  app.use(cors({ origin: config.corsOrigin }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1/health', healthRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
