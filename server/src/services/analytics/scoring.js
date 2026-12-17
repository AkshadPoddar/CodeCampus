import { analyticsPolicy as policy } from '../../constants/analyticsPolicy.js';

export function percentage(numerator, denominator) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null;
  const result = numerator / denominator * 100;
  return Number.isFinite(result) ? result : null;
}

function weightedAssessment(values, weights) {
  const entries = Object.entries(weights);
  const available = entries.filter(([key, weight]) => Number.isFinite(values[key]) && Number.isFinite(weight) && weight > 0);
  const availableWeight = available.reduce((sum, [, weight]) => sum + weight, 0);
  const anchor = available.length ? values[available[0][0]] : 0;
  // Centering on an observed value keeps identical inputs exact after weight normalization.
  const differences = available.reduce((sum, [key, weight]) => sum + (values[key] - anchor) * weight, 0);
  const score = anchor + differences / availableWeight;
  const effective = Number.isFinite(score) && Number.isFinite(availableWeight) ? new Map(available) : new Map();
  return {
    score: effective.size ? Math.max(0, Math.min(100, score)) : null,
    effectiveWeights: Object.fromEntries(entries.map(([key]) => [key, effective.has(key) ? effective.get(key) / availableWeight : 0])),
  };
}

export function weightedScore(values, weights) {
  return weightedAssessment(values, weights).score;
}

function bandFor(score, bands) {
  return bands.find(([threshold]) => score >= threshold)[1];
}

function scoreWithinBand(score, bands) {
  if (score == null) return null;
  // Rounding to the next band would contradict the classification made from the raw score.
  const nextBand = bands.findLast(([threshold]) => score < threshold)?.[0];
  const rounded = Math.round(score * 10) / 10;
  return nextBand != null && rounded >= nextBand ? nextBand - 0.1 : rounded;
}

function scoreComponent(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : null;
}

export function assessTopic(topic) {
  const { problems, attempts, highProblems, highAttempts } = policy.topicEvidence;
  const { reasons: feedback, suggestions, accuracyThreshold, coverageThreshold, strongFirstAttemptThreshold } = policy.topicFeedback;
  const components = Object.fromEntries(Object.keys(policy.topicWeights).map((key) => [key, scoreComponent(topic[key])]));
  const earlierAccuracy = scoreComponent(topic.earlierAccuracy);
  const enoughProblems = topic.attemptedProblems >= problems;
  const enoughAttempts = topic.eligibleSubmissions >= attempts;
  const catalogLimited = topic.availableProblems < problems;
  const { score, effectiveWeights } = weightedAssessment(enoughProblems && enoughAttempts ? components : {}, policy.topicWeights);
  const status = score != null ? bandFor(score, policy.topicBands) : topic.eligibleSubmissions ? 'insufficient-data' : 'not-started';
  const confidence = score == null ? 'low'
    : topic.attemptedProblems >= highProblems && topic.eligibleSubmissions >= highAttempts ? 'high' : 'moderate';

  const reasons = [];
  if (catalogLimited) reasons.push(feedback.catalogLimited(topic.availableProblems, problems));
  if (status === 'not-started') reasons.push(feedback.notStarted);
  if (!enoughProblems) reasons.push(feedback.distinctProblems(topic.attemptedProblems, problems));
  if (!enoughAttempts && status !== 'not-started') reasons.push(feedback.eligibleSubmissions(topic.eligibleSubmissions, attempts));
  if (enoughProblems && enoughAttempts) {
    for (const [key, value] of Object.entries(components)) {
      if (value == null) reasons.push(feedback.missing[key](topic, policy.recentDays));
    }
    const { accuracy, coverage, firstAttemptSuccessRate, recentAccuracy } = components;
    if (accuracy != null) reasons.push(feedback.accuracy(accuracy, accuracyThreshold));
    if (coverage != null && coverage < coverageThreshold) reasons.push(feedback.lowCoverage(coverageThreshold));
    if (firstAttemptSuccessRate != null && firstAttemptSuccessRate >= strongFirstAttemptThreshold) reasons.push(feedback.strongFirstAttempt);
    if (Number.isFinite(topic.averageAttemptsToFirstSuccess) && topic.averageAttemptsToFirstSuccess > 1) reasons.push(feedback.repeatedAttempts);
    if (recentAccuracy != null && earlierAccuracy != null && recentAccuracy > earlierAccuracy) {
      reasons.push(feedback.recentImprovement);
    }
  }
  const improvementSuggestion = status === 'insufficient-data'
    ? suggestions[status](enoughProblems, enoughAttempts) : suggestions[status];
  return {
    ...topic, ...components, earlierAccuracy, catalogLimited, score, displayScore: scoreWithinBand(score, policy.topicBands),
    status, confidence, components, effectiveWeights,
    evidenceRequirements: { attemptedProblems: problems, eligibleSubmissions: attempts },
    reasons: reasons.slice(0, policy.topicFeedback.maxReasons),
    improvementSuggestion: topic.availableProblems === 0 ? policy.topicFeedback.noPublishedProblems : improvementSuggestion,
    methodologyVersion: policy.version,
  };
}

