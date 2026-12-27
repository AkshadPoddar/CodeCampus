import { jobStatuses, practiceVerdicts } from '../judge/verdicts.js';
import { assessmentPolicy as policy } from '../../constants/assessmentPolicy.js';
import { institutionError, sameId } from '../institutions/scope.js';
import { attemptDeadline } from './attemptPolicy.js';

export const evidenceStatuses = ['assessable', 'incomplete', 'no-evidence', 'cancelled'];
export const corruptEvidence = () => institutionError(409, 'invalid_transition', 'Assessment evidence is inconsistent.');
export const scoringJobFields = 'userId problemId revision language type operation provider assessmentContext status verdict completedAt totalCases executedCases passedCases comparedCases matchedCases verifiedCases gradingMethod failureReason quotaCode';
const pendingStatuses = ['queued', 'running'];
const simulatedFailures = ['wrong_answer', 'compilation_error', 'runtime_error', 'time_limit_exceeded',
  'memory_limit_exceeded', 'output_limit_exceeded'];
const outputFailures = ['inferred_compilation_error', 'inferred_runtime_error', 'output_limit_exceeded'];
const date = (value) => value instanceof Date && Number.isFinite(+value);
const full = (job, fields) => fields.every((field) => job[field] === job.totalCases);
const byReceipt = (a, b) => +a.assessmentContext.receivedAt - +b.assessmentContext.receivedAt || String(a._id).localeCompare(String(b._id));

export function evidenceKind(job, mode) {
  if (pendingStatuses.includes(job.status)) return 'pending';
  if (job.status !== 'completed' || job.failureReason || job.quotaCode || !date(job.completedAt) ||
      !Number.isInteger(job.totalCases) || job.totalCases <= 0) return 'infrastructure';
  if (mode === 'simulated' && job.provider === 'mock') {
    if (job.verdict === 'accepted' && full(job, ['executedCases', 'passedCases', 'comparedCases', 'matchedCases', 'verifiedCases'])) return 'accepted';
    if (simulatedFailures.includes(job.verdict) && job.executedCases > 0) return 'academic';
  }
  if (mode === 'output-based-practice' && job.provider === 'jdoodle') {
    if (job.verdict === practiceVerdicts[0] && job.gradingMethod === 'output_based' && full(job, ['executedCases', 'comparedCases', 'matchedCases'])) return 'accepted';
    if (job.verdict === practiceVerdicts[1] && job.gradingMethod === 'output_based' && full(job, ['executedCases', 'comparedCases']) &&
        Number.isInteger(job.matchedCases) && job.matchedCases >= 0 && job.matchedCases < job.totalCases) return 'academic';
    if (outputFailures.includes(job.verdict) && job.executedCases > 0) return 'academic';
  }
  // The existing provider cannot attest verified-mode results. Never infer verification.
  return 'infrastructure';
}

function validateJob(job, event, roster, attempt, problem, now) {
  const context = job.assessmentContext;
  if (job.type !== 'submission' || job.operation !== 'submission' || !context ||
      !sameId(job.userId, attempt.studentId) || !sameId(context.attemptId, attempt._id) ||
      !sameId(context.assessmentId, event._id) || !sameId(context.institutionId, event.institutionId) ||
      !sameId(context.rosterId, roster._id) || context.assessmentVersion !== event.publishedVersion ||
      !sameId(context.snapshotId, problem.snapshotId) || !sameId(job.problemId, problem.problemId) || job.revision !== problem.revision ||
      context.gradingMode !== event.gradingMode || job.provider !== event.budget.provider || context.eligibleAtAdmission !== true ||
      job.language !== 'java' || !jobStatuses.includes(job.status) || job.totalCases !== problem.caseCount || !date(context.receivedAt) || !date(context.admittedAt) ||
      context.receivedAt < attempt.startedAt || context.admittedAt < context.receivedAt || context.admittedAt >= attempt.deadlineAt ||
      context.admittedAt > now || (attempt.finishedAt && context.admittedAt > attempt.finishedAt) ||
      (!pendingStatuses.includes(job.status) && (!date(job.completedAt) || job.completedAt < context.admittedAt || job.completedAt > now))) {
    throw corruptEvidence();
  }
  for (const count of ['executedCases', 'passedCases', 'comparedCases', 'matchedCases', 'verifiedCases']) {
    if (job[count] != null && (!Number.isInteger(job[count]) || job[count] < 0 || job[count] > problem.caseCount)) throw corruptEvidence();
  }
  if (job.passedCases > job.executedCases || job.comparedCases > job.executedCases || job.matchedCases > job.comparedCases || job.verifiedCases > job.executedCases) throw corruptEvidence();
  // An explicit accepted verdict in the pinned mode must agree with its complete evidence.
  const claimsAccepted = (event.gradingMode === 'simulated' && job.verdict === 'accepted') ||
    (event.gradingMode === 'output-based-practice' && job.verdict === practiceVerdicts[0]);
  if (claimsAccepted && evidenceKind(job, event.gradingMode) !== 'accepted') throw corruptEvidence();
}

