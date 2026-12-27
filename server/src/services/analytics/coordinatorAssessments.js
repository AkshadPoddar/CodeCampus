import { assessmentPolicy, gradingModes } from '../../constants/assessmentPolicy.js';
import { problemLimits, topicIds } from '../../constants/problemTopics.js';
import { Assessment } from '../../models/assessment.model.js';
import { AssessmentAttempt } from '../../models/assessmentAttempt.model.js';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
import { AssessmentResult } from '../../models/assessmentResult.model.js';
import { AssessmentProblemSnapshot } from '../../models/assessmentProblemSnapshot.model.js';
import { Execution } from '../../models/execution.model.js';
import { effectiveAttempt } from '../assessments/attemptPolicy.js';
import { inspectRoster } from '../assessments/holds.js';
import { corruptEvidence, evidenceStatuses, scoreAttempt, scoringJobFields } from '../assessments/scoring.js';
import { sameId } from '../institutions/scope.js';
import { analyticsBounds, tooLarge } from './coordinatorScope.js';
import { percentage } from './scoring.js';

const cancelled = (event) => event.status === 'cancelled' || Boolean(event.cancelledAt);
const round = (value) => value == null ? null : Math.round(value * 100) / 100;
const ratio = (n, d) => round(percentage(n, d));
const sum = (rows, key) => rows.reduce((total, row) => total + row[key], 0);
const keyOf = ({ assessmentId, studentId }) => `${assessmentId}:${studentId}`;
const inWindow = (event, window) => event.endAt >= window.from && event.endAt < window.to;
const provisionalEventChunk = 10;
const provisionalJobLimit = assessmentPolicy.maxParticipants * assessmentPolicy.maxProblems * 3;

async function boundedRows(model, query, fields, limit, session) {
  const rows = await model.find(query).select(fields).limit(limit + 1).session(session).maxTimeMS(4000).lean();
  if (rows.length > limit) throw tooLarge();
  return rows;
}

export function assessmentEventFilter(institutionId, window, now, { gradingMode, upcoming = false } = {}) {
  const dateRange = { $gte: window.from, $lt: window.to };
  return { institutionId, publishedVersion: { $ne: null }, status: { $in: ['published', 'cancelled', 'archived'] },
    ...(gradingMode && { gradingMode }), $or: [
      { endAt: { ...dateRange, $lte: now } }, { endAt: dateRange, cancelledAt: { $ne: null } },
      ...(upcoming ? [{ status: 'published', startAt: { $gt: now } }] : []),
    ] };
}

function validateResultProblems(event, result) {
  if (!Array.isArray(result.problems) || result.problems.length !== event.problems.length) throw corruptEvidence();
  const frozen = new Map(event.problems.map((problem) => [String(problem.snapshotId), problem]));
  for (const problem of result.problems) {
    const key = String(problem.snapshotId), expected = frozen.get(key);
    if (!expected || !sameId(expected.problemId, problem.problemId) || expected.revision !== problem.revision ||
        expected.points !== problem.points || !evidenceStatuses.includes(problem.evidenceStatus) ||
        ![0, expected.points].includes(problem.earnedPoints) || (problem.earnedPoints > 0 && problem.evidenceStatus !== 'assessable')) throw corruptEvidence();
    frozen.delete(key);
  }
  const states = result.problems.map(({ evidenceStatus }) => evidenceStatus);
  const expectedStatus = states.every((state) => state === 'cancelled') ? 'cancelled'
    : states.includes('cancelled') ? null : states.includes('incomplete') ? 'incomplete'
      : states.includes('assessable') ? 'assessable' : 'no-evidence';
  const known = sum(result.problems, 'earnedPoints');
  if (frozen.size || result.evidenceStatus !== expectedStatus || result.knownPoints !== known ||
      (result.evidenceStatus === 'assessable' && result.totalScore !== known)) throw corruptEvidence();
}

