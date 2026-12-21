import { analyticsPolicy as policy } from '../../constants/analyticsPolicy.js';

const { topicPriority, suitability, attemptedBonus, breadthBonus, progression } = policy.recommendationScoring;

export function difficultyFit(difficulty, topic, easyAvailable, coldStart) {
  if (difficulty === 'easy') return { points: suitability.preferred, progression: false };
  if (coldStart) return null;
  const assessedReady = ['strong', 'proficient'].includes(topic.status);
  const { easy, medium } = topic.publishedCompletedByDifficulty;
  if (difficulty === 'hard') return assessedReady && medium >= progression.mediumForHard
    ? { points: suitability.preferred, progression: true } : null;
  const easyRequired = assessedReady ? progression.easyForAssessedMedium : progression.easyForOtherMedium;
  if (easy >= easyRequired) return {
    points: assessedReady ? suitability.preferred : suitability.normal, progression: assessedReady,
  };
  return easyAvailable ? null : { points: suitability.fallback, progression: false };
}

function recommendationReason(topic, difficulty, fit, attempted, coldStart) {
  const label = topic.label;
  const retry = attempted ? ' You have an earlier eligible attempt on this problem.' : '';
  if (coldStart) return {
    category: 'explore-new-topics',
    reason: `Start with an Easy ${label} problem. Personalized topic analysis unlocks after more practice.`,
  };
  if (topic.status === 'weak') return { category: 'weak-topic-practice', reason: `${label} is assessed as Weak. This ${difficulty} problem gives you more practice in that topic.${retry}` };
  if (topic.status === 'needs-improvement') return { category: 'needs-improvement', reason: `Your ${label} score shows room to improve. Build on it with this ${difficulty} problem.${retry}` };
  if (fit.progression) return { category: 'difficulty-progression', reason: `Your assessment and earlier completions in ${label} support trying a ${difficulty} problem.${retry}` };
  if (attempted) return { category: 'continue-practicing', reason: `Revisit this unfinished ${label} problem using what you learned from the earlier attempt.` };
  if (topic.status === 'not-started') return { category: 'explore-new-topics', reason: `Explore ${label} and add evidence for a new topic.` };
  return { category: 'continue-practicing', reason: `Add another distinct ${label} problem to broaden your practice.` };
}

export function recommendProblems(catalog, facts, topics, limit = policy.recommendationLimit.default) {
  const coldStart = facts.size === 0;
  const targetById = new Map(topics.map((topic) => [topic.topic, topic]));
  const candidates = catalog.filter((problem) => !facts.get(String(problem._id))?.successes);
  const easyTopics = new Set(candidates.filter(({ difficulty }) => difficulty === 'easy').flatMap(({ topics }) => topics));
  const ranked = [];
  for (const problem of candidates) {
    const problemId = String(problem._id);
    const previouslyAttempted = facts.has(problemId);
    const targets = [];
    for (const tag of problem.topics) {
      const topic = targetById.get(tag);
      if (!topic) continue;
      const fit = difficultyFit(problem.difficulty, topic, easyTopics.has(tag), coldStart);
      if (!fit) continue;
      const breadth = coldStart ? policy.foundationalTopics.includes(tag) : topic.status === 'not-started';
      const score = topicPriority[topic.status] + fit.points + (previouslyAttempted ? attemptedBonus : 0)
        + (breadth ? breadthBonus : 0);
      targets.push({ topic, fit, score });
    }
    targets.sort((a, b) => b.score - a.score || a.topic.topic.localeCompare(b.topic.topic));
    if (!targets.length) continue;
    const { topic, fit, score } = targets[0];
    ranked.push({
      score,
      item: {
        problemId, problemNumber: problem.problemNumber, title: problem.title, slug: problem.slug,
        difficulty: problem.difficulty, topics: problem.topics, targetTopic: topic.topic,
        previouslyAttempted, ...recommendationReason(topic, problem.difficulty, fit, previouslyAttempted, coldStart),
      },
    });
  }
  ranked.sort((a, b) => b.score - a.score || a.item.problemNumber - b.item.problemNumber || a.item.problemId.localeCompare(b.item.problemId));
  const size = Math.min(limit, policy.recommendationLimit.max);
  const preferred = [];
  const overflow = [];
  const counts = new Map();
  for (const { item } of ranked) {
    const count = counts.get(item.targetTopic) ?? 0;
    if (count >= policy.recommendationLimit.perTopic) overflow.push(item);
    else {
      counts.set(item.targetTopic, count + 1);
      preferred.push(item);
      if (preferred.length === size) return preferred;
    }
  }
  return [...preferred, ...overflow].slice(0, size);
}
