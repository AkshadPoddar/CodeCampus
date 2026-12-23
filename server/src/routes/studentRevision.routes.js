import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { revisionPolicy as policy } from '../constants/revisionPolicy.js';
import { reconcileRevisions, reviewRevision, showRevisionHistory, showRevisionList, showRevisionOverview } from '../controllers/studentRevision.controller.js';
import { emptyRevisionQuery, revisionHistoryQuery, revisionIdempotencyKey, revisionIdParams, revisionListQuery,
  revisionReviewBody } from '../validators/revision.validator.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { ApiError } from '../utils/ApiError.js';

function noStore(request, response, next) {
  response.set('Cache-Control', 'no-store');
  next();
}

function perStudentLimit(limit) {
  return rateLimit({
    windowMs: 60_000, limit, keyGenerator: (request) => request.user.id,
    standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (request, response, next) => next(new ApiError(429, 'Too many revision requests. Try again later.')),
  });
}

function validateReviewKey(request, response, next) {
  request.reviewKey = revisionIdempotencyKey.parse(request.get('Idempotency-Key'));
  next();
}

export function createStudentRevisionRouter() {
  const router = Router();
  const student = [noStore, authenticate, authorizeRoles('student')];
  const readLimit = perStudentLimit(policy.readsPerMinute);
  router.get('/overview', ...student, readLimit, validateRequest(emptyRevisionQuery, 'query'), showRevisionOverview);
  router.get('/', ...student, readLimit, validateRequest(revisionListQuery, 'query'), showRevisionList);
  router.get('/history', ...student, readLimit, validateRequest(revisionHistoryQuery, 'query'), showRevisionHistory);
  router.post('/reconcile', ...student, validateRequest(emptyRevisionQuery, 'query'), validateRequest(emptyRevisionQuery),
    perStudentLimit(policy.reconciliationRequestsPerMinute), reconcileRevisions);
  router.post('/:revisionId/review', ...student, perStudentLimit(policy.reviewsPerMinute),
    validateRequest(revisionIdParams, 'params'), validateRequest(emptyRevisionQuery, 'query'),
    validateReviewKey, validateRequest(revisionReviewBody), reviewRevision);
  return router;
}
