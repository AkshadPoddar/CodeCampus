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
