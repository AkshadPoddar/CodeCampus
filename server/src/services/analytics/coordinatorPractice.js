import { java } from '../../config/judge.js';
import { analyticsPolicy as policy } from '../../constants/analyticsPolicy.js';
import { difficulties, problemTopics } from '../../constants/problemTopics.js';
import { Execution } from '../../models/execution.model.js';
import { Problem } from '../../models/problem.model.js';
import { StudentTrackEnrollment } from '../../models/studentTrackEnrollment.model.js';
import { User } from '../../models/user.model.js';
import { practiceDay, shiftCalendarDay, startOfCalendarDay } from '../../utils/analyticsDates.js';
import { aggregate } from '../institutions/scope.js';
import { evidenceKind } from '../assessments/scoring.js';
import { firstCompletionPipeline } from '../revisions/completions.js';
import { progressCounts } from '../tracks/enrollments.js';
import { trackProblems } from '../tracks/admin.js';
import { aggregatePreparedOverview, prepareOverviewCatalog } from './overview.js';
import { attachFactTopics, cohortProblemFactsPipeline, factTopicMap } from './queries.js';
import { calculateReadiness, percentage } from './scoring.js';
import { analyticsBounds, tooLarge } from './coordinatorScope.js';

const recentStart = (now) => shiftCalendarDay(practiceDay(now), 1 - policy.recentDays);
const sum = (rows, field) => rows.reduce((total, row) => total + row[field], 0);
const counts = (keys, values) => Object.fromEntries(keys.map((key) => [key, values.filter((value) => value === key).length]));
// Withheld accuracy must not remain recoverable from counts or unique completions.
const accuracyEvidence = (suppressed, eligibleSubmissions, successfulSubmissions) =>
  suppressed && eligibleSubmissions > 0 ? { eligibleSubmissions: null, successfulSubmissions: null }
    : { eligibleSubmissions, successfulSubmissions };

export const cohortPracticeIndex = { userId: 1, type: 1, createdAt: -1, _id: -1 };

export async function practiceProfiles(students, now, session) {
  if (!students.length) return [];
  const catalog = await Problem.find({ status: 'published', supportedLanguages: java.id })
    .select('difficulty topics').limit(analyticsBounds.catalog + 1).session(session).maxTimeMS(4000).lean();
  if (catalog.length > analyticsBounds.catalog) throw tooLarge();
  const prepared = prepareOverviewCatalog(catalog);
  const knownTopics = factTopicMap(catalog);
  const profiles = [];
  for (let offset = 0; offset < students.length; offset += analyticsBounds.chunk) {
    const chunk = students.slice(offset, offset + analyticsBounds.chunk);
    // At realistic fixture sizes the automatic status-led plan examined other owners' executions.
    // Use the existing owner/type/date index so each chunk starts with its authorized owners.
    const facts = await Execution.aggregate([
      ...cohortProblemFactsPipeline(chunk.map(({ userId }) => userId), now, recentStart(now), { includeTopics: false }),
      { $limit: analyticsBounds.factsPerChunk + 1 },
    ]).hint(cohortPracticeIndex).session(session).allowDiskUse(false).option({ maxTimeMS: 4000 });
    if (facts.length > analyticsBounds.factsPerChunk) throw tooLarge();
    const grouped = new Map(chunk.map(({ userId }) => [String(userId), []]));
    for (const fact of await attachFactTopics(facts, knownTopics, { cohort: true, session })) {
      grouped.get(String(fact._id.userId)).push({ ...fact, _id: fact._id.problemId });
    }
    for (const student of chunk) {
      const rows = grouped.get(String(student.userId));
      const { overview, topics, difficulty, recentActiveDays } = aggregatePreparedOverview(prepared, rows);
      const verified = counts(difficulties, rows.filter((row) => row.successes > row.outputBasedSuccesses)
        .map((row) => row.firstSuccess.difficulty));
      profiles.push({ student, overview, topics, difficulty, verified,
        recentActivitySummary: { eligibleSubmissions: sum(rows, 'recentAttempts'), successfulSubmissions: sum(rows, 'recentSuccesses'),
          activeDays: recentActiveDays, days: policy.recentDays, timezone: policy.timezone },
        readiness: calculateReadiness(overview, difficulty, topics, recentActiveDays) });
    }
  }
  return profiles;
}

