import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { accountRateLimit, noStore } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { adminTrackQuery, createTrackBody, emptyQuery, trackIdParams, transitionTrackBody, updateTrackBody } from '../validators/placementTrack.validator.js';
import { changeTrackStatus, createAdminTrack, editAdminTrack, listAdminTracks, showAdminTrack } from '../controllers/adminTrack.controller.js';

export function createAdminTrackRouter() {
  const router = Router();
  router.use(noStore, authenticate, authorizeRoles('admin'));
  const read = accountRateLimit(30);
  const write = accountRateLimit(10);
  const id = validateRequest(trackIdParams, 'params');
  const empty = validateRequest(emptyQuery, 'query');
  router.get('/', read, validateRequest(adminTrackQuery, 'query'), listAdminTracks);
  router.post('/', write, empty, validateRequest(createTrackBody), createAdminTrack);
  router.get('/:trackId', read, id, empty, showAdminTrack);
  router.patch('/:trackId', write, id, empty, validateRequest(updateTrackBody), editAdminTrack);
  for (const action of ['publish', 'revise', 'archive']) {
    router.post(`/:trackId/${action}`, write, id, empty, validateRequest(transitionTrackBody), changeTrackStatus(action));
  }
  return router;
}
