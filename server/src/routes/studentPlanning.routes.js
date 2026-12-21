import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { accountRateLimit, noStore } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { emptyQuery } from '../validators/placementTrack.validator.js';
import { planHistoryQuery, preferencesPatch, refreshBody } from '../validators/planning.validator.js';
import { editPreferences, generatePlan, refreshPlan, showDailyGoals, showPlanHistory, showPreferences, showTodayPlan } from '../controllers/studentPlanning.controller.js';
import { planningPolicy as policy } from '../constants/planningPolicy.js';

export function createStudentPlanningRouter() {
  const router = Router();
  const student = [noStore, authenticate, authorizeRoles('student')];
  const settingsRead = accountRateLimit(policy.readsPerMinute);
  const settingsWrite = accountRateLimit(policy.writesPerMinute);
  const read = accountRateLimit(policy.readsPerMinute);
  const write = accountRateLimit(policy.writesPerMinute);
  const empty = validateRequest(emptyQuery, 'query');
  router.get('/practice-preferences', ...student, settingsRead, empty, showPreferences);
  router.patch('/practice-preferences', ...student, settingsWrite, empty, validateRequest(preferencesPatch), editPreferences);
  router.get('/study-plan/today', ...student, read, empty, showTodayPlan);
  router.post('/study-plan/today/generate', ...student, write, empty, validateRequest(emptyQuery), generatePlan);
  router.post('/study-plan/today/refresh', ...student, write, empty, validateRequest(refreshBody), refreshPlan);
  router.get('/study-plan/history', ...student, read, validateRequest(planHistoryQuery, 'query'), showPlanHistory);
  router.get('/daily-goals', ...student, read, empty, showDailyGoals);
  return router;
}