export function topicSummary(profiles) {
  return problemTopics.map(({ id: topic }, index) => {
    const rows = profiles.map((profile) => profile.topics[index]);
    const assessedCount = rows.filter(({ score }) => score != null).length;
    const statusCounts = counts([...policy.topicBands.map(([, status]) => status), 'insufficient-data', 'not-started'], rows.map(({ status }) => status));
    const eligibleSubmissions = sum(rows, 'eligibleSubmissions'), successfulSubmissions = sum(rows, 'successfulSubmissions');
    const suppressed = assessedCount < 3;
    return { topic, assessedCount, unassessedCount: rows.length - assessedCount, statusCounts, suppressed,
      weakShare: suppressed ? null : percentage(statusCounts.weak, assessedCount), assessmentCoverage: percentage(assessedCount, rows.length),
      pooledPracticeAccuracy: suppressed ? null : percentage(successfulSubmissions, eligibleSubmissions),
      ...accuracyEvidence(suppressed, eligibleSubmissions, successfulSubmissions), evidenceRequirements: { attemptedProblems: policy.topicEvidence.problems,
        eligibleSubmissions: policy.topicEvidence.attempts, highConfidenceProblems: policy.topicEvidence.highProblems,
        highConfidenceSubmissions: policy.topicEvidence.highAttempts } };
  });
}

export function difficultySummary(profiles) {
  return difficulties.map((difficulty, index) => {
    const rows = profiles.map((profile) => profile.difficulty[index]);
    const assessedCount = rows.filter(({ eligibleSubmissions }) => eligibleSubmissions > 0).length;
    const coverage = rows.filter(({ completionPercentage }) => completionPercentage != null);
    const eligibleSubmissions = sum(rows, 'eligibleSubmissions'), successfulSubmissions = sum(rows, 'successfulSubmissions');
    const suppressed = assessedCount < 3;
    return { difficulty, uniqueCompletions: profiles.reduce((total, row) => total + row.overview.lifetimeCompletedByDifficulty[difficulty], 0),
      verifiedCompletions: profiles.reduce((total, row) => total + row.verified[difficulty], 0),
      meanCoverage: suppressed || !coverage.length ? null : sum(coverage, 'completionPercentage') / coverage.length,
      pooledAccuracy: suppressed ? null : percentage(successfulSubmissions, eligibleSubmissions), assessedCount,
      unassessedCount: rows.length - assessedCount, coverageDenominator: coverage.length,
      ...accuracyEvidence(suppressed, eligibleSubmissions, successfulSubmissions), suppressed };
  });
}

export function readinessSummary(profiles) {
  const rows = profiles.map(({ readiness }) => readiness);
  const assessedCount = rows.filter(({ score }) => score != null).length;
  const distribution = counts([...policy.readinessBands.map(([, band]) => band), 'insufficient-data'], rows.map(({ status }) => status));
  return { distribution: Object.entries(distribution).map(([band, count]) => ({ band, count })), assessedCount,
    unassessedCount: profiles.length - assessedCount, confidenceCounts: counts(['low', 'moderate', 'high'], rows.map(({ confidence }) => confidence)),
    suppressed: assessedCount < 3, disclaimer: 'This indicator reflects your CodeCampus practice data. It does not predict hiring outcomes.' };
}

export async function activeStudents(institutionId, profiles, now, session) {
  const active = new Set(profiles.filter(({ recentActivitySummary }) => recentActivitySummary.eligibleSubmissions > 0)
    .map(({ student }) => String(student.userId)));
  const ids = profiles.filter(({ student }) => !active.has(String(student.userId))).map(({ student }) => student.userId);
  if (!ids.length) return active;
  const jobs = await Execution.find({ userId: { $in: ids }, type: 'submission', operation: 'submission', provider: 'jdoodle',
    'assessmentContext.institutionId': institutionId, 'assessmentContext.eligibleAtAdmission': true,
    'assessmentContext.gradingMode': { $ne: 'simulated' }, 'assessmentContext.receivedAt': { $gte: startOfCalendarDay(recentStart(now)), $lte: now } })
    .select('userId status provider verdict completedAt failureReason quotaCode totalCases executedCases comparedCases matchedCases passedCases verifiedCases gradingMethod assessmentContext.gradingMode')
    .limit(30001).session(session).maxTimeMS(4000).lean();
  if (jobs.length > 30000) throw tooLarge();
  for (const job of jobs) if (job.completedAt <= now && ['accepted', 'academic'].includes(evidenceKind(job, job.assessmentContext.gradingMode))) active.add(String(job.userId));
  return active;
}

export async function primaryTrack(studentId, now, session) {
  const student = await User.collection.findOne({ _id: studentId, role: 'student', isActive: true }, { projection: { primaryEnrollmentId: 1 }, session, maxTimeMS: 4000 });
  if (!student?.primaryEnrollmentId) return null;
  const enrollment = await StudentTrackEnrollment.findOne({ _id: student.primaryEnrollmentId, studentId, status: 'active' })
    .select('curriculum.title curriculum.modules.problems').session(session).lean();
  if (!enrollment) return null;
  const problems = trackProblems(enrollment.curriculum);
  const rows = await aggregate(Execution, firstCompletionPipeline(studentId, problems.map(({ problemId }) => problemId), now), session);
  const progress = progressCounts(problems, new Map(rows.map(({ _id }) => [String(_id), true])));
  return { title: enrollment.curriculum.title, requiredCompleted: progress.requiredCompleted, requiredTotal: progress.requiredTotal,
    progressPercentage: progress.requiredPercentage };
}
