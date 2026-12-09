import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { roles } from '../models/user.model.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export const dashboardRouter = Router();

for (const role of roles) {
  dashboardRouter.get(`/${role}/dashboard`, (request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  }, authenticate, authorizeRoles(role), (request, response) => {
    response.json(new ApiResponse('Dashboard access granted', { user: request.user }));
  });
}
