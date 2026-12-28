import { z } from 'zod';
import { objectIdSchema } from './problem.validator.js';
import { paginationFields, emptyQuery } from './placementTrack.validator.js';
import { submitSchema } from './execution.validator.js';
import { assessmentTypes } from '../constants/assessmentPolicy.js';

export { emptyQuery };
const id = objectIdSchema.transform((value) => value.toLowerCase());
export const assessmentIdParams = z.strictObject({ assessmentId: id });
export const attemptIdParams = z.strictObject({ attemptId: id });
export const problemParams = attemptIdParams.extend({ problemId: id });
export const jobParams = attemptIdParams.extend({ executionId: id });
export const emptyBody = z.strictObject({});
export const assessmentSubmit = submitSchema.extend({ problemId: id });
export const assessmentRun = assessmentSubmit.extend({ sampleCaseId: id });
export const discoveryQuery = z.strictObject({ ...paginationFields, type: z.enum(assessmentTypes).optional(),
  institutionId: id.optional(), availability: z.enum(['upcoming', 'available', 'ongoing', 'completed', 'cancelled', 'closed']).optional() });
export const jobsQuery = z.strictObject({ ...paginationFields, type: z.enum(['submission', 'sample-run']).optional(), problemId: id.optional() });
export const participantsQuery = z.strictObject({ ...paginationFields, status: z.enum(['not-started', 'in-progress', 'submitted', 'expired', 'cancelled', 'withdrawn']).optional() });
