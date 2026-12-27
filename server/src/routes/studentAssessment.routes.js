import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { accountRateLimit, noStore, authRateLimit } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import * as schema from '../validators/assessmentAttempt.validator.js';
import * as controller from '../controllers/assessmentAttempt.controller.js';
import * as results from '../controllers/assessmentResult.controller.js';
import { boardQuery } from '../validators/assessmentResult.validator.js';

export function createStudentAssessmentRouter() {
  const router = Router();
  const student = [noStore, authenticate, authorizeRoles('student')];
  const read = accountRateLimit(60);
  const lifecycle = accountRateLimit(10);
  const execution = authRateLimit(120);
  const params = (value) => validateRequest(value, 'params');
  const query = (value) => validateRequest(value, 'query');
  const empty = query(schema.emptyQuery);
  const attempt = params(schema.attemptIdParams);
  const base = '/assessment-attempts/:attemptId';
  router.get('/assessments', student, read, query(schema.discoveryQuery), controller.discover);
  router.get('/assessments/:assessmentId', student, read, params(schema.assessmentIdParams), empty, controller.detail);
  router.get('/assessments/:assessmentId/leaderboard', student, read, params(schema.assessmentIdParams), query(boardQuery), results.studentBoard);
  router.post('/assessments/:assessmentId/start', student, lifecycle, params(schema.assessmentIdParams), empty, validateRequest(schema.emptyBody), controller.start);
  router.get(base, student, read, attempt, empty, controller.attempt);
  router.get(base + '/result', student, read, attempt, empty, results.own);
  router.get(base + '/problems/:problemId', student, read, params(schema.problemParams), empty, controller.problem);
  router.post(base + '/run', student, execution, attempt, empty, validateRequest(schema.assessmentRun), controller.admit('sample-run'));
  router.post(base + '/submit', student, execution, attempt, empty, validateRequest(schema.assessmentSubmit), controller.admit('submission'));
  router.get(base + '/executions', student, read, attempt, query(schema.jobsQuery), controller.jobs);
  router.get(base + '/executions/:executionId', student, read, params(schema.jobParams), empty, controller.job);
  router.post(base + '/finish', student, lifecycle, attempt, empty, validateRequest(schema.emptyBody), controller.finish);
  return router;
}
