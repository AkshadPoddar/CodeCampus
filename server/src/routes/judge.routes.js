import { Router } from 'express';
import { queueCode, showExecution, showHistory, showJudgeStatus, showJudgeUsage, showProblemProgress, showProgressSummary } from '../controllers/judge.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { authRateLimit } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { executionIdParams, historySchema, judgeStatusQuery, pageSchema, runSchema, submitSchema } from '../validators/execution.validator.js';
import { problemSlugParams } from '../validators/problem.validator.js';

function noStore(request, response, next) {
  response.set('Cache-Control', 'no-store');
  next();
}

const student = [noStore, authenticate, authorizeRoles('student')];
const admin = [noStore, authenticate, authorizeRoles('admin')];
const params = (schema) => validateRequest(schema, 'params');
const query = (schema) => validateRequest(schema, 'query');
const executionLimit = authRateLimit(120);

export const judgeRouter = Router();
judgeRouter.get('/judge/status', student, query(judgeStatusQuery), asyncHandler(showJudgeStatus));
judgeRouter.post('/problems/:slug/run', executionLimit, student, params(problemSlugParams), validateRequest(runSchema), asyncHandler(queueCode(false)));
judgeRouter.post('/problems/:slug/submit', executionLimit, student, params(problemSlugParams), validateRequest(submitSchema), asyncHandler(queueCode(true)));
judgeRouter.get('/runs/:id', student, params(executionIdParams), asyncHandler(showExecution(false)));
judgeRouter.get('/submissions/:id', student, params(executionIdParams), asyncHandler(showExecution(true)));
judgeRouter.get('/submissions', student, query(historySchema), asyncHandler(showHistory));
judgeRouter.get('/problems/:slug/submissions', student, params(problemSlugParams), query(historySchema.omit({ slug: true, problemId: true })), asyncHandler(showHistory));
judgeRouter.get('/student/progress/summary', student, asyncHandler(showProgressSummary));
judgeRouter.get('/student/progress/problems', student, query(pageSchema), asyncHandler(showProblemProgress));
judgeRouter.get('/admin/judge/usage', admin, asyncHandler(showJudgeUsage));
