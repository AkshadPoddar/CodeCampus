import { Assessment } from '../../models/assessment.model.js';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../../models/assessmentAttempt.model.js';
import { Institution } from '../../models/institution.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { Execution, JudgeUsage } from '../../models/execution.model.js';
import { assessmentAvailability, resultVisible } from '../../constants/assessmentPolicy.js';
import { lockAccount, lockInstitution, missing, institutionError, oid, pageRows, readSnapshot, scopedRead, sameId } from '../institutions/scope.js';
import { assessmentTransaction } from './lifecycle.js';
import { budgetWindow, spentCredits } from '../judge/budget.js';
import { configFingerprint, jobServiceMs } from './capacity.js';
import { inspectRoster, releaseHold, settleRosterState } from './holds.js';
import { attemptDeadline } from './attemptPolicy.js';
import { verifiedSnapshot } from './snapshots.js';

const held = '+budgetKey +holdRemaining';
export const assessmentError = (code, message, status = 409) => institutionError(status, code, message);
export const serverClock = () => new Date();
const jobActive = ['queued', 'running'];

export async function loadParticipation(studentId, assessmentId, session) {
  const roster = await AssessmentRoster.findOne({ studentId, assessmentId }).select(held).session(session).lean();
  if (!roster) throw missing();
  const event = await Assessment.findOne({ _id: assessmentId, institutionId: roster.institutionId, publishedVersion: roster.publishedVersion })
    .select('+budget').session(session).lean();
  if (!event) throw missing();
  return { roster, event };
}

export async function ownedParticipation(studentId, attemptId, session) {
  const attempt = await AssessmentAttempt.findOne({ _id: attemptId, studentId }).session(session).lean();
  if (!attempt) throw missing();
  const { roster, event } = await loadParticipation(studentId, attempt.assessmentId, session);
  if (!sameId(attempt.rosterId, roster._id) || !sameId(attempt.institutionId, event.institutionId) ||
      attempt.assessmentVersion !== roster.publishedVersion || attempt.gradingMode !== event.gradingMode) throw missing();
  return { attempt, roster, event };
}

export async function lockParticipation(actor, institutionId, session) {
  await lockInstitution(institutionId, actor, session, { active: false });
  await lockAccount(actor.id, 'student', session);
}

export async function stateFor(roster, now, session) {
  return (await inspectRoster([roster], now, session))[0];
}

export function requireActive(state) {
  const { effective, reason } = state;
  if (!effective) throw missing();
  if (effective.status === 'expired') throw assessmentError('attempt_expired', 'The assessment deadline has passed.');
  if (effective.status === 'cancelled') throw assessmentError('attempt_cancelled', 'The assessment attempt is cancelled.');
  if (effective.status === 'submitted') throw assessmentError('attempt_finished', 'The assessment attempt is finished.');
  if (reason) throw assessmentError('eligibility_changed', 'Assessment eligibility changed.');
}

export function checkMode(event, config, environment) {
  if (event.gradingMode !== 'simulated' || config.provider !== 'mock' || !config.worker ||
      !['development', 'test'].includes(environment) ||
      event.budget?.configurationFingerprint !== configFingerprint(config)) {
    throw assessmentError('grading_mode_unavailable', 'Assessment grading mode is unavailable.');
  }
}

export async function checkCapacity(event, roster, count, studentId, config, now, session) {
  const window = budgetWindow(config.provider, now);
  const global = await JudgeUsage.findById(window.key).session(session).lean();
  const user = await JudgeUsage.findById(window.key + ':' + studentId).session(session).lean();
  if (roster.budgetKey !== window.key || event.budget.windowKey !== window.key ||
      roster.holdRemaining < count || !global || !user || global.blocked || user.blocked ||
      global.reserved < count || user.reserved < count ||
      global.reserved + spentCredits(global) > config.dailyCredits || user.reserved + spentCredits(user) > config.userCredits) {
    throw assessmentError('capacity_unavailable', 'Assessment capacity is unavailable.');
  }
  const jobs = await Execution.find({ status: { $in: jobActive } }).select('userId status +leaseExpiresAt')
    .limit(config.pending + config.concurrent + 1).session(session).lean();
  if (jobs.some((job) => sameId(job.userId, studentId))) throw assessmentError('active_execution', 'Wait for your current execution to finish.');
  if (jobs.filter(({ status }) => status === 'queued').length >= config.pending ||
      jobs.filter(({ status }) => status === 'running').length > config.concurrent) {
    throw assessmentError('execution_queue_full', 'The execution queue is full.', 429);
  }
  const wait = jobs.reduce((sum, job) => sum + (job.status === 'running'
    ? Math.max(0, (job.leaseExpiresAt ?? new Date(+now + config.jobMs)) - now) : config.jobMs), 0);
  const service = jobServiceMs(count, config);
  if (service >= config.jobMs || wait >= config.jobMs || +now + wait + service + config.requestMs + 5000 > +window.end) {
    throw assessmentError('capacity_unavailable', 'Assessment execution cannot fit within the safe queue window.');
  }
  return window;
}

