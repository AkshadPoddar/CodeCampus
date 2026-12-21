import mongoose from 'mongoose';
import { revisionPolicy as policy, stageAfterRating } from '../constants/revisionPolicy.js';
import { validTimezone } from '../utils/analyticsDates.js';

const { ObjectId } = mongoose.Schema.Types;
const reference = (ref) => ({ type: ObjectId, required: true, ref, immutable: true });
const stage = { type: Number, required: true, min: 0, max: policy.intervals.length - 1, validate: Number.isInteger, immutable: true };
const requiredDate = { type: Date, required: true, immutable: true };

const reviewSchema = new mongoose.Schema({
  studentId: reference('User'),
  problemId: reference('Problem'),
  revisionScheduleId: reference('RevisionSchedule'),
  reviewType: { type: String, enum: ['self-reported', 'official-practice'], required: true, immutable: true },
  submissionId: {
    type: ObjectId, ref: 'Execution', immutable: true,
    required() { return this.reviewType === 'official-practice'; },
    validate: {
      validator(value) { return this.reviewType === 'official-practice' ? value != null : value === undefined; },
      message: 'Submission reference must match review type',
    },
  },
  submissionSuccessful: {
    type: Boolean, default: null, immutable: true,
    validate: {
      validator(value) {
        return this.reviewType === 'self-reported' ? value === null : typeof value === 'boolean';
      },
      message: 'Submission evidence must match review type',
    },
  },
  outcome: {
    type: String, enum: policy.outcomes, required: true, immutable: true,
    validate: {
      validator(value) { return this.submissionSuccessful !== false || value === 'again'; },
      message: 'An unsuccessful official attempt requires Again',
    },
  },
  previousStage: stage,
  resultingStage: {
    ...stage,
    validate: {
      validator(value) {
        return Number.isInteger(this.previousStage) && this.previousStage >= 0
          && this.previousStage < policy.intervals.length && policy.outcomes.includes(this.outcome)
          && value === stageAfterRating(this.previousStage, this.outcome);
      },
      message: 'Resulting stage must match the rating transition',
    },
  },
  previousDueAt: requiredDate,
  reviewedAt: {
    ...requiredDate,
    validate: {
      validator(value) { return value >= this.previousDueAt; },
      message: 'Review must occur at or after the due instant',
    },
  },
  nextReviewAt: {
    ...requiredDate,
    validate: {
      validator(value) { return value > this.reviewedAt; },
      message: 'Next review must follow the review time',
    },
  },
  scheduleTimezone: { type: String, required: true, validate: validTimezone, immutable: true },
  notes: { type: String, trim: true, maxlength: 500, default: '', immutable: true },
  previousVersion: { type: Number, min: 0, required: true, validate: Number.isSafeInteger, immutable: true },
  methodologyVersion: { type: Number, enum: [policy.version], default: policy.version, required: true, immutable: true },
  idempotencyKey: { type: String, match: /^[A-Za-z0-9_-]{1,128}$/, required: true, select: false, immutable: true },
  fingerprint: { type: String, match: /^[a-f0-9]{64}$/, required: true, select: false, immutable: true },
}, { collection: 'revisionReviews', timestamps: true, autoCreate: false, autoIndex: false });

reviewSchema.index({ studentId: 1, idempotencyKey: 1 }, { unique: true });
reviewSchema.index({ revisionScheduleId: 1, previousVersion: 1 }, { unique: true });
reviewSchema.index({ submissionId: 1 }, { unique: true, partialFilterExpression: { submissionId: { $type: 'objectId' } } });
reviewSchema.index({ studentId: 1, reviewedAt: -1, _id: -1 });

// Reviews are append-only through the application model.
reviewSchema.pre('save', function () {
  if (!this.isNew) throw new Error('Revision history is immutable');
});
reviewSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'replaceOne', 'findOneAndReplace',
  'deleteOne', 'deleteMany', 'findOneAndDelete'], function () {
  throw new Error('Revision history is immutable');
});
reviewSchema.pre('deleteOne', { document: true, query: false }, function () {
  throw new Error('Revision history is immutable');
});
reviewSchema.pre('bulkWrite', function () {
  throw new Error('Revision history is immutable');
});

export const RevisionReview = mongoose.model('RevisionReview', reviewSchema);
