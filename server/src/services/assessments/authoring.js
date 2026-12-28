import { Assessment } from '../../models/assessment.model.js';
import { AssessmentProblemSnapshot } from '../../models/assessmentProblemSnapshot.model.js';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../../models/assessmentAttempt.model.js';
import { AssessmentResult } from '../../models/assessmentResult.model.js';
import { Batch } from '../../models/batch.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { Problem } from '../../models/problem.model.js';
import { User } from '../../models/user.model.js';
import { assessmentAvailability, assessmentPolicy as policy } from '../../constants/assessmentPolicy.js';
import { ApiError } from '../../utils/ApiError.js';
import { auditChange, checkVersion, institutionTransaction, lifecycle, literalSearch, lockInstitution, missing, pageRows, scopedRead } from '../institutions/scope.js';

let indexes;
export function ensureAssessmentIndexes() {
  indexes ??= Promise.all([Assessment, AssessmentProblemSnapshot, AssessmentRoster, AssessmentAttempt, AssessmentResult].map((model) => model.createIndexes()))
    .catch((error) => { indexes = undefined; throw error; });
  return indexes;
}

export function scheduleIssues(record, now, publication = false) {
  const issues = [];
  const add = (field, message) => issues.push({ field, message });
  const { startAt, endAt, durationMinutes } = record;
  if (publication) {
    if (!record.title) add('title', 'Provide a title');
    if (!record.instructions?.trim()) add('instructions', 'Provide instructions');
    if (!startAt) add('startAt', 'Provide a start time');
    else if (startAt < now) add('startAt', 'Start must be at or after publication');
    if (!endAt) add('endAt', 'Provide an end time');
    if (durationMinutes == null) add('durationMinutes', 'Provide a duration');
    if (!record.draftProblems.length) add('problems', 'Select at least one problem');
  }
  if (startAt && endAt) {
    const window = endAt - startAt;
    if (window <= 0 || window > policy.maxWindowMs) add('endAt', 'End must follow start within twelve hours');
    if (durationMinutes != null && durationMinutes * 60000 > window) add('durationMinutes', 'Duration exceeds the availability window');
  }
  return issues;
}

export function invalidConfiguration(issues, status = 400) {
  const error = new ApiError(status, 'Assessment configuration is invalid', issues);
  if (status === 409) error.publicCode = 'publication_invalid';
  return error;
}

export async function referenceIssues(institutionId, record, session) {
  const issues = [];
  const problemIds = record.draftProblems.map(({ problemId }) => problemId);
  const available = await Problem.countDocuments({ _id: { $in: problemIds }, status: 'published', supportedLanguages: 'java', judgeMode: 'stdio' }).session(session);
  if (available !== problemIds.length) issues.push({ field: 'problems', message: 'Every selected problem must be published and Java compatible' });
  const { policy: kind, batchIds, studentIds } = record.eligibility;
  if (kind === 'batches') {
    const count = await Batch.countDocuments({ _id: { $in: batchIds }, institutionId, status: 'active' }).session(session);
    if (count !== batchIds.length) issues.push({ field: 'eligibility.batchIds', message: 'All selected batches must be active in this institution' });
  } else if (kind === 'students') {
    const memberships = await InstitutionMembership.countDocuments({ institutionId, userId: { $in: studentIds }, membershipRole: 'student', status: 'approved' }).session(session);
    const users = await User.countDocuments({ _id: { $in: studentIds }, role: 'student', isActive: true }).session(session);
    if (memberships !== studentIds.length || users !== studentIds.length) issues.push({ field: 'eligibility.studentIds', message: 'All selected students must be active and approved in this institution' });
  }
  return issues;
}

export async function readAssessment(institutionId, assessmentId, session) {
  const record = await Assessment.findOne({ _id: assessmentId, institutionId }).select('+budget +cancelReason +archiveReason').session(session).lean();
  if (!record) throw missing();
  return record;
}

