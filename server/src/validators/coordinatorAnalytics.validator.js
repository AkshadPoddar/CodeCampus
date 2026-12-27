import { z } from 'zod';
import { gradingModes } from '../constants/assessmentPolicy.js';
import { institutionParams } from './institution.validator.js';
import { objectIdSchema } from './problem.validator.js';
import { paginationFields } from './placementTrack.validator.js';

const id = objectIdSchema.transform((value) => value.toLowerCase());
const date = z.iso.datetime({ offset: true }).transform((value) => new Date(value))
  .refine((value) => Number.isFinite(+value), 'Use a valid datetime with an offset');
const window = { from: date.optional(), to: date.optional() };
const batch = { batchId: id.optional() };
const ordered = ({ from, to }) => !from || !to || (from < to && to - from <= 90 * 86400000);
const dated = (fields) => z.strictObject({ ...fields, ...window }).refine(ordered, 'Choose an ordered date range of at most 90 days');

export const studentParams = institutionParams.extend({ studentId: id });
export const practiceQuery = z.strictObject(batch);
export const overviewQuery = dated(batch);
export const assessmentQuery = dated({ ...batch, gradingMode: z.enum(gradingModes).optional(), ...paginationFields });
export const studentQuery = dated({});
export const batchesQuery = dated(paginationFields);
