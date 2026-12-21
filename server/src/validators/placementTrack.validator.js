import { z } from 'zod';
import { difficulties, problemStatuses, topicIds } from '../constants/problemTopics.js';
import { objectIdSchema, slugSchema } from './problem.validator.js';

export const trackCategories = ['foundations', 'general', 'company-style'];
export const trackIdParams = z.strictObject({ trackId: objectIdSchema.transform((id) => id.toLowerCase()) });
export const trackSlugParams = z.strictObject({ slug: slugSchema });
export const expectedVersion = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
export const transitionTrackBody = z.strictObject({ expectedVersion });
export const emptyQuery = z.strictObject({});
const positiveInteger = (max, fallback) => z.string().regex(/^[1-9]\d*$/)
  .transform(Number).pipe(z.number().int().max(max)).default(fallback);
export const paginationFields = { page: positiveInteger(1000, 1), limit: positiveInteger(25, 20) };
export const catalogFields = {
  ...paginationFields, search: z.string().trim().max(100).optional(),
  category: z.enum(trackCategories).optional(), difficulty: z.enum(difficulties).optional(),
};
export const adminTrackQuery = z.strictObject({ ...catalogFields, status: z.enum(problemStatuses).optional() });
export const distinctTopics = (max) => z.array(z.enum(topicIds)).max(max)
  .refine((topics) => new Set(topics).size === topics.length, 'Select each topic only once');
const problem = z.strictObject({ problemId: objectIdSchema.transform((id) => id.toLowerCase()), required: z.boolean().default(true) });
const module = z.strictObject({
  title: z.string().trim().min(2).max(120), description: z.string().trim().max(500).default(''),
  problems: z.array(problem).max(20).default([]),
});
export const modulesSchema = z.array(module).max(10).superRefine((modules, context) => {
  const ids = modules.flatMap(({ problems }) => problems.map(({ problemId }) => problemId));
  if (ids.length > 80) context.addIssue({ code: 'custom', message: 'Use at most 80 problems per track' });
  if (new Set(ids).size !== ids.length) context.addIssue({ code: 'custom', message: 'Use each problem only once per track' });
});
export const authoringFields = {
  title: z.string().trim().min(2).max(120), description: z.string().trim().max(2000).default(''),
  category: z.enum(trackCategories).default('general'), companyLabel: z.string().trim().min(1).max(80).nullable().default(null),
  difficulty: z.enum(difficulties).default('easy'), estimatedDurationDays: z.number().int().min(1).max(365).default(30),
  prerequisites: distinctTopics(24).default([]), objectives: z.array(z.string().trim().min(1).max(200)).max(10).default([]),
  modules: modulesSchema.default([]),
};
function companyLabelValid({ category, companyLabel }) {
  return category === 'company-style' ? Boolean(companyLabel) : companyLabel === null;
}
const companyIssue = { path: ['companyLabel'], message: 'Provide a company label only for company-style independent practice' };
export const completeTrackBody = z.strictObject({ ...authoringFields, slug: slugSchema }).refine(companyLabelValid, companyIssue);
export const createTrackBody = completeTrackBody;
const editableFields = Object.fromEntries(Object.entries(authoringFields).map(([key, schema]) => [
  key, schema instanceof z.ZodDefault ? schema.removeDefault() : schema,
]));
export const updateTrackBody = z.strictObject(editableFields).partial().extend({ expectedVersion })
  .refine((input) => Object.keys(input).length > 1, 'Supply at least one editable field');
