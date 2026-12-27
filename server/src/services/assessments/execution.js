import { createHash } from 'node:crypto';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../../models/assessmentAttempt.model.js';
import { Execution } from '../../models/execution.model.js';
import { missing, sameId, readSnapshot } from '../institutions/scope.js';
import { assessmentTransaction } from './lifecycle.js';
import { assessmentError, checkCapacity, checkMode, lockParticipation, ownedParticipation, requireActive, serverClock, stateFor } from './participation.js';
import { reserveExecutionRate } from '../judge/budget.js';
import { verdictMessage } from '../judge/verdicts.js';
import { contentUnavailable, verifiedSnapshot } from './snapshots.js';

function selectedProblem(event, problemId) {
  const problem = event.problems.find((row) => sameId(row.problemId, problemId));
  if (!problem) throw missing();
  return problem;
}

function limits(event, attempt, problem) {
  const counts = attempt.admissions.find(({ snapshotId }) => sameId(snapshotId, problem.snapshotId));
  if (!counts) throw contentUnavailable();
  return { submissionsRemaining: event.submissionsPerProblem - counts.submissions, sampleRunsRemaining: event.sampleRunsPerProblem - counts.sampleRuns };
}

export function getAttemptProblem(actor, attemptId, problemId, clock = serverClock) {
  return readSnapshot(actor, async (session) => {
    const { event, roster, attempt } = await ownedParticipation(actor.id, attemptId, session);
    const now = clock();
    requireActive(await stateFor(roster, now, session));
    const problem = selectedProblem(event, problemId);
    const snapshot = await verifiedSnapshot(problem, session);
    const { title, description, difficulty, topics, constraints, inputFormat, outputFormat, starterCode, timeLimitMs, memoryLimitMb, languages } = snapshot;
    return { problem: { problemId: String(problem.problemId), snapshotId: String(problem.snapshotId), revision: problem.revision,
      order: problem.order, title, points: problem.points, description, difficulty, topics, constraints, inputFormat, outputFormat,
      starterCode, timeLimitMs, memoryLimitMb, languages, ...limits(event, attempt, problem),
      sampleTestCases: snapshot.sampleCases.map(({ caseId, order, input, expectedOutput, explanation }) => ({ id: String(caseId), order, input, expectedOutput, explanation })),
      serverTime: now, deadlineAt: attempt.deadlineAt }, serverTime: now, deadlineAt: attempt.deadlineAt };
  });
}

export function assessmentJobView(job, attempt, now, detail = false) {
  const context = job.assessmentContext;
  const active = detail && attempt.status === 'in-progress';
  return { id: String(job._id), attemptId: String(context.attemptId), assessmentId: String(context.assessmentId),
    problemId: String(job.problemId), snapshotId: String(context.snapshotId), revision: job.revision,
    type: job.type, status: job.status, verdict: job.verdict, gradingMode: context.gradingMode,
    gradingMethod: job.gradingMethod ?? null, executionVerification: job.provider === 'mock' ? 'simulated' :
      job.executedCases && job.verifiedCases === job.executedCases ? 'verified' : 'unavailable',
    simulated: job.provider === 'mock', receivedAt: context.receivedAt, admittedAt: context.admittedAt,
    completedAt: job.completedAt ?? null, serverTime: now, deadlineAt: attempt.deadlineAt,
    publicMessage: verdictMessage(job.verdict),
    ...(job.type === 'submission' && { completionIndicator: job.status === 'completed' && job.verdict === 'accepted'
      ? 'accepted' : 'attempted' }),
    ...(active && job.type === 'submission' && { sourceCode: job.sourceCode }),
    ...(active && job.type === 'sample-run' && { cases: (job.publicCases ?? []).map(({ caseId, order, output, verdict }) =>
      ({ caseId: String(caseId), order, output, verdict })) }) };
}

