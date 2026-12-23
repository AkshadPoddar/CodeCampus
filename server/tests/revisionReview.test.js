import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { revisionPolicy as policy } from '../src/constants/revisionPolicy.js';
import { RevisionReview } from '../src/models/revisionReview.model.js';
import { revisionDueAt, reviewTransition } from '../src/services/revisions/scheduling.js';
import { rankRevisionCandidates } from '../src/services/revisions/ranking.js';
import { reviewFingerprint } from '../src/services/revisions/reviews.js';
import { revisionReviewBody, revisionIdParams, revisionIdempotencyKey, revisionListQuery, revisionHistoryQuery } from '../src/validators/revision.validator.js';
import { revisionWindow } from '../src/services/revisions/queue.js';

const now = new Date('2026-12-20T10:00:00Z');
const oldDue = new Date('2026-12-17T18:30:00Z');
const id = () => new mongoose.Types.ObjectId();
const self = { expectedVersion: 0, outcome: 'good', reviewType: 'self-reported' };
const baseSchedule = { stage: 2, reviewCount: 2, lapseCount: 1, version: 2, scheduleTimezone: 'Asia/Kolkata' };

describe('review transition and transport contracts', () => {
  it.each([
    ['again', 0, 1, 2], ['hard', 1, 3, 1], ['good', 3, 14, 1], ['easy', 4, 30, 1],
  ])('rates %s and anchors the new interval at actual review time', (outcome, stage, intervalDays, lapseCount) => {
    const result = reviewTransition(baseSchedule, outcome, now);
    expect(result).toEqual({
      stage, intervalDays, lastReviewedAt: now, lastOutcome: outcome,
      nextReviewAt: revisionDueAt(now, stage), reviewCount: 3, lapseCount, version: 3,
    });
  });
  it('clamps both ends, treats skipped as no transition and preserves the original schedule', () => {
    expect(reviewTransition({ ...baseSchedule, stage: 0 }, 'hard', now).stage).toBe(0);
    expect(reviewTransition({ ...baseSchedule, stage: 6 }, 'easy', now).stage).toBe(6);
    expect(reviewTransition(baseSchedule, 'skipped', now)).toBeNull();
    expect(baseSchedule).toEqual({ stage: 2, reviewCount: 2, lapseCount: 1, version: 2, scheduleTimezone: 'Asia/Kolkata' });
  });
  it.each([
    ['2026-12-31T10:00:00Z', 'Asia/Kolkata', '2026-12-31T18:30:00.000Z'],
    ['2024-02-28T10:00:00Z', 'Asia/Kolkata', '2024-02-28T18:30:00.000Z'],
    ['2025-03-09T05:00:00Z', 'America/New_York', '2025-03-10T04:00:00.000Z'],
    ['2025-11-02T04:00:00Z', 'America/New_York', '2025-11-03T05:00:00.000Z'],
  ])('keeps timezone and calendar boundary for %s in %s', (reviewed, scheduleTimezone, due) => {
    const result = reviewTransition({ ...baseSchedule, scheduleTimezone }, 'again', new Date(reviewed));
    expect(result.nextReviewAt.toISOString()).toBe(due);
  });
  it('normalizes notes and linked IDs for deterministic request fingerprinting', () => {
    const revisionId = String(id());
    const submissionId = String(id());
    const a = revisionReviewBody.parse({ ...self, reviewType: 'official-practice', submissionId: submissionId.toUpperCase(), notes: '  learned  ' });
    const b = revisionReviewBody.parse({ ...self, reviewType: 'official-practice', submissionId, notes: 'learned' });
    expect(reviewFingerprint(revisionId, a)).toBe(reviewFingerprint(revisionId.toUpperCase(), b));
    expect(reviewFingerprint(revisionId, a)).not.toBe(reviewFingerprint(revisionId, { ...b, outcome: 'hard' }));
  });
  it.each([
    { outcome: 'skipped' }, { expectedVersion: -1 }, { expectedVersion: undefined }, { expectedVersion: 0.5 },
    { expectedVersion: '0' }, { notes: 'a'.repeat(501) }, { studentId: String(id()) }, { stage: 0 },
    { reviewType: 'official-practice' }, { submissionId: String(id()) }, { reviewType: 'official-practice', submissionId: 'bad' },
  ])('rejects malformed review %j', (overrides) => {
    expect(revisionReviewBody.safeParse({ ...self, ...overrides }).success).toBe(false);
  });
  it.each([undefined, '', 'abc, def', 'a b', 'a'.repeat(129), '$key'])('rejects invalid key %s', (key) => {
    expect(revisionIdempotencyKey.safeParse(key).success).toBe(false);
  });
  it('validates ObjectIds and strict positive bounded pagination', () => {
    expect(revisionIdParams.safeParse({ revisionId: 'bad' }).success).toBe(false);
    expect(revisionListQuery.parse({})).toEqual({ category: 'today', page: 1, limit: 20 });
    expect(revisionListQuery.parse({ category: 'overdue', page: '1000', limit: '25' })).toEqual({
      category: 'overdue', page: 1000, limit: 25,
    });
    for (const query of [{ limit: '26' }, { page: '1001' }, { page: ['1', '2'] }, { page: '01' }, { category: 'all' }, { studentId: 'x' }]) {
      expect(revisionListQuery.safeParse(query).success).toBe(false);
    }
    expect(revisionHistoryQuery.safeParse({ problemId: 'bad' }).success).toBe(false);
    expect(revisionWindow(now)).toEqual({ start: new Date('2026-12-19T18:30:00Z'), end: new Date('2026-12-20T18:30:00Z') });
  });
});

