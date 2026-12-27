import mongoose from 'mongoose';
import { User } from '../../src/models/user.model.js';
import { Institution } from '../../src/models/institution.model.js';
import { InstitutionMembership } from '../../src/models/institutionMembership.model.js';
import { Batch } from '../../src/models/batch.model.js';
import { BatchMembership } from '../../src/models/batchMembership.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { Execution, JudgeUsage } from '../../src/models/execution.model.js';
import { Assessment } from '../../src/models/assessment.model.js';
import { AssessmentRoster } from '../../src/models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../../src/models/assessmentAttempt.model.js';
import { AssessmentResult } from '../../src/models/assessmentResult.model.js';
import { AssessmentProblemSnapshot } from '../../src/models/assessmentProblemSnapshot.model.js';
import { StudentTrackEnrollment } from '../../src/models/studentTrackEnrollment.model.js';
import { ensureInstitutionIndexes } from '../../src/services/institutions/scope.js';
import { ensureAssessmentIndexes } from '../../src/services/assessments/authoring.js';

const oid = () => new mongoose.Types.ObjectId();
const day = 86400000;
export const analyticsNow = new Date('2026-12-27T12:00:00.000Z');
export const protectedModels = [Assessment, AssessmentRoster, AssessmentAttempt, AssessmentResult, AssessmentProblemSnapshot, Execution, JudgeUsage,
  StudentTrackEnrollment, InstitutionMembership, BatchMembership];

export async function analyticsIndexes() {
  await ensureInstitutionIndexes(); await ensureAssessmentIndexes();
  await Promise.all([User.createIndexes(), Problem.createIndexes(), Execution.createIndexes(), StudentTrackEnrollment.createIndexes()]);
}

