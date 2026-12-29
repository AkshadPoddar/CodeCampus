import { analyticsPolicy as policy } from '../../constants/analyticsPolicy.js';
import { difficulties, problemTopics } from '../../constants/problemTopics.js';
import { practiceDay, shiftCalendarDay } from '../../utils/analyticsDates.js';
import { attachFactTopics, countExcludedInfrastructure, factTopicMap, readProblemFacts, readPublishedCatalog } from './queries.js';
import { recommendProblems } from './recommendations.js';
import { assessTopic, calculateReadiness, percentage, summarizeTopics } from './scoring.js';

const difficultyCounts = () => Object.fromEntries(difficulties.map((difficulty) => [difficulty, 0]));

export function prepareOverviewCatalog(catalog) {
  const byId = new Map();
  const availableDifficulty = new Map(difficulties.map((value) => [value, { count: 0 }]));
  const availableTopics = new Map(problemTopics.map(({ id }) => [id, 0]));
  for (const problem of catalog) {
    byId.set(String(problem._id), problem);
    availableDifficulty.get(problem.difficulty).count += 1;
    for (const tag of problem.topics) {
      if (availableTopics.has(tag)) availableTopics.set(tag, availableTopics.get(tag) + 1);
    }
  }
  return { byId, availableDifficulty, availableTopics };
}

export function aggregateOverview(catalog, rows) {
  return aggregatePreparedOverview(prepareOverviewCatalog(catalog), rows);
}

export function aggregatePreparedOverview({ byId, availableDifficulty, availableTopics }, rows) {
  const overview = {
    completedProblems: 0, attemptedProblems: rows.length, eligibleSubmissions: 0, successfulSubmissions: 0,
    outputBasedCompletedProblems: 0, verifiedCompletedProblems: 0, lifetimeCompletedByDifficulty: difficultyCounts(),
  };
  const difficulty = new Map(difficulties.map((value) => [value, {
    difficulty: value, availableProblems: availableDifficulty.get(value).count, attemptedProblems: 0, completedProblems: 0,
    eligibleSubmissions: 0, successfulSubmissions: 0,
  }]));
  const topicTotals = new Map(problemTopics.map(({ id, label }) => [id, {
    topic: id, label, availableProblems: availableTopics.get(id), attemptedProblems: 0, completedProblems: 0, publishedCompletedProblems: 0,
    eligibleSubmissions: 0, successfulSubmissions: 0, recentAttempts: 0, recentSuccesses: 0, lastPracticedDate: null,
    attemptsToFirstSuccess: 0, firstAttemptSuccesses: 0, publishedCompletedByDifficulty: difficultyCounts(),
  }]));
  const recentDays = new Set();
  const facts = new Map(rows.map((row) => [String(row._id), row]));

  for (const [problemId, fact] of facts) {
    const problem = byId.get(problemId);
    if (!problem) continue;
    const bucket = difficulty.get(problem.difficulty);
    bucket.attemptedProblems += 1;
    bucket.eligibleSubmissions += fact.attempts;
    bucket.successfulSubmissions += fact.successes;
    if (fact.successes) {
      bucket.completedProblems += 1;
      for (const tag of problem.topics) {
        const topic = topicTotals.get(tag);
        if (!topic) continue;
        topic.publishedCompletedProblems += 1;
        topic.publishedCompletedByDifficulty[problem.difficulty] += 1;
      }
    }
  }

  for (const row of rows) {
    overview.eligibleSubmissions += row.attempts;
    overview.successfulSubmissions += row.successes;
    if (row.outputBasedSuccesses) overview.outputBasedCompletedProblems += 1;
    if (row.successes > row.outputBasedSuccesses) overview.verifiedCompletedProblems += 1;
    if (row.firstSuccess) {
      overview.completedProblems += 1;
      if (difficulties.includes(row.firstSuccess.difficulty)) overview.lifetimeCompletedByDifficulty[row.firstSuccess.difficulty] += 1;
    }
    for (const day of row.recentDays) recentDays.add(day);
    for (const tag of row.topics) {
      const topic = topicTotals.get(tag);
      if (!topic) continue;
      topic.attemptedProblems += 1;
      topic.eligibleSubmissions += row.attempts;
      topic.successfulSubmissions += row.successes;
      topic.recentAttempts += row.recentAttempts;
      topic.recentSuccesses += row.recentSuccesses;
      if (!topic.lastPracticedDate || row.lastDate > topic.lastPracticedDate) topic.lastPracticedDate = row.lastDate;
      if (row.firstResult) topic.firstAttemptSuccesses += 1;
      if (row.firstSuccess) {
        topic.completedProblems += 1;
        topic.attemptsToFirstSuccess += row.firstSuccess.attemptNumber;
      }
    }
  }

  const topics = [...topicTotals.values()].map(({ attemptsToFirstSuccess, firstAttemptSuccesses, ...topic }) => assessTopic({
    ...topic, unsuccessfulSubmissions: topic.eligibleSubmissions - topic.successfulSubmissions,
    accuracy: percentage(topic.successfulSubmissions, topic.eligibleSubmissions),
    coverage: percentage(topic.publishedCompletedProblems, topic.availableProblems),
    firstAttemptSuccessRate: percentage(firstAttemptSuccesses, topic.attemptedProblems),
    averageAttemptsToFirstSuccess: topic.completedProblems ? attemptsToFirstSuccess / topic.completedProblems : null,
    recentAccuracy: percentage(topic.recentSuccesses, topic.recentAttempts),
    earlierAccuracy: percentage(topic.successfulSubmissions - topic.recentSuccesses, topic.eligibleSubmissions - topic.recentAttempts),
  }));

  return {
    overview: {
      ...overview, unsuccessfulSubmissions: overview.eligibleSubmissions - overview.successfulSubmissions,
      practiceAccuracy: percentage(overview.successfulSubmissions, overview.eligibleSubmissions),
    },
    difficulty: [...difficulty.values()].map((row) => ({
      ...row, remainingProblems: row.availableProblems - row.completedProblems,
      practiceAccuracy: percentage(row.successfulSubmissions, row.eligibleSubmissions),
      completionPercentage: percentage(row.completedProblems, row.availableProblems),
    })),
    topics, facts, recentActiveDays: recentDays.size,
  };
}

