import { inferredVerdicts, ordinaryPracticeMatch, practiceCompletionMatch, practiceVerdicts, verifiedProgressMatch } from '../services/judge/verdicts.js';

export const analyticsPolicy = {
  version: '1',
  timezone: 'Asia/Kolkata',
  heatmapDays: 365,
  recentDays: 30,
  trendPeriods: ['7', '30', '90'],
  defaultTrendPeriod: '90',
  heatmapThresholds: [1, 3, 6, 10],
  recentLimit: 8,
  recommendationLimit: { default: 8, max: 20, perTopic: 2 },
  recommendationScoring: {
    topicPriority: {
      weak: 45, 'needs-improvement': 36, 'insufficient-data': 24, proficient: 16, strong: 12, 'not-started': 18,
    },
    suitability: { preferred: 25, normal: 18, fallback: 10 },
    attemptedBonus: 20,
    breadthBonus: 10,
    progression: { easyForAssessedMedium: 1, easyForOtherMedium: 2, mediumForHard: 2 },
  },
  topicEvidence: { problems: 3, attempts: 5, highProblems: 10, highAttempts: 20 },
  topicWeights: { accuracy: 0.40, coverage: 0.25, firstAttemptSuccessRate: 0.20, recentAccuracy: 0.15 },
  topicBands: [[80, 'strong'], [60, 'proficient'], [40, 'needs-improvement'], [0, 'weak']],
  topicFeedback: {
    maxReasons: 7,
    accuracyThreshold: 60,
    coverageThreshold: 50,
    strongFirstAttemptThreshold: 80,
    reasons: {
      notStarted: 'No eligible submissions have been recorded in this topic.',
      distinctProblems: (actual, minimum) => `Attempt more distinct problems. You have attempted ${actual} of the required ${minimum}.`,
      eligibleSubmissions: (actual, minimum) => `Submit more eligible attempts. You have recorded ${actual} of the required ${minimum}.`,
      catalogLimited: (available, minimum) => `The current catalog offers ${available} published problems in this topic. Assessment requires evidence from at least ${minimum} distinct problems.`,
      accuracy: (accuracy, threshold) => accuracy < threshold
        ? `Fewer than ${threshold}% of eligible submissions succeeded.`
        : `At least ${threshold}% of eligible submissions succeeded.`,
      lowCoverage: (threshold) => `You have completed less than ${threshold}% of this topic’s available problems.`,
      strongFirstAttempt: 'Your first-attempt success rate is strong.',
      repeatedAttempts: 'Some completed problems took multiple attempts.',
      recentImprovement: 'Recent accuracy is higher than your earlier accuracy.',
      missing: {
        accuracy: () => 'Practice accuracy is unavailable.',
        coverage: (topic) => topic.availableProblems === 0
          ? 'Catalog coverage is unavailable because this topic has no published problems.'
          : 'Catalog coverage is unavailable.',
        firstAttemptSuccessRate: () => 'First-attempt success rate is unavailable.',
        recentAccuracy: (topic, days) => topic.recentAttempts === 0
          ? `There were no eligible submissions in the last ${days} days.`
          : 'Recent practice accuracy is unavailable.',
      },
    },
    suggestions: {
      weak: 'Revisit the fundamentals and practice foundational problems in this topic.',
      'needs-improvement': 'Review the core concepts and practice suitable Easy and Medium problems.',
      proficient: 'Continue with suitable intermediate problems in this topic.',
      strong: 'Explore advanced problems when your practice supports the higher difficulty.',
      'insufficient-data': (enoughProblems, enoughAttempts) => enoughProblems
        ? enoughAttempts ? 'Build practice history with assessable outcomes.' : 'Make more eligible submissions in this topic.'
        : 'Practice more distinct problems and submit your solutions.',
      'not-started': 'Begin with a foundational problem in this topic.',
    },
    noPublishedProblems: 'Check this topic again when published problems become available.',
  },
  foundationalTopics: [
    'arrays', 'strings', 'hashing', 'mathematics', 'sorting', 'binary-search', 'two-pointers',
    'sliding-window', 'prefix-sum', 'linked-list', 'stack', 'queue', 'recursion',
  ],
  intermediateTopics: ['backtracking', 'greedy', 'binary-tree', 'binary-search-tree', 'heap', 'graph', 'dynamic-programming'],
  readinessEvidence: { attempts: 10, problems: 5, topics: 2, highAttempts: 30, highProblems: 10, highTopics: 4 },
  readinessWeights: { topicCompetency: 0.30, practiceAccuracy: 0.25, difficultyProgress: 0.20, consistency: 0.15, practiceBreadth: 0.10 },
  difficultyWeights: { easy: 0.30, medium: 0.50, hard: 0.20 },
  readinessBands: [[80, 'advanced-practice-progress'], [60, 'progressing'], [40, 'developing'], [0, 'building-foundations']],
};

export const officialSubmissionMatch = { ...ordinaryPracticeMatch, type: 'submission', operation: 'submission', provider: 'jdoodle' };
export const successfulVerdicts = [practiceVerdicts[0], 'accepted'];
export const infrastructureVerdicts = ['judge_error', 'quota_exceeded'];
export const pendingOrCancelledStatuses = ['queued', 'running', 'cancelled'];

export const eligibleExecution = {
  status: 'completed',
  completedAt: { $type: 'date' },
  failureReason: null,
  quotaCode: null,
  $or: [
    verifiedProgressMatch,
    practiceCompletionMatch,
    {
      verdict: practiceVerdicts[1], gradingMethod: 'output_based', totalCases: { $gt: 0 },
      matchedCases: { $gte: 0 },
      $expr: { $and: [
        { $eq: ['$executedCases', '$totalCases'] }, { $eq: ['$comparedCases', '$totalCases'] },
        { $lt: ['$matchedCases', '$totalCases'] },
      ] },
    },
    { verdict: { $in: [...inferredVerdicts, 'output_limit_exceeded'] }, executedCases: { $gt: 0 } },
  ],
};
