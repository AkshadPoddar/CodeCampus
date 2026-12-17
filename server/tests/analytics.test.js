import { describe, expect, it } from 'vitest';
import { analyticsPolicy as policy } from '../src/constants/analyticsPolicy.js';
import { buildActivity } from '../src/services/analytics/activity.js';
import { aggregateOverview } from '../src/services/analytics/overview.js';
import { recommendProblems } from '../src/services/analytics/recommendations.js';
import { assessTopic, calculateReadiness, percentage, summarizeTopics, weightedScore } from '../src/services/analytics/scoring.js';
import { calculateStreaks, practiceDay, shiftCalendarDay } from '../src/utils/analyticsDates.js';

function topic(fields = {}) {
  return {
    topic: 'arrays', label: 'Arrays', availableProblems: 10, attemptedProblems: 3, eligibleSubmissions: 5,
    accuracy: 40, coverage: 30, firstAttemptSuccessRate: 20, recentAccuracy: 50, earlierAccuracy: 30,
    averageAttemptsToFirstSuccess: 2, publishedCompletedByDifficulty: { easy: 0, medium: 0, hard: 0 }, ...fields,
  };
}

const problem = (id, difficulty, topics = ['arrays']) => ({
  _id: String(id), problemNumber: id, title: `Problem ${id}`, slug: `problem-${id}`, difficulty, topics,
});

