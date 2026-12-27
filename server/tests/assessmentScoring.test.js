import { describe, expect, it } from 'vitest';
import { evidenceKind, rankResults, scoreAttempt } from '../src/services/assessments/scoring.js';

const date = (minutes) => new Date(Date.UTC(2026, 0, 1, 10, minutes));
const event = { _id: 'event', institutionId: 'org', publishedVersion: 2, status: 'published', gradingMode: 'simulated',
  scoringPolicy: 'full-problem-v1', startAt: date(0), endAt: date(60), durationMinutes: 30, submissionsPerProblem: 3, maximumScore: 450, budget: { provider: 'mock' },
  problems: [100, 150, 200].map((points, i) => ({ problemId: 'problem' + i, snapshotId: 'snapshot' + i, title: 'Problem ' + i, revision: 2, points, caseCount: 2 })) };
const roster = { _id: 'roster', studentId: 'student', publishedVersion: 2, displayName: 'Synthetic student' };
function job(index, minute, verdict = 'accepted', extra = {}) {
  const p = event.problems[index];
  return { _id: `job-${index}-${minute}`, userId: roster.studentId, problemId: p.problemId, revision: p.revision,
    type: 'submission', operation: 'submission', provider: 'mock', language: 'java', totalCases: 2, status: 'completed', verdict,
    executedCases: 2, passedCases: verdict === 'accepted' ? 2 : 0, comparedCases: 2, matchedCases: verdict === 'accepted' ? 2 : 0, verifiedCases: 2,
    completedAt: date(minute + 1), assessmentContext: { institutionId: event.institutionId, assessmentId: event._id, assessmentVersion: 2,
      rosterId: roster._id, attemptId: 'attempt', snapshotId: p.snapshotId, receivedAt: date(minute), admittedAt: date(minute), gradingMode: 'simulated', eligibleAtAdmission: true }, ...extra };
}
function score(jobs, overrides = {}, assessment = event) {
  const attempt = { _id: 'attempt', assessmentId: 'event', institutionId: 'org', studentId: roster.studentId, rosterId: roster._id,
    assessmentVersion: 2, gradingMode: 'simulated', startedAt: date(0), deadlineAt: date(30), finishedAt: date(30), status: 'expired',
    admissions: event.problems.map(({ snapshotId }) => ({ snapshotId, submissions: jobs.filter((j) => j.assessmentContext.snapshotId === snapshotId).length })), ...overrides };
  return scoreAttempt(assessment, roster, attempt, jobs, date(60));
}

