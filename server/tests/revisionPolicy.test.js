import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { analyticsPolicy, eligibleExecution, officialSubmissionMatch, successfulVerdicts } from '../src/constants/analyticsPolicy.js';
import { intervalForStage, revisionPolicy, stageAfterRating } from '../src/constants/revisionPolicy.js';
import { RevisionSchedule } from '../src/models/revisionSchedule.model.js';
import { User } from '../src/models/user.model.js';
import { eligibleCompletionMatch, firstCompletionPipeline, reconciliationCandidateFilter } from '../src/services/revisions/completions.js';
import { revisionDueAt } from '../src/services/revisions/scheduling.js';
import { practiceDay, shiftCalendarDay, startOfCalendarDay, validTimezone } from '../src/utils/analyticsDates.js';

const now = new Date('2026-12-17T10:00:00Z');
const studentId = new mongoose.Types.ObjectId();
const problemId = new mongoose.Types.ObjectId();
const schedule = (overrides = {}) => new RevisionSchedule({
  studentId, problemId, originatingSubmissionId: new mongoose.Types.ObjectId(), firstCompletedAt: now,
  nextReviewAt: revisionDueAt(now), ...overrides,
});

describe('revision scheduling policy', () => {
  it.each([1, 3, 7, 14, 30, 60, 90].map((days, stage) => [stage, days]))('stage %i uses %i calendar days', (stage, days) => {
    expect(intervalForStage(stage)).toBe(days);
    expect(practiceDay(revisionDueAt(now, stage))).toBe(shiftCalendarDay(practiceDay(now), days));
  });

  it.each([-1, 7, 1.5, '1', null, Infinity])('rejects invalid stage %s', (stage) => {
    expect(() => intervalForStage(stage)).toThrow(RangeError);
  });

  it('keeps future rating transitions pure and clamps stage boundaries', () => {
    expect(stageAfterRating(6, 'again')).toBe(0);
    expect(stageAfterRating(0, 'hard')).toBe(0);
    expect(stageAfterRating(3, 'hard')).toBe(2);
    expect(stageAfterRating(0, 'good')).toBe(1);
    expect(stageAfterRating(5, 'easy')).toBe(6);
    expect(stageAfterRating(6, 'good')).toBe(6);
    expect(stageAfterRating(3, 'skipped')).toBe(3);
    expect(() => stageAfterRating(0, 'unknown')).toThrow(RangeError);
    expect(() => stageAfterRating(7, 'again')).toThrow(RangeError);
    expect(revisionPolicy.version).toBe(1);
  });

  it('uses the next local midnight in Kolkata and is deterministic', () => {
    expect(revisionDueAt(now).toISOString()).toBe('2026-12-17T18:30:00.000Z');
    expect(revisionDueAt(now)).toEqual(revisionDueAt(new Date(now)));
    expect(practiceDay(now)).toBe(practiceDay(now, analyticsPolicy.timezone));
    expect(practiceDay(new Date('2026-12-17T18:30:00Z'))).toBe('2026-12-18');
  });

  it.each([
    ['2026-01-31T10:00:00Z', '2026-01-31T18:30:00.000Z'],
    ['2026-12-31T10:00:00Z', '2026-12-31T18:30:00.000Z'],
    ['2024-02-28T10:00:00Z', '2024-02-28T18:30:00.000Z'],
    ['2024-02-29T10:00:00Z', '2024-02-29T18:30:00.000Z'],
    ['2025-02-28T10:00:00Z', '2025-02-28T18:30:00.000Z'],
  ])('handles calendar rollover from %s', (completedAt, expected) => {
    expect(revisionDueAt(new Date(completedAt)).toISOString()).toBe(expected);
  });

  it.each([
    ['2025-03-09', '2025-03-09T05:00:00Z', '2025-03-10T04:00:00Z', 23],
    ['2025-11-02', '2025-11-02T04:00:00Z', '2025-11-03T05:00:00Z', 25],
  ])('uses %s local midnight across DST', (day, start, next, hours) => {
    const zone = 'America/New_York';
    const boundary = startOfCalendarDay(day, zone);
    const due = revisionDueAt(boundary, 0, zone);
    expect(boundary).toEqual(new Date(start));
    expect(due).toEqual(new Date(next));
    expect((due - boundary) / 3_600_000).toBe(hours);
  });

  it('handles midnight gaps, a date-line skip, and repeated midnight', () => {
    expect(startOfCalendarDay('2018-11-04', 'America/Sao_Paulo')).toEqual(new Date('2018-11-04T03:00:00Z'));
    expect(startOfCalendarDay('2011-12-30', 'Pacific/Apia')).toEqual(new Date('2011-12-30T10:00:00Z'));
    expect(startOfCalendarDay('2025-11-02', 'America/Havana')).toEqual(new Date('2025-11-02T04:00:00Z'));
  });

  it('chooses the later midnight when a historical fall-back crosses the date boundary before completion', () => {
    const zone = 'America/Goose_Bay';
    const completion = new Date('2009-11-01T03:30:00Z');
    expect(practiceDay(completion, zone)).toBe('2009-10-31');
    expect(revisionDueAt(completion, 0, zone)).toEqual(new Date('2009-11-01T04:00:00Z'));
  });

  it.each(['Mars/Olympus', '+05:30', '', null, 5])('rejects invalid IANA zone %s', (zone) => {
    expect(validTimezone(zone)).toBe(false);
    expect(() => revisionDueAt(now, 0, zone)).toThrow(RangeError);
  });

  it('rejects invalid dates', () => {
    for (const invalid of [new Date(NaN), null, '2026-12-17']) expect(() => revisionDueAt(invalid)).toThrow(RangeError);
    expect(() => startOfCalendarDay('2025-02-29')).toThrow(RangeError);
    expect(() => startOfCalendarDay('2025-04-31')).toThrow(RangeError);
  });
});

