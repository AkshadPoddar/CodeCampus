import { rateLimit } from 'express-rate-limit';
import { ApiError } from '../utils/ApiError.js';

export function authRateLimit(limit) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (request, response, next) => next(new ApiError(429, 'Too many requests. Try again later.')),
  });
}

export function accountRateLimit(limit) {
  return rateLimit({
    windowMs: 60_000, limit, keyGenerator: (request) => request.user.id,
    standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (request, response, next) => next(new ApiError(429, 'Too many requests. Try again later.')),
  });
}

export function noStore(request, response, next) {
  response.set('Cache-Control', 'no-store');
  next();
}