// Reuse the authoritative assessment scoreAttempt classification. Only provisional closed
// events need jobs; keep the read bounded across events without a request/query per student.
async function classifyProvisional(entries, institutionId, now, session, studentId) {
  const pending = entries.filter(({ event, inWindow }) => inWindow && event.endAt <= now && !cancelled(event) && event.resultState !== 'finalized');
  for (let offset = 0; offset < pending.length; offset += provisionalEventChunk) {
    const chunk = pending.slice(offset, offset + provisionalEventChunk);
    const attempts = new Map(chunk.flatMap(({ event, rows }) => rows.filter(({ attempt }) => attempt)
      .map((row) => [String(row.attempt._id), { event, row, jobs: [] }])));
    const progressing = [...attempts.values()].filter(({ row }) => row.attempt.status === 'in-progress');
    if (progressing.length) {
      const states = await inspectRoster(progressing.map(({ row }) => row.roster), now, session);
      for (const { effective } of states) {
        const selected = attempts.get(String(effective?._id));
        if (!selected) throw corruptEvidence();
        selected.row.attempt = effective;
      }
    }
    const match = { 'assessmentContext.institutionId': institutionId, 'assessmentContext.assessmentId': { $in: chunk.map(({ event }) => event._id) },
      type: 'submission', ...(studentId && { userId: studentId }) };
    const jobs = await boundedRows(Execution, match, scoringJobFields, chunk.length * provisionalJobLimit, session);
    for (const job of jobs) {
      const selected = attempts.get(String(job.assessmentContext?.attemptId));
      if (!selected) throw corruptEvidence();
      selected.jobs.push(job);
    }
    for (const { event, row, jobs: submissions } of attempts.values()) {
      row.evidenceStatus = scoreAttempt(event, row.roster, row.attempt, submissions, now).evidenceStatus;
    }
  }
}

export async function assessmentEvidence(institutionId, window, now, session, { gradingMode, upcoming = false, studentId } = {}) {
  const filter = assessmentEventFilter(institutionId, window, now, { gradingMode, upcoming });
  const events = await boundedRows(Assessment, filter, 'institutionId title status startAt endAt durationMinutes cancelledAt publishedVersion maximumScore problems scoringPolicy gradingMode resultState eligibleCount submissionsPerProblem budget.provider', analyticsBounds.events, session);
  events.sort((a, b) => b.endAt - a.endAt || String(b._id).localeCompare(String(a._id)));
  if (!events.length) return [];
  for (const event of events) {
    if (!Array.isArray(event.problems) || event.problems.length < 1 || event.problems.length > assessmentPolicy.maxProblems ||
        new Set(event.problems.map(({ snapshotId }) => String(snapshotId))).size !== event.problems.length ||
        new Set(event.problems.map(({ problemId }) => String(problemId))).size !== event.problems.length ||
        event.problems.some(({ points }) => !Number.isSafeInteger(points) || points < 1 || points > assessmentPolicy.maxPoints) ||
        event.maximumScore !== sum(event.problems, 'points')) throw corruptEvidence();
  }
  const ids = events.map(({ _id }) => _id);
  const match = { institutionId, assessmentId: { $in: ids }, ...(studentId && { studentId }) };
  const maxRows = events.length * assessmentPolicy.maxParticipants;
  const roster = await boundedRows(AssessmentRoster, match, 'institutionId assessmentId studentId displayName membershipId membershipGeneration eligibilityPolicy qualifyingBatches analyticsBatchIds withdrawnAt withdrawalReason publishedVersion', maxRows, session);
  const attempts = await boundedRows(AssessmentAttempt, match, 'institutionId assessmentId studentId rosterId assessmentVersion gradingMode status startedAt deadlineAt finishedAt closureReason admissions', maxRows, session);
  const results = await boundedRows(AssessmentResult, match, 'assessmentId studentId rosterId attemptId assessmentVersion gradingMode scoringVersion attemptStatus evidenceStatus maximumScore knownPoints totalScore percentage rank finalizedAt problems.problemId problems.snapshotId problems.revision problems.points problems.earnedPoints problems.evidenceStatus', maxRows, session);
  const snapshotIds = [...new Map(events.flatMap(({ problems }) => problems).map(({ snapshotId }) => [String(snapshotId), snapshotId])).values()];
  const snapshots = await boundedRows(AssessmentProblemSnapshot, { _id: { $in: snapshotIds } }, 'problemId revision topics', snapshotIds.length, session);
  const snapshotMap = new Map(snapshots.map((row) => [String(row._id), row]));
  const topics = new Map(snapshots.map((row) => [String(row._id), row.topics]));
  const eventMap = new Map(events.map((event) => [String(event._id), { event, rows: [], topics, inWindow: inWindow(event, window) }]));
  const attemptMap = new Map(attempts.map((row) => [keyOf(row), row]));
  const resultMap = new Map(results.map((row) => [keyOf(row), row]));
  for (const row of roster) {
    const entry = eventMap.get(String(row.assessmentId));
    const attempt = attemptMap.get(keyOf(row)), result = resultMap.get(keyOf(row));
    const { event } = entry;
    if (row.publishedVersion !== event.publishedVersion || attempt && (!sameId(attempt.rosterId, row._id) || attempt.assessmentVersion !== event.publishedVersion || attempt.gradingMode !== event.gradingMode) ||
        result && (!attempt || !sameId(result.attemptId, attempt._id) || !sameId(result.rosterId, row._id) || result.assessmentVersion !== event.publishedVersion ||
        result.scoringVersion !== event.scoringPolicy || result.gradingMode !== event.gradingMode || result.maximumScore !== event.maximumScore ||
        result.attemptStatus !== attempt.status || event.resultState !== 'finalized') ||
        event.resultState === 'finalized' && attempt && !result) throw corruptEvidence();
    if (result && (!evidenceStatuses.includes(result.evidenceStatus) || (result.evidenceStatus === 'assessable' ?
      !Number.isSafeInteger(result.rank) || result.rank < 1 || result.rank > assessmentPolicy.maxParticipants ||
      !Number.isSafeInteger(result.totalScore) || result.totalScore < 0 || result.totalScore > result.maximumScore ||
      result.percentage !== Math.round(result.totalScore * 10000 / result.maximumScore) / 100
      : result.totalScore !== null || result.percentage !== null || result.rank !== null))) throw corruptEvidence();
    if (result) validateResultProblems(event, result);
    const needsClassification = entry.inWindow && event.endAt <= now && !cancelled(event) && event.resultState !== 'finalized';
    const effective = needsClassification ? attempt : effectiveAttempt(attempt, event, now, row.withdrawalReason, row.withdrawnAt ?? now);
    entry.rows.push({ roster: row, attempt: effective, result, evidenceStatus: result?.evidenceStatus });
    attemptMap.delete(keyOf(row)); resultMap.delete(keyOf(row));
  }
  if (attemptMap.size || resultMap.size) throw corruptEvidence();
  for (const { event, rows } of eventMap.values()) {
    if (!studentId && rows.length !== event.eligibleCount || rows.length > assessmentPolicy.maxParticipants) throw corruptEvidence();
    if (event.problems.some((problem) => {
      const snapshot = snapshotMap.get(String(problem.snapshotId));
      return !snapshot || !sameId(snapshot.problemId, problem.problemId) || snapshot.revision !== problem.revision ||
        !Array.isArray(snapshot.topics) || snapshot.topics.length > problemLimits.topics ||
        new Set(snapshot.topics).size !== snapshot.topics.length || snapshot.topics.some((topic) => !topicIds.includes(topic)) ||
        !Array.isArray(problem.topics) || problem.topics.length !== snapshot.topics.length || snapshot.topics.some((topic) => !problem.topics.includes(topic));
    })) throw corruptEvidence();
  }
  const entries = [...eventMap.values()];
  await classifyProvisional(entries, institutionId, now, session, studentId);
  return entries;
}