export function scoreAttempt(event, roster, attempt, jobs, now) {
  const cancelled = Boolean(event.cancelledAt || event.status === 'cancelled' || attempt.status === 'cancelled');
  if (!sameId(roster.studentId, attempt.studentId) || !sameId(roster._id, attempt.rosterId) ||
      !sameId(attempt.assessmentId, event._id) || !sameId(attempt.institutionId, event.institutionId) ||
      attempt.assessmentVersion !== event.publishedVersion || roster.publishedVersion !== event.publishedVersion ||
      attempt.gradingMode !== event.gradingMode || !date(attempt.startedAt) || !date(attempt.deadlineAt) ||
      attempt.startedAt < event.startAt || attempt.deadlineAt <= attempt.startedAt || +attempt.deadlineAt !== +attemptDeadline(event, attempt.startedAt) ||
      attempt.startedAt > now || (attempt.status !== 'in-progress' && (!date(attempt.finishedAt) || attempt.finishedAt < attempt.startedAt ||
        attempt.finishedAt > now || attempt.finishedAt > attempt.deadlineAt)) || !event.budget ||
      event.scoringPolicy !== policy.scoringPolicy || event.problems.length === 0 || event.problems.length > policy.maxProblems ||
      event.maximumScore !== event.problems.reduce((sum, problem) => sum + problem.points, 0)) throw corruptEvidence();
  const problems = event.problems.map((problem) => {
    const selected = jobs.filter((job) => sameId(job.assessmentContext?.snapshotId, problem.snapshotId)).sort(byReceipt);
    const admission = attempt.admissions.find((row) => sameId(row.snapshotId, problem.snapshotId));
    if (!admission || selected.length !== admission.submissions || selected.length > event.submissionsPerProblem ||
        !Number.isInteger(problem.points) || problem.points < 1 || problem.points > policy.maxPoints) throw corruptEvidence();
    for (const job of selected) validateJob(job, event, roster, attempt, problem, now);
    const outcomes = selected.map((job) => ({ job, kind: evidenceKind(job, event.gradingMode) }));
    const first = outcomes.find(({ kind }) => kind === 'accepted')?.job;
    const academic = outcomes.filter(({ kind }) => ['accepted', 'academic'].includes(kind));
    const infrastructureFailureCount = outcomes.filter(({ kind }) => kind === 'infrastructure').length;
    const pending = outcomes.some(({ kind }) => kind === 'pending');
    const evidenceStatus = cancelled ? 'cancelled' : pending ? 'pending' : first ? 'assessable' : infrastructureFailureCount ? 'incomplete'
      : academic.length ? 'assessable' : 'no-evidence';
    const verdict = first?.verdict ?? academic.at(-1)?.job.verdict ?? outcomes.filter(({ kind }) => kind === 'infrastructure').at(-1)?.job.verdict;
    return { problemId: problem.problemId, snapshotId: problem.snapshotId, title: problem.title, revision: problem.revision,
      points: problem.points, earnedPoints: first && !cancelled ? problem.points : 0, attempted: academic.length > 0,
      admittedCount: selected.length, eligibleCount: academic.length, infrastructureFailureCount, evidenceStatus,
      ...(first && { firstAcceptedExecutionId: first._id, firstAcceptedReceivedAt: first.assessmentContext.receivedAt }),
      ...(verdict && { permittedVerdict: verdict }) };
  });
  const admittedCount = problems.reduce((sum, row) => sum + row.admittedCount, 0);
  if (admittedCount !== jobs.length) throw corruptEvidence();
  const knownPoints = problems.reduce((sum, row) => sum + row.earnedPoints, 0);
  const evidenceStatus = cancelled ? 'cancelled' : problems.some((row) => row.evidenceStatus === 'pending') ? 'pending'
    : problems.some((row) => row.evidenceStatus === 'incomplete') ? 'incomplete'
      : problems.some((row) => row.attempted) ? 'assessable' : 'no-evidence';
  const totalScore = evidenceStatus === 'assessable' ? knownPoints : null;
  return { institutionId: event.institutionId, assessmentId: event._id, assessmentVersion: event.publishedVersion,
    attemptId: attempt._id, studentId: attempt.studentId, rosterId: roster._id, displayName: roster.displayName,
    gradingMode: event.gradingMode, scoringVersion: policy.scoringPolicy, attemptStatus: attempt.status,
    startedAt: attempt.startedAt, deadlineAt: attempt.deadlineAt, finishedAt: attempt.finishedAt, evidenceStatus,
    maximumScore: event.maximumScore, knownPoints, totalScore, percentage: totalScore === null ? null : Math.round(totalScore * 10000 / event.maximumScore) / 100,
    solvedCount: problems.filter((row) => row.earnedPoints > 0).length, attemptedCount: problems.filter((row) => row.attempted).length,
    admittedCount, infrastructureFailureCount: problems.reduce((sum, row) => sum + row.infrastructureFailureCount, 0), problems,
    elapsedMs: totalScore > 0 ? Math.max(...problems.filter((row) => row.earnedPoints > 0).map((row) => +row.firstAcceptedReceivedAt)) - +attempt.startedAt : null,
    rank: null };
}

export function compareResults(a, b) {
  return (a.rank ?? Infinity) - (b.rank ?? Infinity) || String(a.studentId).localeCompare(String(b.studentId)) || String(a.attemptId).localeCompare(String(b.attemptId));
}

export function rankResults(rows) {
  const ranked = rows.map((row) => ({ ...row, rank: null }));
  const rankable = ranked.filter((row) => row.evidenceStatus === 'assessable').sort((a, b) =>
    b.totalScore - a.totalScore || (a.elapsedMs ?? 0) - (b.elapsedMs ?? 0) || String(a.studentId).localeCompare(String(b.studentId)));
  let previous;
  for (const [index, row] of rankable.entries()) {
    row.rank = previous && row.totalScore === previous.totalScore && row.elapsedMs === previous.elapsedMs ? previous.rank : index + 1;
    previous = row;
  }
  return ranked.sort(compareResults);
}
