import mongoose from 'mongoose';
import { difficulties, problemLimits as limits, topicIds } from '../constants/problemTopics.js';
import { reference } from './institutionSchemas.js';
import { assessmentPolicy as policy } from '../constants/assessmentPolicy.js';

const integer = (min, max) => ({ type: Number, min, max, required: true, validate: Number.isSafeInteger, immutable: true });
const text = (max) => ({ type: String, maxlength: max, immutable: true, default: '' });
const caseFields = {
  caseId: reference('TestCase', { immutable: true }),
  order: integer(1, limits.testCaseOrder), input: text(limits.testCaseText), expectedOutput: text(limits.testCaseText),
};
const sample = new mongoose.Schema({ ...caseFields, explanation: text(limits.explanation) }, { _id: false });
const hidden = new mongoose.Schema(caseFields, { _id: false });
const schema = new mongoose.Schema({
  problemId: reference('Problem', { immutable: true }),
  revision: integer(0, Number.MAX_SAFE_INTEGER), statementVersion: integer(0, Number.MAX_SAFE_INTEGER),
  testCaseVersion: integer(0, Number.MAX_SAFE_INTEGER), problemNumber: integer(1, Number.MAX_SAFE_INTEGER),
  title: { ...text(limits.title), required: true }, slug: { ...text(limits.slug), required: true },
  difficulty: { type: String, enum: difficulties, immutable: true, required: true },
  topics: { type: [{ type: String, enum: topicIds }], immutable: true, validate: (rows) => rows.length <= limits.topics && new Set(rows).size === rows.length },
  description: text(limits.description), constraints: { type: [{ type: String, minlength: 1, maxlength: limits.listItem }], immutable: true, validate: (rows) => rows.length <= limits.constraints },
  inputFormat: text(limits.format), outputFormat: text(limits.format), starterCode: { java: text(limits.java) },
  timeLimitMs: integer(...limits.time), memoryLimitMb: integer(...limits.memory),
  judgeMode: { type: String, enum: ['stdio'], immutable: true, required: true },
  languages: { type: [{ type: String, enum: ['java'] }], immutable: true, validate: (rows) => rows.length === 1 && rows[0] === 'java' },
  sampleCases: { type: [sample], immutable: true, select: false, validate: (rows) => rows.length > 0 && rows.length <= policy.maxCases },
  hiddenCases: { type: [hidden], immutable: true, select: false, validate: (rows) => rows.length > 0 && rows.length <= policy.maxCases },
  caseCount: integer(2, policy.maxCases),
  digest: { type: String, required: true, immutable: true, select: false, match: /^[a-f0-9]{64}$/ },
  createdAt: { type: Date, default: Date.now, immutable: true },
}, { autoCreate: false, autoIndex: false });
schema.index({ problemId: 1, revision: 1 }, { unique: true });
export const AssessmentProblemSnapshot = mongoose.model('AssessmentProblemSnapshot', schema);
