import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { findColleges, indexCollegeDirectory } from '../src/utils/collegeDirectory.js';

const rows = JSON.parse(gunzipSync(readFileSync(new URL('../src/data/indian-colleges.bin', import.meta.url))));
const directory = indexCollegeDirectory(rows);

test('the registration asset covers colleges, universities, and standalone institutes across India', () => {
  assert.ok(rows.length >= 70_000);
  assert.equal(new Set(rows.map(([, , , state]) => state)).size, 36);
  assert.equal(new Set(rows.map(([code]) => code)).size, rows.length);
  assert.ok(rows.every(([, name]) => name.length >= 2 && name.length <= 250));
});

test('college search finds an acronym with location, a reordered name, and a standalone institute', () => {
  assert.match(findColleges(directory, 'iit madras')[0].name, /Indian Institute of Technology, Madras/i);
  assert.match(findColleges(directory, 'Delhi University')[0].name, /University of Delhi/i);
  assert.match(findColleges(directory, 'polytechnic shillong')[0].name, /Shillong Polytechnic/i);
});