describe('revision schema', () => {
  it('starts at the exact approved defaults and declares both indexes', async () => {
    const document = schedule();
    await expect(document.validate()).resolves.toBeUndefined();
    expect(document.toObject()).toMatchObject({
      stage: 0, intervalDays: 1, scheduleTimezone: 'Asia/Kolkata', reviewCount: 0, lapseCount: 0,
      lastReviewedAt: null, lastOutcome: null, version: 0, methodologyVersion: 1,
    });
    expect(RevisionSchedule.schema.indexes()).toEqual([
      [{ studentId: 1, problemId: 1 }, expect.objectContaining({ unique: true })],
      [{ studentId: 1, nextReviewAt: 1, _id: 1 }, expect.any(Object)],
    ]);
    for (const field of ['studentId', 'problemId', 'originatingSubmissionId', 'firstCompletedAt']) {
      expect(RevisionSchedule.schema.path(field).options.immutable).toBe(true);
    }
  });

  it.each([
    [{ studentId: 'invalid' }, 'studentId'], [{ problemId: null }, 'problemId'],
    [{ originatingSubmissionId: null }, 'originatingSubmissionId'],
    [{ firstCompletedAt: 'invalid' }, 'firstCompletedAt'], [{ nextReviewAt: now }, 'nextReviewAt'],
    [{ stage: -1 }, 'stage'], [{ stage: 7 }, 'stage'], [{ intervalDays: 30 }, 'intervalDays'],
    [{ reviewCount: -1 }, 'reviewCount'], [{ reviewCount: 0.5 }, 'reviewCount'],
    [{ lapseCount: 1 }, 'lapseCount'], [{ lapseCount: -1 }, 'lapseCount'],
    [{ version: -1 }, 'version'], [{ methodologyVersion: 2 }, 'methodologyVersion'],
    [{ scheduleTimezone: 'bad-zone' }, 'scheduleTimezone'], [{ lastOutcome: 'bad' }, 'lastOutcome'],
    [{ lastReviewedAt: new Date('2020-01-01') }, 'lastReviewedAt'],
  ])('rejects invalid schedule fields %j', async (overrides, field) => {
    await expect(schedule(overrides).validate()).rejects.toMatchObject({ errors: { [field]: expect.any(Error) } });
  });

  it('keeps the checkpoint optional and validates the cursor pair', async () => {
    const fields = { fullName: 'Synthetic Student', email: 'student@example.test', passwordHash: 'synthetic' };
    await expect(new User(fields).validate()).resolves.toBeUndefined();
    const invalidMarker = {
      state: 'in-progress', sweepStartedAt: now, upperCreatedAt: now, upperId: new mongoose.Types.ObjectId(),
      cursorCreatedAt: now,
    };
    await expect(new User({ ...fields, revisionReconciliation: invalidMarker }).validate()).rejects.toMatchObject({
      errors: { revisionReconciliation: expect.any(Error) },
    });
  });
});

describe('revision eligibility queries', () => {
  it('reuses official and eligible execution rules with only successful verdicts and UTC timestamp guards', () => {
    const match = eligibleCompletionMatch(studentId, now);
    expect(match).toMatchObject({
      ...officialSubmissionMatch, ...eligibleExecution, userId: studentId,
      verdict: { $in: successfulVerdicts }, createdAt: { $type: 'date', $lte: now },
      completedAt: { $type: 'date', $lte: now },
    });
    expect(match.$or).toBe(eligibleExecution.$or);
    expect(match.$expr.$and).toContainEqual({ $gte: ['$completedAt', '$createdAt'] });
  });

  it('groups only the selected problems and projects first completion by terminal time then ID', () => {
    const [scope, project, group] = firstCompletionPipeline(studentId, [problemId], now);
    expect(scope.$match.problemId).toEqual({ $in: [problemId] });
    expect(project.$project).toEqual({ problemId: 1, completedAt: 1 });
    expect(group.$group.first.$top.sortBy).toEqual({ completedAt: 1, _id: 1 });
  });

  it('adds independent chronological bounds without replacing the eligibility disjunction', () => {
    const cursorId = new mongoose.Types.ObjectId();
    const upperId = new mongoose.Types.ObjectId();
    const filter = reconciliationCandidateFilter(studentId, {
      sweepStartedAt: now, upperCreatedAt: now, upperId, cursorCreatedAt: now, cursorId,
    });
    expect(filter.$or).toBe(eligibleExecution.$or);
    expect(filter.$and).toEqual([
      { $or: [{ createdAt: { $lt: now } }, { createdAt: now, _id: { $lte: upperId } }] },
      { $or: [{ createdAt: { $gt: now } }, { createdAt: now, _id: { $gt: cursorId } }] },
    ]);
  });
});
