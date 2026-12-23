import { z } from 'zod';
import { validCalendarDate } from '../utils/analyticsDates.js';
import { enrollmentStatuses } from '../models/studentTrackEnrollment.model.js';
import { catalogFields, expectedVersion, paginationFields } from './placementTrack.validator.js';

export const targetDate = z.string().refine(validCalendarDate, 'Use a valid calendar date YYYY-MM-DD').nullable();
export const enrollBody = z.strictObject({ targetCompletionDate: targetDate.default(null) });
export const enrollmentPatchBody = z.strictObject({ expectedVersion, status: z.enum(enrollmentStatuses).optional(),
  targetCompletionDate: targetDate.optional(), primary: z.boolean().optional() })
  .refine((input) => Object.keys(input).length > 1, 'Supply at least one field to update');
export const enrollmentListQuery = z.strictObject({ ...paginationFields, status: z.enum(enrollmentStatuses).optional() });
export const studentTrackQuery = z.strictObject({ ...catalogFields,
  recommendations: z.enum(['true', 'false']).transform((value) => value === 'true').default(false) });