describe('Phase 5 overview and scoring', () => {
  it('uses explicit null accuracy and safely handles an empty catalog', () => {
    const { overview, difficulty, topics } = aggregateOverview([], []);
    expect(overview).toMatchObject({
      completedProblems: 0, attemptedProblems: 0, eligibleSubmissions: 0, successfulSubmissions: 0, practiceAccuracy: null,
    });
    expect(difficulty.map(({ difficulty }) => difficulty)).toEqual(['easy', 'medium', 'hard']);
    expect(difficulty.every(({ completionPercentage }) => completionPercentage === null)).toBe(true);
    expect(topics.every(({ status, catalogLimited }) => status === 'not-started' && catalogLimited)).toBe(true);
  });

  it('keeps lifetime completions distinct from catalog progress and attributes each tagged topic', () => {
    const { overview, difficulty, topics } = aggregateOverview([
      problem(1, 'easy', ['arrays', 'hashing']), problem(2, 'medium'), problem(3, 'hard', ['hashing']),
    ], [
      {
        _id: '1', attempts: 3, successes: 2, outputBasedSuccesses: 2,
        firstResult: false, firstSuccess: { attemptNumber: 2, difficulty: 'easy' },
        topics: ['arrays', 'hashing'], lastDate: '2026-12-17', recentAttempts: 2, recentSuccesses: 2, recentDays: ['2026-12-17'],
      },
      {
        _id: '2', attempts: 2, successes: 0, outputBasedSuccesses: 0, firstResult: false, firstSuccess: null,
        topics: ['arrays'], lastDate: '2026-12-16', recentAttempts: 1, recentSuccesses: 0, recentDays: ['2026-12-16'],
      },
      {
        _id: '4', attempts: 1, successes: 1, outputBasedSuccesses: 0,
        firstResult: true, firstSuccess: { attemptNumber: 1, difficulty: 'hard' },
        topics: ['hashing'], lastDate: '2024-02-29', recentAttempts: 0, recentSuccesses: 0, recentDays: [],
      },
      {
        _id: '5', attempts: 1, successes: 1, outputBasedSuccesses: 1,
        firstResult: true, firstSuccess: { attemptNumber: 1 },
        topics: [], lastDate: '2024-02-29', recentAttempts: 0, recentSuccesses: 0, recentDays: [],
      },
    ]);
    expect(overview).toMatchObject({
      completedProblems: 3, attemptedProblems: 4, eligibleSubmissions: 7, successfulSubmissions: 4, unsuccessfulSubmissions: 3,
      outputBasedCompletedProblems: 2, verifiedCompletedProblems: 1,
      lifetimeCompletedByDifficulty: { easy: 1, medium: 0, hard: 1 },
    });
    expect(overview.practiceAccuracy).toBeCloseTo(4 / 7 * 100);
    expect(difficulty).toMatchObject([
      { difficulty: 'easy', availableProblems: 1, attemptedProblems: 1, completedProblems: 1, remainingProblems: 0,
        eligibleSubmissions: 3, successfulSubmissions: 2, completionPercentage: 100 },
      { difficulty: 'medium', availableProblems: 1, attemptedProblems: 1, completedProblems: 0, remainingProblems: 1,
        completionPercentage: 0, practiceAccuracy: 0 },
      { difficulty: 'hard', availableProblems: 1, attemptedProblems: 0, completedProblems: 0, remainingProblems: 1,
        completionPercentage: 0, practiceAccuracy: null },
    ]);
    expect(difficulty[0].practiceAccuracy).toBeCloseTo(2 / 3 * 100);

    const arrays = topics.find(({ topic: id }) => id === 'arrays');
    expect(arrays).toMatchObject({
      availableProblems: 2, attemptedProblems: 2, completedProblems: 1, eligibleSubmissions: 5,
      successfulSubmissions: 2, accuracy: 40, coverage: 50, firstAttemptSuccessRate: 0, averageAttemptsToFirstSuccess: 2,
      lastPracticedDate: '2026-12-17',
    });
    expect(arrays.recentAccuracy).toBeCloseTo(2 / 3 * 100);
    expect(topics.find(({ topic: id }) => id === 'hashing')).toMatchObject({
      availableProblems: 2, attemptedProblems: 2, completedProblems: 2, publishedCompletedProblems: 1, eligibleSubmissions: 4,
      successfulSubmissions: 3, accuracy: 75, coverage: 50, firstAttemptSuccessRate: 50, averageAttemptsToFirstSuccess: 1.5,
      lastPracticedDate: '2026-12-17', recentAccuracy: 100,
    });
    expect(topics.find(({ topic: id }) => id === 'strings')).toMatchObject({
      accuracy: null, coverage: null, firstAttemptSuccessRate: null, recentAccuracy: null,
      averageAttemptsToFirstSuccess: null, lastPracticedDate: null,
    });
  });

  it('uses the documented weighted example and explains low accuracy and repeated attempts', () => {
    const result = assessTopic(topic());
    expect(result).toMatchObject({ score: 35, status: 'weak', confidence: 'moderate' });
    expect(result.reasons).toEqual(expect.arrayContaining([
      'Fewer than 60% of eligible submissions succeeded.', 'Some completed problems took multiple attempts.',
      'Recent accuracy is higher than your earlier accuracy.',
    ]));
  });

  it('renormalizes missing metrics and clamps scores', () => {
    expect(assessTopic(topic({ recentAccuracy: null })).score).toBeCloseTo(27.5 / .85);
    expect(assessTopic(topic({ coverage: null, recentAccuracy: null })).score).toBeCloseTo(20 / .60);
    expect(weightedScore({ result: 111 }, { result: .5 })).toBe(100);
    expect(weightedScore({ result: -3 }, { result: .5 })).toBe(0);
    expect(weightedScore({ result: null }, { result: .5 })).toBeNull();
  });

  it.each([[0, 'weak'], [39.9, 'weak'], [40, 'needs-improvement'], [60, 'proficient'], [80, 'strong'], [100, 'strong']])(
    'classifies scores at and around the %s boundary', (score, status) => {
      const fields = Object.fromEntries(Object.keys(policy.topicWeights).map((key) => [key, score]));
      expect(assessTopic(topic(fields)).status).toBe(status);
    },
  );

  it('requires distinct problems and sufficient submissions and reports catalog limits separately from recorded confidence', () => {
    expect(assessTopic(topic({ eligibleSubmissions: 0 })).status).toBe('not-started');
    expect(assessTopic(topic({ eligibleSubmissions: 4 })).status).toBe('insufficient-data');
    expect(assessTopic(topic({ attemptedProblems: 2, availableProblems: 2 })).catalogLimited).toBe(true);
    expect(assessTopic(topic({ attemptedProblems: 10, eligibleSubmissions: 20 })).confidence).toBe('high');
    expect(assessTopic(topic({ attemptedProblems: 10, eligibleSubmissions: 20, availableProblems: 2 })))
      .toMatchObject({ confidence: 'high', catalogLimited: true });
  });

  it('picks assessed topics only and resolves ties by confidence, evidence volume and topic ID', () => {
    const rows = [
      assessTopic(topic()), assessTopic(topic({ topic: 'stack', eligibleSubmissions: 0 })),
      assessTopic(topic({ topic: 'strings', attemptedProblems: 10, eligibleSubmissions: 20 })),
      assessTopic(topic({ topic: 'queue', attemptedProblems: 10, eligibleSubmissions: 20 })),
      assessTopic(topic({ topic: 'hashing', accuracy: 100, coverage: 100, firstAttemptSuccessRate: 100, recentAccuracy: 100 })),
    ];
    expect(summarizeTopics(rows)).toMatchObject({
      strongest: 'hashing', weakest: 'queue', groups: { 'not-started': ['stack'], weak: ['queue', 'strings', 'arrays'] },
    });
    expect(summarizeTopics([rows[1]])).toMatchObject({ strongest: null, weakest: null });
  });
});

