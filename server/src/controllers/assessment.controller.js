import * as authoring from '../services/assessments/authoring.js';
import * as lifecycle from '../services/assessments/lifecycle.js';
import { institutionError, scopedRead } from '../services/institutions/scope.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function listAssessments(req, res) {
  res.json(new ApiResponse('Assessments', await authoring.listAssessments(req.user, req.validatedParams.institutionId, req.validatedQuery)));
}
export async function createAssessment(req, res) {
  const assessment = await authoring.createAssessment(req.user, req.validatedParams.institutionId, req.validatedBody);
  res.status(201).json(new ApiResponse('Assessment draft created', { assessment }));
}
export async function getAssessment(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  res.json(new ApiResponse('Assessment', { assessment: await authoring.getAssessment(req.user, institutionId, assessmentId, req.app.locals.assessmentClock) }));
}
export async function updateAssessment(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  const assessment = await authoring.updateAssessment(req.user, institutionId, assessmentId, req.validatedBody);
  res.json(new ApiResponse('Assessment draft updated', { assessment }));
}
export async function capacity(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  res.json(new ApiResponse('Assessment capacity', await lifecycle.capacityPreview(req.user, institutionId, assessmentId,
    req.app.locals.judgeConfig, req.app.get('env'))));
}
export async function publish(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  const assessment = await lifecycle.publishAssessment(req.user, institutionId, assessmentId, req.validatedBody,
    req.app.locals.judgeConfig, req.app.get('env'));
  res.json(new ApiResponse('Assessment published', { assessment }));
}
export async function cancel(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  const assessment = await lifecycle.cancelAssessment(req.user, institutionId, assessmentId, req.validatedBody, { clock: req.app.locals.assessmentClock });
  res.json(new ApiResponse('Assessment cancelled', { assessment }));
}
export async function archive(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  const assessment = await lifecycle.archiveAssessment(req.user, institutionId, assessmentId, req.validatedBody, { clock: req.app.locals.assessmentClock });
  res.json(new ApiResponse('Assessment archived', { assessment }));
}
export async function confirmCapacity(req, res) {
  const { institutionId } = req.validatedParams;
  // The live pilot requires separate approval. The scoped route remains closed.
  await scopedRead(req.user, institutionId, () => {
    throw institutionError(409, 'grading_mode_unavailable', 'Live assessment capacity confirmation is unavailable');
  });
}
