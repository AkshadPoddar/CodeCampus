import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { createServer } from 'vite';
import { addProblemReference, moveItem, trackActions, trackFormValues, validateTrack } from '../src/utils/trackEditor.js';

const problem = { id: '507f1f77bcf86cd799439012', title: 'Reverse an array', slug: 'reverse-an-array', difficulty: 'easy', problemNumber: 4, topics: ['arrays'], status: 'published' };
const track = { id: '507f1f77bcf86cd799439011', title: 'DSA Foundations', slug: 'dsa-foundations', description: 'Independent practice', category: 'foundations', companyLabel: null,
  difficulty: 'easy', estimatedDurationDays: 30, version: 0, editVersion: 2, status: 'draft', moduleCount: 1, requiredProblemCount: 1, optionalProblemCount: 0,
  prerequisites: ['arrays'], objectives: ['Practice arrays'], modules: [{ title: 'Arrays', description: '', problems: [{ problemId: problem.id, required: true, problem, availability: 'available' }] }],
  publicationIssues: [], updatedAt: '2026-12-21T00:00:00Z', createdAt: '2026-12-20T00:00:00Z', publishedAt: null };

test('track creation allows an incomplete draft and update excludes slug and read-only metadata', () => {
  const values = { ...trackFormValues(), title: 'New draft', slug: 'new-draft' };
  const created = validateTrack(values);
  assert.deepEqual(created.errors, {});
  assert.equal(created.payload.slug, 'new-draft'); assert.equal(created.payload.modules.length, 0);
  const updated = validateTrack(trackFormValues(track), track);
  assert.deepEqual(updated.errors, {}); assert.equal(updated.payload.expectedVersion, 2);
  assert.ok(!Object.hasOwn(updated.payload, 'slug'));
  assert.deepEqual(updated.payload.modules[0].problems, [{ problemId: problem.id, required: true }]);
});
test('track editor applies approved authoring bounds and category/label validation', () => {
  const errors = validateTrack({ ...trackFormValues(), title: 'X', slug: 'Bad slug', category: 'company-style', estimatedDurationDays: '0', objectives: Array(11).fill('objective').join('\n') }).errors;
  for (const field of ['title', 'slug', 'companyLabel', 'estimatedDurationDays', 'objectives']) assert.ok(errors[field]);
  assert.ok(validateTrack({ ...trackFormValues(track), modules: [{ clientId: 'm', title: 'A', description: '', problems: [] }] }, track).errors['modules.0.title']);
});
test('module and problem ordering preserve all entries and prevent duplicate references across modules', () => {
  const modules = [...trackFormValues(track).modules, { clientId: 'new', title: 'Strings', description: '', problems: [] }];
  assert.equal(moveItem(modules, 1, -1)[0].clientId, 'new');
  assert.equal(addProblemReference(modules, 'new', problem), modules);
  const second = { ...problem, id: '507f1f77bcf86cd799439015', title: 'Second' };
  const added = addProblemReference(modules, 'new', second);
  assert.equal(added[1].problems[0].problemId, second.id);
  assert.equal(added[1].problems[0].required, true);
  assert.equal(moveItem(added, 0, -1), added);
});
test('lifecycle rules expose only approved actions', () => {
  assert.deepEqual(trackActions('draft'), ['publish', 'archive']);
  assert.deepEqual(trackActions('published'), ['revise', 'archive']);
  assert.deepEqual(trackActions('archived'), []);
});

describe('administrator placement track UI', () => {
  let vite, page, editor;
  before(async () => {
    vite = await createServer({ root: fileURLToPath(new URL('../', import.meta.url)), server: { middlewareMode: true, hmr: false, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } });
    page = await vite.ssrLoadModule('/src/pages/AdminTracksPage.jsx'); editor = await vite.ssrLoadModule('/src/components/phase6/TrackEditor.jsx');
  });
  after(async () => vite?.close());
  const render = (Component, props) => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Component, props)));
  test('admin list renders slug, status, curriculum version and management actions', () => {
    const markup = render(page.AdminTrackList, { tracks: [track], onOpen() {} });
    for (const pattern of [/DSA Foundations/, /dsa-foundations/, /Curriculum version/, /Draft/, /Manage draft/]) assert.match(markup, pattern);
    assert.match(render(page.AdminTrackList, { tracks: [] }), /No placement tracks/);
  });
  test('publication preview presents server field issues and disables invalid publication', () => {
    const markup = render(page.PublicationPreview, { track: { ...track, publicationIssues: [{ field: 'modules.0.problems.0.problemId', message: 'Select an existing published Java problem' }] } });
    assert.match(markup, /Select an existing published Java problem/); assert.match(markup, /disabled="">Publish/); assert.match(markup, /Reverse an array/);
    assert.match(render(page.PublicationPreview, { track }), /Ready to publish/);
  });
  test('published tracks are read-only, revisable and archivable; archived tracks are terminal', () => {
    const published = render(page.PublicationPreview, { track: { ...track, status: 'published' } });
    assert.match(published, />Revise</); assert.match(published, />Archive</); assert.doesNotMatch(published, />Edit draft</);
    const archived = render(page.PublicationPreview, { track: { ...track, status: 'archived' } });
    assert.doesNotMatch(archived, />Revise<|>Archive<|>Publish<|>Edit draft<|>Delete</);
  });
  test('editor shows immutable slug, prerequisite options, accessible module ordering and unsaved status', () => {
    const html = render(editor.AdminTrackForm, { track, values: trackFormValues(track), dirty: true, mutation: { pending: false }, topics: { data: { topics: [{ id: 'arrays', label: 'Arrays' }] } } });
    assert.match(html, /Unsaved changes/); assert.match(html, /readOnly=""/i); assert.match(html, /Move module 1 up/); assert.match(html, /Move Reverse an array down/);
    assert.match(html, /Add problem/); assert.match(html, /Required/); assert.match(html, /Save draft/);
  });
  test('stale version errors require reload and field validation messages remain visible', () => {
    const html = render(editor.AdminTrackForm, { track, values: trackFormValues(track), dirty: true, onReload() {}, mutation: { pending: false, error: { response: { status: 409, data: { message: 'Track changed' } } } }, topics: { data: { topics: [] } } });
    assert.match(html, /Track changed/); assert.match(html, /Reload current data/); assert.match(html, /Unsaved changes/);
    const duplicate = render(editor.AdminTrackForm, { values: { ...trackFormValues(), title: 'Track', slug: 'existing' }, dirty: true, mutation: { error: { response: { status: 409, data: { message: 'This track slug already exists' } } } }, topics: { data: { topics: [] } } });
    assert.match(duplicate, /This track slug already exists/);
  });
});
