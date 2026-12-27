import mongoose from 'mongoose';
import { createHash } from 'node:crypto';
import { successfulVerdicts } from '../../constants/analyticsPolicy.js';
import { revisionPolicy as policy } from '../../constants/revisionPolicy.js';
import { Execution } from '../../models/execution.model.js';
import { Problem } from '../../models/problem.model.js';
import { RevisionReview } from '../../models/revisionReview.model.js';
import { RevisionSchedule } from '../../models/revisionSchedule.model.js';
import { User } from '../../models/user.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { eligiblePracticeMatch, revisionDatabaseOptions, revisionReadOptions } from './completions.js';
import { availableProblemMatch, publicProblemProjection, reviewDto, reviewProjection, scheduleDto } from './dto.js';
import { ensureRevisionIndexes } from './schedules.js';
import { reviewTransition } from './scheduling.js';
import { resolveCalendar } from '../planning/calendar.js';

let reviewIndexes;
export function ensureReviewIndexes() {
  reviewIndexes ??= RevisionReview.createIndexes(revisionDatabaseOptions).catch((error) => {
    reviewIndexes = undefined;
    throw error;
  });
  return reviewIndexes;
}

function conflict(code, message) {
  const error = new ApiError(409, message);
  error.publicCode = code;
  return error;
}

export function reviewFingerprint(revisionId, body) {
  return createHash('sha256').update(JSON.stringify([
    String(revisionId).toLowerCase(), body.expectedVersion, body.outcome, body.reviewType,
    body.submissionId?.toLowerCase() ?? null, (body.notes ?? '').trim(),
  ])).digest('hex');
}

function readOptions(session) {
  return { ...(session ? { session } : revisionReadOptions), maxTimeMS: policy.operationTimeoutMs };
}

async function requireActiveStudent(studentId, session) {
  const student = await User.collection.findOne({ _id: studentId, role: 'student', isActive: true }, {
    ...readOptions(session), projection: { practicePreferences: 1, planningCalendar: 1 },
  });
  if (!student) throw new ApiError(403, 'Active student account required');
  return student;
}

async function readOwnSchedule(studentId, revisionId, session) {
  const schedule = await RevisionSchedule.collection.findOne({ _id: revisionId, studentId }, readOptions(session));
  if (!schedule) throw new ApiError(404, 'Revision schedule not found');
  return schedule;
}

function readProblem(problemId, session) {
  return Problem.collection.findOne({ _id: problemId, ...availableProblemMatch }, {
    ...readOptions(session), projection: { ...publicProblemProjection, revision: 1 },
  });
}

function readReviewByKey(studentId, key, session) {
  return RevisionReview.collection.findOne({ studentId, idempotencyKey: key }, {
    ...readOptions(session), projection: { ...reviewProjection, fingerprint: 1 },
  });
}

async function replayReview(existing, fingerprint, studentId, revisionId, now, session) {
  if (existing.fingerprint !== fingerprint) {
    throw conflict('revision_idempotency_conflict', 'This idempotency key belongs to a different review');
  }
  const schedule = await readOwnSchedule(studentId, revisionId, session);
  const problem = await readProblem(schedule.problemId, session);
  return { replay: true, schedule: scheduleDto(schedule, problem, now), review: reviewDto(existing) };
}

async function officialEvidence(studentId, schedule, problem, body, now, session) {
  if (body.reviewType === 'self-reported') return { submissionSuccessful: null };
  const submissionId = new mongoose.Types.ObjectId(body.submissionId);
  const scope = { _id: submissionId, userId: studentId, problemId: schedule.problemId, assessmentContext: null };
  const evidence = await Execution.collection.findOne(scope, {
    ...readOptions(session), projection: { verdict: 1, revision: 1, createdAt: 1, completedAt: 1 },
  });
  if (!evidence) throw new ApiError(404, 'Submission not found');
  const eligible = await Execution.collection.findOne({ ...eligiblePracticeMatch(studentId, now), ...scope }, {
    ...readOptions(session), projection: { _id: 1 },
  });
  if (!eligible) throw new ApiError(400, 'Submission is not eligible official practice evidence');
  if (evidence.createdAt < schedule.nextReviewAt || evidence.completedAt <= schedule.firstCompletedAt
    || evidence.revision !== (problem.revision ?? 0)) {
    throw conflict('revision_obsolete_submission', 'Submission does not belong to the current review cycle');
  }
  const submissionSuccessful = successfulVerdicts.includes(evidence.verdict);
  if (!submissionSuccessful && body.outcome !== 'again') {
    throw new ApiError(400, 'Unsuccessful official practice requires Again');
  }
  if (await RevisionReview.collection.findOne({ studentId, submissionId }, {
    ...readOptions(session), projection: { _id: 1 },
  })) throw conflict('revision_submission_used', 'Submission has already been used for a review');
  return { submissionId, submissionSuccessful };
}

