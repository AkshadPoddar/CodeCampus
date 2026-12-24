import mongoose from 'mongoose';
import { planningCalendarSchema, positiveTargets, practicePreferencesSchema } from './planningSchemas.js';

export const roles = ['student', 'coordinator', 'admin'];

const revisionReconciliationSchema = new mongoose.Schema({
  state: { type: String, enum: ['in-progress', 'caught-up'], required: true },
  cursorCreatedAt: Date,
  cursorId: mongoose.Schema.Types.ObjectId,
  sweepStartedAt: { type: Date, required: true },
  upperCreatedAt: { type: Date, required: true },
  upperId: mongoose.Schema.Types.ObjectId,
  version: { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger },
  nextSweepAt: { type: Date, default: null },
}, { _id: false });

const userSchema = new mongoose.Schema({
  fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: roles, default: 'student', required: true },
  college: { type: String, trim: true, minlength: 2, maxlength: 250 },
  department: { type: String, trim: true, minlength: 2, maxlength: 80 },
  graduationYear: { type: Number, min: 1900, max: 2100, validate: Number.isInteger },
  isActive: { type: Boolean, default: true, required: true },
  lastLoginAt: { type: Date, default: null },
  assessmentCoordination: { type: Number, min: 0, validate: Number.isSafeInteger, select: false },
  primaryEnrollmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'StudentTrackEnrollment', default: null, select: false },
  practicePreferences: { type: practicePreferencesSchema, default: undefined, select: false, validate: positiveTargets },
  planningCalendar: { type: planningCalendarSchema, default: undefined, select: false },
  revisionReconciliation: {
    type: revisionReconciliationSchema, default: undefined, select: false,
    validate: {
      validator(marker) {
        return marker != null && Boolean(marker.cursorCreatedAt) === Boolean(marker.cursorId)
          && (!marker.cursorId || Boolean(marker.upperId))
          && (marker.state === 'in-progress' ? Boolean(marker.upperId) && marker.nextSweepAt === null : Boolean(marker.nextSweepAt));
      },
      message: 'Invalid revision reconciliation checkpoint',
    },
  },
}, { timestamps: true, autoCreate: false, autoIndex: false });

export const User = mongoose.model('User', userSchema);

export function publicUser(user) {
  const { fullName, email, role, college, department, graduationYear } = user;
  return { id: String(user._id), fullName, email, role, college, department, graduationYear };
}
