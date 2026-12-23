import { PlacementTrack } from '../../src/models/placementTrack.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { completeTrackBody } from '../../src/validators/placementTrack.validator.js';
import { available, ensureTrackIndexes, lockPublishedProblems } from '../../src/services/tracks/admin.js';

const slugs = ['largest-array-element', 'reverse-an-array', 'check-palindrome-string'];
const seedSlug = 'dsa-foundations';
export async function seedPlacementTracks(administratorId, { dryRun = false } = {}) {
  const report = { considered: 1, eligible: 0, missingSlugs: [], invalidReferences: [], existingSkipped: 0,
    proposedInsertions: [], inserted: 0, validationErrors: [] };
  if (await PlacementTrack.exists({ slug: seedSlug })) {
    report.existingSkipped = 1;
    return report;
  }
  const problems = await Problem.find({ slug: { $in: slugs } }).select('slug status supportedLanguages').lean();
  const bySlug = new Map(problems.map((problem) => [problem.slug, problem]));
  report.missingSlugs = slugs.filter((slug) => !bySlug.has(slug));
  report.invalidReferences = slugs.filter((slug) => bySlug.has(slug) && !available(bySlug.get(slug)));
  if (report.missingSlugs.length || report.invalidReferences.length) return report;
  const reference = (slug) => ({ problemId: String(bySlug.get(slug)._id), required: true });
  const parsed = completeTrackBody.safeParse({ title: 'DSA Foundations', slug: seedSlug, category: 'foundations',
    description: 'Independent practice with introductory arrays and strings.',
    objectives: ['Practice array traversal and reversal', 'Check palindromes using string comparison'],
    modules: [{ title: 'Arrays', problems: slugs.slice(0, 2).map(reference) },
      { title: 'Strings', problems: [reference(slugs[2])] }] });
  if (!parsed.success) { report.validationErrors = parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })); return report; }
  report.eligible = 1;
  report.proposedInsertions = [seedSlug];
  if (dryRun) return report;
  await ensureTrackIndexes();
  try {
    const inserted = await PlacementTrack.db.transaction(async (session) => {
      if (await PlacementTrack.exists({ slug: seedSlug }).session(session)) return false;
      await lockPublishedProblems(parsed.data, session);
      await PlacementTrack.create([{ ...parsed.data, status: 'published', version: 1, editVersion: 1,
        publishedAt: new Date(), createdBy: administratorId, updatedBy: administratorId }], { session });
      return true;
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
    report.inserted = Number(inserted);
    report.existingSkipped = Number(!inserted);
  } catch (error) {
    if (error.code !== 11000) throw error;
    report.existingSkipped = 1;
  }
  return report;
}
