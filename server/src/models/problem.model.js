import mongoose from 'mongoose';
import { difficulties, problemLimits as limits, problemStatuses, topicIds } from '../constants/problemTopics.js';
import { slugPattern } from '../validators/problem.validator.js';

const { ObjectId } = mongoose.Schema.Types;
const optionalText = (maxlength) => ({ type: String, default: '', trim: true, maxlength });
const limitMetadata = ([min, max], fallback) => ({
  type: Number, required: true, min, max, default: fallback, validate: Number.isInteger,
});
const textItems = (max) => ({
  type: [{ type: String, trim: true, minlength: 1, maxlength: limits.listItem }],
  validate: (values) => values.length <= max,
});

const problemSchema = new mongoose.Schema({
  problemNumber: { type: Number, required: true, min: 1, validate: Number.isSafeInteger, unique: true, immutable: true },
  title: { type: String, required: true, trim: true, minlength: 2, maxlength: limits.title },
  slug: {
    type: String, required: true, unique: true, immutable: true, lowercase: true, trim: true,
    maxlength: limits.slug, match: slugPattern,
  },
  seedKey: { type: String, maxlength: 100, match: slugPattern, immutable: true, unique: true, sparse: true },
  description: optionalText(limits.description),
  difficulty: { type: String, enum: difficulties, default: 'easy', required: true },
  topics: {
    type: [{ type: String, enum: topicIds }],
    validate: (topics) => topics.length <= limits.topics && new Set(topics).size === topics.length,
  },
  constraints: textItems(limits.constraints),
  inputFormat: optionalText(limits.format),
  outputFormat: optionalText(limits.format),
  hints: textItems(limits.hints),
  supportedLanguages: {
    type: [{ type: String, enum: ['java'] }], default: () => ['java'],
    validate: (languages) => languages.length === 1 && languages[0] === 'java',
  },
  starterCode: { java: { type: String, default: '', maxlength: limits.java } },
  timeLimitMs: limitMetadata(limits.time, 1000),
  memoryLimitMb: limitMetadata(limits.memory, 256),
  judgeMode: { type: String, enum: ['stdio'], default: 'stdio', required: true, immutable: true },
  status: { type: String, enum: problemStatuses, default: 'draft', required: true },
  createdBy: { type: ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: ObjectId, ref: 'User', required: true },
  publishedAt: { type: Date, default: null },
  revision: { type: Number, default: 0, select: false },
  judgeAdmissions: { type: Number, select: false },
  trackCoordination: { type: Number, select: false },
}, { timestamps: true, autoCreate: false, autoIndex: false });

problemSchema.index({ status: 1, problemNumber: 1 });
problemSchema.index({ status: 1, difficulty: 1, problemNumber: 1 });
problemSchema.index({ status: 1, topics: 1, problemNumber: 1 });

export const Problem = mongoose.model('Problem', problemSchema);