const serializeRefs = (rows) => rows.map(String);
export function staffView(record, now = new Date()) {
  const published = record.publishedVersion != null;
  const draftProblems = record.draftProblems ?? [];
  const { budget } = record;
  return {
    id: String(record._id), institutionId: String(record.institutionId), title: record.title ?? 'Untitled assessment',
    type: record.type, status: record.status, availability: assessmentAvailability(record, now),
    description: record.description, instructions: record.instructions, startAt: record.startAt, endAt: record.endAt,
    durationMinutes: record.durationMinutes, problemCount: published ? record.problemCount : draftProblems.length,
    maximumScore: published ? record.maximumScore : draftProblems.reduce((sum, problem) => sum + problem.points, 0),
    gradingMode: record.gradingMode, resultVisibility: record.resultVisibility, leaderboardVisibility: record.leaderboardVisibility,
    resultStatus: record.resultState, serverTime: now, languages: record.languages, scoringPolicy: record.scoringPolicy,
    submissionsPerProblem: record.submissionsPerProblem, sampleRunsPerProblem: record.sampleRunsPerProblem,
    participationLimit: record.participationLimit, eligibleCount: record.eligibleCount,
    eligibility: { policy: record.eligibility.policy, batchIds: serializeRefs(record.eligibility.batchIds), studentIds: serializeRefs(record.eligibility.studentIds) },
    ...(published ? { problems: record.problems.map(({ problemId, snapshotId, revision, order, points, title, caseCount }) =>
      ({ problemId: String(problemId), snapshotId: String(snapshotId), revision, order, points, title, caseCount })) }
      : { draftProblems: draftProblems.map(({ problemId, points }) => ({ problemId: String(problemId), points })) }),
    version: record.version, publishedVersion: record.publishedVersion, createdBy: String(record.createdBy),
    publishedAt: record.publishedAt, cancelledAt: record.cancelledAt, archivedAt: record.archivedAt,
    capacity: budget ? { provider: budget.provider, totalHeldAtPublication: budget.totalHeldAtPublication,
      perStudentWorstCredits: budget.perStudentWorstCredits, resetAt: budget.windowEnd } : null,
    finalizedAt: record.finalizedAt, releasedAt: record.releasedAt,
  };
}

function availabilityMatch(availability, now) {
  switch (availability) {
    case 'hidden': return { status: 'draft' };
    case 'upcoming': return { status: 'published', startAt: { $gt: now } };
    case 'available': return { status: 'published', startAt: { $lte: now }, endAt: { $gt: now } };
    case 'closed': return { status: 'published', endAt: { $lte: now } };
    default: return { status: availability };
  }
}

export function listAssessments(actor, institutionId, query) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const now = new Date();
    const conditions = [{ institutionId: institution._id }, ...(query.status ? [{ status: query.status }] : []),
      ...(query.type ? [{ type: query.type }] : []), ...(query.availability ? [availabilityMatch(query.availability, now)] : []),
      ...(query.search ? [{ title: literalSearch(query.search) }] : []),
      ...(query.from || query.to ? [{ startAt: { ...(query.from && { $gte: query.from }), ...(query.to && { $lt: query.to }) } }] : [])];
    const result = await pageRows(Assessment, [{ $match: { $and: conditions } }], { startAt: 1, _id: 1 }, query, session);
    return { ...result, items: result.items.map((row) => staffView(row, now)) };
  });
}

export function getAssessment(actor, institutionId, assessmentId, clock = () => new Date()) {
  return scopedRead(actor, institutionId, async (institution, session) => staffView(await readAssessment(institution._id, assessmentId, session), clock()));
}

function draftFields(body) {
  const { problems, ...fields } = body;
  return { ...fields, ...(problems !== undefined && { draftProblems: problems }) };
}

export async function createAssessment(actor, institutionId, body) {
  await ensureAssessmentIndexes();
  return institutionTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const contest = body.type === 'private-contest';
    const assessment = new Assessment({
      resultVisibility: contest ? 'after-close' : 'manual-release',
      leaderboardVisibility: contest ? 'after-close' : 'after-release',
      ...draftFields(body), institutionId: institution._id, createdBy: actor.id, updatedBy: actor.id,
    });
    const issues = [...scheduleIssues(assessment, new Date()), ...await referenceIssues(institution._id, assessment, session)];
    if (issues.length) throw invalidConfiguration(issues);
    await assessment.save({ session });
    await auditChange(actor, institution._id, 'assessment-created', 'assessment', null, assessment, session, { changedFields: Object.keys(body) });
    return staffView(assessment);
  });
}

export async function updateAssessment(actor, institutionId, assessmentId, { version, ...body }) {
  await ensureAssessmentIndexes();
  return institutionTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const assessment = await readAssessment(institution._id, assessmentId, session);
    checkVersion(assessment, version);
    if (assessment.status !== 'draft') throw lifecycle('Only drafts can be edited');
    const fields = draftFields(body);
    const merged = { ...assessment, ...fields };
    const issues = [...scheduleIssues(merged, new Date()), ...await referenceIssues(institution._id, merged, session)];
    if (issues.length) throw invalidConfiguration(issues);
    const updated = await Assessment.findOneAndUpdate({ _id: assessment._id, institutionId: institution._id, status: 'draft', version },
      { $set: { ...fields, updatedBy: actor.id }, $inc: { version: 1 } }, { session, returnDocument: 'after', runValidators: true }).lean();
    await auditChange(actor, institution._id, 'assessment-updated', 'assessment', assessment, updated, session,
      { changedFields: Object.keys(body) });
    return staffView(updated);
  });
}
