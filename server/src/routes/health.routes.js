import { Router } from 'express';
import { getHealth, getReadiness } from '../controllers/health.controller.js';

export const healthRouter = Router();
healthRouter.use((request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
});
healthRouter.get('/', getHealth);
healthRouter.get('/ready', getReadiness);