export function admitAssessmentJob(actor, attemptId, body, type, key, config, environment, receivedAt, clock = serverClock) {
  return assessmentTransaction(async (session) => {
    const initial = await ownedParticipation(actor.id, attemptId, session);
    await lockParticipation(actor, initial.event.institutionId, session);
    const { attempt, roster, event } = await ownedParticipation(actor.id, attemptId, session);
    const problem = selectedProblem(event, body.problemId);
    const operation = type === 'submission' ? 'submission' : 'run';
    const fingerprint = createHash('sha256').update(JSON.stringify([
      String(attempt._id), attempt.assessmentVersion, String(problem.snapshotId), type, body.language, body.sourceCode, body.sampleCaseId ?? null,
    ])).digest('hex');
    const previous = await Execution.findOne({ userId: actor.id, operation, idempotencyKey: key }).select('+fingerprint').session(session).lean();
    const now = clock();
    if (previous) {
      if (!previous.assessmentContext || previous.fingerprint !== fingerprint) throw assessmentError('idempotency_conflict', 'The key belongs to another execution.');
      return { created: false, job: assessmentJobView(previous, attempt, now), serverTime: now, deadlineAt: attempt.deadlineAt };
    }
    requireActive(await stateFor(roster, now, session));
    checkMode(event, config, environment);
    if (receivedAt < attempt.startedAt || receivedAt >= attempt.deadlineAt || now < receivedAt) throw assessmentError('attempt_expired', 'The assessment deadline has passed.');
    if (Buffer.byteLength(body.sourceCode) > config.sourceBytes) throw assessmentError('execution_size', 'Source code exceeds the byte limit.', 413);
    const remaining = limits(event, attempt, problem);
    if (type === 'submission' ? remaining.submissionsRemaining <= 0 : remaining.sampleRunsRemaining <= 0) {
      throw assessmentError(type === 'submission' ? 'submission_limit' : 'sample_run_limit', 'The assessment problem limit has been reached.');
    }
    const snapshot = await verifiedSnapshot(problem, session);
    const selected = type === 'submission' ? [
      ...snapshot.sampleCases.map((item) => ({ ...item, visibility: 'sample' })),
      ...snapshot.hiddenCases.map((item) => ({ ...item, visibility: 'hidden' })),
    ].sort((a, b) => a.order - b.order) : snapshot.sampleCases.filter(({ caseId }) => sameId(caseId, body.sampleCaseId))
      .map((item) => ({ ...item, visibility: 'sample' }));
    if (!selected.length) throw missing();
    if (selected.length > config.submissionCases || selected.some(({ input, expectedOutput }) =>
      Buffer.byteLength(input) > config.stdinBytes || Buffer.byteLength(expectedOutput) > config.outputBytes)) throw contentUnavailable();
    const cases = selected.map(({ caseId, visibility, order, input, expectedOutput }) => ({ caseId, visibility, order, input, expectedOutput }));
    const window = await checkCapacity(event, roster, cases.length, actor.id, config, now, session);
    const admittedAt = clock();
    if (admittedAt >= attempt.deadlineAt || admittedAt >= event.endAt || admittedAt < receivedAt) throw assessmentError('attempt_expired', 'The assessment deadline has passed.');
    await reserveExecutionRate(config, actor.id, operation, admittedAt, session);
    const moved = await AssessmentRoster.updateOne({ _id: roster._id, budgetKey: window.key, withdrawnAt: null,
      holdRemaining: { $gte: cases.length } }, { $inc: { holdRemaining: -cases.length } }, { session });
    if (!moved.matchedCount) throw assessmentError('capacity_unavailable', 'Assessment capacity is unavailable.');
    const increment = type === 'submission' ? 'submissions' : 'sampleRuns';
    const updated = await AssessmentAttempt.updateOne({ _id: attempt._id, version: attempt.version, status: 'in-progress',
      'admissions.snapshotId': problem.snapshotId }, { $inc: { ['admissions.$.' + increment]: 1, version: 1 } }, { session });
    if (!updated.matchedCount) throw assessmentError('attempt_finished', 'The assessment attempt changed.');
    const [job] = await Execution.create([{ type, operation, userId: actor.id, problemId: problem.problemId,
      problemSlug: snapshot.slug, problemTitle: snapshot.title, problemNumber: snapshot.problemNumber, difficulty: snapshot.difficulty,
      revision: problem.revision, provider: config.provider, language: body.language, sourceCode: body.sourceCode,
      snapshot: cases, timeLimitMs: snapshot.timeLimitMs, memoryLimitMb: snapshot.memoryLimitMb,
      idempotencyKey: key, fingerprint, totalCases: cases.length, reserved: cases.length, budgetKey: window.key, windowEnd: window.end,
      queueDeadline: new Date(Math.min(+admittedAt + config.jobMs, +window.end - config.requestMs - 5000)),
      assessmentContext: { institutionId: event.institutionId, assessmentId: event._id, assessmentVersion: attempt.assessmentVersion,
        attemptId: attempt._id, rosterId: roster._id, snapshotId: problem.snapshotId, receivedAt, admittedAt,
        gradingMode: event.gradingMode, eligibleAtAdmission: true } }], { session });
    return { created: true, job: assessmentJobView(job, attempt, admittedAt), serverTime: admittedAt, deadlineAt: attempt.deadlineAt };
  });
}

export function readAssessmentJobs(actor, attemptId, query, executionId = null, clock = serverClock) {
  return readSnapshot(actor, async (session) => {
    const { roster, attempt } = await ownedParticipation(actor.id, attemptId, session);
    const now = clock();
    const { effective } = await stateFor(roster, now, session);
    const filter = { userId: actor.id, 'assessmentContext.attemptId': attempt._id,
      ...(query.type && { type: query.type }), ...(query.problemId && { problemId: query.problemId }) };
    if (executionId) {
      const job = await Execution.findOne({ ...filter, _id: executionId }).select('+sourceCode').session(session).lean();
      if (!job) throw missing();
      return { job: assessmentJobView(job, effective, now, true), serverTime: now, deadlineAt: attempt.deadlineAt };
    }
    const { page, limit } = query;
    const jobs = await Execution.find(filter).sort({ 'assessmentContext.receivedAt': -1, _id: -1 })
      .skip((page - 1) * limit).limit(limit).session(session).lean();
    const totalItems = await Execution.countDocuments(filter).session(session);
    const totalPages = Math.ceil(totalItems / limit);
    return { items: jobs.map((job) => assessmentJobView(job, effective, now)), pagination: {
      page, limit, totalItems, totalPages, hasNextPage: page < totalPages, hasPreviousPage: page > 1,
    }, serverTime: now, deadlineAt: attempt.deadlineAt };
  });
}
