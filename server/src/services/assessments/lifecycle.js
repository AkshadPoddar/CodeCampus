import { Assessment } from '../../models/assessment.model.js';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
import { assessmentPolicy as policy } from '../../constants/assessmentPolicy.js';
import { budgetWindow } from '../judge/budget.js';
import { queueTransaction } from '../judge/queue.js';
import { auditChange, checkVersion, ensureInstitutionIndexes, institutionError, lifecycle, lockInstitution, scopedRead } from '../institutions/scope.js';
import { ensureAssessmentIndexes, invalidConfiguration, readAssessment, referenceIssues, scheduleIssues, staffView } from './authoring.js';
import { captureProblemSuites, freezeSnapshots } from './snapshots.js';
import { resolveRoster } from './roster.js';
import { evaluateCapacity, reserveRosterCredits } from './capacity.js';
import { recoverWindowHolds, releaseAssessmentHolds } from './holds.js';

export async function assessmentTransaction(callback) {
  await Promise.all([ensureInstitutionIndexes(), ensureAssessmentIndexes()]);
  return queueTransaction(callback);
}

export function capacityPreview(actor, institutionId, assessmentId, config, environment, { clock = () => new Date() } = {}) {
  return scopedRead(actor, institutionId, async (institution, session) => {
    const now = clock();
    const assessment = await readAssessment(institution._id, assessmentId, session);
    if (assessment.status !== 'draft') throw lifecycle('Capacity preview is available for drafts');
    const configurationErrors = [...scheduleIssues(assessment, now, true), ...await referenceIssues(institution._id, assessment, session)];
    let suites = [], roster = [];
    if (!configurationErrors.some(({ field }) => field === 'problems')) {
      try { suites = await captureProblemSuites(assessment, config, session); }
      catch (error) { if (error.publicCode !== 'publication_invalid') throw error; configurationErrors.push(...error.errors); }
    }
    if (!configurationErrors.some(({ field }) => field.startsWith('eligibility'))) {
      try { roster = await resolveRoster(assessment, session); }
      catch (error) { if (error.publicCode !== 'publication_invalid') throw error; configurationErrors.push(...error.errors); }
    }
    const open = await Assessment.countDocuments({ institutionId: institution._id, status: 'published', endAt: { $gt: now } }).session(session);
    const { capacity } = await evaluateCapacity(assessment, suites, roster, config, environment, now, session);
    if (open >= policy.maxOpen) capacity.blockers.push('open_assessment_limit');
    return { canPublish: !configurationErrors.length && !capacity.blockers.length, configurationErrors, capacity, serverTime: now };
  });
}

export function publishAssessment(actor, institutionId, assessmentId, body, config, environment, { clock = () => new Date() } = {}) {
  return assessmentTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session);
    const assessment = await readAssessment(institution._id, assessmentId, session);
    const now = clock();
    if (assessment.publishedVersion === body.version + 1) return staffView(assessment, now);
    checkVersion(assessment, body.version);
    if (assessment.status !== 'draft') throw lifecycle('Only drafts can be published');
    const issues = [...scheduleIssues(assessment, now, true), ...await referenceIssues(institution._id, assessment, session)];
    if (issues.length) throw invalidConfiguration(issues, 409);
    const open = await Assessment.countDocuments({ institutionId: institution._id, status: 'published', endAt: { $gt: now } }).session(session);
    if (open >= policy.maxOpen) throw institutionError(409, 'capacity_unavailable', 'Institution open assessment limit reached');
    // Resolve and lock eligible accounts before the selected problem parents.
    const roster = await resolveRoster(assessment, session, { lock: true });
    const suites = await captureProblemSuites(assessment, config, session, { lock: true });
    if (config.provider === 'mock') await recoverWindowHolds(budgetWindow('mock', assessment.startAt).key, now, session);
    const { capacity, budget } = await evaluateCapacity(assessment, suites, roster, config, environment, now, session);
    if (capacity.blockers.includes('grading_mode_unavailable')) throw institutionError(409, 'grading_mode_unavailable', 'Assessment grading mode is unavailable');
    if (capacity.blockers.length) throw institutionError(409, 'capacity_unavailable', 'Assessment capacity is unavailable');
    const problems = await freezeSnapshots(suites, session);
    const publicationTime = clock();
    if (assessment.startAt < publicationTime) throw invalidConfiguration([{ field: 'startAt', message: 'Start must be at or after publication' }], 409);
    const publishedVersion = assessment.version + 1;
    await reserveRosterCredits(roster, budget, session);
    await AssessmentRoster.insertMany(roster.map((row) => ({
      ...row, publishedVersion, frozenAt: publicationTime, budgetKey: budget.windowKey,
      holdInitial: budget.perStudentWorstCredits, holdRemaining: budget.perStudentWorstCredits,
    })), { session });
    const record = await Assessment.findOneAndUpdate({ _id: assessment._id, institutionId: institution._id, status: 'draft', version: body.version },
      { $set: { status: 'published', problems, draftProblems: [], maximumScore: problems.reduce((total, row) => total + row.points, 0),
        problemCount: problems.length, eligibleCount: roster.length, budget, publishedVersion, publishedAt: publicationTime,
        publishedBy: actor.id, updatedBy: actor.id }, $inc: { version: 1 } },
      { session, runValidators: true, returnDocument: 'after' }).select('+budget').lean();
    await auditChange(actor, institution._id, 'assessment-published', 'assessment', assessment, record, session, { changedFields: ['status'] });
    return staffView(record, publicationTime);
  });
}

