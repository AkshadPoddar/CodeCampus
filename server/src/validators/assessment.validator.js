import { z } from 'zod';
import { objectIdSchema } from './problem.validator.js';
import { paginationFields, emptyQuery } from './placementTrack.validator.js';
import { assessmentTypes, assessmentStatuses, assessmentAvailabilities, eligibilityPolicies, gradingModes, resultVisibilities, leaderboardVisibilities, assessmentPolicy as policy } from '../constants/assessmentPolicy.js';

export { emptyQuery };
const id = objectIdSchema.transform((value) => value.toLowerCase());
const text = (min, max) => z.string().trim().min(min).max(max).refine((value) => value.isWellFormed(), 'Use valid Unicode characters');
const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value)).refine((value) => Number.isFinite(value.getTime()));
const version = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
const uniqueIds = (max) => z.array(id).max(max).refine((rows) => new Set(rows).size === rows.length, 'References must be unique');
const eligibility = z.strictObject({
  policy: z.enum(eligibilityPolicies), batchIds: uniqueIds(policy.maxBatches).default([]), studentIds: uniqueIds(policy.maxParticipants).default([]),
}).refine(({ policy: kind, batchIds, studentIds }) => kind === 'institution' ? !batchIds.length && !studentIds.length
  : kind === 'batches' ? !!batchIds.length && !studentIds.length : !!studentIds.length && !batchIds.length,
  'Select only the references corresponding to the eligibility policy');
const fields = {
  title: text(2, 120), description: text(0, 2000), instructions: text(0, 4000),
  type: z.enum(assessmentTypes), eligibility, startAt: date.nullable(), endAt: date.nullable(),
  durationMinutes: z.number().int().min(policy.minDuration).max(policy.maxDuration).nullable(),
  problems: z.array(z.strictObject({ problemId: id, points: z.number().int().min(1).max(policy.maxPoints) })).max(policy.maxProblems)
    .refine((rows) => new Set(rows.map(({ problemId }) => problemId)).size === rows.length, 'Problems must be unique'),
  languages: z.tuple([z.literal('java')]), participationLimit: z.number().int().min(1).max(policy.maxParticipants),
  submissionsPerProblem: z.number().int().min(1).max(3), sampleRunsPerProblem: z.number().int().min(0).max(2),
  gradingMode: z.enum(gradingModes), scoringPolicy: z.literal(policy.scoringPolicy),
  resultVisibility: z.enum(resultVisibilities), leaderboardVisibility: z.enum(leaderboardVisibilities),
};
export const assessmentParams = z.strictObject({ institutionId: id, assessmentId: id });
export const draftBody = z.strictObject(fields).partial();
export const updateDraftBody = draftBody.extend({ version }).refine((body) => Object.keys(body).length > 1, 'Supply an editable field');
export const publishBody = z.strictObject({ version });
export const lifecycleBody = z.strictObject({ version, reason: text(1, 500) });
export const assessmentListQuery = z.strictObject({
  ...paginationFields, status: z.enum(assessmentStatuses).optional(), type: z.enum(assessmentTypes).optional(),
  availability: z.enum(assessmentAvailabilities).optional(), search: text(2, 100).optional(),
  from: date.optional(), to: date.optional(),
}).refine(({ from, to }) => !from || !to || (from < to && to - from <= 90 * 86400000), 'Choose an ordered range of at most 90 days')
  .refine(({ status, availability }) => !status || !availability ||
    (status === 'published' ? ['upcoming', 'available', 'closed'].includes(availability) : availability === (status === 'draft' ? 'hidden' : status)),
  'Status and availability must be compatible');
export const confirmationBody = z.strictObject({
  confirmedDailyLimit: z.number().int().positive(), confirmedConcurrent: z.number().int().positive(),
  confirmedRatePerMinute: z.number().int().positive(), expiresAt: date, reason: text(1, 500),
});