// For a fixed event, every released proper batch subset must be a union of safe
// frozen tag-signature cells. The full event can still be released when the batch
// cells are unsafe, because no proper subset of that event will then be released.
// Also protect the complement of the individually authorized current students.
export function canDiscloseAssessment(fullRows, selectedRows, authorizedStudentIds) {
  if (!safeAssessmentGroup(selectedRows, authorizedStudentIds)) return false;
  if (selectedRows.length === fullRows.length) return true;
  return safeFrozenCells(fullRows, authorizedStudentIds);
}

function safeAssessmentGroup(rows, authorizedStudentIds) {
  const students = new Set(rows.map(({ roster }) => String(roster.studentId)));
  const former = [...students].filter((id) => !authorizedStudentIds.has(id)).length;
  return students.size >= 3 && (former === 0 || former >= 3);
}

function safeFrozenCells(rows, authorizedStudentIds) {
  const cells = new Map();
  for (const row of rows) {
    const signature = row.roster.analyticsBatchIds.map(String).sort().join(',');
    if (!cells.has(signature)) cells.set(signature, []);
    cells.get(signature).push(row);
  }
  return [...cells.values()].every((cell) => safeAssessmentGroup(cell, authorizedStudentIds));
}

function topicPerformance(event, fullRows, rows, topics, authorizedStudentIds, scoreSuppressed) {
  const totals = new Map();
  for (const { snapshotId } of event.problems) for (const topic of topics.get(String(snapshotId))) {
    totals.set(topic, { topic, earnedPoints: 0, assessablePoints: 0, affectedRows: 0, selected: [], full: [] });
  }
  const selectedRows = new Set(rows);
  for (const row of fullRows) {
    const selected = selectedRows.has(row);
    const affected = new Set();
    for (const problem of row.result.problems) {
      if (problem.evidenceStatus !== 'assessable') continue;
      for (const topic of topics.get(String(problem.snapshotId))) {
        const total = totals.get(topic);
        if (selected) { total.earnedPoints += problem.earnedPoints; total.assessablePoints += problem.points; }
        affected.add(topic);
      }
    }
    for (const topic of affected) {
      const total = totals.get(topic);
      total.full.push(row);
      if (selected) { total.selected.push(row); total.affectedRows++; }
    }
  }
  // An event total and other topic sums can expose a withheld topic by subtraction.
  // Withhold sibling point aggregates consistently across all possible batch selections
  // when a nonempty topic or a selectable topic cell has a protected contribution.
  const properBatchSelections = safeFrozenCells(fullRows, authorizedStudentIds);
  const unsafeTopic = [...totals.values()].some(({ full }) => full.length > 0 &&
    (!safeAssessmentGroup(full, authorizedStudentIds) || (properBatchSelections && !safeFrozenCells(full, authorizedStudentIds))));
  return [...totals.values()].sort((a, b) => a.topic.localeCompare(b.topic)).map(({ selected, full, ...row }) => {
    const suppressed = scoreSuppressed || unsafeTopic || !canDiscloseAssessment(full, selected, authorizedStudentIds);
    return { ...row, earnedPoints: suppressed ? null : row.earnedPoints, assessablePoints: suppressed ? null : row.assessablePoints,
      percentage: suppressed ? null : ratio(row.earnedPoints, row.assessablePoints), assessedCount: selected.length, suppressed };
  });
}