async function cancelRecord(actor, assessment, reason, now, session, withdrawalReason = 'event-cancelled') {
  const record = await Assessment.findOneAndUpdate({
    _id: assessment._id, institutionId: assessment.institutionId, status: 'published', version: assessment.version,
  }, { $set: { status: 'cancelled', cancelledAt: now, cancelledBy: actor.id, cancelReason: reason, updatedBy: actor.id },
    $inc: { version: 1 } }, { session, runValidators: true, returnDocument: 'after' }).select('+budget').lean();
  await releaseAssessmentHolds(assessment._id, session, now, withdrawalReason);
  await auditChange(actor, assessment.institutionId, 'assessment-cancelled', 'assessment', assessment, record, session, { reason, changedFields: ['status'] });
  return record;
}

export function cancelAssessment(actor, institutionId, assessmentId, body, { clock = () => new Date() } = {}) {
  return assessmentTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session, { active: actor.role !== 'admin' });
    const assessment = await readAssessment(institution._id, assessmentId, session);
    const now = clock();
    if (assessment.status === 'cancelled' && assessment.version === body.version + 1 && assessment.cancelReason === body.reason) return staffView(assessment, now);
    checkVersion(assessment, body.version);
    if (assessment.status !== 'published' || assessment.endAt <= now) throw lifecycle('Only open or upcoming published assessments can be cancelled');
    return staffView(await cancelRecord(actor, assessment, body.reason, now, session), now);
  });
}

export function archiveAssessment(actor, institutionId, assessmentId, body, { clock = () => new Date() } = {}) {
  return assessmentTransaction(async (session) => {
    const institution = await lockInstitution(institutionId, actor, session, { active: actor.role !== 'admin' });
    const assessment = await readAssessment(institution._id, assessmentId, session);
    const now = clock();
    if (assessment.status === 'archived' && assessment.version === body.version + 1 && assessment.archiveReason === body.reason) return staffView(assessment, now);
    checkVersion(assessment, body.version);
    const closedFinalized = assessment.resultState === 'finalized' &&
      (assessment.status === 'cancelled' || (assessment.status === 'published' && assessment.endAt <= now));
    if (assessment.status !== 'draft' && !closedFinalized) throw lifecycle('Only drafts or finalized closed assessments can be archived');
    const record = await Assessment.findOneAndUpdate({ _id: assessment._id, institutionId: institution._id, status: assessment.status, version: body.version },
      { $set: { status: 'archived', archivedAt: now, archivedBy: actor.id, archiveReason: body.reason, updatedBy: actor.id }, $inc: { version: 1 } },
      { session, runValidators: true, returnDocument: 'after' }).lean();
    await auditChange(actor, institution._id, 'assessment-archived', 'assessment', assessment, record, session, { reason: body.reason, changedFields: ['status'] });
    return staffView(record, now);
  });
}

export async function cancelInstitutionAssessments(actor, institutionId, reason, now, session) {
  const events = await Assessment.find({ institutionId, status: 'published', endAt: { $gt: now } })
    .sort({ _id: 1 }).limit(policy.maxOpen + 1).select('+budget').session(session).lean();
  if (events.length > policy.maxOpen) throw new Error('assessment_open_event_limit');
  for (const event of events) await cancelRecord(actor, event, reason, now, session, 'institution-suspended');
}
