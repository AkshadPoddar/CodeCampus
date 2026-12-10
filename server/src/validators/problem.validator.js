import { z } from 'zod';
import { difficulties, problemLimits as limits, problemStatuses, topicIds } from '../constants/problemTopics.js';

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugSchema = z.string().max(limits.slug).regex(slugPattern, 'Use a lowercase URL slug');
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Use a valid MongoDB ObjectId');
export const problemIdParams = z.strictObject({ id: objectIdSchema });
export const problemSlugParams = z.strictObject({ slug: slugSchema });

const textList = (max) => z.array(z.string().trim().min(1).max(limits.listItem)).max(max);
const integerBetween = ([min, max]) => z.number().int().min(min).max(max);
const editableProblem = z.strictObject({
  title: z.string().trim().min(2).max(limits.title),
  difficulty: z.enum(difficulties).optional(),
  description: z.string().trim().max(limits.description).optional(),
  inputFormat: z.string().trim().max(limits.format).optional(),
  outputFormat: z.string().trim().max(limits.format).optional(),
  topics: z.array(z.enum(topicIds)).max(limits.topics)
    .refine((topics) => topics.length === new Set(topics).size, 'Select each topic only once').optional(),
  constraints: textList(limits.constraints).optional(),
  hints: textList(limits.hints).optional(),
  starterCode: z.strictObject({ java: z.string().max(limits.java) }).optional(),
  timeLimitMs: integerBetween(limits.time).optional(),
  memoryLimitMb: integerBetween(limits.memory).optional(),
});

export const createProblemSchema = editableProblem;
export const updateProblemSchema = editableProblem.partial()
  .refine((fields) => Object.keys(fields).length > 0, 'Supply at least one field to update');

const queryInteger = (max) => z.string().regex(/^[1-9]\d*$/, 'Use a positive integer')
  .transform(Number).pipe(z.number().int().max(max));
const listFields = {
  page: queryInteger(100000).optional().transform((page) => page ?? 1),
  limit: queryInteger(50).optional().transform((limit) => limit ?? 20),
  search: z.string().trim().max(100).optional(),
  difficulty: z.enum(difficulties).optional(),
  topic: z.enum(topicIds).optional(),
  order: z.enum(['asc', 'desc']).default('asc'),
};

export const listProblemsSchema = z.strictObject({
  ...listFields,
  sort: z.enum(['problemNumber', 'title', 'difficulty', 'publishedAt']).default('problemNumber'),
});
export const listAdminProblemsSchema = z.strictObject({
  ...listFields,
  sort: z.enum(['problemNumber', 'title', 'difficulty', 'publishedAt', 'updatedAt', 'status']).default('problemNumber'),
  status: z.enum(problemStatuses).optional(),
});
