import { Assessment } from '../../models/assessment.model.js';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../../models/assessmentAttempt.model.js';
import { AssessmentResult } from '../../models/assessmentResult.model.js';
import { InstitutionalAudit } from '../../models/institutionalAudit.model.js';
import { Execution } from '../../models/execution.model.js';
import { assessmentPolicy as policy, boardVisible, resultVisible } from '../../constants/assessmentPolicy.js';
import { auditChange, checkVersion, institutionError, lifecycle, lockInstitution, missing, readSnapshot, sameId, scopedRead } from '../institutions/scope.js';
import { readAssessment } from './authoring.js';
import { assessmentTransaction } from './lifecycle.js';
import { loadParticipation, ownedParticipation, stateFor, serverClock } from './participation.js';
import { inspectRoster, releaseAssessmentHolds } from './holds.js';
import { verifiedSnapshot } from './snapshots.js';
import { settleExpiredExecutions } from '../judge/queue.js';
import { compareResults, corruptEvidence, rankResults, scoreAttempt } from './scoring.js';

const jobCap = policy.maxParticipants * policy.maxProblems * 3;
const eventJobCap = policy.maxParticipants * policy.maxProblems * 5;
const activeStatuses = ['queued', 'running'];
const eventJobs = (event) => ({ 'assessmentContext.assessmentId': event._id });
const pendingError = () => institutionError(409, 'results_pending', 'Assessment executions are still pending.');
const closed = (event, now) => event.status === 'cancelled' || (event.status === 'published' && event.endAt <= now);

async function checkExecutionAccounting(event, session) {
  const jobs = await Execution.find(eventJobs(event)).select('status +reserved +inFlight')
    .limit(eventJobCap + 1).session(session).lean();
  if (jobs.length > eventJobCap || jobs.some((job) => !Number.isSafeInteger(job.reserved) || job.reserved < 0 ||
      typeof job.inFlight !== 'boolean' || (!activeStatuses.includes(job.status) && (job.reserved !== 0 || job.inFlight)))) throw corruptEvidence();
  return jobs.some(({ status }) => activeStatuses.includes(status));
}

async function provisionalRows(event, now, session) {
  if (!event.publishedVersion || !['published', 'cancelled'].includes(event.status)) throw lifecycle('The assessment has no published roster.');
  const roster = await AssessmentRoster.find({ assessmentId: event._id, institutionId: event.institutionId }).limit(policy.maxParticipants + 1).session(session).lean();
  if (roster.length !== event.eligibleCount || roster.length > policy.maxParticipants) throw corruptEvidence();
  const states = await inspectRoster(roster, now, session);
  const attempts = states.filter(({ effective }) => effective);
  if (attempts.length !== await AssessmentAttempt.countDocuments({ assessmentId: event._id }).session(session)) throw corruptEvidence();
  const jobs = await Execution.find({ ...eventJobs(event), type: 'submission' }).limit(jobCap + 1)
    .select('userId problemId revision language type operation provider assessmentContext status verdict completedAt totalCases executedCases passedCases comparedCases matchedCases verifiedCases gradingMethod failureReason quotaCode')
    .session(session).lean();
  if (jobs.length > jobCap) throw corruptEvidence();
  const byAttempt = new Map(attempts.map(({ effective }) => [String(effective._id), []]));
  for (const job of jobs) {
    const selected = byAttempt.get(String(job.assessmentContext?.attemptId));
    if (!selected) throw corruptEvidence();
    selected.push(job);
  }
  const rows = attempts.map(({ row, effective }) => scoreAttempt(event, row, effective, byAttempt.get(String(effective._id)), now));
  return { rows: rankResults(rows), pendingSubmissionCount: jobs.filter(({ status }) => activeStatuses.includes(status)).length };
}

async function storedRows(event, session) {
  const rows = await AssessmentResult.find({ assessmentId: event._id, institutionId: event.institutionId }).limit(policy.maxParticipants + 1).session(session).lean();
  if (rows.length > policy.maxParticipants || rows.length !== await AssessmentAttempt.countDocuments({ assessmentId: event._id }).session(session) ||
      rows.some((row) => row.assessmentVersion !== event.publishedVersion || row.gradingMode !== event.gradingMode)) throw corruptEvidence();
  return rows.sort(compareResults);
}

async function resultRows(event, now, session) {
  if (event.resultState === 'finalized') return { rows: await storedRows(event, session), resultStatus: 'finalized', pendingSubmissionCount: 0 };
  return { ...await provisionalRows(event, now, session), resultStatus: 'provisional' };
}

