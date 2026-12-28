import { Router } from 'express';
import { institutionPolicy as policy } from '../constants/institutionPolicy.js';
import * as controller from '../controllers/institution.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { accountRateLimit, noStore } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import * as schema from '../validators/institution.validator.js';
import { mountAssessmentRoutes } from './assessment.routes.js';
import { analyticsHandler } from '../controllers/coordinatorAnalytics.controller.js';
import * as analyticsSchema from '../validators/coordinatorAnalytics.validator.js';

const params = (value) => validateRequest(value, 'params');
const query = (value) => validateRequest(value, 'query');
const institution = params(schema.institutionParams);
const batch = params(schema.batchParams);
const empty = query(schema.emptyQuery);

function institutionalRouter(role) {
  const router = Router();
  router.use(noStore, authenticate, authorizeRoles(role));
  return { router, read: accountRateLimit(policy.readLimit), write: accountRateLimit(policy.writeLimit) };
}

export function createAdminInstitutionRouter() {
  const { router, read, write } = institutionalRouter('admin');
  router.get('/', read, query(schema.institutionQuery), controller.listInstitutions);
  router.post('/', write, empty, validateRequest(schema.createInstitutionBody), controller.createInstitution);
  router.get('/:institutionId', read, institution, empty, controller.showInstitution);
  router.patch('/:institutionId', write, institution, empty, validateRequest(schema.updateInstitutionBody), controller.editInstitution);
  router.get('/:institutionId/coordinators', read, institution, query(schema.coordinatorQuery), controller.listCoordinators);
  router.post('/:institutionId/coordinators', write, institution, empty, validateRequest(schema.assignCoordinatorBody), controller.assignCoordinator);
  router.patch('/:institutionId/coordinators/:coordinatorId', write, params(schema.coordinatorParams), empty, validateRequest(schema.updateCoordinatorBody), controller.editCoordinator);
  router.get('/:institutionId/memberships', read, institution, query(schema.membershipQuery), controller.listMemberships);
  router.patch('/:institutionId/memberships/:membershipId', write, params(schema.membershipParams), empty, validateRequest(schema.updateMembershipBody), controller.editMembership);
  router.get('/:institutionId/audit', read, institution, query(schema.auditQuery), controller.listAudit);
  router.get('/:institutionId/activity', read, institution, query(schema.activityQuery), controller.activity);
  mountAssessmentRoutes(router, read, write, true);
  return router;
}

export function createCoordinatorInstitutionRouter() {
  const { router, read, write } = institutionalRouter('coordinator');
  router.get('/', read, query(schema.coordinatorInstitutionQuery), controller.listCoordinatorInstitutions);
  router.get('/:institutionId/batches', read, institution, query(schema.batchQuery), controller.listBatches);
  router.post('/:institutionId/batches', write, institution, empty, validateRequest(schema.createBatchBody), controller.createBatch);
  router.get('/:institutionId/batches/:batchId', read, batch, empty, controller.showBatch);
  router.patch('/:institutionId/batches/:batchId', write, batch, empty, validateRequest(schema.updateBatchBody), controller.editBatch);
  router.get('/:institutionId/students', read, institution, query(schema.studentQuery), controller.listStudents);
  router.get('/:institutionId/batches/:batchId/students', read, batch, query(schema.batchStudentQuery), controller.listBatchStudents);
  router.post('/:institutionId/batches/:batchId/students', write, batch, empty, validateRequest(schema.assignStudentBody), controller.assignStudent);
  router.patch('/:institutionId/batches/:batchId/students/:studentId', write, params(schema.batchStudentParams), empty, validateRequest(schema.removeStudentBody), controller.removeStudent);
  router.get('/:institutionId/dashboard/overview', read, institution, query(analyticsSchema.overviewQuery), analyticsHandler('overview'));
  router.get('/:institutionId/analytics/topics', read, institution, query(analyticsSchema.practiceQuery), analyticsHandler('topics'));
  router.get('/:institutionId/analytics/difficulty', read, institution, query(analyticsSchema.practiceQuery), analyticsHandler('difficulty'));
  router.get('/:institutionId/analytics/readiness', read, institution, query(analyticsSchema.practiceQuery), analyticsHandler('readiness'));
  router.get('/:institutionId/analytics/assessments', read, institution, query(analyticsSchema.assessmentQuery), analyticsHandler('assessments'));
  router.get('/:institutionId/students/:studentId/analytics', read, params(analyticsSchema.studentParams), query(analyticsSchema.studentQuery), analyticsHandler('student'));
  router.get('/:institutionId/analytics/batches', read, institution, query(analyticsSchema.batchesQuery), analyticsHandler('batches'));
  mountAssessmentRoutes(router, read, write);
  return router;
}

export function createStudentInstitutionRouter() {
  const { router, read, write } = institutionalRouter('student');
  router.get('/', read, query(schema.ownMembershipQuery), controller.listOwnMemberships);
  router.post('/membership-requests', write, empty, validateRequest(schema.requestMembershipBody), controller.requestMembership);
  router.get('/:institutionId/batches', read, institution, query(schema.ownBatchesQuery), controller.listOwnBatches);
  return router;
}
