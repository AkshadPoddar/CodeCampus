import * as results from '../services/assessments/results.js';
import { ApiResponse } from '../utils/ApiResponse.js';

const clock = (req) => req.app.locals.assessmentClock;

export async function list(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  res.json(new ApiResponse('Assessment results', await results.listResults(req.user, institutionId, assessmentId, req.validatedQuery, clock(req))));
}
export async function finalize(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  res.json(new ApiResponse('Assessment finalized', await results.finalizeAssessment(req.user, institutionId, assessmentId, req.validatedBody, clock(req))));
}
export async function release(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  res.json(new ApiResponse('Assessment results released', await results.releaseResults(req.user, institutionId, assessmentId, req.validatedBody, clock(req))));
}
export async function staffBoard(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  res.json(new ApiResponse('Assessment leaderboard', await results.staffLeaderboard(req.user, institutionId, assessmentId, req.validatedQuery, clock(req))));
}
export async function own(req, res) {
  res.json(new ApiResponse('Assessment result', await results.ownResult(req.user, req.validatedParams.attemptId, clock(req))));
}
export async function studentBoard(req, res) {
  res.json(new ApiResponse('Assessment leaderboard', await results.studentLeaderboard(req.user, req.validatedParams.assessmentId, req.validatedQuery, clock(req))));
}
