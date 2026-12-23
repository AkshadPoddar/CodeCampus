import { planningPolicy as policy } from '../../constants/planningPolicy.js';
import { analyticsPolicy } from '../../constants/analyticsPolicy.js';
import { Problem } from '../../models/problem.model.js';
import { Execution } from '../../models/execution.model.js';
import { RevisionSchedule } from '../../models/revisionSchedule.model.js';
import { recommendProblems, difficultyFit } from '../analytics/recommendations.js';
import { firstCompletionPipeline } from '../revisions/completions.js';
import { availableProblemMatch, publicProblemProjection } from '../revisions/dto.js';
import { dueCandidatesPipeline } from '../revisions/queue.js';
import { rankRevisionCandidates } from '../revisions/ranking.js';
import { trackProblems } from '../tracks/admin.js';
import { remainingCapacity } from './activity.js';

export const targetsFromPreferences = ({ availableMinutes, newProblems, revisions }) => ({ availableMinutes, newProblems, revisions });
export const snapshotFromPreferences = ({ preferredDifficulty, preferredTopics, placementInterests }) => ({ preferredDifficulty, preferredTopics, placementInterests });
const byProblem = (a, b) => a.problemNumber - b.problemNumber || String(a._id).localeCompare(String(b._id));
const preferenceScore = (p, preferences) => Number(p.difficulty === preferences.preferredDifficulty) * 2
  + Number(p.topics.some((topic) => preferences.preferredTopics.includes(topic)));
const preferenceOrder = (preferences) => (a, b) => preferenceScore(b.problem, preferences) - preferenceScore(a.problem, preferences);
const weakCategories = new Set(['weak-topic-practice', 'needs-improvement']);
const newItem = (problem, source, reasons, now, enrollmentId) => ({ problemId: problem._id, activityType: 'new-practice', source,
  reasons: reasons.map((reason) => reason.slice(0, 200)).slice(0, 4), estimatedMinutes: policy.estimates[problem.difficulty], selectedAt: now,
  ...(enrollmentId && { enrollmentId }) });

