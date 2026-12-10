import { problemLimits as limits } from '../constants/problemTopics.js';
import { Problem } from '../models/problem.model.js';
import { TestCase } from '../models/testCase.model.js';
import { ApiError } from '../utils/ApiError.js';
import { adminTestCase } from '../utils/problemSerializer.js';
import { changeProblem, ensureProblemIndexes } from './problem.service.js';

export async function listTestCases(problemId) {
  const problem = await Problem.findById(problemId).select('title status').lean();
  if (!problem) throw new ApiError(404, 'Problem not found');
  const cases = await TestCase.find({ problemId }).sort({ order: 1 }).limit(limits.testCases).lean();
  return { problem: { id: problemId, title: problem.title, status: problem.status }, items: cases.map(adminTestCase) };
}

async function mutateDraftCases(problemId, administratorId, mutation) {
  await ensureProblemIndexes();
  try {
    return await Problem.db.transaction(async (session) => {
      // Case writes and publication contend on the parent document across all API processes.
      await changeProblem(problemId, ['draft'], { updatedBy: administratorId },
        'Only draft problems can change test cases', session);
      return mutation(session);
    });
  } catch (error) {
    if (error.code === 11000 && error.keyPattern?.order) {
      throw new ApiError(409, 'Another test case for this problem uses that order');
    }
    throw error;
  }
}

export function createTestCase(problemId, input, administratorId) {
  return mutateDraftCases(problemId, administratorId, async (session) => {
    if (await TestCase.countDocuments({ problemId }).session(session) >= limits.testCases) {
      throw new ApiError(409, `A problem can have at most ${limits.testCases} test cases`);
    }
    const [testCase] = await TestCase.create([{ ...input, problemId }], { session });
    return adminTestCase(testCase);
  });
}

export function updateTestCase(problemId, testCaseId, input, administratorId) {
  return mutateDraftCases(problemId, administratorId, async (session) => {
    const testCase = await TestCase.findOneAndUpdate(
      { _id: testCaseId, problemId }, { $set: input }, { returnDocument: 'after', runValidators: true, session },
    );
    if (!testCase) throw new ApiError(404, 'Test case not found for this problem');
    return adminTestCase(testCase);
  });
}

export function deleteTestCase(problemId, testCaseId, administratorId) {
  return mutateDraftCases(problemId, administratorId, async (session) => {
    const result = await TestCase.deleteOne({ _id: testCaseId, problemId }, { session });
    if (!result.deletedCount) throw new ApiError(404, 'Test case not found for this problem');
  });
}
