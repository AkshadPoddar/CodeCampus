import mongoose from 'mongoose';
import { eligibleExecution, officialSubmissionMatch, successfulVerdicts } from '../../constants/analyticsPolicy.js';
import { revisionPolicy as policy } from '../../constants/revisionPolicy.js';
import { Execution } from '../../models/execution.model.js';

export const revisionDatabaseOptions = Object.freeze({ timeoutMS: policy.operationTimeoutMs });
export const revisionReadOptions = Object.freeze({ ...revisionDatabaseOptions, readConcern: { level: 'majority' } });
export const candidateProjection = Object.freeze({ _id: 1, problemId: 1, createdAt: 1 });
export const candidateOrder = Object.freeze({ createdAt: 1, _id: 1 });

export function eligiblePracticeMatch(studentId, now) {
  return {
    ...(studentId != null && { userId: new mongoose.Types.ObjectId(studentId) }),
    ...officialSubmissionMatch,
    ...eligibleExecution,
    createdAt: { $type: 'date', $lte: now },
    completedAt: { $type: 'date', $lte: now },
    $expr: { $and: [
      { $eq: [{ $type: '$createdAt' }, 'date'] },
      { $eq: [{ $type: '$completedAt' }, 'date'] },
      { $eq: [{ $type: '$problemId' }, 'objectId'] },
      { $eq: [{ $type: '$userId' }, 'objectId'] },
      { $eq: [{ $type: '$_id' }, 'objectId'] },
      { $gte: ['$completedAt', '$createdAt'] },
    ] },
  };
}

export function eligibleCompletionMatch(studentId, now) {
  return { ...eligiblePracticeMatch(studentId, now), verdict: { $in: successfulVerdicts } };
}

export function firstCompletionPipeline(studentId, problemIds, now) {
  return [
    { $match: { ...eligibleCompletionMatch(studentId, now), ...(problemIds && { problemId: { $in: problemIds } }) } },
    { $project: { problemId: 1, completedAt: 1 } },
    { $group: {
      _id: '$problemId',
      first: { $top: {
        sortBy: { completedAt: 1, _id: 1 },
        output: { submissionId: '$_id', completedAt: '$completedAt' },
      } },
    } },
  ];
}

export function readFirstCompletions(studentId, problemIds, now) {
  return Execution.collection.aggregate(firstCompletionPipeline(studentId, problemIds, now), {
    ...revisionReadOptions, allowDiskUse: false,
  }).toArray();
}

export function readEligibleCompletion(executionId, now) {
  if (!mongoose.isObjectIdOrHexString(executionId)) throw new RangeError('Invalid execution identifier');
  return Execution.collection.findOne({
    ...eligibleCompletionMatch(null, now), _id: new mongoose.Types.ObjectId(executionId),
  }, { ...revisionReadOptions, projection: { userId: 1, problemId: 1 } });
}

export function readSweepUpperBound(studentId, now) {
  return Execution.collection.findOne(eligibleCompletionMatch(studentId, now), {
    ...revisionReadOptions, sort: { createdAt: -1, _id: -1 }, projection: candidateProjection,
  });
}

export function reconciliationCandidateFilter(studentId, sweep) {
  const bounds = [{ $or: [
    { createdAt: { $lt: sweep.upperCreatedAt } },
    { createdAt: sweep.upperCreatedAt, _id: { $lte: sweep.upperId } },
  ] }];
  if (sweep.cursorId) bounds.push({ $or: [
    { createdAt: { $gt: sweep.cursorCreatedAt } },
    { createdAt: sweep.cursorCreatedAt, _id: { $gt: sweep.cursorId } },
  ] });
  return { ...eligibleCompletionMatch(studentId, sweep.sweepStartedAt), $and: bounds };
}

export function readReconciliationCandidates(studentId, sweep) {
  return Execution.collection.find(reconciliationCandidateFilter(studentId, sweep), {
    ...revisionReadOptions, projection: candidateProjection, sort: candidateOrder, limit: policy.reconciliationBatchLimit,
  }).toArray();
}
