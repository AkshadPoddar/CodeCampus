import { z } from 'zod';
import { auditActions, batchMembershipStatuses, batchStatuses, consecutiveAcademicYear, institutionStatuses, membershipStatuses, normalizeInstitutionName } from '../constants/institutionPolicy.js';
import { objectIdSchema } from './problem.validator.js';
import { emptyQuery, paginationFields } from './placementTrack.validator.js';

export { emptyQuery };
const id = objectIdSchema.transform((value) => value.toLowerCase());
const text = (min, max) => z.string().trim().min(min).max(max).refine((value) => value.isWellFormed(), 'Use valid Unicode characters');
const name = text(2, 120).refine((value) => {
  const normalized = normalizeInstitutionName(value);
  return normalized.length >= 2 && normalized.length <= 120;
}, 'Use a name with 2–120 normalized characters');
const description = text(0, 2000);
const reason = text(1, 500);
const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const reference = z.string().trim().min(3).max(80).regex(/^[a-z0-9-]+$/);
const aisheCode = text(2, 30).transform((value) => value.toUpperCase()).pipe(z.string().max(30));
const search = text(2, 100).optional();
const list = { ...paginationFields, search };
const department = text(1, 80);
const academicYear = z.string().refine(consecutiveAcademicYear, 'Use two consecutive years, for example 2026-2027');
const graduationYear = z.number().int().min(1900).max(2100);
const graduationQuery = z.string().regex(/^\d{4}$/).transform(Number).pipe(graduationYear);
const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value))
  .refine((value) => Number.isFinite(value.getTime()), 'Use a valid datetime with an offset');
const range = { from: date.optional(), to: date.optional() };
const rangeValid = ({ from, to }) => !from || !to || (from < to && to - from <= 90 * 86400000);
const hasChange = (input) => Object.keys(input).some((key) => !['version', 'reason'].includes(key));

export const institutionParams = z.strictObject({ institutionId: id });
export const coordinatorParams = institutionParams.extend({ coordinatorId: id });
export const membershipParams = institutionParams.extend({ membershipId: id });
export const batchParams = institutionParams.extend({ batchId: id });
export const batchStudentParams = batchParams.extend({ studentId: id });

export const institutionQuery = z.strictObject({ ...list, status: z.enum(institutionStatuses).optional() });
export const coordinatorInstitutionQuery = z.strictObject(list);
export const createInstitutionBody = z.strictObject({
  name, reference, aisheCode: aisheCode.optional(), description: description.default(''), verificationNote: reason,
});
export const updateInstitutionBody = z.strictObject({
  version, name: name.optional(), description: description.optional(), aisheCode: aisheCode.nullable().optional(),
  status: z.enum(institutionStatuses).optional(), verificationNote: reason.optional(), reason: reason.optional(),
}).refine(hasChange, 'Supply at least one editable field')
  .refine(({ status, reason: note }) => status !== 'suspended' || Boolean(note), { path: ['reason'], message: 'Provide a suspension reason' });
export const coordinatorQuery = z.strictObject({ ...list, status: z.enum(['approved', 'revoked']).optional() });
export const assignCoordinatorBody = z.strictObject({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()), reason });
export const updateCoordinatorBody = z.strictObject({ version, status: z.enum(['approved', 'revoked']), reason });
export const membershipQuery = z.strictObject({ ...list, status: z.enum(membershipStatuses).optional() });
export const ownMembershipQuery = z.strictObject({ ...paginationFields, status: z.enum(membershipStatuses).optional() });
export const updateMembershipBody = z.strictObject({ version, status: z.enum(['approved', 'rejected', 'revoked']), reason });
export const requestMembershipBody = z.strictObject({ reference });
export const auditQuery = z.strictObject({ ...paginationFields, action: z.enum(auditActions).optional(), ...range })
  .refine(rangeValid, 'Choose an ordered date range of at most 90 days');
export const activityQuery = z.strictObject(range).refine(rangeValid, 'Choose an ordered date range of at most 90 days');

export const batchQuery = z.strictObject({
  ...list, status: z.enum(batchStatuses).optional(), department: department.optional(), graduationYear: graduationQuery.optional(),
});
export const createBatchBody = z.strictObject({
  name, description: description.default(''), department: department.optional(),
  academicYear: academicYear.optional(), graduationYear: graduationYear.optional(),
});
export const updateBatchBody = z.strictObject({
  version, name: name.optional(), description: description.optional(), department: department.nullable().optional(),
  academicYear: academicYear.nullable().optional(), graduationYear: graduationYear.nullable().optional(),
  status: z.literal('archived').optional(), reason: reason.optional(),
}).refine(hasChange, 'Supply at least one editable field')
  .refine(({ status, reason: note }) => status !== 'archived' || Boolean(note), { path: ['reason'], message: 'Provide an archive reason' });
export const studentQuery = z.strictObject({ ...list, batchId: id.optional() });
export const batchStudentQuery = z.strictObject({ ...list, status: z.enum(batchMembershipStatuses).optional() });
export const assignStudentBody = z.strictObject({ studentId: id });
export const removeStudentBody = z.strictObject({ version, status: z.literal('removed') });
export const ownBatchesQuery = z.strictObject(paginationFields);
