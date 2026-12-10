import { ApiError } from '../utils/ApiError.js';

export function authorizeRoles(...allowedRoles) {
  return (request, response, next) => {
    if (!request.user) return next(new ApiError(401, 'Valid access token required'));
    if (!allowedRoles.includes(request.user.role)) return next(new ApiError(403, 'Access denied for this role'));
    next();
  };
}
