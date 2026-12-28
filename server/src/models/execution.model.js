import mongoose from 'mongoose';
import { gradingMethods, jobStatuses, jobTypes, verdicts } from '../services/judge/verdicts.js';

const { ObjectId } = mongoose.Schema.Types;
const options = { autoCreate: false, autoIndex: false };
const provider = { type: String, enum: ['jdoodle', 'mock'], required: true };
const stream = { type: String, maxlength: 32768 };
const reportedMetrics = new mongoose.Schema({
  cpuTime: { type: Number, min: 0, default: null },
  memory: { type: Number, min: 0, default: null },
}, { _id: false });
const snapshotCase = new mongoose.Schema({
  caseId: ObjectId, order: Number, visibility: { type: String, enum: ['sample', 'hidden', 'custom'] },
  input: stream, expectedOutput: stream,
}, { _id: false });
const publicCase = new mongoose.Schema({
  caseId: ObjectId, order: Number, input: stream, expectedOutput: stream, output: stream,
  stderr: stream, compileOutput: stream, verdict: { type: String, enum: verdicts },
  runtimeMs: Number, memoryKb: Number,
  reportedMetrics, executionVerified: Boolean,
}, { _id: false });
const assessmentContext = new mongoose.Schema({
  institutionId: { type: ObjectId, required: true }, assessmentId: { type: ObjectId, required: true },
  assessmentVersion: { type: Number, min: 1, required: true, validate: Number.isSafeInteger },
  attemptId: { type: ObjectId, required: true }, rosterId: { type: ObjectId, required: true },
  snapshotId: { type: ObjectId, required: true },
  receivedAt: { type: Date, required: true }, admittedAt: { type: Date, required: true },
  gradingMode: { type: String, enum: ['simulated', 'output-based-practice', 'verified'], required: true },
  eligibleAtAdmission: { type: Boolean, required: true, validate: (value) => value === true },
}, { _id: false });

// Official submissions and temporary runs share the same state machine and store source once.
const executionSchema = new mongoose.Schema({
  type: { type: String, enum: jobTypes, required: true },
  operation: { type: String, enum: ['run', 'submission'], required: true },
  userId: { type: ObjectId, ref: 'User', required: true },
  problemId: { type: ObjectId, ref: 'Problem', required: true },
  problemSlug: { type: String, required: true },
  problemTitle: { type: String, required: true },
  problemNumber: { type: Number, required: true },
  difficulty: { type: String, enum: ['easy', 'medium', 'hard'], required: true },
  revision: { type: Number, required: true },
  provider,
  assessmentContext: { type: assessmentContext, immutable: true, default: undefined },
  language: { type: String, enum: ['java'], required: true },
  sourceCode: { type: String, maxlength: 32768, select: false, required() { return this.isNew; } },
  snapshot: { type: [snapshotCase], select: false, default: undefined },
  timeLimitMs: { type: Number, select: false },
  memoryLimitMb: { type: Number, select: false },
  idempotencyKey: { type: String, maxlength: 128, select: false, required: true },
  fingerprint: { type: String, select: false, required: true },
  status: { type: String, enum: jobStatuses, default: 'queued', required: true },
  verdict: { type: String, enum: verdicts, default: null },
  quotaCode: { type: String, enum: ['provider_quota', 'global_daily_credits'] },
  gradingMethod: { type: String, enum: gradingMethods },
  countsForProgress: { type: Boolean, default: false },
  totalCases: { type: Number, required: true },
  executedCases: { type: Number, default: 0 },
  passedCases: { type: Number, default: 0 },
  comparedCases: Number,
  matchedCases: Number,
  verifiedCases: Number,
  publicCases: { type: [publicCase], default: undefined },
  runtimeMs: { type: Number, default: null },
  memoryKb: { type: Number, default: null },
  reportedMetrics,
  failureReason: { type: String, enum: ['provider_timeout', 'provider_credentials', 'provider_response'] },
  durationMs: { type: Number, default: null },
  budgetKey: { type: String, select: false, required: true },
  windowEnd: { type: Date, select: false, required: true },
  reserved: { type: Number, select: false, required: true },
  attempted: { type: Number, select: false, default: 0 },
  inFlight: { type: Boolean, select: false, default: false },
  leaseToken: { type: String, select: false },
  leaseExpiresAt: { type: Date, select: false },
  queueDeadline: { type: Date, select: false, required: true },
  startedAt: Date,
  completedAt: Date,
  expiresAt: { type: Date, select: false },
}, { ...options, timestamps: true });

executionSchema.index({ userId: 1, operation: 1, idempotencyKey: 1 }, { unique: true });
executionSchema.index({ userId: 1, type: 1, createdAt: -1, _id: -1 });
executionSchema.index({ userId: 1, type: 1, problemSlug: 1, createdAt: -1, _id: -1 });
executionSchema.index({ userId: 1, countsForProgress: 1, problemId: 1 });
executionSchema.index({ status: 1, provider: 1, createdAt: 1, _id: 1 });
executionSchema.index({ status: 1, userId: 1 });
executionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
executionSchema.index({ 'assessmentContext.attemptId': 1, type: 1, 'assessmentContext.snapshotId': 1, 'assessmentContext.receivedAt': 1, _id: 1 },
  { partialFilterExpression: { 'assessmentContext.attemptId': { $exists: true } } });
executionSchema.index({ 'assessmentContext.assessmentId': 1, type: 1, status: 1, 'assessmentContext.attemptId': 1 },
  { partialFilterExpression: { 'assessmentContext.assessmentId': { $exists: true } } });

const usageSchema = new mongoose.Schema({
  _id: String,
  reserved: { type: Number, default: 0 },
  consumed: { type: Number, default: 0 },
  uncertain: { type: Number, default: 0 },
  requests: { type: Number, default: 0 },
  blocked: { type: Boolean, default: false },
  reported: { type: Number, default: 0 },
  externalEstimate: { type: Number, default: 0 },
  checkedAt: Date,
  expiresAt: Date,
}, { ...options, timestamps: true });
usageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const gateSchema = new mongoose.Schema({ _id: String, sequence: Number, smokeUntil: Date, smokeToken: String }, options);

export const Execution = mongoose.model('Execution', executionSchema);
export const JudgeUsage = mongoose.model('JudgeUsage', usageSchema);
export const JudgeGate = mongoose.model('JudgeGate', gateSchema);