export async function attemptView(attempt, event, now, session) {
  const view = { id: String(attempt._id), assessmentId: String(event._id), title: event.title,
    assessmentVersion: attempt.assessmentVersion, status: attempt.status, startedAt: attempt.startedAt,
    deadlineAt: attempt.deadlineAt, finishedAt: attempt.finishedAt, serverTime: now, gradingMode: attempt.gradingMode,
    remainingMs: attempt.status === 'in-progress' ? Math.max(0, attempt.deadlineAt - now) : 0, resultStatus: event.resultState };
  if (attempt.status !== 'in-progress') return view;
  const jobs = await Execution.find({ 'assessmentContext.attemptId': attempt._id, userId: attempt.studentId })
    .select('assessmentContext type status verdict').sort({ createdAt: -1, _id: -1 }).limit(25).session(session).lean();
  view.problems = event.problems.map((problem) => {
    const admitted = attempt.admissions.find(({ snapshotId }) => sameId(snapshotId, problem.snapshotId));
    const relevant = jobs.filter(({ assessmentContext }) => sameId(assessmentContext.snapshotId, problem.snapshotId));
    const submitted = relevant.filter(({ type }) => type === 'submission');
    return { problemId: String(problem.problemId), snapshotId: String(problem.snapshotId), revision: problem.revision,
      order: problem.order, title: problem.title, points: problem.points,
      submissionsRemaining: event.submissionsPerProblem - admitted.submissions, sampleRunsRemaining: event.sampleRunsPerProblem - admitted.sampleRuns,
      ...(relevant[0] && { jobStatus: relevant[0].status }),
      completionIndicator: submitted.some(({ verdict, status }) => status === 'completed' && verdict === 'accepted') ? 'accepted'
        : admitted.submissions ? 'attempted' : 'unattempted' };
  });
  return view;
}

export function startAttempt(actor, assessmentId, config, environment, clock = serverClock) {
  return assessmentTransaction(async (session) => {
    const initial = await loadParticipation(actor.id, assessmentId, session);
    await lockParticipation(actor, initial.event.institutionId, session);
    const { roster, event } = await loadParticipation(actor.id, assessmentId, session);
    const now = clock();
    const state = await stateFor(roster, now, session);
    if (state.attempt) {
      const attempt = await settleRosterState(state, now, session);
      return { created: false, attempt: await attemptView(attempt, event, now, session), serverTime: now };
    }
    if (event.status !== 'published' || now >= event.endAt) throw assessmentError('assessment_closed', 'The assessment is closed.');
    if (state.reason || roster.withdrawnAt) throw assessmentError('eligibility_changed', 'Assessment eligibility changed.');
    if (now < event.startAt) throw assessmentError('assessment_not_started', 'The assessment has not started.');
    checkMode(event, config, environment);
    for (const problem of event.problems) await verifiedSnapshot(problem, session);
    const others = await AssessmentAttempt.find({ studentId: actor.id, status: 'in-progress', deadlineAt: { $gt: now } })
      .limit(2).session(session).lean();
    for (const other of others) {
      const existing = await AssessmentRoster.findById(other.rosterId).select(held).session(session).lean();
      if (existing && (await stateFor(existing, now, session)).effective?.status === 'in-progress') {
        throw assessmentError('active_attempt', 'Finish your current assessment first.');
      }
    }
    await checkCapacity(event, roster, Math.max(...event.problems.map(({ caseCount }) => caseCount)), actor.id, config, now, session);
    const startedAt = clock();
    if (startedAt < event.startAt || startedAt >= event.endAt) throw assessmentError('assessment_closed', 'The assessment is closed.');
    const [attempt] = await AssessmentAttempt.create([{ assessmentId: event._id, institutionId: event.institutionId,
      studentId: roster.studentId, rosterId: roster._id, assessmentVersion: event.publishedVersion,
      startedAt, deadlineAt: attemptDeadline(event, startedAt), gradingMode: event.gradingMode,
      admissions: event.problems.map(({ snapshotId }) => ({ snapshotId, submissions: 0, sampleRuns: 0 })) }], { session });
    return { created: true, attempt: await attemptView(attempt.toObject(), event, startedAt, session), serverTime: startedAt };
  });
}