describe('Phase 5 recommendations', () => {
  it('prioritizes weak topics and incomplete attempts, skips completed problems and diversifies ties', () => {
    const topics = [
      assessTopic(topic()), assessTopic(topic({ topic: 'strings', label: 'Strings' })),
    ];
    const facts = new Map([['1', { successes: 0 }], ['2', { successes: 1 }]]);
    const catalog = [
      problem(5, 'easy', ['strings']), problem(4, 'easy'), problem(3, 'easy'), problem(2, 'easy'), problem(1, 'easy', ['strings', 'arrays']),
    ];
    const result = recommendProblems(catalog, facts, topics, 3);
    expect(result.map(({ problemNumber }) => problemNumber)).toEqual([1, 3, 5]);
    expect(recommendProblems([...catalog].reverse(), facts, topics, 3)).toEqual(result);
    expect(result[0]).toMatchObject({ targetTopic: 'arrays', previouslyAttempted: true, category: 'weak-topic-practice' });
    expect(result[0].reason).toMatch(/Arrays.*earlier eligible attempt/);
  });

  it('enables a Medium fallback only when suitable and gates Hard practice by topic-specific progress', () => {
    const catalog = [problem(1, 'easy'), problem(2, 'medium'), problem(3, 'hard')];
    const facts = new Map([['past', { successes: 1 }]]);
    expect(recommendProblems(catalog, facts, [assessTopic(topic())]).map(({ difficulty }) => difficulty)).toEqual(['easy']);
    expect(recommendProblems(catalog.slice(1), facts, [assessTopic(topic())]).map(({ difficulty }) => difficulty)).toEqual(['medium']);
    const strong = assessTopic(topic({
      accuracy: 100, coverage: 90, firstAttemptSuccessRate: 90, recentAccuracy: 100,
      publishedCompletedByDifficulty: { easy: 2, medium: 2, hard: 0 },
    }));
    expect(recommendProblems(catalog, facts, [strong]).find(({ difficulty }) => difficulty === 'hard'))
      .toMatchObject({ category: 'difficulty-progression' });
  });

  it('recommends Easy foundational topics for new students and bounds or empties the results', () => {
    const topics = [
      assessTopic(topic({ eligibleSubmissions: 0 })),
      assessTopic(topic({ topic: 'segment-tree', label: 'Segment Tree', eligibleSubmissions: 0 })),
    ];
    const catalog = [problem(1, 'easy', ['segment-tree']), problem(2, 'easy'), problem(3, 'medium')];
    expect(recommendProblems(catalog, new Map(), topics).map(({ problemNumber }) => problemNumber)).toEqual([2, 1]);
    expect(recommendProblems(catalog.slice(-1), new Map(), topics)).toEqual([]);
    expect(recommendProblems(Array.from({ length: 30 }, (_, id) => problem(id, 'easy')), new Map(), topics, 99))
      .toHaveLength(policy.recommendationLimit.max);
  });
});

