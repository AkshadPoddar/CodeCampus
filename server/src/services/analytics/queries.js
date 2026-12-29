import mongoose from 'mongoose';
import { java } from '../../config/judge.js';
import {
  analyticsPolicy as policy, eligibleExecution, infrastructureVerdicts, officialSubmissionMatch,
  pendingOrCancelledStatuses, successfulVerdicts,
} from '../../constants/analyticsPolicy.js';
import { Execution } from '../../models/execution.model.js';
import { Problem } from '../../models/problem.model.js';

const submissionOrder = { createdAt: -1, _id: -1 };
const practiceDate = { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: policy.timezone } };
const successful = { $in: ['$verdict', successfulVerdicts] };
const recentFields = {
  problemTitle: 1, problemSlug: 1, difficulty: 1, createdAt: 1, status: 1, verdict: 1, gradingMethod: 1,
  'reportedMetrics.cpuTime': 1, 'reportedMetrics.memory': 1,
};
const submissionFields = {
  ...recentFields, completedAt: 1, countsForProgress: 1, failureReason: 1, quotaCode: 1,
  totalCases: 1, executedCases: 1, comparedCases: 1, matchedCases: 1,
};
const recentEligibility = [{ $match: eligibleExecution }, { $project: { _id: 1 } }];

function officialSubmissions(userId, now) {
  return {
    userId: new mongoose.Types.ObjectId(userId), ...officialSubmissionMatch,
    createdAt: { $type: 'date', $lte: now },
  };
}

function eligibleSubmissions(userId, now) {
  return { $match: { ...officialSubmissions(userId, now), ...eligibleExecution } };
}

function aggregate(pipeline) {
  return Execution.aggregate(pipeline).allowDiskUse(false).option({ maxTimeMS: 4000 });
}

export function problemFactsPipeline(userId, now, recentStart, { includeTopics = true } = {}) {
  return factsPipeline(eligibleSubmissions(userId, now), recentStart, false, includeTopics);
}

// Partition by both owner and problem for cohort reads; keep the existing student grouping unchanged.
export function cohortProblemFactsPipeline(userIds, now, recentStart, { includeTopics = true } = {}) {
  const match = { userId: { $in: userIds }, ...officialSubmissionMatch,
    createdAt: { $type: 'date', $lte: now }, ...eligibleExecution };
  return factsPipeline({ $match: match }, recentStart, true, includeTopics);
}

function factsPipeline(match, recentStart, cohort, includeTopics) {
  const key = cohort ? { userId: '$userId', problemId: '$problemId' } : '$problemId';
  return [
    match,
    { $project: { ...(cohort && { userId: 1 }), problemId: 1, difficulty: 1, createdAt: 1, verdict: 1, day: practiceDate, successful } },
    { $set: { recent: { $gte: ['$day', recentStart] } } },
    { $setWindowFields: {
      partitionBy: key, sortBy: { createdAt: 1, _id: 1 },
      output: { attemptNumber: { $sum: 1, window: { documents: ['unbounded', 'current'] } } },
    } },
    { $group: {
      _id: key,
      attempts: { $sum: 1 },
      successes: { $sum: { $cond: ['$successful', 1, 0] } },
      outputBasedSuccesses: { $sum: { $cond: [{ $eq: ['$verdict', successfulVerdicts[0]] }, 1, 0] } },
      firstResult: { $top: { sortBy: { attemptNumber: 1 }, output: '$successful' } },
      firstSuccess: { $top: {
        sortBy: { successful: -1, attemptNumber: 1 },
        output: { attemptNumber: '$attemptNumber', difficulty: '$difficulty' },
      } },
      lastDate: { $max: '$day' },
      recentAttempts: { $sum: { $cond: ['$recent', 1, 0] } },
      recentSuccesses: { $sum: { $cond: [{ $and: ['$recent', '$successful'] }, 1, 0] } },
      recentDays: { $addToSet: { $cond: ['$recent', '$day', null] } },
    } },
    ...(includeTopics ? [{ $lookup: {
      from: Problem.collection.name, localField: cohort ? '_id.problemId' : '_id', foreignField: '_id', as: 'problem',
      pipeline: [{ $project: { topics: 1 } }],
    } }] : []),
    { $project: {
      attempts: 1, successes: 1, outputBasedSuccesses: 1, firstResult: 1, lastDate: 1,
      firstSuccess: { $cond: [{ $gt: ['$successes', 0] }, '$firstSuccess', null] },
      recentAttempts: 1, recentSuccesses: 1, recentDays: { $setDifference: ['$recentDays', [null]] },
      ...(includeTopics && { topics: { $ifNull: [{ $first: '$problem.topics' }, []] } }),
    } },
  ];
}