export async function readAnalyticsBreakdown(userId, now = new Date()) {
  const recentStart = shiftCalendarDay(practiceDay(now), 1 - policy.recentDays);
  const [catalog, rows] = await Promise.all([readPublishedCatalog(), readProblemFacts(userId, now, recentStart, { includeTopics: false })]);
  const breakdown = aggregateOverview(catalog, await attachFactTopics(rows, factTopicMap(catalog)));
  const topicAssessment = {
    ...summarizeTopics(breakdown.topics), evidence: policy.topicEvidence, recentDays: policy.recentDays,
    weights: policy.topicWeights, methodologyVersion: policy.version,
  };
  return { computedAt: now, timezone: policy.timezone, catalog, ...breakdown, topicAssessment };
}

export async function studentAnalyticsOverview(userId, limit, now = new Date()) {
  const [breakdown, excludedInfrastructureSubmissions] = await Promise.all([
    readAnalyticsBreakdown(userId, now), countExcludedInfrastructure(userId, now),
  ]);
  const { computedAt, timezone, catalog, overview, difficulty, topics, facts, recentActiveDays, topicAssessment } = breakdown;
  return {
    computedAt, timezone, methodologyVersion: policy.version,
    overview: { ...overview, excludedInfrastructureSubmissions }, difficulty, topics, topicAssessment,
    readiness: calculateReadiness(overview, difficulty, topics, recentActiveDays),
    recommendations: recommendProblems(catalog, facts, topics, limit),
  };
}
