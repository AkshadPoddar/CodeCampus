import { describe, expect, it } from 'vitest';
import { dateWindow } from '../src/services/analytics/coordinatorScope.js';
import { canDiscloseAssessment, scoreBins } from '../src/services/analytics/coordinatorAssessments.js';
import { assessmentQuery, practiceQuery, studentQuery } from '../src/validators/coordinatorAnalytics.validator.js';

describe('Milestone 7.6 analytics policy', () => {
  it('7.6-F-02 allows safe overlapping batch cells and denies unsafe complements', () => {
    const rows = [['a'], ['b'], ['a', 'b']].flatMap((tags, group) => Array.from({ length: 3 }, (_, index) => ({
      roster: { studentId: String(group * 3 + index), analyticsBatchIds: tags },
    })));
    const current = new Set(rows.map(({ roster }) => roster.studentId));
    const a = rows.filter(({ roster }) => roster.analyticsBatchIds.includes('a'));
    const b = rows.filter(({ roster }) => roster.analyticsBatchIds.includes('b'));
    expect(canDiscloseAssessment(rows, rows, current)).toBe(true);
    expect(canDiscloseAssessment(rows, a, current)).toBe(true);
    expect(canDiscloseAssessment(rows, b, current)).toBe(true);
    const uneven = rows.slice(0, 7), group = uneven.filter(({ roster }) => roster.analyticsBatchIds.includes('a'));
    expect(canDiscloseAssessment(uneven, uneven, current)).toBe(true);
    expect(canDiscloseAssessment(uneven, group, current)).toBe(false);
    const former = new Set([...current].filter((id) => id !== '0'));
    expect(canDiscloseAssessment(rows, rows, former)).toBe(false);
    expect(canDiscloseAssessment(rows, a, former)).toBe(false);
    expect(canDiscloseAssessment(rows.slice(0, 3), rows.slice(0, 3), new Set())).toBe(true);
    expect(canDiscloseAssessment(rows.slice(0, 2), rows.slice(0, 2), current)).toBe(false);
  });
  const now = new Date('2026-12-27T12:00:00Z');
  it('defaults to the latest 30 days and normalizes offset timestamps to UTC', () => {
    expect(dateWindow({}, now)).toEqual({ from: new Date('2026-11-27T12:00:00Z'), to: now });
    const input = assessmentQuery.parse({ from: '2026-12-01T05:30:00+05:30', to: '2026-12-02T00:00:00Z' });
    expect(dateWindow(input, now)).toEqual({ from: new Date('2026-12-01T00:00:00Z'), to: new Date('2026-12-02T00:00:00Z') });
    expect(dateWindow({ to: new Date('2026-12-01T00:00:00Z') }, now).from).toEqual(new Date('2026-11-01T00:00:00Z'));
  });
  it('permits exactly 90 days and rejects 90 days plus a millisecond and future-only from defaults', () => {
    const from = new Date(+now - 90 * 86400000);
    expect(dateWindow({ from }, now).from).toEqual(from);
    expect(() => dateWindow({ from: new Date(+from - 1) }, now)).toThrow();
    expect(() => dateWindow({ from: now }, now)).toThrow();
  });
  it('has strict route-specific schemas and bounded positive pagination', () => {
    expect(assessmentQuery.parse({ page: '1000', limit: '25' })).toMatchObject({ page: 1000, limit: 25 });
    expect(assessmentQuery.safeParse({ page: '01' }).success).toBe(false);
    expect(assessmentQuery.safeParse({ gradingMode: ['simulated'] }).success).toBe(false);
    expect(practiceQuery.safeParse({ gradingMode: 'verified' }).success).toBe(false);
    expect(studentQuery.safeParse({ batchId: 'a'.repeat(24) }).success).toBe(false);
  });
  it('includes 0/25/50/75/100 in exact half-open bins with inclusive 100 and hides sparse distribution', () => {
    expect(scoreBins([0, 24.999, 25, 49.999, 50, 74.999, 75, 100], false).map(({ count }) => count)).toEqual([2, 2, 2, 2]);
    expect(scoreBins([100], true).map(({ count }) => count)).toEqual([null, null, null, null]);
    expect(scoreBins([], false).map(({ count }) => count)).toEqual([0, 0, 0, 0]);
  });
});