export function summarizeTopics(topics) {
  const groups = Object.fromEntries([...policy.topicBands.map(([, band]) => band), 'insufficient-data', 'not-started']
    .map((band) => [band, []]));
  const assessed = topics.filter(({ score }) => score != null);
  const confidenceOrder = { high: 2, moderate: 1, low: 0 };
  const breakTie = (a, b) => confidenceOrder[b.confidence] - confidenceOrder[a.confidence]
    || b.attemptedProblems - a.attemptedProblems || a.topic.localeCompare(b.topic);
  const strongest = [...assessed].sort((a, b) => b.score - a.score || breakTie(a, b));
  const weakest = [...assessed].sort((a, b) => a.score - b.score || breakTie(a, b));
  for (const topic of [...strongest, ...topics.filter(({ score }) => score == null)]) groups[topic.status].push(topic.topic);
  const lowestAssessed = weakest[0]?.topic ?? null;
  return {
    groups, strongest: strongest[0]?.topic ?? null, lowestAssessed, weakest: lowestAssessed,
    assessedCount: assessed.length, unassessedCount: topics.length - assessed.length,
  };
}

export function calculateReadiness(overview, difficulty, topics, recentActiveDays) {
  const relevant = topics.filter(({ topic }) => policy.foundationalTopics.includes(topic) || policy.intermediateTopics.includes(topic));
  const available = relevant.filter(({ availableProblems }) => availableProblems > 0);
  const assessed = relevant.filter(({ score }) => score != null);
  const assessedAvailable = available.filter(({ score }) => score != null);
  const components = {
    topicCompetency: assessed.length ? assessed.reduce((total, topic) => total + topic.score, 0) / assessed.length : null,
    practiceAccuracy: overview.practiceAccuracy,
    difficultyProgress: weightedScore(Object.fromEntries(difficulty.map((row) => [row.difficulty, row.completionPercentage])),
      policy.difficultyWeights),
    consistency: percentage(recentActiveDays, policy.recentDays),
    practiceBreadth: percentage(available.filter(({ eligibleSubmissions }) => eligibleSubmissions > 0).length, available.length),
  };
  const { attempts, problems, topics: assessedTopics, highAttempts, highProblems, highTopics } = policy.readinessEvidence;
  const sufficient = overview.eligibleSubmissions >= attempts && overview.attemptedProblems >= problems
    && assessed.length >= assessedTopics && Object.values(components).every((value) => value != null);
  const score = sufficient ? weightedScore(components, policy.readinessWeights) : null;
  const high = sufficient && overview.eligibleSubmissions >= highAttempts && overview.attemptedProblems >= highProblems
    && assessedAvailable.length >= highTopics && assessedAvailable.some(({ confidence }) => confidence === 'high');
  const suggestions = [];
  if (!sufficient) suggestions.push(`Build evidence with ${attempts} eligible submissions across ${problems} problems and ${assessedTopics} assessed foundational or intermediate topics.`);
  if (sufficient && components.topicCompetency < 70) suggestions.push('Start with your lowest-scoring assessed topics.');
  if (components.practiceBreadth != null && components.practiceBreadth < 70) suggestions.push('Try an available foundational or intermediate topic you have yet to practice.');
  if (sufficient && components.difficultyProgress < 70) suggestions.push('Complete more published problems at a difficulty that fits your topic experience.');
  if (components.consistency < 50) suggestions.push('Spread your practice across more days over the next month.');
  if (!suggestions.length) suggestions.push('Keep practicing across topics and increase difficulty when the topic evidence supports it.');
  return {
    score,
    displayScore: scoreWithinBand(score, policy.readinessBands),
    status: score == null ? 'insufficient-data' : bandFor(score, policy.readinessBands),
    confidence: sufficient ? high ? 'high' : 'moderate' : 'low',
    components, weights: policy.readinessWeights,
    evidence: {
      eligibleSubmissions: overview.eligibleSubmissions, attemptedProblems: overview.attemptedProblems,
      assessedTopics: assessed.length, recentActiveDays, minimum: { attempts, problems, topics: assessedTopics },
    },
    assessmentCoverage: {
      assessedTopics: assessedAvailable.length, availableTopics: available.length,
      percentage: percentage(assessedAvailable.length, available.length),
    },
    suggestions, methodologyVersion: policy.version,
    disclaimer: 'This indicator reflects your CodeCampus practice data. It does not predict hiring outcomes.',
  };
}
