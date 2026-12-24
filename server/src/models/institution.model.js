import mongoose from 'mongoose';
import { institutionStatuses } from '../constants/institutionPolicy.js';
import { coordination, institutionModelOptions, nullableDate, optionalReference, reference, version } from './institutionSchemas.js';

const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
  normalizedName: { type: String, required: true, select: false },
  reference: { type: String, required: true, immutable: true, minlength: 3, maxlength: 80, match: /^[a-z0-9-]+$/ },
  aisheCode: { type: String, minlength: 2, maxlength: 30, uppercase: true, trim: true, default: undefined },
  description: { type: String, maxlength: 2000, default: '' },
  status: { type: String, enum: institutionStatuses, default: 'active', required: true },
  verifiedBy: reference('User'),
  verifiedAt: { type: Date, required: true },
  createdBy: reference('User', { immutable: true }),
  updatedBy: reference('User'),
  verificationNote: { type: String, required: true, trim: true, minlength: 1, maxlength: 500, select: false },
  suspendedAt: nullableDate,
  suspendedBy: optionalReference('User'),
  version,
  coordination,
}, institutionModelOptions);

schema.index({ reference: 1 }, { unique: true });
schema.index({ aisheCode: 1 }, { unique: true, partialFilterExpression: { aisheCode: { $type: 'string' } } });
schema.index({ status: 1, normalizedName: 1, _id: 1 });
export const Institution = mongoose.model('Institution', schema);