const binRanges = [[0, 25], [25, 50], [50, 75], [75, 100]];
export function scoreBins(scores, suppressed) {
  return binRanges.map(([from, to], index) => ({ from, to, count: suppressed && scores.length ? null : scores.filter((score) => score >= from && (index === 3 ? score <= to : score < to)).length }));
}

export function summarizeEvent({ event, rows, topics }, selectedRows = rows, authorizedStudentIds = new Set(), includeTopics = true) {
  const isCancelled = cancelled(event);
  const attempts = selectedRows.filter(({ attempt }) => attempt);
  const countStatus = (status) => attempts.filter(({ attempt }) => attempt.status === status).length;
  const rankable = ({ result }) => result?.evidenceStatus === 'assessable' && result.rank != null;
  const fullEvidence = isCancelled ? [] : rows.filter(rankable);
  const evidence = isCancelled ? [] : attempts.filter(rankable);
  const scores = evidence.map(({ result }) => result.percentage);
  const scoreStudents = new Set(evidence.map(({ roster }) => String(roster.studentId)));
  const suppressed = !canDiscloseAssessment(fullEvidence, evidence, authorizedStudentIds);
  const submittedCount = countStatus('submitted'), expiredCount = countStatus('expired');
  const startedCount = attempts.length, eligibleCount = selectedRows.length;
  const item = { assessmentId: String(event._id), title: event.title, gradingMode: event.gradingMode, scoringVersion: event.scoringPolicy,
    maximumScore: event.maximumScore, endAt: event.endAt, eligibleCount, withdrawnCount: selectedRows.filter(({ roster }) => roster.withdrawnAt).length,
    startedCount, submittedCount, expiredCount, cancelledCount: countStatus('cancelled'),
    participationRate: isCancelled ? null : ratio(startedCount, eligibleCount), completionRate: isCancelled ? null : ratio(submittedCount + expiredCount, startedCount),
    rankableCount: evidence.length, unassessedCount: eligibleCount - evidence.length,
    notStartedCount: eligibleCount - startedCount, noEvidenceCount: isCancelled ? 0 : attempts.filter(({ evidenceStatus }) => evidenceStatus === 'no-evidence').length,
    incompleteCount: isCancelled ? 0 : attempts.filter(({ evidenceStatus }) => evidenceStatus === 'incomplete').length,
    pendingCount: isCancelled ? 0 : attempts.filter(({ evidenceStatus }) => evidenceStatus === 'pending').length,
    meanPercentage: suppressed ? null : round(scores.reduce((total, score) => total + score, 0) / scores.length),
    scoreBins: scoreBins(scores, suppressed), topicPerformance: isCancelled || !includeTopics ? [] : topicPerformance(event, fullEvidence, evidence, topics, authorizedStudentIds, suppressed), suppressed, cancelled: isCancelled };
  return { item, scores, scoreStudents };
}