export function getAttempt(actor, attemptId, clock = serverClock) {
  return readSnapshot(actor, async (session) => {
    const { event, roster } = await ownedParticipation(actor.id, attemptId, session);
    const now = clock();
    return { attempt: await attemptView((await stateFor(roster, now, session)).effective, event, now, session), serverTime: now };
  });
}

export function finishAttempt(actor, attemptId, clock = serverClock) {
  return assessmentTransaction(async (session) => {
    const initial = await ownedParticipation(actor.id, attemptId, session);
    await lockParticipation(actor, initial.event.institutionId, session);
    const { event, roster } = await ownedParticipation(actor.id, attemptId, session);
    const now = clock();
    let attempt = await settleRosterState(await stateFor(roster, now, session), now, session);
    if (attempt.status === 'in-progress') {
      attempt = await AssessmentAttempt.findOneAndUpdate({ _id: attempt._id, status: 'in-progress', version: attempt.version },
        { $set: { status: 'submitted', finishedAt: now, closureReason: 'manual-finish' }, $inc: { version: 1 } },
        { session, returnDocument: 'after' }).lean();
      await releaseHold(roster, session, now);
    }
    const pendingSubmissionCount = await Execution.countDocuments({ userId: actor.id, 'assessmentContext.attemptId': attempt._id,
      type: 'submission', status: { $in: jobActive } }).session(session);
    return { attempt: await attemptView(attempt, event, now, session), serverTime: now, pendingSubmissionCount };
  });
}

function card(event, state, now) {
  const { effective, reason, row } = state;
  let availability = event.cancelledAt ? 'cancelled' : event.status === 'archived' ? 'closed' : assessmentAvailability(event, now);
  if (availability !== 'cancelled' && effective) availability = effective.status === 'in-progress' ? 'ongoing' : 'completed';
  return { id: String(event._id), institutionId: String(event.institutionId), title: event.title, type: event.type, status: event.status,
    availability, description: event.description, startAt: event.startAt, endAt: event.endAt, durationMinutes: event.durationMinutes,
    problemCount: event.problemCount, maximumScore: event.maximumScore, gradingMode: event.gradingMode,
    resultVisibility: event.resultVisibility, leaderboardVisibility: event.leaderboardVisibility, resultStatus: event.resultState,
    serverTime: now, eligibility: { eligible: !reason && !row.withdrawnAt, ...(reason && { reason }) },
    ...(effective && { attempt: { id: String(effective._id), status: effective.status, deadlineAt: effective.deadlineAt } }) };
}

export function getAssessmentDetail(actor, assessmentId, clock = serverClock) {
  return readSnapshot(actor, async (session) => {
    const { roster, event } = await loadParticipation(actor.id, assessmentId, session);
    const now = clock();
    const summary = card(event, await stateFor(roster, now, session), now);
    return { assessment: { ...summary, instructions: event.instructions, languages: event.languages, scoringPolicy: event.scoringPolicy,
      submissionsPerProblem: event.submissionsPerProblem, sampleRunsPerProblem: event.sampleRunsPerProblem,
      resultAvailable: Boolean(summary.attempt && resultVisible(event)) }, serverTime: now };
  });
}