describe('immutable review schema', () => {
  function record(extra = {}) {
    return new RevisionReview({
      studentId: id(), problemId: id(), revisionScheduleId: id(), reviewType: 'self-reported',
      outcome: 'good', previousStage: 0, resultingStage: 1, previousDueAt: oldDue, reviewedAt: now,
      nextReviewAt: revisionDueAt(now, 1), scheduleTimezone: 'Asia/Kolkata',
      previousVersion: 0, idempotencyKey: 'review-key', fingerprint: 'a'.repeat(64), ...extra,
    });
  }
  it('validates conceptual review and declares all four approved indexes', async () => {
    const review = record();
    await expect(review.validate()).resolves.toBeUndefined();
    expect(review.submissionSuccessful).toBeNull();
    expect(review.submissionId).toBeUndefined();
    expect(RevisionReview.schema.indexes()).toEqual([
      [{ studentId: 1, idempotencyKey: 1 }, expect.objectContaining({ unique: true })],
      [{ revisionScheduleId: 1, previousVersion: 1 }, expect.objectContaining({ unique: true })],
      [{ submissionId: 1 }, expect.objectContaining({ unique: true, partialFilterExpression: { submissionId: { $type: 'objectId' } } })],
      [{ studentId: 1, reviewedAt: -1, _id: -1 }, expect.any(Object)],
    ]);
  });
  it.each([
    { reviewType: 'official-practice' }, { reviewType: 'official-practice', submissionId: id(), submissionSuccessful: false },
    { submissionId: id() }, { submissionSuccessful: true }, { resultingStage: 2 }, { previousStage: 7 },
    { reviewedAt: new Date('2026-12-17T00:00:00Z') }, { nextReviewAt: oldDue }, { scheduleTimezone: 'invalid-zone' },
    { fingerprint: 'bad' }, { idempotencyKey: 'a b' }, { previousVersion: -1 }, { methodologyVersion: 2 },
  ])('rejects invalid history document %j', async (extra) => {
    await expect(record(extra).validate()).rejects.toMatchObject({ name: 'ValidationError' });
  });
});

describe('smart revision ranking', () => {
  function candidate(nextReviewAt = oldDue, overrides = {}) {
    return { _id: id(), nextReviewAt, lapseCount: 0, lastReviewedAt: null, problem: { topics: ['arrays'] }, ...overrides };
  }
  it('prioritizes oldest overdue date cohorts even when newer work has more lapses', () => {
    const oldest = candidate(new Date('2026-12-16T18:30:00Z'));
    const later = candidate(oldDue, { lapseCount: 5 });
    expect(rankRevisionCandidates([later, oldest], [], now, 2)[0].schedule).toBe(oldest);
  });
  it('uses the exact normalized weights and removes unassessed weakness/first-review age', () => {
    const item = candidate(new Date('2026-12-06T18:30:00Z'), { lapseCount: 5 });
    const first = rankRevisionCandidates([item], [], now, 1)[0];
    // Dec 7 to Dec 20 = 13 overdue days, only urgency and lapses are present.
    expect(first.priorityScore).toBeCloseTo(100 * (40 * 13 / 14 + 20) / 60);
    const assessed = rankRevisionCandidates([item], [{ topic: 'arrays', score: 0, label: 'Arrays' }], now, 1)[0];
    expect(assessed.priorityScore).toBeCloseTo(100 * (40 * 13 / 14 + 20 + 30) / 90);
    expect(assessed.reasons).toContain('First scheduled review.');
  });
  it('uses topic weakness, lapses, and review age as independent signals', () => {
    const weak = candidate(oldDue, { problem: { topics: ['arrays'] }, lapseCount: 1 });
    const strong = candidate(oldDue, { problem: { topics: ['strings'] } });
    const topics = [{ topic: 'arrays', score: 10 }, { topic: 'strings', score: 90 }];
    expect(rankRevisionCandidates([strong, weak], topics, now, 2)[0].schedule).toBe(weak);
    const aged = candidate(oldDue, { lastReviewedAt: new Date('2025-01-01') });
    expect(rankRevisionCandidates([aged], [], now, 1)[0].priorityScore).toBeCloseTo(100 * (40 * 2 / 14 + 10) / 70);
  });
  it('bounds candidate evaluation and scores, excludes future/unavailable problems and breaks ties by stable ID', () => {
    const items = Array.from({ length: 101 }, () => candidate(oldDue, { lapseCount: 100 }));
    const unavailable = candidate(oldDue, { problem: null });
    const future = candidate(new Date('2026-12-21T18:30:00Z'));
    const ranked = rankRevisionCandidates([future, unavailable, ...items.reverse()], [], now, 200);
    expect(ranked).toHaveLength(policy.rankingCandidateLimit);
    expect(ranked.every(({ priorityScore }) => priorityScore >= 0 && priorityScore <= 100)).toBe(true);
    expect(ranked.map(({ schedule }) => String(schedule._id))).toEqual(items.map(({ _id }) => String(_id)).sort().slice(0, 100));
    expect(rankRevisionCandidates(items, [], now, 0)).toEqual([]);
  });
});
