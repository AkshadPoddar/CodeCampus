import { z } from 'zod';
import { java } from '../config/judge.js';
import { verdicts } from '../services/judge/verdicts.js';
import { objectIdSchema, slugSchema } from './problem.validator.js';

const codeFields = {
  sourceCode: z.string().refine((source) => Boolean(source.trim()), 'Enter Java source code'),
  language: z.literal(java.id),
};
export const submitSchema = z.strictObject(codeFields);
export const runSchema = z.discriminatedUnion('mode', [
  z.strictObject({ ...codeFields, mode: z.literal('sample'), sampleCaseId: objectIdSchema }),
  z.strictObject({ ...codeFields, mode: z.literal('all_samples') }),
  z.strictObject({ ...codeFields, mode: z.literal('custom'), stdin: z.string() }),
]);
export const executionIdParams = z.strictObject({ id: objectIdSchema });
export const judgeStatusQuery = z.strictObject({ slug: slugSchema.optional() });
export const idempotencyKeySchema = z.string().min(8).max(128).regex(/^[A-Za-z0-9._-]+$/, 'Use a valid Idempotency-Key');
const integer = (limit) => z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(limit));
export const pageSchema = z.strictObject({
  page: integer(100000).optional().transform((value) => value ?? 1),
  limit: integer(50).optional().transform((value) => value ?? 20),
});
export const historySchema = pageSchema.extend({
  slug: slugSchema.optional(), problemId: objectIdSchema.optional(),
  language: z.literal(java.id).optional(),
  verdict: z.enum(verdicts.filter((verdict) => verdict !== 'execution_completed')).optional(),
});