export async function createAnalyticsFixtures() {
  const now = analyticsNow;
  const actors = {}, approvals = {};
  for (const [name, role] of Object.entries({ admin: 'admin', coordinator: 'coordinator', other: 'coordinator', stale: 'coordinator',
    alice: 'student', bob: 'student', carol: 'student', sparse: 'student', former: 'student', foreign: 'student', suspended: 'student' })) {
    actors[name] = await User.create({ fullName: 'Synthetic ' + name, email: name + '@example.test', passwordHash: 'PRIVATE-PASSWORD', role,
      isActive: name !== 'suspended' });
  }
  const adminId = actors.admin._id;
  const createInstitution = (name) => Institution.create({ reference: name.toLowerCase().replaceAll(' ', '-'), name, normalizedName: name.toLowerCase(),
    verifiedAt: now, verifiedBy: adminId, verificationNote: 'Synthetic only', createdBy: adminId, updatedBy: adminId });
  const org = await createInstitution('Analytics Institute'), foreignOrg = await createInstitution('Foreign Institute'), emptyOrg = await createInstitution('Empty Institute');
  for (const [parent, name, role] of [[org, 'coordinator', 'coordinator'], [org, 'stale', 'coordinator'], [emptyOrg, 'coordinator', 'coordinator'],
    [foreignOrg, 'other', 'coordinator'], [foreignOrg, 'foreign', 'student'], ...['alice', 'bob', 'carol', 'sparse', 'former', 'suspended'].map((name) => [org, name, 'student'])]) {
    approvals[name + String(parent._id)] = await InstitutionMembership.create({ institutionId: parent._id, userId: actors[name]._id, membershipRole: role,
      status: ['former', 'stale'].includes(name) ? 'revoked' : 'approved', approvedAt: new Date(+now - 40 * day), approvedBy: adminId, generation: 1,
      ...(role === 'student' && { consentVersion: '1' }) });
  }
  const createBatch = (parent, name, status = 'active') => Batch.create({ institutionId: parent._id, name, normalizedName: name.toLowerCase(), status,
    createdBy: actors.coordinator._id, updatedBy: actors.coordinator._id });
  const batch = await createBatch(org, 'Batch A'), secondBatch = await createBatch(org, 'Batch B'), archivedBatch = await createBatch(org, 'Archived', 'archived'), foreignBatch = await createBatch(foreignOrg, 'Foreign Batch');
  for (const [target, name] of [[batch, 'alice'], [batch, 'bob'], [secondBatch, 'alice'], [secondBatch, 'carol'], [secondBatch, 'sparse']]) {
    await BatchMembership.create({ institutionId: org._id, batchId: target._id, studentId: actors[name]._id,
      membershipId: approvals[name + String(org._id)]._id, membershipGeneration: 1, assignedBy: actors.coordinator._id, joinedAt: now });
  }
  const problems = [];
  for (let i = 0; i < 5; i++) problems.push(await Problem.create({ problemNumber: i + 1, title: 'Synthetic problem ' + i, slug: 'synthetic-' + i,
    status: 'published', difficulty: i < 3 ? 'easy' : 'medium', topics: ['arrays', 'hashing'], createdBy: adminId, updatedBy: adminId }));
  const attempts = [];
  const practice = (name, problem, success, extra = {}) => ({ userId: actors[name]._id, problemId: problem._id, problemNumber: problem.problemNumber,
    problemSlug: problem.slug, problemTitle: problem.title, difficulty: problem.difficulty, revision: 1, language: 'java', provider: 'jdoodle',
    type: 'submission', operation: 'submission', status: 'completed', verdict: success ? 'accepted_output_based' : 'wrong_answer_output_based',
    gradingMethod: 'output_based', totalCases: 2, executedCases: 2, comparedCases: 2, matchedCases: success ? 2 : 0, countsForProgress: false,
    sourceCode: 'PRIVATE-SOURCE', snapshot: [{ input: 'PRIVATE-INPUT', expectedOutput: 'PRIVATE-ANSWER' }],
    idempotencyKey: String(oid()), createdAt: new Date(+now - day), completedAt: new Date(+now - day), ...extra });
  for (const name of ['alice', 'bob', 'carol']) {
    for (const problem of problems) {
      attempts.push(practice(name, problem, name !== 'bob'));
      attempts.push(practice(name, problem, name === 'alice'));
    }
  }
  // Unequal attempt counts demonstrate a pooled rather than mean-of-student-percentages rate.
  attempts.push(practice('alice', problems[0], true, { verdict: 'accepted', countsForProgress: true, verifiedCases: 2, gradingMethod: 'verified_execution' }));
  attempts.push(practice('alice', problems[0], true));
  attempts.push(practice('sparse', problems[0], true, { provider: 'mock' }));
  attempts.push(practice('foreign', problems[0], true));
  attempts.push(practice('former', problems[0], true));
  attempts.push(practice('sparse', problems[0], true, { assessmentContext: { institutionId: org._id, gradingMode: 'simulated' }, provider: 'mock' }));
  await Execution.collection.insertMany(attempts);
  const enrollment = { _id: oid(), studentId: actors.alice._id, trackId: oid(), status: 'active', enrolledAt: now,
    curriculum: { title: 'Synthetic placement track', modules: [{ problems: problems.slice(0, 2).map(({ _id }) => ({ problemId: _id, required: true })) }] } };
  await StudentTrackEnrollment.collection.insertOne(enrollment);
  await User.updateOne({ _id: actors.alice._id }, { primaryEnrollmentId: enrollment._id });
  for (const name of ['revisionSchedules', 'revisionReviews', 'dailyStudyPlans', 'placementTracks']) {
    await mongoose.connection.db.collection(name).insertOne({ studentId: actors.alice._id, marker: 'Synthetic immutable fixture' });
  }
  const frozen = problems.slice(0, 4).map((problem, order) => ({ problemId: problem._id, snapshotId: oid(), revision: 1, order: order + 1,
    title: problem.title, points: 25, difficulty: problem.difficulty, topics: order === 0 ? ['arrays', 'hashing'] : ['arrays'], caseCount: 2, sampleCount: 1 }));
  await AssessmentProblemSnapshot.collection.insertMany(frozen.map((problem) => ({ _id: problem.snapshotId, problemId: problem.problemId, revision: 1,
    topics: problem.topics, hiddenCases: [{ input: 'PRIVATE-INPUT', expectedOutput: 'PRIVATE-ANSWER' }] })));
  const events = {};
  async function addEvent(name, mode, days, specs, { status = 'published', finalized = true } = {}) {
    const id = oid(), endAt = new Date(+now - days * day), startAt = new Date(+endAt - 3600000);
    const event = { _id: id, institutionId: org._id, title: name, status, publishedVersion: 2, gradingMode: mode, scoringPolicy: 'full-problem-v1',
      maximumScore: 100, problems: frozen, eligibleCount: specs.length, startAt, endAt, durationMinutes: 30,
      submissionsPerProblem: 1, budget: { provider: mode === 'simulated' ? 'mock' : 'jdoodle' },
      resultState: finalized ? 'finalized' : 'pending', ...(status === 'cancelled' && { cancelledAt: startAt }),
      createdBy: actors.coordinator._id, updatedBy: actors.coordinator._id, version: finalized ? 4 : 2 };
    await Assessment.collection.insertOne(event); events[name] = event;
    for (const [owner, score, state = 'assessable', tags = [batch._id], attemptStatus = 'submitted', withdrawal = false] of specs) {
      const roster = { _id: oid(), institutionId: org._id, assessmentId: id, studentId: actors[owner]._id, publishedVersion: 2,
        analyticsBatchIds: tags, withdrawnAt: withdrawal ? startAt : null, withdrawalReason: withdrawal ? 'membership-revoked' : null,
        displayName: actors[owner].fullName, membershipId: approvals[owner + String(org._id)]._id, membershipGeneration: 1,
        eligibilityPolicy: 'students', qualifyingBatches: [], holdInitial: 6, holdRemaining: 0 };
      await AssessmentRoster.collection.insertOne(roster);
      if (attemptStatus === 'not-started') continue;
      const queued = !finalized && state === 'pending';
      const attempt = { _id: oid(), institutionId: org._id, assessmentId: id, studentId: roster.studentId, rosterId: roster._id, assessmentVersion: 2,
        gradingMode: mode, status: attemptStatus, startedAt: startAt, deadlineAt: new Date(+startAt + 1800000),
        finishedAt: attemptStatus === 'in-progress' ? null : new Date(+startAt + 1800000),
        admissions: frozen.map(({ snapshotId }, i) => ({ snapshotId, submissions: queued && i === 0 ? 1 : 0, sampleRuns: 0 })) };
      await AssessmentAttempt.collection.insertOne(attempt);
      if (queued) await Execution.collection.insertOne({ userId: roster.studentId, problemId: frozen[0].problemId, revision: frozen[0].revision,
        type: 'submission', operation: 'submission', provider: 'mock', language: 'java', status: 'queued', totalCases: frozen[0].caseCount,
        idempotencyKey: String(oid()), assessmentContext: { institutionId: org._id, assessmentId: id, rosterId: roster._id, attemptId: attempt._id,
          snapshotId: frozen[0].snapshotId, assessmentVersion: 2, gradingMode: mode, eligibleAtAdmission: true,
          receivedAt: new Date(+startAt + 1), admittedAt: new Date(+startAt + 1) } });
      if (finalized) await AssessmentResult.collection.insertOne({ _id: oid(), institutionId: org._id, assessmentId: id, studentId: roster.studentId,
        rosterId: roster._id, attemptId: attempt._id, assessmentVersion: 2, gradingMode: mode, scoringVersion: 'full-problem-v1', attemptStatus,
        evidenceStatus: state, maximumScore: 100, knownPoints: state === 'assessable' ? score : 0,
        totalScore: state === 'assessable' ? score : null, percentage: state === 'assessable' ? score : null,
        rank: state === 'assessable' ? 1 + specs.filter(([, points, evidence = 'assessable']) => evidence === 'assessable' && points > score).length : null,
        finalizedAt: endAt, problems: frozen.map((problem, i) => ({ problemId: problem.problemId, snapshotId: problem.snapshotId, revision: problem.revision, points: 25,
          earnedPoints: score != null && i < score / 25 ? 25 : 0, evidenceStatus: state })) });
    }
  }
  await addEvent('Simulated historical', 'simulated', 3, [['alice', 0, 'assessable', [batch._id, secondBatch._id]], ['bob', 25], ['carol', 75, 'assessable', [secondBatch._id]],
    ['former', 100], ['sparse', null, 'no-evidence', [batch._id], 'not-started']]);
  await addEvent('Output based', 'output-based-practice', 2, [['alice', 50], ['bob', null, 'incomplete'], ['carol', null, 'no-evidence', [secondBatch._id]]]);
  // Future verified-mode rows are synthetic persisted evidence only, never provider activation.
  await addEvent('Verified fixture', 'verified', 1, [['alice', 50], ['bob', 75], ['carol', 100]]);
  await addEvent('Pending', 'simulated', 4, [['alice', null, 'pending', [batch._id], 'in-progress'], ['bob', null, 'cancelled', [batch._id], 'cancelled', true]], { finalized: false });
  await addEvent('Cancelled', 'simulated', 5, [['alice', null, 'cancelled', [batch._id], 'cancelled']], { status: 'cancelled', finalized: false });
  await addEvent('Upcoming', 'simulated', -2, [['alice', null, 'no-evidence', [batch._id], 'not-started']], { finalized: false });
  return { actors, approvals, org, foreignOrg, emptyOrg, batch, secondBatch, archivedBatch, foreignBatch, problems, events };
}

export async function readAnalyticsFacts() {
  const snapshot = {};
  for (const model of protectedModels) snapshot[model.collection.name] = await model.collection.find({}).sort({ _id: 1 }).toArray();
  for (const name of ['revisionSchedules', 'revisionReviews', 'dailyStudyPlans', 'placementTracks', 'users']) {
    snapshot[name] = await mongoose.connection.db.collection(name).find({}).sort({ _id: 1 }).toArray();
  }
  return snapshot;
}
