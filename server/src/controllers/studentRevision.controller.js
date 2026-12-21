import { reconcileRevisionSchedules } from '../services/revisions/reconciliation.js';
import { listRevisionSchedules, revisionOverview } from '../services/revisions/queue.js';
import { listRevisionHistory } from '../services/revisions/history.js';
import { recordRevisionReview } from '../services/revisions/reviews.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function reconcileRevisions(request, response) {
  const result = await reconcileRevisionSchedules(request.user.id, { logger: request.app.locals.logger });
  response.json(new ApiResponse('Revision reconciliation processed', result));
}

export async function showRevisionOverview(request, response) {
  response.json(new ApiResponse('Revision overview', await revisionOverview(request.user.id, { logger: request.app.locals.logger })));
}

export async function showRevisionList(request, response) {
  response.json(new ApiResponse('Revision schedules', await listRevisionSchedules(request.user.id, request.validatedQuery)));
}

export async function showRevisionHistory(request, response) {
  response.json(new ApiResponse('Revision history', await listRevisionHistory(request.user.id, request.validatedQuery)));
}

export async function reviewRevision(request, response) {
  const { replay, schedule, review } = await recordRevisionReview(
    request.user.id, request.validatedParams.revisionId, request.reviewKey, request.validatedBody,
  );
  response.status(replay ? 200 : 201).json(new ApiResponse('Revision recorded', { schedule, review }));
}
