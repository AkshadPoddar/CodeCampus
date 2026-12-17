import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  showAnalyticsActivity, showAnalyticsDifficulty, showAnalyticsOverview, showAnalyticsRecentActivity, showAnalyticsTopics,
} from '../controllers/studentAnalytics.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ApiError } from '../utils/ApiError.js';
import {
  analyticsActivityQuery, analyticsBreakdownQuery, analyticsOverviewQuery, analyticsRecentActivityQuery,
} from '../validators/analytics.validator.js';

export function createStudentAnalyticsRouter() {
  const router = Router();
  router.use((request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  }, authenticate, authorizeRoles('student'), rateLimit({
    windowMs: 60_000, limit: 30, keyGenerator: (request) => request.user.id,
    standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (request, response, next) => next(new ApiError(429, 'Too many analytics requests. Try again later.')),
  }));
  router.get('/overview', validateRequest(analyticsOverviewQuery, 'query'), showAnalyticsOverview);
  router.get('/difficulty', validateRequest(analyticsBreakdownQuery, 'query'), showAnalyticsDifficulty);
  router.get('/topics', validateRequest(analyticsBreakdownQuery, 'query'), showAnalyticsTopics);
  router.get('/recent-activity', validateRequest(analyticsRecentActivityQuery, 'query'), showAnalyticsRecentActivity);
  router.get('/activity', validateRequest(analyticsActivityQuery, 'query'), showAnalyticsActivity);
  return router;
}
