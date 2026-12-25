import mongoose from 'mongoose';
import { assessmentPolicy as policy, eligibilityPolicies, withdrawalReasons } from '../constants/assessmentPolicy.js';
import { institutionModelOptions, nullableDate, reference } from './institutionSchemas.js';

const integer = (min, immutable = true) => ({ type: Number, min, required: true, immutable, validate: Number.isSafeInteger });
const qualifying = new mongoose.Schema({
  batchId: reference('Batch', { immutable: true }), batchMembershipId: reference('BatchMembership', { immutable: true }),
  generation: integer(1),
}, { _id: false });
const schema = new mongoose.Schema({
  institutionId: reference('Institution', { immutable: true }), assessmentId: reference('Assessment', { immutable: true }),
  studentId: reference('User', { immutable: true }), membershipId: reference('InstitutionMembership', { immutable: true }),
  membershipGeneration: integer(1), publishedVersion: integer(1),
  displayName: { type: String, minlength: 2, maxlength: 100, required: true, immutable: true },
  eligibilityPolicy: { type: String, enum: eligibilityPolicies, immutable: true, required: true },
  qualifyingBatches: { type: [qualifying], immutable: true, validate: (rows) => rows.length <= policy.maxBatches },
  analyticsBatchIds: { type: [mongoose.Schema.Types.ObjectId], immutable: true,
    validate: (rows) => rows.length <= policy.maxBatches && new Set(rows.map(String)).size === rows.length },
  frozenAt: { type: Date, required: true, immutable: true },
  budgetKey: { type: String, required: true, immutable: true, select: false },
  holdInitial: { ...integer(1), select: false },
  holdRemaining: { ...integer(0, false), select: false },
  holdReleasedAt: nullableDate, withdrawnAt: nullableDate,
  withdrawalReason: { type: String, enum: withdrawalReasons, default: null },
}, { ...institutionModelOptions, timestamps: { createdAt: false, updatedAt: true } });
schema.index({ assessmentId: 1, studentId: 1 }, { unique: true });
schema.index({ studentId: 1, assessmentId: 1 });
schema.index({ institutionId: 1, studentId: 1, assessmentId: 1 });
schema.index({ budgetKey: 1, holdReleasedAt: 1, assessmentId: 1 }, { partialFilterExpression: { holdRemaining: { $gt: 0 } } });
export const AssessmentRoster = mongoose.model('AssessmentRoster', schema);
