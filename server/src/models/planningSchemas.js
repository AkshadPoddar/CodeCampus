import mongoose from 'mongoose';
import { difficulties, topicIds } from '../constants/problemTopics.js';
import { planningPolicy as policy } from '../constants/planningPolicy.js';
import { validCalendarDate, validTimezone } from '../utils/analyticsDates.js';
import { slugPattern } from '../validators/problem.validator.js';

const integer = (min, max, fallback) => ({ type: Number, required: true, min, max, default: fallback, validate: Number.isSafeInteger });
export const targetFields = { availableMinutes: integer(15, 240, policy.availableMinutes), newProblems: integer(0, 10, policy.newProblems), revisions: integer(0, 15, policy.revisions) };
export const preferenceFields = {
  preferredDifficulty: { type: String, enum: [...difficulties, null], default: null },
  preferredTopics: { type: [{ type: String, enum: topicIds }], validate: (values) => values.length <= 8 && new Set(values).size === values.length },
  placementInterests: { type: [{ type: String, maxlength: 100, match: slugPattern }], validate: (values) => values.length <= 10 && new Set(values).size === values.length },
};
export const positiveTargets = (targets) => targets.newProblems > 0 || targets.revisions > 0;
export const practicePreferencesSchema = new mongoose.Schema({ ...targetFields, ...preferenceFields,
  timezone: { type: String, required: true, default: policy.timezone, validate: validTimezone },
  version: integer(0, Number.MAX_SAFE_INTEGER, 0),
}, { _id: false });
export const planningCalendarSchema = new mongoose.Schema({
  timezone: { type: String, required: true, validate: validTimezone },
  localDate: { type: String, required: true, validate: validCalendarDate },
  windowStartAt: { type: Date, required: true }, windowEndAt: { type: Date, required: true, validate: { validator(value) { return value > this.windowStartAt; } } },
  pendingTimezone: { type: String, default: null, validate: (value) => value === null || validTimezone(value) },
  effectiveAt: { type: Date, default: null }, bridge: { type: Boolean, default: false },
}, { _id: false });
