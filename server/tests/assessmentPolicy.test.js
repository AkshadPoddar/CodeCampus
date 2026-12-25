import { describe, it, expect } from 'vitest';
import { assessmentAvailability } from '../src/constants/assessmentPolicy.js';
import { draftBody, updateDraftBody, assessmentListQuery } from '../src/validators/assessment.validator.js';
import { scheduleIssues } from '../src/services/assessments/authoring.js';

const id = '000000000000000000000001';
describe('Assessment authoring policies', () => {
  it('accepts incomplete drafts and explicit null schedule edits', () => {
    expect(draftBody.parse({})).toEqual({});
    expect(updateDraftBody.parse({ version: 1, startAt: null }).startAt).toBeNull();
    expect(updateDraftBody.safeParse({ version: 1 }).success).toBe(false);
  });
  it.each([
    { title: 'x' }, { title: 'a'.repeat(121) }, { durationMinutes: 4 }, { durationMinutes: 181 },
    { startAt: '2026-12-25T10:00:00' }, { problems: [{ problemId: id, points: 0 }] },
    { problems: [{ problemId: id, points: 2 }, { problemId: id, points: 3 }] },
    { languages: ['python'] }, { participationLimit: 21 }, { submissionsPerProblem: 4 }, { sampleRunsPerProblem: 3 },
    { eligibility: { policy: 'batches', studentIds: [id] } }, { eligibility: { policy: 'institution', batchIds: [id] } },
    { eligibility: { policy: 'students', studentIds: [id, id] } }, { status: 'published' }, { budget: {} },
  ])('rejects invalid or injected draft field %j', (body) => {
    expect(draftBody.safeParse(body).success).toBe(false);
  });
  it('validates merged schedule and full publication requirements', () => {
    const now = new Date('2026-12-25T10:00:00Z');
    expect(scheduleIssues({ draftProblems: [] }, now, true)).toHaveLength(6);
    expect(scheduleIssues({ startAt: now, endAt: new Date(+now + 60000), durationMinutes: 5 }, now)).toHaveLength(1);
    expect(scheduleIssues({ startAt: now, endAt: new Date(+now + 13 * 3600000) }, now)).toHaveLength(1);
  });
  it('derives half-open availability and rejects incompatible filters', () => {
    const startAt = new Date('2026-12-25T10:00:00Z');
    const endAt = new Date(+startAt + 60000);
    const row = { status: 'published', startAt, endAt };
    expect(assessmentAvailability(row, new Date(+startAt - 1))).toBe('upcoming');
    expect(assessmentAvailability(row, startAt)).toBe('available');
    expect(assessmentAvailability(row, endAt)).toBe('closed');
    expect(assessmentListQuery.safeParse({ status: 'draft', availability: 'available' }).success).toBe(false);
    expect(assessmentListQuery.safeParse({ limit: '26' }).success).toBe(false);
  });
});
