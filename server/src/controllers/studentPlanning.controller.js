import { getPreferences, updatePreferences } from '../services/planning/preferences.js';
import { dailyGoals, mutateTodayPlan, planHistory, todayPlan } from '../services/planning/plans.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function showPreferences(request, response) {
  response.json(new ApiResponse('Practice preferences', await getPreferences(request.user.id)));
}
export async function editPreferences(request, response) {
  response.json(new ApiResponse('Practice preferences updated', await updatePreferences(request.user.id, request.validatedBody)));
}
export async function showTodayPlan(request, response) {
  response.json(new ApiResponse('Daily study plan', await todayPlan(request.user.id)));
}
export async function generatePlan(request, response) {
  const { created, data } = await mutateTodayPlan(request.user.id);
  response.status(created ? 201 : 200).json(new ApiResponse('Daily study plan', data));
}
export async function refreshPlan(request, response) {
  const { data } = await mutateTodayPlan(request.user.id, { refresh: true, expectedVersion: request.validatedBody.expectedVersion });
  response.json(new ApiResponse('Daily study plan refreshed', data));
}
export async function showPlanHistory(request, response) {
  response.json(new ApiResponse('Study plan history', await planHistory(request.user.id, request.validatedQuery)));
}
export async function showDailyGoals(request, response) {
  response.json(new ApiResponse('Daily goals', await dailyGoals(request.user.id)));
}
