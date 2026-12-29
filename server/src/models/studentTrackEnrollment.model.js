import mongoose from 'mongoose';
import { difficulties, topicIds } from '../constants/problemTopics.js';
import { slugPattern } from '../validators/problem.validator.js';
import { curriculumFields, curriculumModules, problemReferenceFields, safeVersion } from './placementTrack.model.js';
import { validCalendarDate } from '../utils/analyticsDates.js';

const { ObjectId } = mongoose.Schema.Types;
export const enrollmentStatuses = ['active', 'paused', 'left'];
const snapshotProblem = new mongoose.Schema({
  ...problemReferenceFields,
  slug: { type: String, required: true, maxlength: 100, match: slugPattern },
  title: { type: String, required: true, minlength: 2, maxlength: 120 },
  difficulty: { type: String, required: true, enum: difficulties },
  topics: { type: [{ type: String, enum: topicIds }], validate: (values) => values.length <= 10 && new Set(values).size === values.length },
}, { _id: false });
const curriculumSchema = new mongoose.Schema({ ...curriculumFields, modules: curriculumModules(snapshotProblem) }, { _id: false });
const enrollmentSchema = new mongoose.Schema({
  studentId: { type: ObjectId, ref: 'User', required: true, immutable: true },
  trackId: { type: ObjectId, ref: 'PlacementTrack', required: true, immutable: true },
  enrolledTrackVersion: { type: Number, required: true, min: 1, validate: Number.isSafeInteger, immutable: true },
  curriculum: { type: curriculumSchema, required: true, immutable: true },
  enrolledAt: { type: Date, required: true, immutable: true },
  status: { type: String, enum: enrollmentStatuses, required: true, default: 'active' },
  targetCompletionDate: { type: String, default: null, validate: (value) => value === null || validCalendarDate(value) },
  version: safeVersion,
}, { collection: 'studentTrackEnrollments', timestamps: true, autoCreate: false, autoIndex: false });
enrollmentSchema.index({ studentId: 1, trackId: 1 }, { unique: true });
enrollmentSchema.index({ studentId: 1, status: 1, enrolledAt: -1, _id: -1 });
enrollmentSchema.index({ studentId: 1, enrolledAt: -1, _id: -1 });
// Mongoose's immutable parent option alone does not protect dot-path updates into a subdocument.
enrollmentSchema.pre('save', function () {
  if (!this.isNew && this.isModified('curriculum')) throw new Error('Enrollment curriculum is immutable');
});
enrollmentSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate'], function () {
  const update = this.getUpdate();
  const mutable = new Set(['status', 'targetCompletionDate', 'version', 'updatedAt']);
  if (Array.isArray(update) || Object.entries(update).some(([operator, fields]) => {
    if (operator === '$setOnInsert') return Object.keys(fields).some((key) => key !== 'createdAt');
    if (operator !== '$set' && operator !== '$inc') return !mutable.has(operator);
    return Object.keys(fields).some((key) => !mutable.has(key));
  })) throw new Error('Enrollment curriculum and identity are immutable');
});
enrollmentSchema.pre(['replaceOne', 'findOneAndReplace', 'bulkWrite'], function () {
  throw new Error('Enrollment curriculum and identity are immutable');
});
export const StudentTrackEnrollment = mongoose.model('StudentTrackEnrollment', enrollmentSchema);
