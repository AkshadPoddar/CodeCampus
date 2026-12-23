import { z } from 'zod';
import { difficulties } from '../constants/problemTopics.js';
import { validTimezone } from '../utils/analyticsDates.js';
import { slugSchema } from './problem.validator.js';
import { distinctTopics, expectedVersion, paginationFields } from './placementTrack.validator.js';

const preferenceFields = {
  availableMinutes: z.number().int().min(15).max(240), newProblems: z.number().int().min(0).max(10), revisions: z.number().int().min(0).max(15),
  preferredDifficulty: z.enum(difficulties).nullable(), preferredTopics: distinctTopics(8),
  placementInterests: z.array(slugSchema).max(10).refine((values) => new Set(values).size === values.length, 'Select each interest only once'),
  timezone: z.string().max(100).refine(validTimezone, 'Use a valid IANA timezone'),
};
export const preferencesBody = z.strictObject(preferenceFields).extend({ version: expectedVersion })
  .refine(({ newProblems, revisions }) => newProblems > 0 || revisions > 0, { path: ['newProblems'], message: 'Set at least one positive activity target' });
export const preferencesPatch = z.strictObject(preferenceFields).partial().extend({ expectedVersion })
  .refine((input) => Object.keys(input).length > 1, 'Supply at least one preference');
export const refreshBody = z.strictObject({ expectedVersion });
export const planHistoryQuery = z.strictObject(paginationFields);
