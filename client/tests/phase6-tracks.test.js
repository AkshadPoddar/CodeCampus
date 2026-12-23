import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { phase6Urls } from '../src/services/phase6Service.js';

const track = { id: '507f1f77bcf86cd799439011', title: 'Company-style arrays', slug: 'arrays-practice', description: 'Independent practice', category: 'company-style',
  companyLabel: 'Company-style', difficulty: 'easy', estimatedDurationDays: 30, version: 1, moduleCount: 1, requiredProblemCount: 3, optionalProblemCount: 1,
  independentPracticeNotice: 'Independent CodeCampus practice resource. No company affiliation or endorsement is implied.', objectives: ['Practice arrays'], prerequisites: ['arrays'], reasons: ['Matches your interests.'] };
const problem = { id: '507f1f77bcf86cd799439012', title: 'Array traversal', slug: 'array-traversal', problemNumber: 2, difficulty: 'easy', topics: ['arrays'] };
const progress = { requiredTotal: 3, requiredCompleted: 2, requiredPercentage: 66.7, optionalTotal: 1, optionalCompleted: 1, requirementsMetAt: null, completedAt: null,
  modules: [{ index: 0, requiredTotal: 3, requiredCompleted: 2, requiredPercentage: 66.7, optionalTotal: 1, optionalCompleted: 1 }] };
const module = { title: 'Arrays', description: 'Traverse arrays', problems: [{ problemId: problem.id, required: true, problem, availability: 'available' },
  { problemId: '507f1f77bcf86cd799439014', required: false, problem: null, availability: 'unavailable' }] };
const enrollment = { id: '507f1f77bcf86cd799439013', trackId: track.id, status: 'active', enrolledTrackVersion: 1, version: 2, isPrimary: true, targetCompletionDate: null,
  enrolledAt: '2026-12-20T00:00:00Z', curriculum: { ...track, modules: [{ ...module, problems: [{ problemId: problem.id, required: true, ...problem, availability: 'unavailable' }] }] }, progress };

test('catalog filters and enrollment lists use backend pagination and exact fields', () => {
  assert.equal(phase6Urls.catalog({ page: 2, search: 'arrays', category: 'foundations', difficulty: 'easy', recommendations: true }),
    '/placement-tracks?page=2&limit=20&search=arrays&category=foundations&difficulty=easy&recommendations=true');
  assert.equal(phase6Urls.enrollments({ page: 3, status: 'paused' }), '/student/placement-tracks?page=3&limit=20&status=paused');
  assert.equal(phase6Urls.enrollmentProgress(track.id), `/student/placement-tracks/${track.id}/progress`);
});

describe('placement track UI', () => {
  let vite, ui, page;
  before(async () => {
    vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    ui = await vite.ssrLoadModule('/src/components/phase6/TrackUi.jsx'); page = await vite.ssrLoadModule('/src/pages/StudentTracksPage.jsx');
  });
  after(async () => vite?.close());
  const render = (Component, props) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Component, props)));
  test('published cards present full safe metadata, recommendations and independent practice notice', () => {
    const text = render(ui.TrackCards, { items: [track], onOpen() {} });
    for (const pattern of [/Company-style arrays/, /30 days estimated/, /1 modules · 3 required · 1 optional/, /Independent CodeCampus practice resource/, /Matches your interests/]) assert.match(text, pattern);
    assert.match(render(ui.TrackCards, { items: [] }), /No published placement tracks/);
  });
  test('filters are labeled and include only approved options', () => {
    const text = render(ui.TrackFilters, { initial: { search: 'arrays', category: 'foundations' }, onFilter() {} });
    assert.match(text, /Search tracks/); assert.match(text, /value="arrays"/); assert.match(text, /Foundations/); assert.match(text, /Difficulty/);
    assert.doesNotMatch(text, /All statuses/);
  });
  test('curriculum preserves ordered modules and problem links, unavailable references remain visible', () => {
    const text = render(ui.Curriculum, { track: { ...track, modules: [module] }, progress });
    assert.match(text, /Practice arrays/); assert.match(text, /1\. Arrays/); assert.match(text, /href="\/problems\/array-traversal"/);
    assert.match(text, /Unavailable/); assert.match(text, /Optional/); assert.match(text, /66\.7%/);
  });
  test('enrollment cards show backend-derived required and optional progress, primary and snapshot version', () => {
    const text = render(ui.EnrollmentCard, { enrollment });
    assert.match(text, /Primary track/); assert.match(text, /2 of 3 required/); assert.match(text, /Optional problems: 1 of 1/);
    assert.match(text, /66\.7%/); assert.match(text, /version 1/);
  });
  test('archived or unavailable snapshot problem keeps title and progress without a dead link', () => {
    const text = render(ui.Curriculum, { track: enrollment.curriculum, progress });
    assert.match(text, /Array traversal/); assert.match(text, /Unavailable/); assert.doesNotMatch(text, /href="\/problems\/array-traversal"/);
  });
  test('active and inactive enrollments expose permitted actions without a delete control', () => {
    const active = render(page.EnrollmentActions, { enrollment, target: '', pending: false });
    assert.match(active, />Pause</); assert.match(active, /Clear primary/); assert.match(active, /Leave track/); assert.match(active, /Target completion date/);
    const paused = render(page.EnrollmentActions, { enrollment: { ...enrollment, status: 'paused', isPrimary: false }, target: '', pending: false });
    assert.match(paused, />Resume</); assert.match(paused, /disabled="">Set as primary/); assert.doesNotMatch(paused, /Delete/);
    const left = render(page.EnrollmentActions, { enrollment: { ...enrollment, status: 'left' }, target: '', pending: true });
    assert.doesNotMatch(left, /Leave track/); assert.match(left, /Updating enrollment/);
  });
});
