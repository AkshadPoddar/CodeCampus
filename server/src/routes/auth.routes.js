import { Router } from 'express';
import cookieParser from 'cookie-parser';
import { login, logout, me, refresh, register } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authRateLimit } from '../middleware/rateLimiter.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { loginSchema, registerSchema } from '../validators/auth.validator.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export function createAuthRouter(trustedOrigin) {
  const router = Router();
  const limitAuth = authRateLimit(60);
  const limitLogin = authRateLimit(10);
  const parseCookies = cookieParser();
  function requireTrustedOrigin(request, response, next) {
    if (request.get('Origin') !== trustedOrigin) return next(new ApiError(403, 'Trusted request origin required'));
    next();
  }

  router.use((request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  router.post('/register', limitAuth, validateRequest(registerSchema), asyncHandler(register));
  router.post('/login', requireTrustedOrigin, limitAuth, limitLogin, validateRequest(loginSchema), asyncHandler(login));
  router.post('/refresh', requireTrustedOrigin, limitAuth, parseCookies, asyncHandler(refresh));
  router.post('/logout', requireTrustedOrigin, limitAuth, parseCookies, asyncHandler(logout));
  router.get('/me', authenticate, me);
  return router;
}
