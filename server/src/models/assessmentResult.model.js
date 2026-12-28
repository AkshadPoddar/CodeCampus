import mongoose from 'mongoose';
import { assessmentPolicy as policy, gradingModes } from '../constants/assessmentPolicy.js';
import { evidenceStatuses } from '../services/assessments/scoring.js';
import { verdicts } from '../services/judge/verdicts.js';
import { institutionModelOptions, reference } from './institutionSchemas.js';

const integer = (min, max, nullable = false) => ({ type: Number, min, max, immutable: true, required: !nullable,
  ...(nullable && { default: null }), validate: (value) => nullable && value === null || Number.isSafeInteger(value) });
const immutableDate = { type: Date, required: true, immutable: true };
const problem = new mongoose.Schema({
  problemId: reference('Problem', { immutable: true }), snapshotId: reference('AssessmentProblemSnapshot', { immutable: true }),
  title: { type: String, required: true, immutable: true }, revision: integer(0, Number.MAX_SAFE_INTEGER),
  points: integer(1, policy.maxPoints), earnedPoints: integer(0, policy.maxPoints), attempted: { type: Boolean, required: true, immutable: true },
  admittedCount: integer(0, 3), eligibleCount: integer(0, 3), infrastructureFailureCount: integer(0, 3),
  evidenceStatus: { type: String, enum: evidenceStatuses, required: true, immutable: true },
  firstAcceptedExecutionId: reference('Execution', { required: false, immutable: true }),
  firstAcceptedReceivedAt: { type: Date, immutable: true }, permittedVerdict: { type: String, enum: verdicts, immutable: true },
}, { _id: false });
const schema = new mongoose.Schema({
  institutionId: reference('Institution', { immutable: true }), assessmentId: reference('Assessment', { immutable: true }),
  assessmentVersion: integer(1, Number.MAX_SAFE_INTEGER), attemptId: reference('AssessmentAttempt', { immutable: true }),
  studentId: reference('User', { immutable: true }), rosterId: reference('AssessmentRoster', { immutable: true }),
  displayName: { type: String, required: true, immutable: true, minlength: 2, maxlength: 100 },
  gradingMode: { type: String, enum: gradingModes, required: true, immutable: true },
  scoringVersion: { type: String, enum: [policy.scoringPolicy], required: true, immutable: true },
  attemptStatus: { type: String, enum: ['submitted', 'expired', 'cancelled'], required: true, immutable: true },
  startedAt: immutableDate, deadlineAt: immutableDate, finishedAt: immutableDate,
  evidenceStatus: { type: String, enum: evidenceStatuses, required: true, immutable: true },
  knownPoints: integer(0, 5000), maximumScore: integer(1, 5000), totalScore: integer(0, 5000, true),
  percentage: { type: Number, min: 0, max: 100, default: null, immutable: true },
  solvedCount: integer(0, 5), attemptedCount: integer(0, 5), admittedCount: integer(0, 15), infrastructureFailureCount: integer(0, 15),
  problems: { type: [problem], required: true, immutable: true, validate: (rows) => rows.length > 0 && rows.length <= policy.maxProblems },
  elapsedMs: integer(0, policy.maxWindowMs, true), rank: integer(1, policy.maxParticipants, true),
  finalizedAt: immutableDate, createdAt: immutableDate,
}, { ...institutionModelOptions, timestamps: false });
schema.index({ attemptId: 1 }, { unique: true });
schema.index({ assessmentId: 1, studentId: 1 }, { unique: true });
schema.index({ assessmentId: 1, evidenceStatus: 1, rank: 1, _id: 1 });
export const AssessmentResult = mongoose.model('AssessmentResult', schema);
