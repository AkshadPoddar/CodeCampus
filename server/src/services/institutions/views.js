import { Batch } from '../../models/batch.model.js';
import { BatchMembership } from '../../models/batchMembership.model.js';
import { Institution } from '../../models/institution.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { User } from '../../models/user.model.js';
import { aggregate, oid, sameId } from './scope.js';

export function institutionView(record, admin = false) {
  const { reference, name, aisheCode, description, status, version, verifiedAt, createdAt, updatedAt } = record;
  return { id: String(record._id), reference, name, aisheCode, description, status, version, verifiedAt, createdAt, updatedAt,
    ...(admin && { verifiedBy: String(record.verifiedBy), verificationNote: record.verificationNote, suspendedAt: record.suspendedAt }) };
}

export function relationshipView(record, institution, user, admin = false) {
  return {
    id: String(record._id),
    institution: { id: String(institution._id), reference: institution.reference, name: institution.name, status: institution.status },
    userId: String(record.userId), displayName: user?.fullName ?? 'Unavailable account', membershipRole: record.membershipRole,
    status: record.status, generation: record.generation, requestedAt: record.requestedAt, approvedAt: record.approvedAt,
    revokedAt: record.revokedAt, version: record.version,
    ...(admin && { email: user?.email, reason: record.reason }),
    ...(!admin && record.status === 'rejected' && { message: 'Your membership request was rejected.' }),
  };
}

export function batchView(batch, studentCount) {
  const { name, description, department, academicYear, graduationYear, status, version, createdAt, updatedAt } = batch;
  return {
    id: String(batch._id), institutionId: String(batch.institutionId), name, description, department, academicYear,
    graduationYear, status, studentCount, version, createdAt, updatedAt,
  };
}

export function batchStudentView(row, status = row.effectiveStatus ?? row.status) {
  return { studentId: String(row.studentId), displayName: row.user?.fullName ?? 'Unavailable account',
    batchMembershipId: String(row._id), status, joinedAt: row.joinedAt, removedAt: row.removedAt, version: row.version };
}

export const userLookup = (localField, email = false) => ({
  $lookup: { from: User.collection.name, localField, foreignField: '_id', as: 'user',
    pipeline: [{ $project: { fullName: 1, role: 1, isActive: 1, ...(email && { email: 1 }) } }] },
});
const institutionLookup = {
  $lookup: { from: Institution.collection.name, localField: 'institutionId', foreignField: '_id', as: 'institution',
    pipeline: [{ $project: { reference: 1, name: 1, status: 1 } }] },
};

export function relationshipPipeline(match, admin = false, search) {
  const pipeline = [{ $match: match }, userLookup('userId', admin), institutionLookup,
    { $unwind: '$institution' }, { $unwind: { path: '$user', preserveNullAndEmptyArrays: true } }];
  if (search) pipeline.push({ $match: { $or: [{ 'user.fullName': search }, ...(admin ? [{ 'user.email': search }] : [])] } });
  return pipeline;
}

// A stored active row is effective only while all original scoped relationships remain valid.
export function batchMembershipPipeline(match) {
  return [
    { $match: match },
    { $lookup: { from: Batch.collection.name, localField: 'batchId', foreignField: '_id', as: 'batch',
      pipeline: [{ $project: { institutionId: 1, name: 1, status: 1 } }] } },
    { $lookup: { from: InstitutionMembership.collection.name, localField: 'membershipId', foreignField: '_id', as: 'approval',
      pipeline: [{ $project: { institutionId: 1, userId: 1, membershipRole: 1, status: 1, generation: 1 } }] } },
    userLookup('studentId'),
    { $set: { batch: { $first: '$batch' }, approval: { $first: '$approval' }, user: { $first: '$user' } } },
    { $set: { effectiveStatus: { $cond: [{ $and: [
      { $eq: ['$status', 'active'] }, { $eq: ['$batch.status', 'active'] },
      { $eq: ['$batch.institutionId', '$institutionId'] }, { $eq: ['$approval.institutionId', '$institutionId'] },
      { $eq: ['$approval.userId', '$studentId'] }, { $eq: ['$approval.membershipRole', 'student'] },
      { $eq: ['$approval.status', 'approved'] }, { $eq: ['$approval.generation', '$membershipGeneration'] },
      { $eq: ['$user.role', 'student'] }, { $eq: ['$user.isActive', true] },
    ] }, 'active', 'removed'] } } },
  ];
}

export async function batchCounts(institutionId, batchIds, session) {
  if (!batchIds.length) return new Map();
  const rows = await aggregate(BatchMembership, [
    ...batchMembershipPipeline({ institutionId: oid(institutionId), batchId: { $in: batchIds }, status: 'active' }),
    { $match: { effectiveStatus: 'active' } }, { $group: { _id: '$batchId', count: { $sum: 1 } } },
  ], session);
  return new Map(rows.map((row) => [String(row._id), row.count]));
}

export async function batchViews(institutionId, records, session) {
  const counts = await batchCounts(institutionId, records.map(({ _id }) => _id), session);
  return records.map((batch) => batchView(batch, counts.get(String(batch._id)) ?? 0));
}

export async function effectiveStudentBatches(studentId, institutionIds, session) {
  if (!institutionIds.length) return [];
  return aggregate(BatchMembership, [
    ...batchMembershipPipeline({ studentId: oid(studentId), institutionId: { $in: institutionIds.map(oid) }, status: 'active' }),
    { $match: { effectiveStatus: 'active' } }, { $sort: { 'batch.name': 1, batchId: 1 } },
    { $project: { institutionId: 1, batchId: 1, 'batch.name': 1 } },
  ], session);
}

export function batchLabels(rows, institutionId) {
  return rows.filter((row) => sameId(row.institutionId, institutionId))
    .map((row) => ({ id: String(row.batchId), name: row.batch.name }));
}
