import { asyncHandler } from '../utils/asyncHandler.js';

export const authenticate = asyncHandler(async (request, response, next) => {
  const bearer = /^Bearer ([^\s,]+)$/i.exec(request.get('Authorization') ?? '');
  request.user = await request.app.locals.auth.authenticate(bearer?.[1]);
  next();
});
