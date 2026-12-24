import mongoose from 'mongoose';
import { Institution } from '../../models/institution.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { Batch } from '../../models/batch.model.js';
import { BatchMembership } from '../../models/batchMembership.model.js';
import { InstitutionalAudit } from '../../models/institutionalAudit.model.js';
import { User } from '../../models/user.model.js';
import { institutionPolicy as policy } from '../../constants/institutionPolicy.js';
import { ApiError } from '../../utils/ApiError.js';

export const oid = (id) => new mongoose.Types.ObjectId(id);
export const sameId = (left, right) => String(left) === String(right);
export const literalSearch = (value) => new RegExp(RegExp.escape(value), 'i');
export const models = [Institution, InstitutionMembership, Batch, BatchMembership, InstitutionalAudit];
let indexes;
export function ensureInstitutionIndexes() {
  indexes ??= Promise.all(models.map((model) => model.createIndexes())).catch((error) => { indexes = undefined; throw error; });
  return indexes;
}

export function institutionError(status, code, message) {
  const error = new ApiError(status, message);
  error.publicCode = code;
  return error;
}
export const missing = () => institutionError(404, 'resource_not_found', 'Resource not found');
export const conflict = (message = 'The record changed. Reload and try again.') => institutionError(409, 'version_conflict', message);
export const lifecycle = (message = 'The current status does not permit this action') => institutionError(409, 'invalid_transition', message);
export const membershipConflict = (message) => institutionError(409, 'membership_conflict', message);
export const duplicate = () => institutionError(409, 'duplicate_reference', 'A record with this reference or name already exists');
export const ownMembershipRequired = () => institutionError(403, 'membership_required', 'An active approved institutional membership is required');

export function checkVersion(record, expected) {
  if (record.version !== expected) throw conflict();
}

const transactionOptions = { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, timeoutMS: 15000 };
export async function institutionTransaction(callback) {
  await ensureInstitutionIndexes();
  try {
    return await Institution.db.transaction(callback, transactionOptions);
  } catch (error) {
    if (error.code === 11000) throw duplicate();
    throw error;
  }
}

export async function currentAccount(actor, session) {
  const account = await User.findOne({ _id: actor.id, role: actor.role, isActive: true })
    .select('fullName email role isActive').session(session).lean();
  if (!account) throw new ApiError(401, 'Active account required');
  return account;
}

// A write to the institution serializes every scoped mutation, including revocation and archive.
export async function lockInstitution(institutionId, actor, session, { active = true } = {}) {
  const institution = await Institution.findOneAndUpdate({ _id: institutionId, ...(active && { status: 'active' }) },
    { $inc: { coordination: 1 } }, { session, timestamps: false, returnDocument: 'after' })
    .select(actor.role === 'admin' ? '+verificationNote' : '').lean();
  if (!institution) throw missing();
  await currentAccount(actor, session);
  if (actor.role === 'coordinator') await requireAssignment(institutionId, actor.id, session);
  return institution;
}

export async function requireAssignment(institutionId, userId, session) {
  const assignment = await InstitutionMembership.exists({ institutionId, userId, membershipRole: 'coordinator', status: 'approved' }).session(session);
  if (!assignment) throw missing();
}

// The user lock protects relationship caps across different institutions.
export async function lockAccount(userId, role, session, { active = true } = {}) {
  const user = await User.findOneAndUpdate({ _id: userId, ...(active && { role, isActive: true }) },
    { $inc: { assessmentCoordination: 1 } }, { session, timestamps: false, returnDocument: 'after' })
    .select('fullName email role isActive').lean();
  if (!user) throw missing();
  return user;
}

export async function scopedRead(actor, institutionId, callback) {
  return Institution.db.transaction(async (session) => {
    await currentAccount(actor, session);
    const institution = await Institution.findById(institutionId).select(actor.role === 'admin' ? '+verificationNote' : '').session(session).lean();
    if (!institution) throw missing();
    if (actor.role === 'coordinator') {
      if (institution.status !== 'active') throw missing();
      await requireAssignment(institutionId, actor.id, session);
    }
    if (actor.role === 'student') {
      const membership = await InstitutionMembership.findOne({
        institutionId, userId: actor.id, membershipRole: 'student',
      }).session(session).lean();
      if (!membership) throw missing();
      if (institution.status !== 'active' || membership.status !== 'approved') throw ownMembershipRequired();
    }
    return callback(institution, session);
  }, transactionOptions);
}

export function readSnapshot(actor, callback) {
  return Institution.db.transaction(async (session) => {
    await currentAccount(actor, session);
    return callback(session);
  }, transactionOptions);
}

export async function auditChange(actor, institutionId, action, resourceType, before, after, session, { reason, changedFields = [] } = {}) {
  await InstitutionalAudit.create([{
    institutionId, actorId: actor.id, actorRole: actor.role, action, resourceType, resourceId: after._id,
    beforeStatus: before?.status, afterStatus: after.status, beforeVersion: before?.version, afterVersion: after.version,
    reason, changedFields,
  }], { session });
}

export function aggregate(model, pipeline, session) {
  return model.aggregate(pipeline).session(session).allowDiskUse(false).option({ maxTimeMS: policy.queryTimeoutMs });
}

export async function pageRows(model, pipeline, order, query, session, projection) {
  const { page, limit } = query;
  const rows = await aggregate(model, [...pipeline, { $facet: {
    items: [{ $sort: order }, { $skip: (page - 1) * limit }, { $limit: limit }, ...(projection ? [{ $project: projection }] : [])],
    count: [{ $count: 'total' }],
  } }], session);
  const { items, count } = rows[0];
  const totalItems = count[0]?.total ?? 0;
  const totalPages = Math.ceil(totalItems / limit);
  return { items, pagination: { page, limit, totalItems, totalPages, hasNextPage: page < totalPages, hasPreviousPage: page > 1 } };
}
