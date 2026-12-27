import { z } from 'zod';
import { paginationFields } from './placementTrack.validator.js';
import { evidenceStatuses } from '../services/assessments/scoring.js';
import { attemptStatuses } from '../models/assessmentAttempt.model.js';

export const boardQuery = z.strictObject(paginationFields);
export const resultsQuery = boardQuery.extend({ evidenceStatus: z.enum([...evidenceStatuses, 'pending']).optional(),
  attemptStatus: z.enum(attemptStatuses).optional() });
