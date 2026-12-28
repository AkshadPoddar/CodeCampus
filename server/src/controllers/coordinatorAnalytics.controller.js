import { coordinatorAnalytics } from '../services/analytics/coordinator.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export const analyticsHandler = (kind) => async (req, res) => {
  const { institutionId, studentId } = req.validatedParams;
  const data = await coordinatorAnalytics(req.user, institutionId, req.validatedQuery, kind, req.app.locals.assessmentClock, studentId);
  res.json(new ApiResponse('Coordinator analytics', data));
};
