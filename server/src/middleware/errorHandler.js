import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';

const databaseUnavailableErrors = new Set([
  'MongoNetworkError', 'MongoNetworkTimeoutError', 'MongoServerSelectionError',
  'MongooseServerSelectionError', 'MongoNotConnectedError', 'MongoTopologyClosedError',
  'MongoPoolClearedError', 'MongoPoolClosedError',
]);

export function notFound(request, response, next) {
  next(new ApiError(404, 'API route not found'));
}

export function errorHandler(error, request, response, next) {
  if (response.headersSent) return next(error);

  let statusCode = 500;
  let message = 'Internal server error';
  let errors = [];

  if (error instanceof ApiError) {
    statusCode = error.statusCode;
    message = statusCode === 503
      ? ['judge_disabled', 'assessment_content_unavailable'].includes(error.publicCode) ? error.message : 'Database is unavailable'
      : statusCode >= 500 ? 'Internal server error' : error.message;
    errors = error.statusCode >= 500 ? [] : error.errors;
  } else if (databaseUnavailableErrors.has(error.name)) {
    statusCode = 503;
    message = 'Database is unavailable';
  } else if (error instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    errors = error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.code === 'unrecognized_keys' ? 'Remove unrecognized fields' : issue.message,
    }));
  } else if (error.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Invalid JSON request body';
  } else if (error.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body exceeds the 100kb limit';
  } else if (error.type === 'encoding.unsupported' || error.type === 'charset.unsupported') {
    statusCode = 415;
    message = 'Unsupported request encoding';
  }

  if (statusCode >= 500) {
    // Do not log the exception: database/provider messages can contain secrets.
    request.app.locals.logger.error(error instanceof ApiError && error.publicCode === 'assessment_content_unavailable'
      ? '[api] Assessment content integrity incident (503).' : `[api] Request failed with status ${statusCode}.`);
  }

  const body = { success: false, message };
  if (error instanceof ApiError && error.publicCode) body.code = error.publicCode;
  if (error instanceof ApiError && error.credits) body.credits = error.credits;
  if (error instanceof ApiError && error.retryAt) {
    body.retryAt = error.retryAt;
    response.set('Retry-After', String(Math.max(1, Math.ceil((error.retryAt.getTime() - Date.now()) / 1000))));
  }
  if (errors.length > 0) body.errors = errors;
  return response.status(statusCode).json(body);
}
