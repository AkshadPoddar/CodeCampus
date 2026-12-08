import { ApiResponse } from '../utils/ApiResponse.js';

export function getHealth(request, response) {
  response.status(200).json(new ApiResponse('CodeCampus API is running'));
}

export function getReadiness(request, response) {
  if (!request.app.locals.isDatabaseReady()) {
    return response.status(503).json({ success: false, message: 'Database is unavailable' });
  }

  return response.status(200).json(new ApiResponse('Database is ready'));
}
