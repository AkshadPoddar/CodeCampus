import mongoose from 'mongoose';
import { batchMembershipStatuses } from '../constants/institutionPolicy.js';
import { generation, institutionModelOptions, nullableDate, optionalReference, reference, version } from './institutionSchemas.js';

const schema = new mongoose.Schema({
  institutionId: reference('Institution', { immutable: true }),
  batchId: reference('Batch', { immutable: true }),
  studentId: reference('User', { immutable: true }),
  membershipId: reference('InstitutionMembership', { immutable: true }),
  membershipGeneration: { ...generation, min: 1 },
  generation: { ...generation, default: 1, min: 1 },
  status: { type: String, enum: batchMembershipStatuses, required: true, default: 'active' },
  assignedBy: reference('User'),
  joinedAt: { type: Date, required: true },
  removedBy: optionalReference('User'),
  removedAt: nullableDate,
  version,
}, institutionModelOptions);

schema.index({ batchId: 1, studentId: 1 }, { unique: true });
schema.index({ institutionId: 1, studentId: 1, status: 1, batchId: 1 });
schema.index({ institutionId: 1, batchId: 1, status: 1, studentId: 1 });
export const BatchMembership = mongoose.model('BatchMembership', schema);
