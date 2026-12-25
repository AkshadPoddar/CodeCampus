import mongoose from 'mongoose';
import { auditActions, batchMembershipStatuses, batchStatuses, institutionStatuses, membershipStatuses } from '../constants/institutionPolicy.js';
import { reference } from './institutionSchemas.js';
import { assessmentStatuses } from '../constants/assessmentPolicy.js';

const statuses = [...new Set([...institutionStatuses, ...membershipStatuses, ...batchStatuses, ...batchMembershipStatuses, ...assessmentStatuses])];
const schema = new mongoose.Schema({
  institutionId: reference('Institution', { immutable: true }),
  actorId: reference('User', { immutable: true }),
  actorRole: { type: String, enum: ['admin', 'coordinator', 'student'], immutable: true, required: true },
  action: { type: String, enum: auditActions, immutable: true, required: true },
  resourceType: { type: String, enum: ['institution', 'institution-membership', 'batch', 'batch-membership', 'assessment'], immutable: true, required: true },
  resourceId: { type: mongoose.Schema.Types.ObjectId, required: true, immutable: true },
  beforeStatus: { type: String, enum: statuses, immutable: true },
  afterStatus: { type: String, enum: statuses, immutable: true },
  beforeVersion: { type: Number, min: 1, immutable: true, validate: Number.isSafeInteger },
  afterVersion: { type: Number, min: 1, immutable: true, validate: Number.isSafeInteger },
  reason: { type: String, maxlength: 500, immutable: true, select: false },
  changedFields: { type: [String], default: [], immutable: true, validate: (fields) => fields.length <= 20 },
  createdAt: { type: Date, default: Date.now, immutable: true, required: true },
}, { autoCreate: false, autoIndex: false });
schema.index({ institutionId: 1, createdAt: -1, _id: -1 });
export const InstitutionalAudit = mongoose.model('InstitutionalAudit', schema);
