import { PlacementTrack } from '../../models/placementTrack.model.js';
import { StudentTrackEnrollment } from '../../models/studentTrackEnrollment.model.js';
import { readAnalyticsBreakdown } from '../analytics/overview.js';
import { planningPolicy } from '../../constants/planningPolicy.js';
import { difficultyFit } from '../analytics/recommendations.js';
import { readFirstCompletions } from '../revisions/completions.js';
import { completionMap, readStudentPlanningProfile } from './enrollments.js';
import { available, readTrackProblems, trackOrder, trackProblems, trackSummary } from './admin.js';

export const trackCandidateLimit = 100;
const practiceMinutes = planningPolicy.estimates;

export function rankTracks(tracks, problems, completions, breakdown, preferences = {}, primary = null) {
  const weak = new Map(breakdown.topics.filter(({ status }) => ['weak', 'needs-improvement'].includes(status))
    .map((topic) => [topic.topic, topic]));
  const topics = new Map(breakdown.topics.map((topic) => [topic.topic, topic]));
  const easyTopics = new Set(breakdown.catalog.filter((p) => p.difficulty === 'easy' && !breakdown.facts.get(String(p._id))?.successes).flatMap((p) => p.topics));
  const budget = preferences.availableMinutes ?? 60;
  const primaryProblems = primary ? trackProblems(primary.curriculum).filter(({ problemId, required }) => required
    && !completions.has(String(problemId)) && available(problems.get(String(problemId)))) : [];
  const ranked = [];
  for (const track of tracks) {
    const remaining = trackProblems(track).filter(({ problemId }) => !completions.has(String(problemId)))
      .map(({ problemId }) => problems.get(String(problemId))).filter(available);
    if (!remaining.length) continue;
    const matched = [...new Set(remaining.flatMap(({ topics }) => topics).filter((id) => weak.has(id)))];
    const suitable = remaining.filter((problem) => problem.topics.some((id) => topics.has(id)
      && difficultyFit(problem.difficulty, topics.get(id), easyTopics.has(id), breakdown.facts.size === 0)));
    if (!suitable.length) continue;
    const interest = preferences.placementInterests?.includes(track.slug);
    const estimate = remaining.reduce((sum, problem) => sum + practiceMinutes[problem.difficulty], 0);
    const remainingIds = new Set(remaining.map(({ _id }) => String(_id)));
    const primaryMinutes = primaryProblems.filter(({ problemId }) => !remainingIds.has(String(problemId)))
      .reduce((sum, problem) => sum + practiceMinutes[problem.difficulty], 0);
    const dailyFit = Math.min(1, budget * track.estimatedDurationDays / (estimate + primaryMinutes));
    const reasons = [];
    if (matched.length) reasons.push(`Practice assessed topics: ${matched.map((id) => weak.get(id).label).join(', ')}.`.slice(0, 200));
    if (interest) reasons.push('Matches a placement track interest you selected.');
    reasons.push(`${suitable.length} unfinished available problems match your current difficulty guidance.`);
    reasons.push(primaryMinutes ? `Estimated workload considers ${primaryProblems.length} remaining primary requirements and ${budget} daily minutes.` : `Estimated workload considers your ${budget} daily practice minutes.`);
    const score = matched.reduce((sum, id) => sum + (100 - weak.get(id).score) / 100, 0) * 30
      + (interest ? 30 : 0) + 20 * suitable.length / remaining.length + 20 * dailyFit
      + (track.difficulty === 'easy' && breakdown.facts.size === 0 ? 10 : 0);
    ranked.push({ track, score, reasons });
  }
  return ranked.sort((a, b) => b.score - a.score || a.track.title.localeCompare(b.track.title)
    || String(a.track._id).localeCompare(String(b.track._id))).slice(0, 5)
    .map(({ track, reasons }) => ({ ...trackSummary(track), reasons }));
}

export async function recommendTracks(studentId, now = new Date()) {
  const [tracks, student, breakdown] = await Promise.all([
    PlacementTrack.find({ status: 'published' }).sort(trackOrder).limit(trackCandidateLimit).maxTimeMS(4000).lean(),
    readStudentPlanningProfile(studentId), readAnalyticsBreakdown(studentId, now),
  ]);
  const primary = student.primaryEnrollmentId ? await StudentTrackEnrollment.findOne({
    _id: student.primaryEnrollmentId, studentId, status: 'active',
  }).lean() : null;
  const curricula = primary ? [...tracks, primary.curriculum] : tracks;
  const ids = [...new Map(curricula.flatMap(trackProblems).map(({ problemId }) => [String(problemId), problemId])).values()];
  const [problems, rows] = await Promise.all([readTrackProblems(curricula), readFirstCompletions(studentId, ids, now)]);
  return rankTracks(tracks, problems, completionMap(rows), breakdown, student.practicePreferences, primary);
}
