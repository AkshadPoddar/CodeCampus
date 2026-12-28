import mongoose from 'mongoose';
import { membershipRoles, membershipStatuses } from '../constants/institutionPolicy.js';
import { coordination, generation, institutionModelOptions, nullableDate, optionalReference, reference, version } from './institutionSchemas.js';

const schema = new mongoose.Schema({
  institutionId: reference('Institution', { immutable: true }),
  userId: reference('User', { immutable: true }),
  membershipRole: { type: String, enum: membershipRoles, required: true, immutable: true },
  status: { type: String, enum: membershipStatuses, required: true, validate: {
    validator(value) { return this.membershipRole !== 'coordinator' || ['approved', 'revoked'].includes(value); },
    message: 'Coordinator assignments must be approved or revoked',
  } },
  generation,
  requestedAt: nullableDate,
  approvedAt: nullableDate,
  rejectedAt: nullableDate,
  revokedAt: nullableDate,
  approvedBy: optionalReference('User'),
  decidedBy: optionalReference('User'),
  reason: { type: String, maxlength: 500, select: false },
  consentVersion: { type: String, maxlength: 20, required() { return this.membershipRole === 'student'; } },
  version,
  coordination,
}, institutionModelOptions);

schema.index({ institutionId: 1, userId: 1, membershipRole: 1 }, { unique: true });
schema.index({ userId: 1, membershipRole: 1, status: 1, institutionId: 1 });
schema.index({ institutionId: 1, membershipRole: 1, status: 1, userId: 1 });
export const InstitutionMembership = mongoose.model('InstitutionMembership', schema);