describe('Phase 5 activity and readiness', () => {
  it('handles Kolkata midnight, year changes and leap-day calendar steps', () => {
    expect(practiceDay(new Date('2025-12-31T18:29:59.999Z'))).toBe('2025-12-31');
    expect(practiceDay(new Date('2025-12-31T18:30:00Z'))).toBe('2026-01-01');
    expect(shiftCalendarDay('2024-03-01', -1)).toBe('2024-02-29');
    expect(shiftCalendarDay('2025-03-01', -1)).toBe('2025-02-28');
  });

  it('counts a day once, preserves a streak yesterday and resets it after a missed full day', () => {
    const days = ['2024-02-28', '2024-02-29', '2024-02-29', '2024-03-01'];
    expect(calculateStreaks(days, '2024-03-01')).toMatchObject({ currentStreak: 3, longestStreak: 3, activeDays: 3 });
    expect(calculateStreaks(days, '2024-03-02').currentStreak).toBe(3);
    expect(calculateStreaks(days, '2024-03-03')).toMatchObject({ currentStreak: 0, longestStreak: 3, lastActiveDate: '2024-03-01' });
  });

  it('fills heatmap gaps, uses intensity thresholds and carries cumulative completions across the window', () => {
    const days = [1, 3, 6, 10].map((attempts, i) => ({ _id: `2026-01-0${i + 1}`, attempts, successes: 1, completedProblems: 1 }));
    const { heatmap, trends } = buildActivity(days, [
      { _id: 'earlier', count: 2 }, { _id: '2026-01-02', count: 1 },
    ], '2026-01-05', 7);
    expect(heatmap).toHaveLength(365);
    expect(heatmap.slice(-5).map(({ level }) => level)).toEqual([1, 2, 3, 4, 0]);
    expect(trends.at(-1)).toMatchObject({ accuracy: null, firstTimeCompletions: 0, cumulativeCompletions: 3 });
    expect(trends.find(({ date }) => date === '2026-01-04')).toMatchObject({ accuracy: 10, unsuccessful: 9, firstTimeCompletions: 0 });
  });

  it('computes readiness components from actual normalized evidence and exposes its methodology', () => {
    const overview = { eligibleSubmissions: 10, attemptedProblems: 5, practiceAccuracy: 80 };
    const difficulty = [{ difficulty: 'easy', completionPercentage: 60 }, { difficulty: 'medium', completionPercentage: 40 }, { difficulty: 'hard', completionPercentage: null }];
    const topics = [
      topic({ score: 80, confidence: 'moderate' }), topic({ topic: 'strings', score: 60, confidence: 'moderate' }),
      topic({ topic: 'queue', eligibleSubmissions: 0, score: null }),
      topic({ topic: 'segment-tree', score: 10 }),
    ];
    const readiness = calculateReadiness(overview, difficulty, topics, 15);
    expect(readiness.components).toMatchObject({ topicCompetency: 70, practiceAccuracy: 80, consistency: 50, practiceBreadth: percentage(2, 3) });
    expect(readiness.components.difficultyProgress).toBeCloseTo(47.5);
    expect(readiness.score).toBeCloseTo(64.6667, 3);
    expect(readiness).toMatchObject({ status: 'progressing', confidence: 'moderate', methodologyVersion: '1' });
    expect(calculateReadiness({ ...overview, attemptedProblems: 4 }, difficulty, topics, 15).score).toBeNull();
    expect(calculateReadiness(overview, [], topics, 15)).toMatchObject({ score: null, status: 'insufficient-data', confidence: 'low' });
  });

  it('keeps rounded readiness in the band assigned from the actual score', () => {
    const overview = { eligibleSubmissions: 10, attemptedProblems: 5, practiceAccuracy: 43.96 };
    const difficulty = [{ difficulty: 'easy', completionPercentage: 60 }];
    const topics = [topic({ score: 60 }), topic({ topic: 'strings', score: 60 })];
    const readiness = calculateReadiness(overview, difficulty, topics, 18);
    expect(readiness.score).toBeCloseTo(59.99, 10);
    expect(readiness).toMatchObject({ displayScore: 59.9, status: 'developing' });
  });
});
