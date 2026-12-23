import mongoose from 'mongoose';
import { difficulties, problemStatuses, topicIds } from '../constants/problemTopics.js';
import { slugPattern } from '../validators/problem.validator.js';
import { trackCategories } from '../validators/placementTrack.validator.js';

const { ObjectId } = mongoose.Schema.Types;
export const safeVersion = { type: Number, required: true, default: 0, min: 0, validate: Number.isSafeInteger };
const text = (maxlength, defaultValue = '') => ({ type: String, trim: true, maxlength, default: defaultValue });
export const curriculumFields = {
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  slug: { type: String, required: true, immutable: true, maxlength: 100, match: slugPattern },
  description: text(2000),
  category: { type: String, required: true, enum: trackCategories, default: 'general' },
  companyLabel: { ...text(80, null), validate: { validator(value) {
    return this.category === 'company-style' ? Boolean(value?.trim()) : value === null;
  }, message: 'Invalid company label for category' } },
  difficulty: { type: String, required: true, enum: difficulties, default: 'easy' },
  estimatedDurationDays: { type: Number, required: true, default: 30, min: 1, max: 365, validate: Number.isSafeInteger },
  prerequisites: { type: [{ type: String, enum: topicIds }], validate: (values) => values.length <= 24 && new Set(values).size === values.length },
  objectives: { type: [{ type: String, trim: true, minlength: 1, maxlength: 200 }], validate: (values) => values.length <= 10 && values.every(Boolean) },
};
export const problemReferenceFields = {
  problemId: { type: ObjectId, ref: 'Problem', required: true }, required: { type: Boolean, required: true, default: true },
};
export function curriculumModules(problemSchema) {
  const moduleSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 }, description: text(500),
    problems: { type: [problemSchema], validate: (problems) => problems.length <= 20 },
  }, { _id: false });
  return { type: [moduleSchema], validate: (modules) => {
    const ids = modules.flatMap(({ problems }) => problems.map(({ problemId }) => String(problemId)));
    return modules.length <= 10 && ids.length <= 80 && new Set(ids).size === ids.length;
  } };
}
const problemReference = new mongoose.Schema(problemReferenceFields, { _id: false });
const placementTrackSchema = new mongoose.Schema({
  ...curriculumFields, modules: curriculumModules(problemReference),
  status: { type: String, required: true, enum: problemStatuses, default: 'draft' },
  version: safeVersion, editVersion: safeVersion,
  createdBy: { type: ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: ObjectId, ref: 'User', required: true },
  publishedAt: { type: Date, default: null },
  coordination: { type: Number, default: 0, select: false },
}, { collection: 'placementTracks', timestamps: true, autoCreate: false, autoIndex: false });
placementTrackSchema.index({ slug: 1 }, { unique: true });
placementTrackSchema.index({ status: 1, title: 1, _id: 1 });
export const PlacementTrack = mongoose.model('PlacementTrack', placementTrackSchema);
