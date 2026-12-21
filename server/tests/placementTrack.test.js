import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { PlacementTrack } from '../src/models/placementTrack.model.js';
import { createTrackBody, updateTrackBody } from '../src/validators/placementTrack.validator.js';

const id = () => String(new mongoose.Types.ObjectId());
const base = { title: 'Foundation practice', slug: 'foundation-practice' };
const module = (count) => ({ title: 'Arrays', problems: Array.from({ length: count }, () => ({ problemId: id() })) });
describe('Placement track bounds', () => {
  it.each([
    { title: 'a' }, { title: 'x'.repeat(121) }, { slug: 'Wrong' }, { description: 'x'.repeat(2001) },
    { estimatedDurationDays: 366 }, { estimatedDurationDays: 1.5 }, { prerequisites: ['invalid'] },
    { prerequisites: ['arrays', 'arrays'] }, { objectives: [''] }, { objectives: Array(11).fill('objective') },
    { category: 'company-style' }, { companyLabel: 'Company' }, { modules: Array.from({ length: 11 }, () => module(1)) },
    { modules: [module(21)] }, { modules: Array.from({ length: 5 }, () => module(17)) },
    { modules: [{ title: 'Arrays', problems: [{ problemId: 'bad' }] }] },
  ])('rejects invalid authoring fields %#', async (fields) => {
    expect(createTrackBody.safeParse({ ...base, ...fields }).success).toBe(false);
    await expect(new PlacementTrack({ ...base, ...fields, createdBy: id(), updatedBy: id() }).validate()).rejects.toThrow();
  });
  it('rejects duplicate references across modules and normalizes IDs', async () => {
    const problemId = id();
    const modules = [{ title: 'Arrays', problems: [{ problemId }] }, { title: 'Strings', problems: [{ problemId: problemId.toUpperCase() }] }];
    expect(createTrackBody.safeParse({ ...base, modules }).success).toBe(false);
    await expect(new PlacementTrack({ ...base, modules, createdBy: id(), updatedBy: id() }).validate()).rejects.toThrow();
  });
  it('keeps omitted draft fields out of patches', () => {
    expect(updateTrackBody.parse({ expectedVersion: 0, title: 'New title' })).toEqual({ expectedVersion: 0, title: 'New title' });
    expect(updateTrackBody.safeParse({ expectedVersion: 0 }).success).toBe(false);
    expect(updateTrackBody.safeParse({ expectedVersion: 0, slug: 'new' }).success).toBe(false);
  });
});
