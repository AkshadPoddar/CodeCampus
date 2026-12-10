import { Problem } from '../../src/models/problem.model.js';
import { TestCase } from '../../src/models/testCase.model.js';
import {
  allocateProblemNumber, caseCounts, ensureProblemIndexes, requirePublication,
} from '../../src/services/problem.service.js';
import { starterProblems } from './starter-problems.js';
import { validateStarterDataset } from './validate-starter.js';

async function seedOne(entry, administratorId) {
  const { seedKey, slug, content, cases } = entry;
  if (await Problem.exists({ seedKey })) return 'skipped';
  if (await Problem.exists({ slug })) return 'conflicting';
  const problemNumber = await allocateProblemNumber();
  try {
    return await Problem.db.transaction(async (session) => {
      const [problem] = await Problem.create([{
        ...content, seedKey, slug, problemNumber, createdBy: administratorId, updatedBy: administratorId,
      }], { session });
      await TestCase.insertMany(cases.map((testCase) => ({ ...testCase, problemId: problem._id })), {
        session, ordered: true,
      });
      requirePublication(problem, await caseCounts(problem._id, session));
      problem.status = 'published';
      problem.publishedAt = new Date();
      await problem.save({ session });
      return 'inserted';
    });
  } catch (error) {
    if (error.code !== 11000) throw error;
    return await Problem.exists({ seedKey }) ? 'skipped' : 'conflicting';
  }
}

export async function seedStarterProblems(administratorId, { dataset = starterProblems, onResult = () => {} } = {}) {
  await validateStarterDataset(dataset);
  await ensureProblemIndexes();
  const totals = { inserted: 0, skipped: 0, conflicting: 0, failed: 0 };
  for (const entry of dataset) {
    let outcome;
    try {
      outcome = await seedOne(entry, administratorId);
    } catch {
      outcome = 'failed';
    }
    totals[outcome] += 1;
    onResult(entry.seedKey, outcome);
  }
  return totals;
}
