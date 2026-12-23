import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { rankTracks, trackCandidateLimit } from '../src/services/tracks/recommendations.js';

const id = () => new mongoose.Types.ObjectId();
const makeProblem = (topic, difficulty = 'easy') => ({ _id: id(), status: 'published', supportedLanguages: ['java'], topics: [topic], difficulty });
const makeTrack = (title, problem, duration = 1) => ({ _id: id(), title, slug: title.toLowerCase(), version: 1,
  description: 'Practice', category: 'general', companyLabel: null, difficulty: problem.difficulty, estimatedDurationDays: duration,
  modules: [{ problems: [{ problemId: problem._id, required: true, difficulty: problem.difficulty }] }] });
const arrays = makeProblem('arrays');
const strings = makeProblem('strings');
const hard = makeProblem('arrays', 'hard');
const catalog = [arrays, strings, hard];
const problems = new Map(catalog.map((problem) => [String(problem._id), problem]));
const alpha = makeTrack('Alpha', arrays);
const beta = makeTrack('Beta', strings);
const advanced = makeTrack('Advanced', hard);
const topic = (id, status, score) => ({ topic: id, label: id, status, score, publishedCompletedByDifficulty: { easy: 0, medium: 0, hard: 0 } });
const cold = { catalog, topics: [topic('arrays', 'not-started', null), topic('strings', 'not-started', null)], facts: new Map() };

describe('Track recommendation evidence', () => {
  it('uses suitable foundations without inventing assessed weakness and orders ties deterministically', () => {
    const result = rankTracks([beta, alpha, advanced], problems, new Map(), cold);
    expect(result.map(({ title }) => title)).toEqual(['Alpha', 'Beta']);
    expect(result.flatMap(({ reasons }) => reasons).join(' ')).not.toContain('assessed topics');
  });
  it('ranks assessed weak-topic overlap and explicit interests with grounded reasons', () => {
    const assessed = { ...cold, facts: new Map([['attempt', { successes: 0 }]]),
      topics: [topic('arrays', 'weak', 30), topic('strings', 'not-started', null)] };
    expect(rankTracks([beta, alpha], problems, new Map(), assessed)[0].title).toBe('Alpha');
    const results = rankTracks([alpha, beta], problems, new Map(), cold, { placementInterests: ['beta'] });
    expect(results[0].title).toBe('Beta');
    expect(results[0].reasons).toContain('Matches a placement track interest you selected.');
  });
  it('excludes already solved work and considers primary workload and daily capacity', () => {
    expect(rankTracks([alpha, beta], problems, new Map([[String(arrays._id), new Date()]]), cold)[0].title).toBe('Beta');
    const roomy = makeTrack('Roomy', strings, 30);
    const workload = Array.from({ length: 5 }, () => makeProblem('arrays', 'hard'));
    const primary = { curriculum: { modules: [{ problems: workload.map(({ _id }) => ({ problemId: _id, required: true, difficulty: 'hard' })) }] } };
    const currentProblems = new Map([...problems, ...workload.map((problem) => [String(problem._id), problem])]);
    const results = rankTracks([alpha, roomy], currentProblems, new Map(), cold, { availableMinutes: 15 }, primary);
    expect(results[0].title).toBe('Roomy');
    expect(results[0].reasons.join(' ')).toContain('5 remaining primary requirements');
  });
  it('caps results at five out of a bounded candidate set', () => {
    expect(trackCandidateLimit).toBe(100);
    const result = rankTracks(Array.from({ length: 100 }, (_, i) => makeTrack(`Track ${i}`, arrays)), problems, new Map(), cold);
    expect(result).toHaveLength(5);
  });
});
