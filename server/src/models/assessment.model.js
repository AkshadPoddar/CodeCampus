import mongoose from 'mongoose';
import { assessmentTypes, assessmentStatuses, eligibilityPolicies, gradingModes, resultVisibilities, leaderboardVisibilities, assessmentPolicy as policy } from '../constants/assessmentPolicy.js';
import { difficulties, topicIds } from '../constants/problemTopics.js';
import { institutionModelOptions, nullableDate, optionalReference, reference, version } from './institutionSchemas.js';

const integer = (min, max, fallback) => ({ type: Number, min, max, default: fallback,
  validate: (value) => (fallback === null && value === null) || Number.isSafeInteger(value) });
const bounded = (max) => (rows) => rows.length <= max;
const uniqueIds = (max) => (rows) => rows.length <= max && new Set(rows.map(String)).size === rows.length;
const eligibility = new mongoose.Schema({
  policy: { type: String, enum: eligibilityPolicies, required: true },
  batchIds: { type: [mongoose.Schema.Types.ObjectId], default: [], validate: uniqueIds(policy.maxBatches) },
  studentIds: { type: [mongoose.Schema.Types.ObjectId], default: [], validate: uniqueIds(policy.maxParticipants) },
}, { _id: false });
const draftProblem = new mongoose.Schema({
  problemId: reference('Problem'), points: { ...integer(1, policy.maxPoints), required: true },
}, { _id: false });
const publishedProblem = new mongoose.Schema({
  problemId: reference('Problem'), snapshotId: reference('AssessmentProblemSnapshot'),
  revision: integer(0, Number.MAX_SAFE_INTEGER), order: integer(1, policy.maxProblems), points: integer(1, policy.maxPoints),
  caseCount: integer(2, policy.maxCases), sampleCount: integer(1, policy.maxCases),
  title: { type: String, required: true, maxlength: 120 },
  difficulty: { type: String, enum: difficulties }, topics: [{ type: String, enum: topicIds }],
}, { _id: false });
const budget = new mongoose.Schema({
  provider: { type: String, enum: ['mock', 'jdoodle'], required: true },
  windowKey: { type: String, required: true }, windowEnd: { type: Date, required: true },
  totalHeldAtPublication: integer(1, Number.MAX_SAFE_INTEGER), perStudentWorstCredits: integer(1, Number.MAX_SAFE_INTEGER),
  policyVersion: { type: String, required: true }, configurationFingerprint: { type: String, required: true },
  capacityConfirmationId: optionalReference('CapacityConfirmation'),
}, { _id: false });
const schema = new mongoose.Schema({
  institutionId: reference('Institution', { immutable: true }),
  createdBy: reference('User', { immutable: true }), updatedBy: reference('User'),
  title: { type: String, trim: true, minlength: 2, maxlength: 120 },
  description: { type: String, maxlength: 2000, default: '' },
  instructions: { type: String, maxlength: 4000, default: '' },
  type: { type: String, enum: assessmentTypes, default: 'timed-assessment', required: true },
  status: { type: String, enum: assessmentStatuses, default: 'draft', required: true },
  startAt: nullableDate, endAt: nullableDate, durationMinutes: integer(5, 180, null),
  eligibility: { type: eligibility, default: () => ({ policy: 'institution' }) },
  draftProblems: { type: [draftProblem], default: [], validate: bounded(policy.maxProblems) },
  problems: { type: [publishedProblem], default: [], validate: bounded(policy.maxProblems) },
  maximumScore: integer(0, policy.maxProblems * policy.maxPoints, 0),
  problemCount: integer(0, policy.maxProblems, 0), eligibleCount: integer(0, policy.maxParticipants, 0),
  languages: { type: [{ type: String, enum: ['java'] }], default: ['java'], validate: (rows) => rows.length === 1 && rows[0] === 'java' },
  participationLimit: integer(1, policy.maxParticipants, 1), submissionsPerProblem: integer(1, 3, 1),
  sampleRunsPerProblem: integer(0, 2, 0),
  scoringPolicy: { type: String, enum: [policy.scoringPolicy], default: policy.scoringPolicy },
  gradingMode: { type: String, enum: gradingModes, default: 'simulated' },
  resultVisibility: { type: String, enum: resultVisibilities, required: true },
  leaderboardVisibility: { type: String, enum: leaderboardVisibilities, required: true },
  budget: { type: budget, default: undefined, select: false },
  version, publishedVersion: integer(1, Number.MAX_SAFE_INTEGER, null),
  publishedAt: nullableDate, publishedBy: optionalReference('User'),
  cancelledAt: nullableDate, cancelledBy: optionalReference('User'), cancelReason: { type: String, maxlength: 500, select: false },
  archivedAt: nullableDate, archivedBy: optionalReference('User'), archiveReason: { type: String, maxlength: 500, select: false },
  resultState: { type: String, enum: ['pending', 'finalized'], default: 'pending' },
  finalizedAt: nullableDate, finalizedBy: optionalReference('User'), releasedAt: nullableDate, releasedBy: optionalReference('User'),
}, institutionModelOptions);
schema.index({ institutionId: 1, status: 1, startAt: 1, _id: 1 });
schema.index({ institutionId: 1, status: 1, endAt: 1, _id: 1 });
export const Assessment = mongoose.model('Assessment', schema);
