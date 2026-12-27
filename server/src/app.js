import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { readConfig } from './config/env.js';
import { isDatabaseReady } from './config/database.js';
import { healthRouter } from './routes/health.routes.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { dashboardRouter } from './routes/dashboard.routes.js';
import { adminProblemRouter, problemRouter } from './routes/problem.routes.js';
import { judgeRouter } from './routes/judge.routes.js';
import { createStudentAnalyticsRouter } from './routes/studentAnalytics.routes.js';
import { createStudentRevisionRouter } from './routes/studentRevision.routes.js';
import { createAdminTrackRouter } from './routes/adminTrack.routes.js';
import { createStudentTrackRouters } from './routes/studentTrack.routes.js';
import { createStudentPlanningRouter } from './routes/studentPlanning.routes.js';
import { createAdminInstitutionRouter, createCoordinatorInstitutionRouter, createStudentInstitutionRouter } from './routes/institution.routes.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { createAuthService } from './services/auth.service.js';
import { createStudentAssessmentRouter } from './routes/studentAssessment.routes.js';

export function createApp({ config = readConfig(), databaseReady = isDatabaseReady, logger = console } = {}) {
  const app = express();
  app.set('env', config.nodeEnv);
  app.disable('x-powered-by');
  app.locals.isDatabaseReady = databaseReady;
  app.locals.logger = logger;
  app.locals.judgeConfig = config.judge;
  app.locals.auth = createAuthService(config, databaseReady);

  app.use(helmet());
  app.use(cors({
    origin: (origin, callback) => callback(null, origin === config.corsOrigin),
    credentials: true,
  }));
  app.use(express.json({ limit: '100kb' }));
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', createAuthRouter(config.corsOrigin));
  app.use('/api/v1/admin/institutions', createAdminInstitutionRouter());
  app.use('/api/v1/coordinator/institutions', createCoordinatorInstitutionRouter());
  app.use('/api/v1/student/institutions', createStudentInstitutionRouter());
  app.use('/api/v1/student', createStudentAssessmentRouter());
  app.use('/api/v1/student/analytics', createStudentAnalyticsRouter());
  app.use('/api/v1/student/revisions', createStudentRevisionRouter());
  app.use('/api/v1/admin/placement-tracks', createAdminTrackRouter());
  const trackRouters = createStudentTrackRouters();
  app.use('/api/v1/placement-tracks', trackRouters.catalog);
  app.use('/api/v1/student/placement-tracks', trackRouters.enrollments);
  app.use('/api/v1/student', createStudentPlanningRouter());
  app.use('/api/v1', judgeRouter);
  app.use('/api/v1/problems', problemRouter);
  app.use('/api/v1/admin/problems', adminProblemRouter);
  app.use('/api/v1', dashboardRouter);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
