import { scopedRead } from '../institutions/scope.js';
import { assessmentEvidence, assessmentSummaries, individualHistory } from './coordinatorAssessments.js';
import { activeStudents, difficultySummary, practiceProfiles, primaryTrack, readinessSummary, topicSummary } from './coordinatorPractice.js';
import { currentCohort, dateWindow, metadata, paginate } from './coordinatorScope.js';

const serverClock = () => new Date();
const activeCount = (profiles, active) => profiles.filter(({ student }) => active.has(String(student.userId))).length;
const modeFields = (modes, fields) => modes.map((mode) => Object.fromEntries(['gradingMode', 'scoringVersion', ...fields].map((field) => [field, mode[field]])));
function modeSummaries(modes) {
  return {
    participationByMode: modeFields(modes, ['conductedCount', 'cancelledAssessmentCount', 'eligibleCount', 'startedCount', 'withdrawnCount', 'participationRate']),
    completionByMode: modeFields(modes, ['startedCount', 'submittedCount', 'expiredCount', 'cancelledCount', 'completionRate', 'manualCompletionRate']),
    scoreByMode: modeFields(modes, ['rankableCount', 'assessedStudentCount', 'unassessedCount', 'notStartedCount', 'noEvidenceCount', 'incompleteCount', 'pendingCount', 'meanPercentage', 'scoreBins', 'suppressed']),
  };
}

export function coordinatorAnalytics(actor, institutionId, query, kind, clock = serverClock, studentId) {
  const now = clock();
  return scopedRead(actor, institutionId, async (institution, session) => {
    const cohort = await currentCohort(institution._id, session, { batchId: query.batchId, studentId, allBatches: kind === 'batches',
      includeInstitutionStudents: Boolean(query.batchId && ['overview', 'assessments'].includes(kind)) });
    const base = metadata(institution._id, query, now, cohort.students.length);
    const window = ['overview', 'assessments', 'batches', 'student'].includes(kind) ? dateWindow(query, now) : null;
    if (kind === 'assessments') {
      const entries = await assessmentEvidence(institution._id, window, now, session, { gradingMode: query.gradingMode });
      const { items, modeTotals } = assessmentSummaries(entries, now, { ...query, authorizedStudentIds: cohort.authorizedStudentIds });
      return { ...base, ...window, ...paginate(items, query), modeTotals: modeTotals.filter((mode) => !query.gradingMode || mode.gradingMode === query.gradingMode) };
    }
    const profiles = await practiceProfiles(cohort.students, now, session);
    if (kind === 'topics') return { ...base, items: topicSummary(profiles) };
    if (kind === 'difficulty') return { ...base, items: difficultySummary(profiles) };
    if (kind === 'readiness') return { ...base, ...readinessSummary(profiles) };
    const entries = await assessmentEvidence(institution._id, window, now, session, { upcoming: kind === 'overview', studentId: cohort.students.find(({ userId }) => String(userId) === studentId)?.userId });
    if (kind === 'student') {
      const { student, overview, difficulty, topics, readiness, recentActivitySummary } = profiles[0];
      const batches = cohort.batches.filter((batch) => cohort.memberships.some(({ batchId }) => String(batchId) === String(batch._id)))
        .map(({ _id, name }) => ({ id: String(_id), name }));
      return { ...base, ...window, studentId, displayName: student.displayName, batches, membershipStatus: 'approved', approvedAt: student.approvedAt,
        practice: { completedProblems: overview.completedProblems, verifiedSolved: overview.verifiedCompletedProblems,
          outputBasedSolved: overview.outputBasedCompletedProblems, difficulty, topics, readiness, recentActivitySummary },
        institutionalAssessments: individualHistory(entries, now), primaryTrack: await primaryTrack(student.userId, now, session) };
    }
    const active = await activeStudents(institution._id, profiles, now, session);
    if (kind === 'batches') {
      const items = cohort.batches.map((batch) => {
        const members = new Set(cohort.memberships.filter(({ batchId }) => String(batchId) === String(batch._id)).map(({ studentId: id }) => String(id)));
        const group = profiles.filter(({ student }) => members.has(String(student.userId)));
        const { modeTotals } = assessmentSummaries(entries, now, { batchId: batch._id, authorizedStudentIds: cohort.authorizedStudentIds, includeTopics: false });
        const readiness = readinessSummary(group);
        return { batchId: String(batch._id), name: batch.name, approvedStudents: group.length, activeStudents: activeCount(group, active),
          readinessDistribution: readiness.distribution, assessedCounts: { readiness: readiness.assessedCount, unassessed: readiness.unassessedCount,
            assessments: modeTotals.map(({ gradingMode, rankableCount, assessedStudentCount }) => ({ gradingMode, rankableCount, assessedStudentCount })) },
          ...modeSummaries(modeTotals) };
      });
      return { ...base, ...window, ...paginate(items, query), overlapNotice: 'Students can belong to multiple batches. Batch populations must not be summed for institutional totals.' };
    }
    const { modeTotals, conductedAssessments, cancelledAssessments, upcomingAssessments } = assessmentSummaries(entries, now, { ...query, authorizedStudentIds: cohort.authorizedStudentIds, includeTopics: false });
    const activeStudentsCount = activeCount(profiles, active);
    const assessed = new Set(entries.filter(({ event, inWindow }) => inWindow && event.endAt <= now && !event.cancelledAt && event.status !== 'cancelled')
      .flatMap(({ rows }) => rows.filter(({ roster, result }) => (!query.batchId || roster.analyticsBatchIds.some((id) => String(id) === query.batchId)) &&
        result?.evidenceStatus === 'assessable' && result.rank != null).map(({ roster }) => String(roster.studentId))));
    const insufficientAssessmentEvidenceCount = profiles.filter(({ student }) => !assessed.has(String(student.userId))).length;
    return { ...base, ...window, approvedStudents: profiles.length, activeStudents: activeStudentsCount, inactiveStudents: profiles.length - activeStudentsCount,
      activeBatches: cohort.batches.length, upcomingAssessments, conductedAssessments, cancelledAssessments,
      ...modeSummaries(modeTotals),
      insufficientAssessmentEvidenceCount, readinessDistribution: readinessSummary(profiles).distribution };
  });
}