describe('full-problem-v1 scoring', () => {
  it('awards frozen points once, picks earliest receipt, rounds display percentage and uses latest counted receipt', () => {
    const jobs = [job(0, 10), job(2, 20), job(0, 6), job(0, 12)];
    const result = score(jobs);
    expect(result).toMatchObject({ knownPoints: 300, totalScore: 300, percentage: 66.67, solvedCount: 2, attemptedCount: 2, admittedCount: 4, elapsedMs: 1200000 });
    expect(result.problems[0].firstAcceptedExecutionId).toBe('job-0-6');
    expect(score([...jobs].reverse())).toEqual(result);
    expect(score([job(0, 1), job(1, 2), job(2, 3)])).toMatchObject({ totalScore: 450, percentage: 100, solvedCount: 3 });
  });
  it('uses execution ID as the deterministic tie break for identical accepted receipts', () => {
    const jobs = [job(0, 2, 'accepted', { _id: 'b' }), job(0, 2, 'accepted', { _id: 'a' })];
    expect(score(jobs).problems[0].firstAcceptedExecutionId).toBe('a');
    expect(score(jobs.reverse()).problems[0].firstAcceptedExecutionId).toBe('a');
  });
  it.each(['wrong_answer', 'compilation_error', 'runtime_error', 'time_limit_exceeded', 'memory_limit_exceeded', 'output_limit_exceeded'])('observes zero for %s', (verdict) => {
    expect(score([job(0, 3, verdict)])).toMatchObject({ evidenceStatus: 'assessable', totalScore: 0, elapsedMs: null, attemptedCount: 1 });
  });
  it('distinguishes no evidence, infrastructure uncertainty, pending and recovery by acceptance', () => {
    expect(score([])).toMatchObject({ evidenceStatus: 'no-evidence', totalScore: null });
    const failure = job(1, 2, 'judge_error', { status: 'failed' });
    expect(score([job(0, 1), failure, job(1, 3, 'wrong_answer')])).toMatchObject({ evidenceStatus: 'incomplete', knownPoints: 100, totalScore: null, infrastructureFailureCount: 1 });
    expect(score([job(0, 1), failure, job(1, 3)])).toMatchObject({ evidenceStatus: 'assessable', totalScore: 250, infrastructureFailureCount: 1 });
    expect(score([job(0, 1), job(1, 4, null, { status: 'running', completedAt: undefined })])).toMatchObject({ evidenceStatus: 'pending', knownPoints: 100, totalScore: null });
  });
  it('preserves cancelled historical verdict with zero points', () => {
    const result = score([job(0, 1)], { status: 'cancelled' });
    expect(result).toMatchObject({ evidenceStatus: 'cancelled', knownPoints: 0, totalScore: null, rank: null, solvedCount: 0 });
    expect(result.problems[0]).toMatchObject({ permittedVerdict: 'accepted', earnedPoints: 0 });
  });
  it.each([{ userId: 'other' }, { type: 'sample-run' }, { operation: 'run' }, { revision: 3 }, { totalCases: 1 }, { provider: 'jdoodle' }])('rejects inconsistent admitted evidence %j', (extra) => {
    expect(() => score([job(0, 3, 'accepted', extra)])).toThrow('Assessment evidence is inconsistent');
  });
  it('does not award legacy unverified evidence and enforces mode-specific boundaries', () => {
    expect(score([job(0, 3, 'all_outputs_matched_unverified', { passedCases: 0, matchedCases: 2, verifiedCases: 0 })])).toMatchObject({ evidenceStatus: 'incomplete', totalScore: null });
    const output = job(0, 1, 'accepted_output_based', { provider: 'jdoodle', gradingMethod: 'output_based', matchedCases: 2 });
    expect(evidenceKind(output, 'output-based-practice')).toBe('accepted');
    expect(evidenceKind(output, 'verified')).toBe('infrastructure');
    expect(evidenceKind({ ...output, verdict: 'wrong_answer_output_based', matchedCases: 1 }, 'output-based-practice')).toBe('academic');
    expect(evidenceKind({ ...output, quotaCode: 'provider_quota' }, 'output-based-practice')).toBe('infrastructure');
  });
  it.each([{ matchedCases: 1 }, { passedCases: 1 }, { verifiedCases: 1 }, { verifiedCases: undefined },
    { status: 'failed' }, { failureReason: 'provider_response' }, { quotaCode: 'provider_quota' }])('7.5-F-01 rejects contradictory simulated accepted evidence %j', (extra) => {
    expect(() => score([job(0, 3, 'accepted', extra)])).toThrow('Assessment evidence is inconsistent');
  });
  it('uses competition ranking, individual elapsed, zero ties and stable ID order', () => {
    const rows = [ ['a', 300, 20], ['b', 300, 20], ['c', 300, 30], ['d', 150, 12], ['e', 0, null], ['f', 0, null] ]
      .map(([studentId, totalScore, elapsedMs]) => ({ studentId, attemptId: studentId, evidenceStatus: 'assessable', totalScore, elapsedMs, rank: null }));
    rows.push({ studentId: 'g', attemptId: 'g', evidenceStatus: 'incomplete', totalScore: null, elapsedMs: null, rank: null });
    expect(rankResults(rows.reverse()).map(({ studentId, rank }) => [studentId, rank])).toEqual([['a', 1], ['b', 1], ['c', 3], ['d', 4], ['e', 5], ['f', 5], ['g', null]]);
  });
});
