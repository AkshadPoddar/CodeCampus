import { createTrack, getAdminTrack, listTracks, transitionTrack, updateTrack } from '../services/tracks/admin.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function listAdminTracks(request, response) {
  response.json(new ApiResponse('Placement tracks', await listTracks(request.validatedQuery, true)));
}
export async function showAdminTrack(request, response) {
  response.json(new ApiResponse('Placement track', await getAdminTrack(request.validatedParams.trackId)));
}
export async function createAdminTrack(request, response) {
  response.status(201).json(new ApiResponse('Placement track created', await createTrack(request.validatedBody, request.user.id)));
}
export async function editAdminTrack(request, response) {
  response.json(new ApiResponse('Placement track updated', await updateTrack(request.validatedParams.trackId, request.validatedBody, request.user.id)));
}
export function changeTrackStatus(action) {
  return async (request, response) => {
    const track = await transitionTrack(request.validatedParams.trackId, action, request.validatedBody.expectedVersion, request.user.id);
    response.json(new ApiResponse('Placement track status updated', track));
  };
}