export function assessmentSummaries(entries, now, { batchId, studentId, authorizedStudentIds = new Set(), includeTopics = true } = {}) {
  const selected = entries.map((entry) => ({ ...entry, selectedRows: entry.rows.filter(({ roster }) => !batchId || roster.analyticsBatchIds.some((id) => sameId(id, batchId))) }))
    .filter(({ selectedRows }) => !batchId && !studentId || selectedRows.length);
  const upcomingAssessments = selected.filter(({ event }) => !cancelled(event) && event.startAt > now).length;
  const windowEvents = selected.filter(({ event, inWindow }) => inWindow && (cancelled(event) || event.endAt <= now));
  const summaries = windowEvents.map((entry) => summarizeEvent(entry, entry.selectedRows, authorizedStudentIds, includeTopics));
  const modeTotals = gradingModes.map((gradingMode) => {
    const mode = summaries.filter(({ item }) => item.gradingMode === gradingMode);
    const conducted = mode.filter(({ item }) => !item.cancelled);
    const items = conducted.map(({ item }) => item);
    const scores = conducted.flatMap(({ scores }) => scores);
    const students = new Set(conducted.flatMap(({ scoreStudents }) => [...scoreStudents]));
    const eligibleCount = sum(items, 'eligibleCount'), startedCount = sum(items, 'startedCount');
    const submittedCount = sum(items, 'submittedCount'), expiredCount = sum(items, 'expiredCount');
    // Each visible total is composed only of independently visible event selections.
    // A hidden event must never be recovered by subtracting two permitted windows.
    const suppressed = students.size < 3 || conducted.some(({ item, scores: eventScores }) => item.suppressed && eventScores.length > 0);
    // The only supported stored scoring policy is full-problem-v1; fail closed on any other version.
    if (items.some(({ scoringVersion }) => scoringVersion !== assessmentPolicy.scoringPolicy)) throw corruptEvidence();
    return { gradingMode, scoringVersion: assessmentPolicy.scoringPolicy, conductedCount: conducted.length, cancelledAssessmentCount: mode.length - conducted.length,
      eligibleCount, startedCount, submittedCount, expiredCount, withdrawnCount: sum(items, 'withdrawnCount'), cancelledCount: sum(items, 'cancelledCount'),
      participationRate: ratio(startedCount, eligibleCount), completionRate: ratio(submittedCount + expiredCount, startedCount), manualCompletionRate: ratio(submittedCount, startedCount),
      rankableCount: scores.length, assessedStudentCount: students.size, unassessedCount: sum(items, 'unassessedCount'),
      notStartedCount: sum(items, 'notStartedCount'), noEvidenceCount: sum(items, 'noEvidenceCount'),
      incompleteCount: sum(items, 'incompleteCount'), pendingCount: sum(items, 'pendingCount'),
      meanPercentage: suppressed ? null : round(scores.reduce((total, score) => total + score, 0) / scores.length), scoreBins: scoreBins(scores, suppressed), suppressed };
  });
  return { items: summaries.map(({ item }) => item), modeTotals, upcomingAssessments,
    conductedAssessments: summaries.filter(({ item }) => !item.cancelled).length,
    cancelledAssessments: summaries.filter(({ item }) => item.cancelled).length };
}

export function individualHistory(entries, now) {
  const summary = assessmentSummaries(entries, now, { studentId: true, includeTopics: false });
  return summary.modeTotals.map((mode) => ({ gradingMode: mode.gradingMode, eligibleCount: mode.eligibleCount,
    startedCount: mode.startedCount, submittedCount: mode.submittedCount, expiredCount: mode.expiredCount,
    cancelledCount: mode.cancelledCount, cancelledAssessments: mode.cancelledAssessmentCount, rankableCount: mode.rankableCount,
    unassessedCount: mode.unassessedCount, incompleteCount: mode.incompleteCount, pendingCount: mode.pendingCount,
    notStartedCount: mode.notStartedCount, noEvidenceCount: mode.noEvidenceCount,
    latestResults: entries.filter(({ event, inWindow, rows }) => inWindow && event.endAt <= now && event.gradingMode === mode.gradingMode && rows[0]?.result)
      .slice(0, 5).map(({ event, rows }) => {
        const { result } = rows[0];
        return { assessmentId: String(event._id), title: event.title, endAt: event.endAt, scoringVersion: result.scoringVersion,
          evidenceStatus: result.evidenceStatus, attemptStatus: result.attemptStatus, totalScore: result.totalScore, maximumScore: result.maximumScore,
          rank: result.rank, finalizedAt: result.finalizedAt };
      }) }));
}
