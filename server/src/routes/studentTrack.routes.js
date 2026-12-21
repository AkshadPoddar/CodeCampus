import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { accountRateLimit, noStore } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { emptyQuery, trackIdParams, trackSlugParams } from '../validators/placementTrack.validator.js';
import { enrollBody, enrollmentListQuery, enrollmentPatchBody, studentTrackQuery } from '../validators/enrollment.validator.js';
import { editEnrollment, enroll, listPublishedTracks, showEnrollments, showEnrollmentProgress, showPublishedTrack } from '../controllers/studentTrack.controller.js';

export function createStudentTrackRouters() {
  const catalog = Router();
  const enrollments = Router();
  const read = accountRateLimit(30);
  const recommendationRead = accountRateLimit(30);
  const write = accountRateLimit(10);
  for (const router of [catalog, enrollments]) router.use(noStore, authenticate, authorizeRoles('student'));
  const empty = validateRequest(emptyQuery, 'query');
  const id = validateRequest(trackIdParams, 'params');
  catalog.get('/', validateRequest(studentTrackQuery, 'query'), (request, response, next) => {
    const limiter = request.validatedQuery.recommendations ? recommendationRead : read;
    return limiter(request, response, next);
  }, listPublishedTracks);
  catalog.get('/:slug', read, validateRequest(trackSlugParams, 'params'), empty, showPublishedTrack);
  enrollments.get('/', read, validateRequest(enrollmentListQuery, 'query'), showEnrollments);
  enrollments.get('/:trackId/progress', read, id, empty, showEnrollmentProgress);
  enrollments.post('/:trackId/enroll', write, id, empty, validateRequest(enrollBody), enroll);
  enrollments.patch('/:trackId', write, id, empty, validateRequest(enrollmentPatchBody), editEnrollment);
  return { catalog, enrollments };
}
