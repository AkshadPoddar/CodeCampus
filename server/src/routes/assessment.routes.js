import * as controller from '../controllers/assessment.controller.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { institutionParams } from '../validators/institution.validator.js';
import * as schema from '../validators/assessment.validator.js';
import { participantsQuery } from '../validators/assessmentAttempt.validator.js';
import { participants } from '../controllers/assessmentAttempt.controller.js';
import * as results from '../controllers/assessmentResult.controller.js';
import { boardQuery, resultsQuery } from '../validators/assessmentResult.validator.js';

const query = (value) => validateRequest(value, 'query');
const scope = validateRequest(institutionParams, 'params');
const assessment = validateRequest(schema.assessmentParams, 'params');
const empty = query(schema.emptyQuery);

export function mountAssessmentRoutes(router, read, write, admin = false) {
  const base = '/:institutionId/assessments';
  router.get(base, read, scope, query(schema.assessmentListQuery), controller.listAssessments);
  router.get(base + '/:assessmentId', read, assessment, empty, controller.getAssessment);
  router.get(base + '/:assessmentId/participants', read, assessment, query(participantsQuery), participants);
  router.get(base + '/:assessmentId/results', read, assessment, query(resultsQuery), results.list);
  router.get(base + '/:assessmentId/leaderboard', read, assessment, query(boardQuery), results.staffBoard);
  router.post(base + '/:assessmentId/finalize', write, assessment, empty, validateRequest(schema.publishBody), results.finalize);
  router.post(base + '/:assessmentId/release-results', write, assessment, empty, validateRequest(schema.publishBody), results.release);
  if (!admin) {
    router.post(base, write, scope, empty, validateRequest(schema.draftBody), controller.createAssessment);
    router.patch(base + '/:assessmentId', write, assessment, empty, validateRequest(schema.updateDraftBody), controller.updateAssessment);
    router.get(base + '/:assessmentId/capacity', read, assessment, empty, controller.capacity);
    router.post(base + '/:assessmentId/publish', write, assessment, empty, validateRequest(schema.publishBody), controller.publish);
  }
  router.post(base + '/:assessmentId/cancel', write, assessment, empty, validateRequest(schema.lifecycleBody), controller.cancel);
  router.post(base + '/:assessmentId/archive', write, assessment, empty, validateRequest(schema.lifecycleBody), controller.archive);
  if (admin) router.post('/:institutionId/capacity-confirmations', write, scope, empty, validateRequest(schema.confirmationBody), controller.confirmCapacity);
}
