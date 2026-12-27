import mongoose from 'mongoose';
import { institutionModelOptions, reference, nullableDate, version } from './institutionSchemas.js';
import { gradingModes, assessmentPolicy } from '../constants/assessmentPolicy.js';

export const attemptStatuses = ['in-progress', 'submitted', 'expired', 'cancelled'];
const integer = (min, max) => ({ type: Number, required: true, min, max, validate: Number.isSafeInteger });
const admission = new mongoose.Schema({
  snapshotId: reference('AssessmentProblemSnapshot', { immutable: true }),
  submissions: integer(0, 3), sampleRuns: integer(0, 2),
}, { _id: false });
const schema = new mongoose.Schema({
  assessmentId: reference('Assessment', { immutable: true }),
  institutionId: reference('Institution', { immutable: true }),
  studentId: reference('User', { immutable: true }),
  rosterId: reference('AssessmentRoster', { immutable: true }),
  assessmentVersion: { ...integer(1, Number.MAX_SAFE_INTEGER), immutable: true },
  status: { type: String, enum: attemptStatuses, default: 'in-progress', required: true },
  startedAt: { type: Date, required: true, immutable: true },
  deadlineAt: { type: Date, required: true, immutable: true },
  finishedAt: nullableDate,
  gradingMode: { type: String, enum: gradingModes, required: true, immutable: true },
  closureReason: { type: String, enum: ['manual-finish', 'deadline', 'membership-revoked', 'event-cancelled', 'inactive-account'], default: null },
  version,
  admissions: { type: [admission], required: true, validate: (rows) => rows.length > 0 &&
    rows.length <= assessmentPolicy.maxProblems && new Set(rows.map(({ snapshotId }) => String(snapshotId))).size === rows.length },
}, institutionModelOptions);
schema.index({ assessmentId: 1, studentId: 1 }, { unique: true });
schema.index({ studentId: 1, status: 1, deadlineAt: 1, _id: 1 });
schema.index({ assessmentId: 1, status: 1, studentId: 1 });
schema.index({ institutionId: 1, studentId: 1, status: 1, deadlineAt: 1 });
// The worker has no student scope when finding bounded overdue attempts.
schema.index({ status: 1, deadlineAt: 1, _id: 1 });
export const AssessmentAttempt = mongoose.model('AssessmentAttempt', schema);