export function readProblemFacts(userId, now, recentStart, options) {
  return aggregate(problemFactsPipeline(userId, now, recentStart, options));
}

function topicKey(id) {
  if (id == null) return 'null';
  return id._bsontype === 'ObjectId' ? `objectId:${id}` : `${typeof id}:${id}`;
}

export function factTopicMap(catalog) {
  return new Map(catalog.map(({ _id, topics }) => [topicKey(_id), topics ?? []]));
}

export async function attachFactTopics(rows, knownTopics, { cohort = false, session } = {}) {
  const problemId = (row) => cohort ? row._id.problemId : row._id;
  const missing = new Map();
  for (const row of rows) {
    const id = problemId(row) ?? null;
    const key = topicKey(id);
    if (!knownTopics.has(key)) missing.set(key, id);
  }
  const unresolved = [...missing.entries()];
  // The published catalog was already loaded. Fetch only distinct historical references,
  // including archived problems, and keep missing references empty as with the original lookup.
  for (let offset = 0; offset < unresolved.length; offset += 1000) {
    const chunk = unresolved.slice(offset, offset + 1000);
    const problems = await Problem.collection.find({ _id: { $in: chunk.map(([, id]) => id) } }, {
      projection: { topics: 1 }, session, maxTimeMS: 4000,
    }).toArray();
    for (const [key] of chunk) knownTopics.set(key, []);
    for (const problem of problems) knownTopics.set(topicKey(problem._id), problem.topics ?? []);
  }
  return rows.map((row) => ({ ...row, topics: knownTopics.get(topicKey(problemId(row))) ?? [] }));
}

export function readPublishedCatalog() {
  // The current catalog is global. The Java filter matches access to the practice workspace.
  return Problem.find({ status: 'published', supportedLanguages: java.id })
    .select('problemNumber title slug difficulty topics').sort({ problemNumber: 1 }).maxTimeMS(4000).lean();
}

export function countExcludedInfrastructure(userId, now) {
  return Execution.countDocuments({
    ...officialSubmissions(userId, now),
    status: { $nin: pendingOrCancelledStatuses },
    verdict: { $in: infrastructureVerdicts },
  }).maxTimeMS(4000);
}

export function readActivityDays(userId, now) {
  return aggregate([
    eligibleSubmissions(userId, now),
    { $project: { problemId: 1, day: practiceDate, successful } },
    { $group: {
      _id: { day: '$day', problemId: '$problemId' },
      attempts: { $sum: 1 }, successes: { $sum: { $cond: ['$successful', 1, 0] } },
    } },
    { $group: {
      _id: '$_id.day', attempts: { $sum: '$attempts' }, successes: { $sum: '$successes' },
      completedProblems: { $sum: { $cond: [{ $gt: ['$successes', 0] }, 1, 0] } },
    } },
    { $sort: { _id: 1 } },
  ]);
}

export function readFirstCompletions(userId, now, trendStart) {
  return aggregate([
    eligibleSubmissions(userId, now),
    { $match: { verdict: { $in: successfulVerdicts } } },
    { $group: { _id: '$problemId', createdAt: { $min: '$createdAt' } } },
    { $project: { day: practiceDate } },
    { $group: { _id: { $cond: [{ $lt: ['$day', trendStart] }, 'earlier', '$day'] }, count: { $sum: 1 } } },
  ]);
}

export async function readSubmissionActivity(userId, now) {
  const [summary] = await aggregate([
    { $match: officialSubmissions(userId, now) },
    { $sort: submissionOrder },
    { $project: submissionFields },
    { $facet: {
      eligible: [
        { $match: eligibleExecution }, { $group: { _id: '$verdict', count: { $sum: 1 } } }, { $sort: { _id: 1 } },
      ],
      official: [{ $group: { _id: { status: '$status', verdict: '$verdict' }, count: { $sum: 1 } } }],
      recent: [{ $limit: policy.recentLimit }, { $project: recentFields }],
      eligibleRecent: [{ $limit: policy.recentLimit }, ...recentEligibility],
    } },
  ]);
  return summary;
}

export function recentSubmissionsPipeline(userId, now, limit) {
  return [
    { $match: officialSubmissions(userId, now) },
    { $sort: submissionOrder },
    { $limit: limit },
    { $project: submissionFields },
    { $facet: {
      recent: [{ $project: recentFields }],
      eligibleRecent: recentEligibility,
    } },
  ];
}

export async function readRecentSubmissions(userId, now, limit) {
  const [submissions] = await aggregate(recentSubmissionsPipeline(userId, now, limit));
  return submissions;
}