export async function candidatesForPlan(studentId, window, preferences, primary, breakdown, activity, now, session) {
  const recommendationRows = recommendProblems(breakdown.catalog, breakdown.facts, breakdown.topics, policy.recommendationLimit);
  const primaryEntries = primary?.status === 'active' ? trackProblems(primary.curriculum) : [];
  const foundationRows = breakdown.catalog.filter((problem) => problem.difficulty === 'easy' && problem.topics.some((topic) => analyticsPolicy.foundationalTopics.includes(topic))
    && !breakdown.facts.get(String(problem._id))?.successes).sort(byProblem).slice(0, policy.recommendationLimit);
  const ids = [...new Set([...recommendationRows.map(({ problemId }) => problemId), ...primaryEntries.map(({ problemId }) => String(problemId)), ...foundationRows.map(({ _id }) => String(_id))])];
  const candidates = await Problem.find({ _id: { $in: ids }, ...availableProblemMatch }).select(publicProblemProjection).session(session).lean();
  const solved = await Execution.collection.aggregate(firstCompletionPipeline(studentId, candidates.map(({ _id }) => _id), now), { session, allowDiskUse: false, maxTimeMS: 4000 }).toArray();
  const solvedIds = new Set(solved.map(({ _id }) => String(_id)));
  const available = new Map(candidates.filter(({ _id }) => !solvedIds.has(String(_id))).map((problem) => [String(problem._id), problem]));
  const primaryIds = new Set(primaryEntries.map(({ problemId }) => String(problemId)));
  const topicMap = new Map(breakdown.topics.map((topic) => [topic.topic, topic]));
  const easyTopics = new Set(breakdown.catalog.filter(({ difficulty, _id }) => difficulty === 'easy' && !breakdown.facts.get(String(_id))?.successes).flatMap(({ topics }) => topics));
  const suitable = (problem) => problem.topics.some((topic) => topicMap.has(topic)
    && difficultyFit(problem.difficulty, topicMap.get(topic), easyTopics.has(topic), breakdown.facts.size === 0));
  const recItems = recommendationRows.flatMap((row) => {
    const problem = available.get(row.problemId);
    if (!problem) return [];
    const inTrack = primaryIds.has(row.problemId);
    const reasons = [row.reason, ...(inTrack ? ['Included in your primary placement track.'] : [])];
    return [{ problem, item: newItem(problem, weakCategories.has(row.category) ? 'weak-topic' : 'recommendation', reasons, now, inTrack ? primary._id : null) }];
  });
  const weak = recItems.filter(({ item }) => item.source === 'weak-topic').sort(preferenceOrder(preferences));
  const primaryItems = primaryEntries.flatMap(({ problemId }) => {
    const problem = available.get(String(problemId));
    if (!problem || !suitable(problem)) return [];
    const recommendation = recItems.find(({ item }) => String(item.problemId) === String(problemId));
    return [{ problem, item: newItem(problem, 'primary-track', ['Unfinished problem in your primary curriculum.', ...(recommendation ? recommendation.item.reasons : [])], now, primary._id) }];
  });
  const other = recItems.filter(({ item }) => item.source !== 'weak-topic').sort(preferenceOrder(preferences));
  const foundation = foundationRows.flatMap(({ _id }) => {
    const problem = available.get(String(_id));
    return problem ? [{ problem, item: newItem(problem, 'foundation', ['Build practice evidence with an Easy foundation problem.'], now) }] : [];
  }).sort(preferenceOrder(preferences));
  const mixed = [];
  for (let i = 0; i < Math.max(weak.length, primaryItems.length); i++) {
    if (weak[i]) mixed.push(weak[i].item);
    if (primaryItems[i]) mixed.push(primaryItems[i].item);
  }
  const revisionRows = await RevisionSchedule.collection.aggregate(dueCandidatesPipeline(studentId, { end: window.windowEndAt }), { session, allowDiskUse: false, maxTimeMS: 4000 }).toArray();
  const revisions = rankRevisionCandidates(revisionRows, breakdown.topics, now, policy.revisionCandidateLimit, window.timezone, window.localDate, window.windowEndAt)
    .filter(({ schedule }) => !activity.revisions.has(String(schedule.problemId)))
    .map(({ schedule, reasons }) => ({ problemId: schedule.problemId, activityType: 'revision', source: 'revision', reasons: reasons.slice(0, 4),
      estimatedMinutes: 10, selectedAt: now, revisionScheduleId: schedule._id,
      ...(primaryIds.has(String(schedule.problemId)) && { enrollmentId: primary._id }) }));
  return { newPractice: [...mixed, ...other.map(({ item }) => item), ...foundation.map(({ item }) => item)], revisions };
}

export function allocateItems({ newPractice, revisions }, targets, activity, retained, localDate, earnedDisplacedIds = []) {
  const remaining = remainingCapacity(targets, activity);
  const items = [...retained];
  const seen = new Set([...items.map(({ problemId }) => String(problemId)), ...earnedDisplacedIds]);
  const eligible = (item, category, reserve = 0) => remaining[category] > 0 && remaining.minutes >= item.estimatedMinutes + reserve
    && !seen.has(String(item.problemId)) && items.length < policy.maxItems;
  const select = (item, category) => {
    items.push(item);
    seen.add(String(item.problemId));
    remaining[category]--;
    remaining.minutes -= item.estimatedMinutes;
  };
  const firstRevision = revisions.find((item) => eligible(item, 'revisions'));
  const fittingTogether = firstRevision && newPractice.find((item) => eligible(item, 'newProblems', firstRevision.estimatedMinutes));
  const firstNew = fittingTogether || newPractice.find((item) => eligible(item, 'newProblems'));
  const bothFit = firstNew && firstRevision && remaining.minutes >= firstNew.estimatedMinutes + firstRevision.estimatedMinutes;
  const oddDay = Number(localDate.slice(-2)) % 2 === 1;
  if (firstNew && firstRevision && !bothFit && oddDay) select(firstNew, 'newProblems');
  const reserve = bothFit ? firstNew.estimatedMinutes : 0;
  for (const item of revisions) if (eligible(item, 'revisions', reserve)) select(item, 'revisions');
  if (bothFit && eligible(firstNew, 'newProblems')) select(firstNew, 'newProblems');
  for (const item of newPractice) if (eligible(item, 'newProblems')) select(item, 'newProblems');
  // A reserved candidate may overlap an already earned or selected item. Use leftover capacity.
  for (const item of revisions) if (eligible(item, 'revisions')) select(item, 'revisions');
  return items;
}
