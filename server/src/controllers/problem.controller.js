import { problemTopics } from '../constants/problemTopics.js';
import {
  createDraft, getAdminProblem, getPublishedProblem, listProblems, previewProblem, transitionProblem, updateDraft,
} from '../services/problem.service.js';
import { createTestCase, deleteTestCase, listTestCases, updateTestCase } from '../services/testCase.service.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function showLibrary(request, response) {
  const studentId = request.user.role === 'student' ? request.user.id : undefined;
  response.json(new ApiResponse('Published problems', await listProblems(request.validatedQuery, false, studentId, {
    includeAssessmentReference: request.user.role === 'coordinator',
  })));
}

export function showTopics(request, response) {
  response.json(new ApiResponse('Problem topics', { topics: problemTopics }));
}

export async function showPublishedProblem(request, response) {
  response.json(new ApiResponse('Published problem', await getPublishedProblem(request.validatedParams.slug, request.user.role === 'student')));
}

export async function showAdminLibrary(request, response) {
  response.json(new ApiResponse('Problem management', await listProblems(request.validatedQuery, true)));
}

export async function showAdminProblem(request, response) {
  response.json(new ApiResponse('Problem details', await getAdminProblem(request.validatedParams.id)));
}

export async function showProblemPreview(request, response) {
  response.json(new ApiResponse('Problem preview', await previewProblem(request.validatedParams.id)));
}

export async function addProblem(request, response) {
  const problem = await createDraft(request.validatedBody, request.user.id);
  response.status(201).json(new ApiResponse('Draft created', problem));
}

export async function editProblem(request, response) {
  const problem = await updateDraft(request.validatedParams.id, request.validatedBody, request.user.id);
  response.json(new ApiResponse('Draft updated', problem));
}

export function changeProblemStatus(action) {
  return async (request, response) => {
    const problem = await transitionProblem(request.validatedParams.id, action, request.user.id);
    response.json(new ApiResponse('Problem status updated', problem));
  };
}

export async function showTestCases(request, response) {
  response.json(new ApiResponse('Problem test cases', await listTestCases(request.validatedParams.problemId)));
}

export async function addTestCase(request, response) {
  const item = await createTestCase(request.validatedParams.problemId, request.validatedBody, request.user.id);
  response.status(201).json(new ApiResponse('Test case created', item));
}

export async function editTestCase(request, response) {
  const { problemId, testCaseId } = request.validatedParams;
  const item = await updateTestCase(problemId, testCaseId, request.validatedBody, request.user.id);
  response.json(new ApiResponse('Test case updated', item));
}

export async function removeTestCase(request, response) {
  const { problemId, testCaseId } = request.validatedParams;
  await deleteTestCase(problemId, testCaseId, request.user.id);
  response.json(new ApiResponse('Test case deleted'));
}
