import mongoose from 'mongoose';
import { planningPolicy as policy } from '../constants/planningPolicy.js';
import { validCalendarDate, validTimezone } from '../utils/analyticsDates.js';
import { positiveTargets, preferenceFields, targetFields } from './planningSchemas.js';
import { safeVersion } from './placementTrack.model.js';

const { ObjectId } = mongoose.Schema.Types;
const itemFields = {
  problemId: { type: ObjectId, ref: 'Problem', required: true },
  activityType: { type: String, enum: ['new-practice', 'revision'], required: true },
  source: { type: String, enum: ['revision', 'weak-topic', 'primary-track', 'recommendation', 'foundation'], required: true,
    validate: { validator(value) { return (value === 'revision') === (this.activityType === 'revision'); }, message: 'Source must match activity type' } },
  reasons: { type: [{ type: String, trim: true, minlength: 1, maxlength: 200 }], validate: (values) => values.length >= 1 && values.length <= 4 && values.every(Boolean) },
  estimatedMinutes: { type: Number, required: true, enum: [10, 15, 30, 45],
    validate: { validator(value) { return (value === 10) === (this.activityType === 'revision'); }, message: 'Estimate must match activity type' } },
  selectedAt: { type: Date, required: true },
  revisionScheduleId: { type: ObjectId, ref: 'RevisionSchedule', required() { return this.activityType === 'revision'; },
    validate: { validator(value) { return this.activityType === 'revision' || value == null; }, message: 'Only revision items reference a schedule' } },
  enrollmentId: { type: ObjectId, ref: 'StudentTrackEnrollment' },
};
const itemSchema = new mongoose.Schema(itemFields, { _id: false });
const displacedSchema = new mongoose.Schema({ ...itemFields, displacedAt: { type: Date, required: true } }, { _id: false });
const targetsSchema = new mongoose.Schema(targetFields, { _id: false });
const preferencesSchema = new mongoose.Schema(preferenceFields, { _id: false });
const dailyStudyPlanSchema = new mongoose.Schema({
  studentId: { type: ObjectId, ref: 'User', required: true, immutable: true },
  localDate: { type: String, required: true, validate: validCalendarDate, immutable: true },
  timezone: { type: String, required: true, validate: validTimezone, immutable: true },
  windowStartAt: { type: Date, required: true, immutable: true },
  windowEndAt: { type: Date, required: true, immutable: true, validate: { validator(value) { return value > this.windowStartAt; } } },
  targets: { type: targetsSchema, required: true, validate: positiveTargets },
  preferenceSnapshot: { type: preferencesSchema, required: true },
  primaryEnrollmentId: { type: ObjectId, ref: 'StudentTrackEnrollment', default: null, immutable: true },
  items: { type: [itemSchema], validate: (items) => items.length <= policy.maxItems && new Set(items.map(({ problemId }) => String(problemId))).size === items.length },
  displacedItems: { type: [displacedSchema], validate: (items) => items.length <= policy.maxDisplaced },
  generatedAt: { type: Date, required: true, immutable: true }, lastRefreshedAt: { type: Date, default: null },
  refreshCount: { ...safeVersion, max: policy.maxRefreshes }, planVersion: safeVersion,
  methodologyVersion: { type: Number, required: true, enum: [policy.version], default: policy.version, immutable: true },
}, { collection: 'dailyStudyPlans', timestamps: true, autoCreate: false, autoIndex: false });
dailyStudyPlanSchema.index({ studentId: 1, localDate: 1 }, { unique: true });
export const DailyStudyPlan = mongoose.model('DailyStudyPlan', dailyStudyPlanSchema);