export function discoverAssessments(actor, query, clock = serverClock) {
  return readSnapshot(actor, async (session) => {
    const now = clock();
    const match = { studentId: oid(actor.id), ...(query.institutionId && { institutionId: oid(query.institutionId) }) };
    const pipeline = [
      { $match: match },
      { $lookup: { from: Assessment.collection.name, localField: 'assessmentId', foreignField: '_id', as: 'event' } },
      { $unwind: '$event' },
      { $match: { 'event.publishedVersion': { $ne: null }, ...(query.type && { 'event.type': query.type }) } },
      { $lookup: { from: AssessmentAttempt.collection.name, let: { eventId: '$assessmentId', owner: '$studentId' }, as: 'attempt',
        pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$assessmentId', '$$eventId'] }, { $eq: ['$studentId', '$$owner'] }] } } },
          { $project: { status: 1, deadlineAt: 1 } }] } },
      { $lookup: { from: Institution.collection.name, localField: 'institutionId', foreignField: '_id', as: 'institution', pipeline: [{ $project: { status: 1 } }] } },
      { $lookup: { from: InstitutionMembership.collection.name, localField: 'membershipId', foreignField: '_id', as: 'approval',
        pipeline: [{ $project: { status: 1, generation: 1, institutionId: 1, userId: 1, membershipRole: 1 } }] } },
      { $set: { attempt: { $first: '$attempt' }, institution: { $first: '$institution' }, approval: { $first: '$approval' } } },
      { $set: { availability: { $switch: { branches: [
        { case: { $or: [{ $eq: ['$event.status', 'cancelled'] }, { $ne: [{ $ifNull: ['$event.cancelledAt', null] }, null] }] }, then: 'cancelled' },
        { case: { $and: [{ $eq: ['$attempt.status', 'in-progress'] }, { $gt: ['$attempt.deadlineAt', now] },
          { $eq: ['$withdrawnAt', null] }, { $eq: ['$institution.status', 'active'] }, { $eq: ['$approval.status', 'approved'] },
          { $eq: ['$approval.generation', '$membershipGeneration'] }, { $eq: ['$approval.institutionId', '$institutionId'] },
          { $eq: ['$approval.userId', '$studentId'] }, { $eq: ['$approval.membershipRole', 'student'] }] }, then: 'ongoing' },
        { case: { $ne: [{ $ifNull: ['$attempt', null] }, null] }, then: 'completed' },
        { case: { $gt: ['$event.startAt', now] }, then: 'upcoming' },
        { case: { $gt: ['$event.endAt', now] }, then: 'available' },
      ], default: 'closed' } } } },
      ...(query.availability ? [{ $match: { availability: query.availability } }] : []),
    ];
    const result = await pageRows(AssessmentRoster, pipeline, { 'event.startAt': 1, _id: 1 }, query, session);
    const states = await inspectRoster(result.items, now, session);
    return { items: result.items.map((row, index) => card(row.event, states[index], now)), pagination: result.pagination, serverTime: now };
  });
}

export function listParticipants(actor, institutionId, assessmentId, query, clock = serverClock) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const event = await Assessment.findOne({ _id: assessmentId, institutionId: institution._id }).session(session).lean();
    if (!event) throw missing();
    const now = clock();
    const rows = await AssessmentRoster.find({ assessmentId: event._id, institutionId: institution._id })
      .sort({ displayName: 1, _id: 1 }).limit(21).session(session).lean();
    if (rows.length > 20) throw new Error('assessment_roster_limit');
    const states = await inspectRoster(rows, now, session);
    const items = states.map(({ row, effective, withdrawal }) => ({
      studentId: String(row.studentId), displayName: row.displayName, eligibilityStatus: withdrawal || row.withdrawnAt ? 'withdrawn' : 'eligible',
      withdrawnAt: row.withdrawnAt, ...(effective && { attemptId: String(effective._id), attemptStatus: effective.status }),
    })).filter((item) => !query.status || (query.status === 'withdrawn' ? item.eligibilityStatus === 'withdrawn'
      : query.status === 'not-started' ? !item.attemptId && item.eligibilityStatus === 'eligible' : item.attemptStatus === query.status));
    const { page, limit } = query;
    const totalItems = items.length, totalPages = Math.ceil(totalItems / limit);
    return { items: items.slice((page - 1) * limit, page * limit), pagination: { page, limit, totalItems, totalPages,
      hasNextPage: page < totalPages, hasPreviousPage: page > 1 } };
  });
}
