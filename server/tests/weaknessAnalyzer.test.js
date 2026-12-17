import { describe, expect, it } from 'vitest';
import { analyticsPolicy as policy } from '../src/constants/analyticsPolicy.js';
import { assessTopic, percentage, summarizeTopics, weightedScore } from '../src/services/analytics/scoring.js';

const topic = (fields = {}) => ({
  topic: 'arrays', availableProblems: 10, attemptedProblems: 3, eligibleSubmissions: 5,
  accuracy: 40, coverage: 30, firstAttemptSuccessRate: 20, recentAccuracy: 50, recentAttempts: 2, ...fields,
});
const setComponents = (value) => Object.fromEntries(Object.keys(policy.topicWeights).map((key) => [key, value]));

describe('weakness analyzer assessment contract', () => {
  it('returns the worked score, actual inputs, full weights, thresholds and actionable feedback', () => {
    expect(assessTopic(topic())).toMatchObject({
      score: 35, displayScore: 35, status: 'weak', confidence: 'moderate',
      components: { accuracy: 40, coverage: 30, firstAttemptSuccessRate: 20, recentAccuracy: 50 },
      effectiveWeights: policy.topicWeights, evidenceRequirements: { attemptedProblems: 3, eligibleSubmissions: 5 },
      improvementSuggestion: expect.stringMatching(/fundamentals/), methodologyVersion: policy.version,
    });
  });

  it.each([[39.99, 39.9, 'weak'], [59.99, 59.9, 'needs-improvement'], [79.99, 79.9, 'proficient']])(
    'keeps display score %s below the next band', (score, displayScore, status) => {
      const result = assessTopic(topic(setComponents(score)));
      expect(result.score).toBeCloseTo(score, 10);
      expect(result).toMatchObject({ displayScore, status });
    },
  );

  it('preserves a measured zero and shows renormalized weights when recent accuracy is unavailable', () => {
    const result = assessTopic(topic({ accuracy: 0, recentAccuracy: null, recentAttempts: 0 }));
    expect(result).toMatchObject({ components: { accuracy: 0, recentAccuracy: null }, effectiveWeights: { recentAccuracy: 0 } });
    expect(result.effectiveWeights.accuracy).toBeCloseTo(0.40 / 0.85);
    expect(result.effectiveWeights.coverage).toBeCloseTo(0.25 / 0.85);
    expect(result.effectiveWeights.firstAttemptSuccessRate).toBeCloseTo(0.20 / 0.85);
    expect(result.score).toBeCloseTo((7.5 + 4) / 0.85);
    expect(result.reasons).toContain('There were no eligible submissions in the last 30 days.');
    expect(assessTopic(topic({ ...setComponents(100), recentAccuracy: null })).score).toBe(100);
  });

  it('omits invalid scores and distinguishes missing evidence from an observed low rate', () => {
    const input = topic({ accuracy: NaN, coverage: 120, firstAttemptSuccessRate: '20', recentAccuracy: Infinity });
    const result = assessTopic(input);
    expect(result).toMatchObject({
      score: null, displayScore: null, status: 'insufficient-data', confidence: 'low',
      components: setComponents(null), effectiveWeights: setComponents(0),
    });
    expect(result.reasons).toContain('Recent practice accuracy is unavailable.');
    expect(result.reasons.join(' ')).not.toMatch(/succeeded|no eligible submissions/);
    expect(assessTopic(topic(setComponents(null))).score).toBeNull();
    expect(weightedScore({ x: Infinity, y: 30, z: 50 }, { x: 0.5, y: 0.5, z: NaN })).toBe(30);
    expect(percentage(3, Infinity)).toBeNull();
  });

  it('explains each missing evidence requirement and does not assess repeated attempts on one problem', () => {
    const repeated = assessTopic(topic({ attemptedProblems: 1, eligibleSubmissions: 22, availableProblems: 2 }));
    expect(repeated).toMatchObject({
      status: 'insufficient-data', score: null, confidence: 'low', catalogLimited: true, effectiveWeights: setComponents(0),
    });
    expect(repeated.reasons).toEqual(expect.arrayContaining([
      expect.stringMatching(/offers 2 published problems/), expect.stringMatching(/1 of the required 3/),
    ]));
    expect(assessTopic(topic({ attemptedProblems: 3, eligibleSubmissions: 4 })).reasons)
      .toEqual([expect.stringMatching(/4 of the required 5/)]);
    expect(assessTopic(topic({ attemptedProblems: 0, eligibleSubmissions: 0 })).status).toBe('not-started');
  });

  it('supports high-confidence weak scores only when both evidence quotas are met', () => {
    const low = setComponents(0);
    expect(assessTopic(topic({ ...low, attemptedProblems: 10, eligibleSubmissions: 20 })))
      .toMatchObject({ score: 0, status: 'weak', confidence: 'high' });
    expect(assessTopic(topic({ ...low, attemptedProblems: 10, eligibleSubmissions: 19 })).confidence).toBe('moderate');
    expect(assessTopic(topic({ ...low, attemptedProblems: 9, eligibleSubmissions: 20 })).confidence).toBe('moderate');
  });

  it('keeps the lowest assessed topic separate from the actual Weak group and counts both assessment states', () => {
    const rows = [
      assessTopic(topic({ ...setComponents(100), topic: 'arrays' })),
      assessTopic(topic({ ...setComponents(85), topic: 'hashing' })),
      assessTopic(topic({ topic: 'graph', attemptedProblems: 0, eligibleSubmissions: 0 })),
    ];
    const expected = {
      strongest: 'arrays', lowestAssessed: 'hashing', weakest: 'hashing',
      assessedCount: 2, unassessedCount: 1, groups: { weak: [], strong: ['arrays', 'hashing'], 'not-started': ['graph'] },
    };
    expect(summarizeTopics(rows)).toMatchObject(expected);
    expect(summarizeTopics([...rows].reverse())).toMatchObject(expected);
    expect(summarizeTopics(rows.slice(2))).toMatchObject({ strongest: null, lowestAssessed: null });
  });

  it('explains measured first-attempt strength with a bounded reason list', () => {
    const result = assessTopic(topic({ firstAttemptSuccessRate: 100 }));
    expect(result.reasons).toContain('Your first-attempt success rate is strong.');
    expect(result.reasons.length).toBeLessThanOrEqual(policy.topicFeedback.maxReasons);
  });
});
