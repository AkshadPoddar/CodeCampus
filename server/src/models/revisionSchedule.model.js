import mongoose from 'mongoose';
import { revisionPolicy as policy } from '../constants/revisionPolicy.js';
import { validTimezone } from '../utils/analyticsDates.js';

const { ObjectId } = mongoose.Schema.Types;
const counter = { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger };
const immutableReference = (ref) => ({ type: ObjectId, ref, required: true, immutable: true });

const revisionScheduleSchema = new mongoose.Schema({
  studentId: immutableReference('User'),
  problemId: immutableReference('Problem'),
  originatingSubmissionId: immutableReference('Execution'),
  firstCompletedAt: { type: Date, required: true, immutable: true },
  stage: {
    type: Number, required: true, default: policy.initialStage, min: 0,
    max: policy.intervals.length - 1, validate: Number.isInteger,
  },
  intervalDays: {
    type: Number, required: true, default: policy.intervals[policy.initialStage],
    validate: {
      validator(days) { return days === policy.intervals[this.stage]; },
      message: 'Interval must match the revision stage',
    },
  },
  nextReviewAt: {
    type: Date, required: true,
    validate: {
      validator(date) { return date > (this.lastReviewedAt ?? this.firstCompletedAt); },
      message: 'Next review must follow the completion or last review',
    },
  },
  scheduleTimezone: { type: String, required: true, default: policy.timezone, validate: validTimezone },
  lastReviewedAt: {
    type: Date, default: null,
    validate: {
      validator(date) { return date === null || date >= this.firstCompletedAt; },
      message: 'Review time cannot precede first completion',
    },
  },
  lastOutcome: { type: String, enum: [...policy.outcomes, null], default: null },
  reviewCount: counter,
  lapseCount: {
    ...counter,
    validate: {
      validator(count) { return Number.isSafeInteger(count) && count <= this.reviewCount; },
      message: 'Lapses must be nonnegative integers and cannot exceed reviews',
    },
  },
  version: counter,
  methodologyVersion: { type: Number, required: true, enum: [policy.version], default: policy.version },
}, { collection: 'revisionSchedules', timestamps: true, autoCreate: false, autoIndex: false });

revisionScheduleSchema.index({ studentId: 1, problemId: 1 }, { unique: true });
revisionScheduleSchema.index({ studentId: 1, nextReviewAt: 1, _id: 1 });

export const RevisionSchedule = mongoose.model('RevisionSchedule', revisionScheduleSchema);
