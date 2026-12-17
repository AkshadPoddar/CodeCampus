import { z } from 'zod';
import { analyticsPolicy as policy } from '../constants/analyticsPolicy.js';

export const analyticsOverviewQuery = z.strictObject({
  limit: z.string().regex(/^[1-9][0-9]?$/).transform(Number)
    .pipe(z.number().max(policy.recommendationLimit.max)).default(policy.recommendationLimit.default),
});

export const analyticsActivityQuery = z.strictObject({
  period: z.enum(policy.trendPeriods).default(policy.defaultTrendPeriod).transform(Number),
});

export const analyticsBreakdownQuery = z.strictObject({});

export const analyticsRecentActivityQuery = z.strictObject({
  limit: z.string().regex(/^[1-9][0-9]?$/).transform(Number)
    .pipe(z.number().max(policy.recentLimit)).default(policy.recentLimit),
});
