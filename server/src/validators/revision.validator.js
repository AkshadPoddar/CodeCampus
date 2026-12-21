import { z } from 'zod';
import { revisionPolicy as policy } from '../constants/revisionPolicy.js';
import { objectIdSchema } from './problem.validator.js';

const normalizedId = objectIdSchema.transform((value) => value.toLowerCase());
const positiveInteger = (max, fallback) => z.string().regex(/^[1-9]\d*$/)
  .transform(Number).pipe(z.number().int().max(max)).default(fallback);
const pagination = { page: positiveInteger(1000, 1), limit: positiveInteger(25, 20) };
const reviewFields = {
  expectedVersion: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  outcome: z.enum(policy.outcomes),
  notes: z.string().trim().max(500).default(''),
};

export const emptyRevisionQuery = z.strictObject({});
export const revisionListQuery = z.strictObject({
  category: z.enum(['overdue', 'today', 'upcoming', 'unavailable']).default('today'), ...pagination,
});
export const revisionHistoryQuery = z.strictObject({ ...pagination, problemId: normalizedId.optional() });
export const revisionIdParams = z.strictObject({ revisionId: normalizedId });
export const revisionIdempotencyKey = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/, 'Use a valid Idempotency-Key');
export const revisionReviewBody = z.discriminatedUnion('reviewType', [
  z.strictObject({ ...reviewFields, reviewType: z.literal('self-reported') }),
  z.strictObject({ ...reviewFields, reviewType: z.literal('official-practice'), submissionId: normalizedId }),
]);
