import { Router } from 'express';
import {
  addProblem, addTestCase, changeProblemStatus, editProblem, editTestCase, removeTestCase,
  showAdminLibrary, showAdminProblem, showLibrary, showProblemPreview, showPublishedProblem, showTestCases, showTopics,
} from '../controllers/problem.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorizeRoles } from '../middleware/authorizeRoles.js';
import { validateRequest } from '../middleware/validateRequest.js';
import { problemTransitions } from '../services/problem.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createProblemSchema, listAdminProblemsSchema, listProblemsSchema, problemIdParams, problemSlugParams, updateProblemSchema,
} from '../validators/problem.validator.js';
import {
  createTestCaseSchema, problemTestCaseParams, testCaseParams, updateTestCaseSchema,
} from '../validators/testCase.validator.js';

function noStore(request, response, next) {
  response.set('Cache-Control', 'no-store');
  next();
}

export const problemRouter = Router();
problemRouter.use(noStore, authenticate);
problemRouter.get('/', validateRequest(listProblemsSchema, 'query'), asyncHandler(showLibrary));
problemRouter.get('/topics', showTopics);
problemRouter.get('/:slug', validateRequest(problemSlugParams, 'params'), asyncHandler(showPublishedProblem));

export const adminProblemRouter = Router();
adminProblemRouter.use(noStore, authenticate, authorizeRoles('admin'));
adminProblemRouter.get('/', validateRequest(listAdminProblemsSchema, 'query'), asyncHandler(showAdminLibrary));
adminProblemRouter.post('/', validateRequest(createProblemSchema), asyncHandler(addProblem));
adminProblemRouter.get('/:id', validateRequest(problemIdParams, 'params'), asyncHandler(showAdminProblem));
adminProblemRouter.get('/:id/preview', validateRequest(problemIdParams, 'params'), asyncHandler(showProblemPreview));
adminProblemRouter.patch('/:id', validateRequest(problemIdParams, 'params'), validateRequest(updateProblemSchema), asyncHandler(editProblem));

for (const action of Object.keys(problemTransitions)) {
  adminProblemRouter.post(`/:id/${action}`, validateRequest(problemIdParams, 'params'), asyncHandler(changeProblemStatus(action)));
}

adminProblemRouter.get('/:problemId/test-cases', validateRequest(problemTestCaseParams, 'params'), asyncHandler(showTestCases));
adminProblemRouter.post('/:problemId/test-cases', validateRequest(problemTestCaseParams, 'params'),
  validateRequest(createTestCaseSchema), asyncHandler(addTestCase));
adminProblemRouter.patch('/:problemId/test-cases/:testCaseId', validateRequest(testCaseParams, 'params'),
  validateRequest(updateTestCaseSchema), asyncHandler(editTestCase));
adminProblemRouter.delete('/:problemId/test-cases/:testCaseId', validateRequest(testCaseParams, 'params'), asyncHandler(removeTestCase));
