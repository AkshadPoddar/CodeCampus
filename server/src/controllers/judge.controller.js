import { enqueue } from '../services/judge/queue.js';
import { executionDetail, judgeStatus, judgeUsage, problemProgress, progressSummary, serializeExecution, submissionHistory } from '../services/judge/read.js';
import { judgeError } from '../services/judge/budget.js';
import { idempotencyKeySchema } from '../validators/execution.validator.js';
import { ApiResponse } from '../utils/ApiResponse.js';

function requireDatabase(request) {
  if (!request.app.locals.isDatabaseReady()) throw judgeError(503, 'database_unavailable', 'Database is unavailable');
}

export function queueCode(submission) {
  return async (request, response) => {
    const key = idempotencyKeySchema.parse(request.get('Idempotency-Key'));
    requireDatabase(request);
    const body = request.validatedBody;
    const type = submission ? 'submission' : body.mode === 'custom' ? 'custom-run' : 'sample-run';
    const job = await enqueue({
      config: request.app.locals.judgeConfig, userId: request.user.id, slug: request.validatedParams.slug, body, key, type,
    });
    const data = serializeExecution(job);
    const url = submission ? `submissions/${data.submissionId}` : `runs/${data.runId}`;
    response.location(`/api/v1/${url}`).status(202).json(new ApiResponse('Execution request accepted', data));
  };
}

export function showExecution(submission) {
  return async (request, response) => {
    requireDatabase(request);
    const result = await executionDetail(request.user.id, request.validatedParams.id, submission);
    response.json(new ApiResponse('Execution details', result));
  };
}

export async function showHistory(request, response) {
  requireDatabase(request);
  const result = await submissionHistory(request.user.id, {
    ...request.validatedQuery, slug: request.validatedParams?.slug ?? request.validatedQuery.slug,
  });
  response.json(new ApiResponse('Submission history', result));
}

export async function showJudgeStatus(request, response) {
  response.json(new ApiResponse('Judge availability',
    await judgeStatus(request.app.locals.judgeConfig, request.app.locals.isDatabaseReady(),
      request.user.id, request.validatedQuery.slug)));
}

export async function showJudgeUsage(request, response) {
  requireDatabase(request);
  response.json(new ApiResponse('Judge usage', await judgeUsage(request.app.locals.judgeConfig)));
}

export async function showProgressSummary(request, response) {
  requireDatabase(request);
  response.json(new ApiResponse('Student progress summary', await progressSummary(request.user.id)));
}

export async function showProblemProgress(request, response) {
  requireDatabase(request);
  response.json(new ApiResponse('Student problem progress', await problemProgress(request.user.id, request.validatedQuery)));
}
