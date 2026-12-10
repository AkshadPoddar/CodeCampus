import mongoose from 'mongoose';
import { problemLimits as limits, testCaseVisibilities } from '../constants/problemTopics.js';

const testCaseSchema = new mongoose.Schema({
  problemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Problem', required: true, immutable: true },
  // Empty strings are valid standard streams, so Mongoose's string required check is unsuitable.
  input: { type: String, default: '', maxlength: limits.testCaseText },
  expectedOutput: { type: String, default: '', maxlength: limits.testCaseText },
  explanation: { type: String, default: '', maxlength: limits.explanation },
  visibility: { type: String, enum: testCaseVisibilities, required: true },
  order: { type: Number, required: true, min: 1, max: limits.testCaseOrder, validate: Number.isInteger },
}, { timestamps: true, collection: 'testCases', autoCreate: false, autoIndex: false });

testCaseSchema.index({ problemId: 1, order: 1 }, { unique: true });
testCaseSchema.index({ problemId: 1, visibility: 1, order: 1 });

export const TestCase = mongoose.model('TestCase', testCaseSchema);
