import { studentAnalyticsActivity, studentAnalyticsRecentActivity } from '../services/analytics/activity.js';
import { readAnalyticsBreakdown, studentAnalyticsOverview } from '../services/analytics/overview.js';
import { ApiError } from '../utils/ApiError.js';
import { ApiResponse } from '../utils/ApiResponse.js';

function requireDatabase(request) {
  if (!request.app.locals.isDatabaseReady()) throw new ApiError(503, 'Database is unavailable');
}

export async function showAnalyticsOverview(request, response) {
  requireDatabase(request);
  const data = await studentAnalyticsOverview(request.user.id, request.validatedQuery.limit);
  response.json(new ApiResponse('Student analytics overview', data));
}

export async function showAnalyticsActivity(request, response) {
  requireDatabase(request);
  const data = await studentAnalyticsActivity(request.user.id, request.validatedQuery.period);
  response.json(new ApiResponse('Student analytics activity', data));
}

export async function showAnalyticsDifficulty(request, response) {
  requireDatabase(request);
  const { computedAt, difficulty, overview } = await readAnalyticsBreakdown(request.user.id);
  response.json(new ApiResponse('Student difficulty analytics', {
    computedAt, difficulty, lifetimeCompletedByDifficulty: overview.lifetimeCompletedByDifficulty,
  }));
}

export async function showAnalyticsTopics(request, response) {
  requireDatabase(request);
  const { computedAt, timezone, topics, topicAssessment } = await readAnalyticsBreakdown(request.user.id);
  response.json(new ApiResponse('Student topic analytics', {
    computedAt, timezone, recentDays: topicAssessment.recentDays, topics, topicAssessment,
  }));
}

export async function showAnalyticsRecentActivity(request, response) {
  requireDatabase(request);
  const data = await studentAnalyticsRecentActivity(request.user.id, request.validatedQuery.limit);
  response.json(new ApiResponse('Student recent activity', data));
}