async function committedVersion(event, action, session) {
  const records = await InstitutionalAudit.find({ institutionId: event.institutionId, resourceType: 'assessment', resourceId: event._id, action })
    .select('beforeVersion afterVersion').limit(2).session(session).lean();
  if (records.length !== 1) throw corruptEvidence();
  const { beforeVersion, afterVersion } = records[0];
  if (!Number.isSafeInteger(beforeVersion) || !Number.isSafeInteger(afterVersion) ||
      beforeVersion < event.publishedVersion || afterVersion !== beforeVersion + 1 || afterVersion > event.version) throw corruptEvidence();
  return afterVersion;
}

export async function finalizeAssessment(actor, institutionId, assessmentId, body, clock = serverClock) {
  const result = await assessmentTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session, { active: actor.role !== 'admin' });
    const event = await readAssessment(institution._id, assessmentId, session);
    const now = clock();
    if (event.resultState === 'finalized') return { resultStatus: 'finalized', finalizedAt: event.finalizedAt,
      resultCount: (await storedRows(event, session)).length, version: await committedVersion(event, 'assessment-finalized', session) };
    checkVersion(event, body.version);
    if (!closed(event, now)) throw lifecycle('Only a closed or cancelled assessment can be finalized.');
    for (const problem of event.problems) {
      try { await verifiedSnapshot(problem, session); }
      catch (error) { if (error.publicCode === 'assessment_content_unavailable') throw corruptEvidence(); throw error; }
    }
    await checkExecutionAccounting(event, session);
    await releaseAssessmentHolds(event._id, session, now);
    await settleExpiredExecutions(now, session, eventJobs(event), eventJobCap);
    if (await checkExecutionAccounting(event, session)) return { pending: true };
    const { rows } = await provisionalRows(event, now, session);
    if (rows.some(({ attemptStatus, evidenceStatus }) => attemptStatus === 'in-progress' || evidenceStatus === 'pending')) throw corruptEvidence();
    if (await AssessmentResult.exists({ assessmentId: event._id }).session(session)) throw corruptEvidence();
    if (rows.length) await AssessmentResult.insertMany(rows.map((row) => ({ ...row, finalizedAt: now, createdAt: now })), { session });
    const updated = await Assessment.findOneAndUpdate({ _id: event._id, institutionId: institution._id, version: event.version, resultState: 'pending' },
      { $set: { resultState: 'finalized', finalizedAt: now, finalizedBy: actor.id, updatedBy: actor.id }, $inc: { version: 1 } },
      { session, returnDocument: 'after', runValidators: true }).lean();
    if (!updated) throw corruptEvidence();
    await auditChange(actor, institution._id, 'assessment-finalized', 'assessment', event, updated, session, { changedFields: ['resultState', 'finalizedAt'] });
    return { resultStatus: 'finalized', finalizedAt: now, resultCount: rows.length, version: updated.version };
  });
  // Commit legitimate expiry/hold recovery even if another admitted job still needs the worker.
  if (result.pending) throw pendingError();
  return result;
}

export function releaseResults(actor, institutionId, assessmentId, body, clock = serverClock) {
  return assessmentTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session, { active: actor.role !== 'admin' });
    const event = await readAssessment(institution._id, assessmentId, session);
    if (event.releasedAt) return { resultStatus: 'finalized', releasedAt: event.releasedAt,
      version: await committedVersion(event, 'assessment-results-released', session) };
    checkVersion(event, body.version);
    if (event.resultState !== 'finalized') throw pendingError();
    if (event.resultVisibility !== 'manual-release' && event.leaderboardVisibility !== 'after-release') throw lifecycle('This assessment uses automatic release.');
    const now = clock();
    const updated = await Assessment.findOneAndUpdate({ _id: event._id, institutionId: institution._id, version: event.version, releasedAt: null },
      { $set: { releasedAt: now, releasedBy: actor.id, updatedBy: actor.id }, $inc: { version: 1 } },
      { session, returnDocument: 'after', runValidators: true }).lean();
    if (!updated) throw corruptEvidence();
    await auditChange(actor, institution._id, 'assessment-results-released', 'assessment', event, updated, session, { changedFields: ['releasedAt'] });
    return { resultStatus: 'finalized', releasedAt: now, version: updated.version };
  });
}

function page(items, { page, limit }) {
  const totalItems = items.length, totalPages = Math.ceil(totalItems / limit);
  return { items: items.slice((page - 1) * limit, page * limit), pagination: { page, limit, totalItems, totalPages,
    hasNextPage: page < totalPages, hasPreviousPage: page > 1 } };
}

