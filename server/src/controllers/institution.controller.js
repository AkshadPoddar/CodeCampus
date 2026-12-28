import * as institutions from '../services/institutions/institutions.js';
import * as memberships from '../services/institutions/memberships.js';
import * as batches from '../services/institutions/batches.js';
import { ApiResponse } from '../utils/ApiResponse.js';

export async function listInstitutions(req, res) {
  res.json(new ApiResponse('Institutions', await institutions.listInstitutions(req.user, req.validatedQuery)));
}
export async function createInstitution(req, res) {
  const institution = await institutions.createInstitution(req.user, req.validatedBody);
  res.status(201).json(new ApiResponse('Institution created', { institution }));
}
export async function showInstitution(req, res) {
  const institution = await institutions.getInstitution(req.user, req.validatedParams.institutionId);
  res.json(new ApiResponse('Institution', { institution }));
}
export async function editInstitution(req, res) {
  const institution = await institutions.updateInstitution(req.user, req.validatedParams.institutionId, req.validatedBody, { clock: req.app.locals.assessmentClock });
  res.json(new ApiResponse('Institution updated', { institution }));
}
export async function listCoordinators(req, res) {
  res.json(new ApiResponse('Coordinator assignments', await memberships.listRelationships(req.user, req.validatedParams.institutionId, 'coordinator', req.validatedQuery)));
}
export async function assignCoordinator(req, res) {
  const { assignment, created } = await memberships.assignCoordinator(req.user, req.validatedParams.institutionId, req.validatedBody);
  res.status(created ? 201 : 200).json(new ApiResponse('Coordinator assignment', { assignment }));
}
export async function editCoordinator(req, res) {
  const { institutionId, coordinatorId } = req.validatedParams;
  const assignment = await memberships.decideRelationship(req.user, institutionId, coordinatorId, 'coordinator', req.validatedBody);
  res.json(new ApiResponse('Coordinator assignment updated', { assignment }));
}
export async function listMemberships(req, res) {
  res.json(new ApiResponse('Student memberships', await memberships.listRelationships(req.user, req.validatedParams.institutionId, 'student', req.validatedQuery)));
}
export async function editMembership(req, res) {
  const { institutionId, membershipId } = req.validatedParams;
  const membership = await memberships.decideRelationship(req.user, institutionId, membershipId, 'student', req.validatedBody, { clock: req.app.locals.assessmentClock });
  res.json(new ApiResponse('Student membership updated', { membership }));
}
export async function listAudit(req, res) {
  res.json(new ApiResponse('Institution audit', await institutions.listAudit(req.user, req.validatedParams.institutionId, req.validatedQuery)));
}
export async function activity(req, res) {
  res.json(new ApiResponse('Institution activity', await institutions.institutionActivity(req.user, req.validatedParams.institutionId, req.validatedQuery)));
}
export async function listCoordinatorInstitutions(req, res) {
  res.json(new ApiResponse('Assigned institutions', await institutions.listCoordinatorInstitutions(req.user, req.validatedQuery)));
}
export async function listOwnMemberships(req, res) {
  res.json(new ApiResponse('Your institutional memberships', await memberships.listOwnMemberships(req.user, req.validatedQuery)));
}
export async function requestMembership(req, res) {
  const { membership, created } = await memberships.requestMembership(req.user, req.validatedBody);
  res.status(created ? 201 : 200).json(new ApiResponse('Institution membership request', { membership }));
}
export async function listOwnBatches(req, res) {
  res.json(new ApiResponse('Your batches', await batches.listOwnBatches(req.user, req.validatedParams.institutionId, req.validatedQuery)));
}
export async function listBatches(req, res) {
  res.json(new ApiResponse('Batches', await batches.listBatches(req.user, req.validatedParams.institutionId, req.validatedQuery)));
}
export async function createBatch(req, res) {
  const batch = await batches.createBatch(req.user, req.validatedParams.institutionId, req.validatedBody);
  res.status(201).json(new ApiResponse('Batch created', { batch }));
}
export async function showBatch(req, res) {
  const { institutionId, batchId } = req.validatedParams;
  const batch = await batches.getBatch(req.user, institutionId, batchId);
  res.json(new ApiResponse('Batch', { batch }));
}
export async function editBatch(req, res) {
  const { institutionId, batchId } = req.validatedParams;
  const batch = await batches.updateBatch(req.user, institutionId, batchId, req.validatedBody);
  res.json(new ApiResponse('Batch updated', { batch }));
}
export async function listStudents(req, res) {
  res.json(new ApiResponse('Approved students', await batches.listInstitutionStudents(req.user, req.validatedParams.institutionId, req.validatedQuery)));
}
export async function listBatchStudents(req, res) {
  const { institutionId, batchId } = req.validatedParams;
  res.json(new ApiResponse('Batch students', await batches.listBatchStudents(req.user, institutionId, batchId, req.validatedQuery)));
}
export async function assignStudent(req, res) {
  const { institutionId, batchId } = req.validatedParams;
  const { membership, created } = await batches.assignBatchStudent(req.user, institutionId, batchId, req.validatedBody.studentId);
  res.status(created ? 201 : 200).json(new ApiResponse('Batch membership', { membership }));
}
export async function removeStudent(req, res) {
  const { institutionId, batchId, studentId } = req.validatedParams;
  const membership = await batches.removeBatchStudent(req.user, institutionId, batchId, studentId, req.validatedBody);
  res.json(new ApiResponse('Batch membership removed', { membership }));
}
