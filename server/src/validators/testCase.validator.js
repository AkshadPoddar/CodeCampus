import { z } from 'zod';
import { problemLimits as limits, testCaseVisibilities } from '../constants/problemTopics.js';
import { objectIdSchema } from './problem.validator.js';

export const problemTestCaseParams = z.strictObject({ problemId: objectIdSchema });
export const testCaseParams = problemTestCaseParams.extend({ testCaseId: objectIdSchema });

export const createTestCaseSchema = z.strictObject({
  input: z.string().max(limits.testCaseText),
  expectedOutput: z.string().max(limits.testCaseText),
  explanation: z.string().max(limits.explanation).optional(),
  visibility: z.enum(testCaseVisibilities),
  order: z.number().int().min(1).max(limits.testCaseOrder),
});

export const updateTestCaseSchema = createTestCaseSchema.partial()
  .refine((fields) => Object.keys(fields).length > 0, 'Supply at least one field to update');