function resultView(row, event, now, resultStatus, showRank = true) {
  const { attemptStatus, evidenceStatus, gradingMode, scoringVersion, maximumScore, knownPoints, totalScore, percentage,
    solvedCount, attemptedCount, admittedCount, infrastructureFailureCount, startedAt, deadlineAt, finishedAt, elapsedMs } = row;
  return { assessmentId: String(row.assessmentId), attemptId: String(row.attemptId), title: event.title, attemptStatus, resultStatus,
    evidenceStatus, gradingMode, scoringVersion, maximumScore, knownPoints, totalScore, percentage, solvedCount, attemptedCount,
    admittedCount, infrastructureFailureCount, startedAt, deadlineAt, finishedAt, elapsedMs, rank: showRank ? row.rank : null,
    problems: row.problems.map(({ problemId, snapshotId, title, revision, points, earnedPoints, attempted, admittedCount, eligibleCount,
      infrastructureFailureCount, evidenceStatus, firstAcceptedExecutionId, firstAcceptedReceivedAt, permittedVerdict }) => ({
      problemId: String(problemId), snapshotId: String(snapshotId), title, revision, points, earnedPoints, attempted, admittedCount,
      eligibleCount, infrastructureFailureCount, evidenceStatus, ...(firstAcceptedExecutionId && { firstAcceptedExecutionId: String(firstAcceptedExecutionId), firstAcceptedReceivedAt }),
      ...(permittedVerdict && { permittedVerdict }),
    })), finalizedAt: row.finalizedAt ?? null, releasedAt: event.releasedAt ?? null, serverTime: now };
}

export function listResults(actor, institutionId, assessmentId, query, clock = serverClock) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const event = await readAssessment(institution._id, assessmentId, session);
    const now = clock();
    const { rows, resultStatus, pendingSubmissionCount } = await resultRows(event, now, session);
    const filtered = rows.filter((row) => (!query.evidenceStatus || row.evidenceStatus === query.evidenceStatus) &&
      (!query.attemptStatus || row.attemptStatus === query.attemptStatus));
    return { ...page(filtered.map((row) => ({ ...resultView(row, event, now, resultStatus), studentId: String(row.studentId), displayName: row.displayName })), query),
      resultStatus, pendingSubmissionCount, serverTime: now };
  });
}

function boardRow(row, resultStatus, studentId) {
  const { displayName, rank, totalScore, maximumScore, percentage, solvedCount, elapsedMs, gradingMode, evidenceStatus } = row;
  return { displayName, rank, totalScore, maximumScore, percentage, solvedCount, elapsedMs, gradingMode, evidenceStatus, resultStatus,
    ...(studentId ? { isSelf: sameId(row.studentId, studentId) } : { studentId: String(row.studentId) }) };
}

function board(rows, event, query, resultStatus, now, studentId) {
  const ranked = rows.filter((row) => row.rank != null);
  const excludedCounts = { pending: 0, incomplete: 0, noEvidence: 0, cancelled: 0, notStarted: event.eligibleCount - rows.length };
  for (const row of rows.filter((item) => item.rank == null)) excludedCounts[row.evidenceStatus === 'no-evidence' ? 'noEvidence' : row.evidenceStatus] += 1;
  const items = ranked.map((row) => boardRow(row, resultStatus, studentId));
  return { ...page(items, query), resultStatus, excludedCounts, ...(studentId && { selfPosition: items.find((row) => row.isSelf) ?? null }), serverTime: now };
}

export function staffLeaderboard(actor, institutionId, assessmentId, query, clock = serverClock) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const event = await readAssessment(institution._id, assessmentId, session);
    const now = clock();
    const { rows, resultStatus } = await resultRows(event, now, session);
    return board(rows, event, query, resultStatus, now);
  });
}

function eligibleBoard(state) {
  return !state.reason && !state.row.withdrawnAt && ['submitted', 'expired'].includes(state.effective?.status);
}

export function ownResult(actor, attemptId, clock = serverClock) {
  return readSnapshot(actor, async (session) => {
    const { event, roster, attempt } = await ownedParticipation(actor.id, attemptId, session);
    const now = clock();
    if (!resultVisible(event)) return { resultStatus: event.resultState === 'finalized' ? 'unreleased' : 'pending', available: false, serverTime: now };
    const row = await AssessmentResult.findOne({ attemptId: attempt._id, studentId: actor.id, assessmentId: event._id, rosterId: roster._id }).session(session).lean();
    if (!row) throw corruptEvidence();
    // Own historical rank follows the release policy; current eligibility gates board access separately.
    const showRank = boardVisible(event);
    return { resultStatus: 'finalized', available: true, result: resultView(row, event, now, 'finalized', showRank), serverTime: now };
  });
}

export function studentLeaderboard(actor, assessmentId, query, clock = serverClock) {
  return readSnapshot(actor, async (session) => {
    const { event, roster } = await loadParticipation(actor.id, assessmentId, session);
    const now = clock();
    if (event.leaderboardVisibility === 'hidden') throw institutionError(403, 'leaderboard_hidden', 'The leaderboard is hidden.');
    if (!boardVisible(event)) throw institutionError(409, 'results_unreleased', 'The leaderboard is not released.');
    if (!eligibleBoard(await stateFor(roster, now, session))) throw institutionError(403, 'membership_required', 'Current assessment eligibility is required.');
    return board(await storedRows(event, session), event, query, 'finalized', now, actor.id);
  });
}
