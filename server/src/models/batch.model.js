import mongoose from 'mongoose';
import { batchStatuses, consecutiveAcademicYear } from '../constants/institutionPolicy.js';
import { institutionModelOptions, nullableDate, optionalReference, reference, version } from './institutionSchemas.js';

const schema = new mongoose.Schema({
  institutionId: reference('Institution', { immutable: true }),
  createdBy: reference('User', { immutable: true }),
  updatedBy: reference('User'),
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  normalizedName: { type: String, required: true, select: false },
  description: { type: String, maxlength: 2000, default: '' },
  department: { type: String, maxlength: 80, trim: true },
  academicYear: { type: String, validate: consecutiveAcademicYear },
  graduationYear: { type: Number, min: 1900, max: 2100, validate: Number.isInteger },
  status: { type: String, enum: batchStatuses, default: 'active', required: true },
  archivedAt: nullableDate,
  archivedBy: optionalReference('User'),
  version,
}, institutionModelOptions);

schema.index({ institutionId: 1, normalizedName: 1 }, { unique: true });
schema.index({ institutionId: 1, status: 1, normalizedName: 1, _id: 1 });
export const Batch = mongoose.model('Batch', schema);
