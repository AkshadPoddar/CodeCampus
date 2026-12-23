import mongoose from 'mongoose';
import { revisionPolicy as policy } from '../../constants/revisionPolicy.js';
import { RevisionReview } from '../../models/revisionReview.model.js';
import { revisionReadOptions } from './completions.js';
import { paginated, reviewDto, reviewProjection } from './dto.js';

const historyOrder = { reviewedAt: -1, _id: -1 };
const aggregateOptions = { ...revisionReadOptions, maxTimeMS: policy.operationTimeoutMs, allowDiskUse: false };

export function revisionHistoryPipeline(studentId, { page, limit, problemId }) {
  const filter = { studentId, ...(problemId && { problemId: new mongoose.Types.ObjectId(problemId) }) };
  return [
    { $match: filter }, { $sort: historyOrder }, { $project: reviewProjection },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], count: [{ $count: 'total' }] } },
  ];
}

export async function listRevisionHistory(userId, { page, limit, problemId }) {
  const [result] = await RevisionReview.collection.aggregate(
    revisionHistoryPipeline(new mongoose.Types.ObjectId(userId), { page, limit, problemId }),
    aggregateOptions,
  ).toArray();
  return paginated((result?.items ?? []).map(reviewDto), result?.count[0]?.total ?? 0, page, limit);
}

export async function reviewedToday(studentId, { start, end }) {
  const [counts] = await RevisionReview.collection.aggregate([
    { $match: { studentId, reviewedAt: { $gte: start, $lt: end } } },
    { $group: {
      _id: '$problemId', official: { $max: { $cond: [{ $eq: ['$reviewType', 'official-practice'] }, 1, 0] } },
      again: { $max: { $cond: [{ $eq: ['$outcome', 'again'] }, 1, 0] } },
    } },
    { $group: { _id: null, total: { $sum: 1 }, officialPractice: { $sum: '$official' },
      selfReported: { $sum: { $subtract: [1, '$official'] } }, again: { $sum: '$again' } } },
    { $project: { _id: 0 } },
  ], aggregateOptions).toArray();
  return counts ?? { total: 0, officialPractice: 0, selfReported: 0, again: 0 };
}
