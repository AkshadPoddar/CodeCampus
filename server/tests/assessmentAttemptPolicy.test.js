import { describe, it, expect } from 'vitest';
import { attemptDeadline, effectiveAttempt } from '../src/services/assessments/attemptPolicy.js';
import { assessmentRun, assessmentSubmit, emptyBody } from '../src/validators/assessmentAttempt.validator.js';

describe('Assessment attempt timing and request contracts', () => {
  const start = new Date('2027-01-01T10:00:00Z');
  const end = new Date('2027-01-01T11:00:00Z');
  const event = { endAt: end, durationMinutes: 30, status: 'published' };
  const attempt = { status: 'in-progress', deadlineAt: attemptDeadline(event, start) };
  it('clips late starts to the event end', () => {
    expect(attempt.deadlineAt.toISOString()).toBe('2027-01-01T10:30:00.000Z');
    expect(attemptDeadline(event, new Date('2027-01-01T10:55:00Z'))).toEqual(end);
  });
  it('expires at the exclusive deadline and preserves earlier terminal states', () => {
    expect(effectiveAttempt(attempt, event, new Date(+attempt.deadlineAt - 1)).status).toBe('in-progress');
    expect(effectiveAttempt(attempt, event, attempt.deadlineAt)).toMatchObject({ status: 'expired', finishedAt: attempt.deadlineAt });
    expect(effectiveAttempt({ ...attempt, status: 'submitted' }, event, end).status).toBe('submitted');
  });
  it('orders cancellation and deadline by their authoritative timestamps', () => {
    const cancelled = { ...event, status: 'cancelled', cancelledAt: new Date(+attempt.deadlineAt - 1) };
    expect(effectiveAttempt(attempt, cancelled, end)).toMatchObject({ status: 'cancelled', finishedAt: cancelled.cancelledAt });
    expect(effectiveAttempt(attempt, { ...cancelled, cancelledAt: attempt.deadlineAt }, end).status).toBe('expired');
  });
  it('rejects mass-assigned timing, accounting and invalid language or source', () => {
    const problemId = '000000000000000000000001';
    const valid = { problemId, language: 'java', sourceCode: 'class Main {}' };
    expect(assessmentSubmit.safeParse(valid).success).toBe(true);
    for (const fields of [{ deadlineAt: end }, { userId: problemId }, { verdict: 'accepted' }, { reserved: 2 }, { language: 'python' }, { sourceCode: ' ' }]) {
      expect(assessmentSubmit.safeParse({ ...valid, ...fields }).success).toBe(false);
    }
    expect(assessmentRun.safeParse(valid).success).toBe(false);
    expect(assessmentRun.safeParse({ ...valid, sampleCaseId: problemId }).success).toBe(true);
    expect(emptyBody.safeParse({ startedAt: start }).success).toBe(false);
  });
});
