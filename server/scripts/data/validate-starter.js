import mongoose from 'mongoose';
import { createProblemSchema, slugSchema } from '../../src/validators/problem.validator.js';
import { createTestCaseSchema } from '../../src/validators/testCase.validator.js';
import { Problem } from '../../src/models/problem.model.js';
import { requirePublication } from '../../src/services/problem.service.js';
import { starterProblems } from './starter-problems.js';
import { javaStarter, parseFixtureInput } from './starter-format.js';
import { additionalInputChecks, crossCheckReferences, references } from './starter-references.js';

export async function validateStarterDataset(dataset = starterProblems) {
  const keys = new Set();
  const slugs = new Set(['topics']);
  const difficulties = { easy: 0, medium: 0, hard: 0 };
  let samples = 0;
  let hidden = 0;
  const author = new mongoose.Types.ObjectId();
  for (const [index, { seedKey, slug, content, cases, layout }] of dataset.entries()) {
    try {
      slugSchema.parse(seedKey);
      slugSchema.parse(slug);
      if (keys.has(seedKey) || slugs.has(slug)) throw new Error('Duplicate seed identifier or slug');
      keys.add(seedKey);
      slugs.add(slug);
      const fields = createProblemSchema.parse(content);
      difficulties[fields.difficulty] += 1;
      const problem = new Problem({
        ...fields, seedKey, slug, problemNumber: index + 1, createdBy: author, updatedBy: author,
      });
      await problem.validate();
      if (javaStarter(layout) !== fields.starterCode.java) throw new Error('Java starter does not match its input layout');
      const reference = references.get(slug);
      if (!reference) throw new Error('Reference algorithm missing');
      const extraCheck = additionalInputChecks.get(slug);
      const counts = { sample: 0, hidden: 0 };
      const orders = new Set();
      const inputs = new Set();
      for (const [fixtureIndex, fixture] of cases.entries()) {
        const { input, expectedOutput, visibility, order } = createTestCaseSchema.parse(fixture);
        if (orders.has(order)) throw new Error(`Duplicate order in case ${fixtureIndex + 1}`);
        orders.add(order);
        const values = parseFixtureInput(layout, input);
        const inputKey = JSON.stringify(values);
        if (inputs.has(inputKey)) throw new Error(`Duplicate input in case ${fixtureIndex + 1}`);
        inputs.add(inputKey);
        if (extraCheck && !extraCheck(values)) throw new Error(`Constraint violation in case ${fixtureIndex + 1}`);
        const solution = reference(values);
        const output = Array.isArray(solution) ? solution.join(' ') : String(solution);
        if (output !== expectedOutput) throw new Error(`Expected output mismatch in case ${fixtureIndex + 1}`);
        counts[visibility] += 1;
      }
      requirePublication(problem, counts);
      if (counts.hidden < 5) throw new Error('At least five hidden cases required');
      samples += counts.sample;
      hidden += counts.hidden;
    } catch (error) {
      throw new Error(`Dataset problem ${index + 1} (${slug}): ${error.message}`);
    }
  }
  if (dataset.length !== 30 || difficulties.easy !== 15 || difficulties.medium !== 12 || difficulties.hard !== 3) {
    throw new Error('Expected 30 problems with 15 easy, 12 medium, and 3 hard');
  }
  return { problems: dataset.length, samples, hidden, crossChecks: crossCheckReferences() };
}