export async function recordRevisionReview(userId, revisionId, key, body, { clock = () => new Date() } = {}) {
  const studentId = new mongoose.Types.ObjectId(userId);
  const scheduleId = new mongoose.Types.ObjectId(revisionId);
  const fingerprint = reviewFingerprint(scheduleId, body);
  await Promise.all([ensureRevisionIndexes(), ensureReviewIndexes()]);
  const deadline = performance.now() + policy.reviewTransactionTimeoutMs;
  try {
    return await RevisionSchedule.db.transaction(async (session) => {
      if (performance.now() > deadline) throw new ApiError(503, 'Database is unavailable');
      const now = clock();
      const student = await requireActiveStudent(studentId, session);
      const existing = await readReviewByKey(studentId, key, session);
      if (existing) return replayReview(existing, fingerprint, studentId, scheduleId, now, session);
      const schedule = await readOwnSchedule(studentId, scheduleId, session);
      if (schedule.version !== body.expectedVersion) {
        throw conflict('revision_version_conflict', 'The revision changed. Reload and try again.');
      }
      if (schedule.nextReviewAt > now) throw conflict('revision_not_due', 'Revision is not due yet');
      const problem = await readProblem(schedule.problemId, session);
      if (!problem) throw conflict('revision_problem_unavailable', 'Revision problem is unavailable');
      const evidence = await officialEvidence(studentId, schedule, problem, body, now, session);
      const timezone = resolveCalendar(student, now).timezone;
      const transition = { ...reviewTransition(schedule, body.outcome, now, timezone), scheduleTimezone: timezone };
      const updated = RevisionSchedule.hydrate(schedule);
      updated.set(transition);
      await updated.validate();
      const review = new RevisionReview({
        studentId, problemId: schedule.problemId, revisionScheduleId: scheduleId, ...evidence,
        reviewType: body.reviewType, outcome: body.outcome, previousStage: schedule.stage,
        resultingStage: transition.stage, previousDueAt: schedule.nextReviewAt, nextReviewAt: transition.nextReviewAt,
        reviewedAt: now, scheduleTimezone: timezone, notes: body.notes,
        previousVersion: schedule.version, methodologyVersion: schedule.methodologyVersion,
        idempotencyKey: key, fingerprint, createdAt: now, updatedAt: now,
      });
      await review.validate();
      await RevisionReview.collection.insertOne(review.toObject(), { session });
      // Validation above uses the full document so cross-field stage/counter constraints apply.
      const result = await RevisionSchedule.collection.updateOne({
        _id: scheduleId, studentId, version: body.expectedVersion, nextReviewAt: { $lte: now },
      }, { $set: { ...transition, updatedAt: now } }, { session });
      if (result.matchedCount !== 1) throw conflict('revision_version_conflict', 'The revision changed. Reload and try again.');
      return { replay: false, schedule: scheduleDto(updated, problem, now), review: reviewDto(review.toObject()) };
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, maxCommitTimeMS: policy.operationTimeoutMs });
  } catch (error) {
    if (error.code !== 11000) throw error;
    // A competing transaction may win an idempotency or submission uniqueness race.
    await requireActiveStudent(studentId);
    const existing = await readReviewByKey(studentId, key);
    if (existing) return replayReview(existing, fingerprint, studentId, scheduleId, clock());
    throw conflict('revision_conflict', 'The review cycle or linked submission has already been used');
  }
}
