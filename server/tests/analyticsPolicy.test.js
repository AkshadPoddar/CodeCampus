import { describe, expect, it } from 'vitest';
import {
  eligibleExecution, infrastructureVerdicts, officialSubmissionMatch, successfulVerdicts,
} from '../src/constants/analyticsPolicy.js';
import { problemFactsPipeline, recentSubmissionsPipeline } from '../src/services/analytics/queries.js';
import { practiceCompletionMatch, verifiedProgressMatch } from '../src/services/judge/verdicts.js';

describe('analytics eligibility policy', () => {
  it('scopes the first aggregation stage to the authenticated owner and genuine official submissions', () => {
    const userId = '507f1f77bcf86cd799439011';
    const now = new Date('2026-12-17T08:00:00Z');
    expect(officialSubmissionMatch).toEqual({ type: 'submission', operation: 'submission', provider: 'jdoodle', assessmentContext: null });
    const [{ $match }] = problemFactsPipeline(userId, now, '2026-11-18');
    expect($match.userId.toHexString()).toBe(userId);
    expect($match).toMatchObject({
      ...officialSubmissionMatch, ...eligibleExecution,
      createdAt: { $type: 'date', $lte: now },
    });
  });

  it('requires a terminal timestamp and excludes infrastructure and quota markers globally', () => {
    expect(eligibleExecution).toMatchObject({
      status: 'completed', completedAt: { $type: 'date' }, failureReason: null, quotaCode: null,
    });
    expect(infrastructureVerdicts).toEqual(['judge_error', 'quota_exceeded']);
  });

  it('reuses judge practice completion and only treats the two accepted verdicts as successes', () => {
    expect(eligibleExecution.$or).toContain(practiceCompletionMatch);
    expect(practiceCompletionMatch).toMatchObject({
      verdict: 'accepted_output_based', gradingMethod: 'output_based', totalCases: { $gt: 0 },
      $expr: { $and: [
        { $eq: ['$executedCases', '$totalCases'] }, { $eq: ['$comparedCases', '$totalCases'] },
        { $eq: ['$matchedCases', '$totalCases'] },
      ] },
    });
    expect(successfulVerdicts).toEqual(['accepted_output_based', 'accepted']);
  });

  it('requires full comparisons and a genuine mismatch for an output-based Wrong Answer', () => {
    expect(eligibleExecution.$or).toContainEqual({
      verdict: 'wrong_answer_output_based', gradingMethod: 'output_based', totalCases: { $gt: 0 },
      matchedCases: { $gte: 0 },
      $expr: { $and: [
        { $eq: ['$executedCases', '$totalCases'] }, { $eq: ['$comparedCases', '$totalCases'] },
        { $lt: ['$matchedCases', '$totalCases'] },
      ] },
    });
  });

  it('allows stored verified outcomes and assessable early failures through separate verdict rules', () => {
    expect(eligibleExecution.$or).toContain(verifiedProgressMatch);
    expect(verifiedProgressMatch).toEqual({
      countsForProgress: true,
      verdict: { $in: ['accepted', 'wrong_answer', 'compilation_error', 'runtime_error', 'time_limit_exceeded', 'memory_limit_exceeded'] },
    });
    expect(eligibleExecution.$or).toContainEqual({
      verdict: { $in: ['inferred_compilation_error', 'inferred_runtime_error', 'output_limit_exceeded'] },
      executedCases: { $gt: 0 },
    });
    expect(eligibleExecution.$or).toHaveLength(4);
  });

  it('limits the ordered, owner-scoped recent query before classifying eligibility', () => {
    const userId = '507f1f77bcf86cd799439011';
    const now = new Date('2026-12-17T08:00:00Z');
    const [scope, order, limit, fields, grouping] = recentSubmissionsPipeline(userId, now, 3);
    expect(scope.$match.userId.toHexString()).toBe(userId);
    expect(scope.$match).toMatchObject({ ...officialSubmissionMatch, createdAt: { $lte: now } });
    expect(order).toEqual({ $sort: { createdAt: -1, _id: -1 } });
    expect(limit).toEqual({ $limit: 3 });
    for (const field of ['sourceCode', 'snapshot', 'publicCases']) expect(fields.$project).not.toHaveProperty(field);
    expect(grouping.$facet.eligibleRecent).toEqual([{ $match: eligibleExecution }, { $project: { _id: 1 } }]);
  });
});
