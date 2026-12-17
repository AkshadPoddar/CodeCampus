import { Execution } from '../../src/models/execution.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { createUser } from '../../src/services/auth.service.js';

export const weaknessFixturePassword = 'synthetic weakness fixture password';

function submission(key, actor, problem, verdict, date, overrides = {}) {
  const success = verdict === 'accepted_output_based';
  return {
    userId: actor.id, problemId: problem._id, problemSlug: problem.slug, problemTitle: problem.title,
    problemNumber: problem.problemNumber, difficulty: problem.difficulty, revision: 1,
    type: 'submission', operation: 'submission', provider: 'jdoodle', status: 'completed',
    verdict, gradingMethod: 'output_based', createdAt: date, completedAt: date, language: 'java',
    idempotencyKey: key, fingerprint: key, budgetKey: 'weakness-fixture', windowEnd: date, queueDeadline: date, reserved: 0,
    totalCases: 5, executedCases: 5, comparedCases: 5, matchedCases: success ? 5 : 0,
    verifiedCases: 0, countsForProgress: false, sourceCode: 'WEAKNESS-PRIVATE-SOURCE',
    snapshot: [{ input: 'WEAKNESS-PRIVATE-INPUT', expectedOutput: 'WEAKNESS-PRIVATE-EXPECTED' }],
    ...overrides,
  };
}

export async function createWeaknessFixtures(adminId, now = new Date()) {
  const problems = await Problem.insertMany(Array.from({ length: 4 }, (_, index) => ({
    problemNumber: 1001 + index, slug: `weakness-fixture-${index + 1}`, title: `Synthetic Graph ${index + 1}`,
    difficulty: 'easy', status: 'published', topics: ['graph'], createdBy: adminId, updatedBy: adminId,
  })));
  const scenarios = {
    fresh: [],
    sparse: [0, 0, 0, 0, 0],
    weak: [0, 1, 2, 0, 1],
    strong: [0, 1, 2, 3, 0],
    older: [0, 1, 2, 3, 0],
  };
  const actors = {};
  for (const [scenario, attempts] of Object.entries(scenarios)) {
    const actor = await createUser({
      fullName: `Synthetic ${scenario}`, email: `weakness-${scenario}@example.test`, password: weaknessFixturePassword,
    }, 'student', 10);
    actors[scenario] = actor;
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - (scenario === 'older' ? 45 : 1));
    const verdict = scenario === 'strong' || scenario === 'older' ? 'accepted_output_based' : 'wrong_answer_output_based';
    if (attempts.length) await Execution.insertMany(attempts.map((problem, index) => (
      submission(`weakness-${index}`, actor, problems[problem], verdict, date)
    )));
  }
  return { actors, problems };
}

export async function addExcludedWeaknessFixtures(actor, problem, now = new Date()) {
  const date = new Date(now);
  date.setUTCDate(date.getUTCDate() - 1);
  const excluded = [
    ['judge_error', { status: 'failed', failureReason: 'provider_timeout' }],
    ['quota_exceeded', { status: 'failed', quotaCode: 'provider_quota' }],
    ['all_outputs_matched_unverified', { matchedCases: 5 }],
    ['accepted_output_based', { provider: 'mock' }],
    ['accepted_output_based', { type: 'custom-run', operation: 'run' }],
  ];
  await Execution.insertMany(excluded.map(([verdict, overrides], index) => (
    submission(`weakness-excluded-${index}`, actor, problem, verdict, date, overrides)
  )));
}
