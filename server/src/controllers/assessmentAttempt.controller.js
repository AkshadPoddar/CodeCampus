import * as participation from '../services/assessments/participation.js';
import * as execution from '../services/assessments/execution.js';
import { idempotencyKeySchema } from '../validators/execution.validator.js';
import { ApiResponse } from '../utils/ApiResponse.js';

const clock = (req) => req.app.locals.assessmentClock ?? participation.serverClock;
const config = (req) => req.app.locals.judgeConfig;
const reply = (res, message, data, status = 200) => res.status(status).json(new ApiResponse(message, data));

export async function discover(req, res) {
  reply(res, 'Assessments', await participation.discoverAssessments(req.user, req.validatedQuery, clock(req)));
}
export async function detail(req, res) {
  reply(res, 'Assessment', await participation.getAssessmentDetail(req.user, req.validatedParams.assessmentId, clock(req)));
}
export async function start(req, res) {
  const { created, ...data } = await participation.startAttempt(req.user, req.validatedParams.assessmentId, config(req), req.app.get('env'), clock(req));
  reply(res, 'Assessment attempt', data, created ? 201 : 200);
}
export async function attempt(req, res) {
  reply(res, 'Assessment attempt', await participation.getAttempt(req.user, req.validatedParams.attemptId, clock(req)));
}
export async function problem(req, res) {
  const { attemptId, problemId } = req.validatedParams;
  reply(res, 'Assessment problem', await execution.getAttemptProblem(req.user, attemptId, problemId, clock(req)));
}
export const admit = (type) => async (req, res) => {
  const key = idempotencyKeySchema.parse(req.get('Idempotency-Key'));
  const getTime = clock(req);
  const { created, ...data } = await execution.admitAssessmentJob(req.user, req.validatedParams.attemptId, req.validatedBody,
    type, key, config(req), req.app.get('env'), getTime(), getTime);
  reply(res, 'Assessment execution', data, created ? 202 : 200);
};
export async function jobs(req, res) {
  reply(res, 'Assessment executions', await execution.readAssessmentJobs(req.user, req.validatedParams.attemptId, req.validatedQuery, null, clock(req)));
}
export async function job(req, res) {
  const { attemptId, executionId } = req.validatedParams;
  reply(res, 'Assessment execution', await execution.readAssessmentJobs(req.user, attemptId, {}, executionId, clock(req)));
}
export async function finish(req, res) {
  reply(res, 'Assessment attempt finished', await participation.finishAttempt(req.user, req.validatedParams.attemptId, clock(req)));
}
export async function participants(req, res) {
  const { institutionId, assessmentId } = req.validatedParams;
  reply(res, 'Assessment participants', await participation.listParticipants(req.user, institutionId, assessmentId, req.validatedQuery, clock(req)));
}
