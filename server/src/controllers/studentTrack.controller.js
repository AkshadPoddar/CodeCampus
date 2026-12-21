import { listTracks } from '../services/tracks/admin.js';
import { enrollStudent, listEnrollments, readEnrollment, readPublishedTrack, updateEnrollment } from '../services/tracks/enrollments.js';
import { recommendTracks } from '../services/tracks/recommendations.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function listPublishedTracks(request, response) {
  const query = request.validatedQuery;
  const data = await listTracks(query);
  if (query.recommendations) data.recommended = await recommendTracks(request.user.id);
  response.json(new ApiResponse('Placement tracks', data));
}
export async function showPublishedTrack(request, response) {
  response.json(new ApiResponse('Placement track', await readPublishedTrack(request.validatedParams.slug)));
}
export async function showEnrollments(request, response) {
  response.json(new ApiResponse('Your placement tracks', await listEnrollments(request.user.id, request.validatedQuery)));
}
export async function enroll(request, response) {
  const { created, enrollment } = await enrollStudent(request.user.id, request.validatedParams.trackId, request.validatedBody);
  response.status(created ? 201 : 200).json(new ApiResponse('Placement track enrollment', enrollment));
}
export async function editEnrollment(request, response) {
  response.json(new ApiResponse('Enrollment updated', await updateEnrollment(request.user.id, request.validatedParams.trackId, request.validatedBody)));
}
export async function showEnrollmentProgress(request, response) {
  response.json(new ApiResponse('Track progress', await readEnrollment(request.user.id, request.validatedParams.trackId)));
}
