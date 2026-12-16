import mongoose from 'mongoose';
import { java } from '../../config/judge.js';
import { Execution, JudgeUsage } from '../../models/execution.model.js';
import { Problem } from '../../models/problem.model.js';
import { TestCase } from '../../models/testCase.model.js';
import { budgetWindow, creditBalances, judgeError, providerCreditsRemaining, quotaMessages, remainingCredits } from './budget.js';
import { verdictMessage, verifiedSubmissionVerdicts } from './verdicts.js';

const providerFailureMessages = {
  provider_timeout: 'The judge did not receive a response in time. Try again later.',
  provider_credentials: 'The execution service is unavailable. Try again later.',
  provider_response: 'The judge did not receive a usable response. Try again later.',
};

function verificationStatus({ executedCases, verifiedCases }) {
  if (!executedCases || verifiedCases == null) return null;
  if (verifiedCases === executedCases) return 'verified';
  return verifiedCases > 0 ? 'partial' : 'unavailable';
}

export function serializeExecution(job, { detail = false } = {}) {
  const submission = job.type === 'submission';
  return {
    [submission ? 'submissionId' : 'runId']: String(job._id),
    problemId: String(job.problemId), problemSlug: job.problemSlug, problemTitle: job.problemTitle,
    problemNumber: job.problemNumber, revision: job.revision, language: job.language,
    executionMode: job.provider === 'mock' ? 'mock' : 'live', simulated: job.provider === 'mock',
    type: job.type, status: job.status, verdict: job.verdict,
    publicMessage: quotaMessages[job.quotaCode] ?? providerFailureMessages[job.failureReason] ?? verdictMessage(job.verdict),
    ...(job.quotaCode && { quotaCode: job.quotaCode }),
    ...(job.verdict === 'quota_exceeded' && { retryAt: budgetWindow(job.provider, job.createdAt).end }),
    totalCases: job.totalCases, executedCases: job.executedCases, passedCases: job.passedCases,
    comparedCases: job.comparedCases ?? null, matchedCases: job.matchedCases ?? null,
    verifiedCases: job.verifiedCases ?? null,
    executionVerification: verificationStatus(job),
    gradingMethod: job.gradingMethod ?? null,
    gradingVerified: submission && job.completedAt && job.verifiedCases != null
      ? job.countsForProgress === true && verifiedSubmissionVerdicts.includes(job.verdict) : null,
    runtimeMs: job.runtimeMs, memoryKb: job.memoryKb, durationMs: job.durationMs,
    reportedMetrics: { cpuTime: job.reportedMetrics?.cpuTime ?? null, memory: job.reportedMetrics?.memory ?? null },
    createdAt: job.createdAt, startedAt: job.startedAt, completedAt: job.completedAt,
    ...(detail && (submission ? { sourceCode: job.sourceCode } : {
      cases: (job.publicCases ?? []).map((item) => ({
        caseId: item.caseId, order: item.order, input: item.input, expectedOutput: item.expectedOutput,
        output: item.output, stderr: item.stderr, compileOutput: item.compileOutput, verdict: item.verdict,
        runtimeMs: item.runtimeMs, memoryKb: item.memoryKb,
        reportedMetrics: { cpuTime: item.reportedMetrics?.cpuTime ?? null, memory: item.reportedMetrics?.memory ?? null },
        executionVerified: item.executionVerified ?? null,
      })),
    })),
  };
}

function pagination(page, limit, totalItems) {
  const totalPages = Math.ceil(totalItems / limit);
  return { page, limit, totalItems, totalPages, hasNextPage: page < totalPages, hasPreviousPage: page > 1 };
}

export async function executionDetail(userId, id, submission) {
  const filter = { userId, _id: id, type: submission ? 'submission' : { $in: ['sample-run', 'custom-run'] } };
  const job = await Execution.findOne(filter).select(submission ? '+sourceCode' : '-sourceCode').lean();
  if (!job) throw judgeError(404, 'execution_not_found', 'Execution not found.');
  return serializeExecution(job, { detail: true });
}

export async function submissionHistory(userId, { page, limit, slug, verdict, problemId, language }) {
  const filter = { userId, type: 'submission' };
  if (slug) filter.problemSlug = slug;
  if (problemId) filter.problemId = problemId;
  if (language) filter.language = language;
  if (verdict) filter.verdict = verdict;
  const [jobs, total] = await Promise.all([
    Execution.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Execution.countDocuments(filter),
  ]);
  return { items: jobs.map((job) => serializeExecution(job)), pagination: pagination(page, limit, total) };
}

function progressPipeline(userId, problemIds) {
  const filter = {
    userId: new mongoose.Types.ObjectId(userId), type: 'submission', provider: 'jdoodle', status: 'completed',
    $or: [
      { countsForProgress: true, verdict: { $in: verifiedSubmissionVerdicts } },
      {
        verdict: 'accepted_output_based', gradingMethod: 'output_based', failureReason: null, totalCases: { $gt: 0 },
        $expr: { $and: ['executedCases', 'comparedCases', 'matchedCases'].map((field) => ({
          $eq: [`$${field}`, '$totalCases'],
        })) },
      },
    ],
  };
  if (problemIds) filter.problemId = { $in: problemIds };
  return [
    { $match: filter },
    { $set: { practiceAccepted: { $eq: ['$verdict', 'accepted_output_based'] } } },
    { $sort: { completedAt: -1, _id: -1 } },
    { $group: {
      _id: '$problemId', problemSlug: { $first: '$problemSlug' }, problemTitle: { $first: '$problemTitle' },
      attempted: { $sum: { $cond: ['$practiceAccepted', 0, 1] } },
      practiceAccepts: { $sum: { $cond: ['$practiceAccepted', 1, 0] } },
      lastAttemptAt: { $first: '$completedAt' }, firstAttemptAt: { $min: '$completedAt' },
      accepts: { $sum: { $cond: [{ $eq: ['$verdict', 'accepted'] }, 1, 0] } },
      lastAccepted: { $top: {
        sortBy: { verdict: 1, completedAt: -1, _id: -1 },
        output: { date: '$completedAt', revision: '$revision', difficulty: '$difficulty', id: '$_id' },
      } },
      lastPracticeAccepted: { $top: {
        sortBy: { practiceAccepted: -1, completedAt: -1, _id: -1 },
        output: { date: '$completedAt', revision: '$revision', difficulty: '$difficulty', id: '$_id' },
      } },
    } },
    { $set: {
      status: { $switch: { branches: [
        { case: { $gt: ['$accepts', 0] }, then: 'solved' },
        { case: { $gt: ['$practiceAccepts', 0] }, then: 'practice_solved' },
      ], default: 'attempted' } },
      lastAccepted: { $cond: [{ $gt: ['$accepts', 0] }, '$lastAccepted', null] },
      lastPracticeAccepted: { $cond: [{ $gt: ['$practiceAccepts', 0] }, '$lastPracticeAccepted', null] },
    } },
  ];
}

export async function progressForProblems(userId, problemIds) {
  if (!problemIds.length) return new Map();
  const rows = await Execution.aggregate([...progressPipeline(userId, problemIds), { $project: { status: 1 } }]);
  return new Map(rows.map(({ _id, status }) => [String(_id), status]));
}

export async function progressSummary(userId) {
  const [totals] = await Execution.aggregate([...progressPipeline(userId), { $group: {
    _id: null, attemptedProblems: { $sum: { $cond: [{ $gt: ['$attempted', 0] }, 1, 0] } },
    solvedProblems: { $sum: { $cond: [{ $eq: ['$status', 'solved'] }, 1, 0] } },
    practiceSolvedProblems: { $sum: { $cond: [{ $gt: ['$practiceAccepts', 0] }, 1, 0] } },
    easySolved: { $sum: { $cond: [{ $eq: ['$lastAccepted.difficulty', 'easy'] }, 1, 0] } },
    mediumSolved: { $sum: { $cond: [{ $eq: ['$lastAccepted.difficulty', 'medium'] }, 1, 0] } },
    hardSolved: { $sum: { $cond: [{ $eq: ['$lastAccepted.difficulty', 'hard'] }, 1, 0] } },
    judgedSubmissions: { $sum: '$attempted' }, acceptedSubmissions: { $sum: '$accepts' },
  } }, { $project: { _id: 0 } }]);
  return totals ?? {
    attemptedProblems: 0, solvedProblems: 0, practiceSolvedProblems: 0, easySolved: 0, mediumSolved: 0, hardSolved: 0,
    judgedSubmissions: 0, acceptedSubmissions: 0,
  };
}

export async function problemProgress(userId, { page, limit }) {
  const [results] = await Execution.aggregate([...progressPipeline(userId), { $facet: {
    items: [
      { $sort: { lastAttemptAt: -1, _id: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit },
      { $project: {
        _id: 0, problemId: '$_id', problemSlug: 1, problemTitle: 1, status: 1,
        lastAttemptAt: 1, firstAttemptAt: 1, judgedAttempts: '$attempted', lastAccepted: 1, lastPracticeAccepted: 1,
      } },
    ],
    count: [{ $count: 'value' }],
  } }]);
  return { items: results.items, pagination: pagination(page, limit, results.count[0]?.value ?? 0) };
}

async function submissionCreditCost(slug, maxCases) {
  const problem = await Problem.findOne({ slug, status: 'published', supportedLanguages: java.id }).select('_id').lean();
  if (!problem) return null;
  const groups = await TestCase.aggregate([{ $match: { problemId: problem._id } }, {
    $group: { _id: '$visibility', count: { $sum: 1 } },
  }]);
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  return groups.length === 2 && total <= maxCases ? total : null;
}

export async function judgeStatus(config, databaseReady, userId, problemSlug) {
  const enabled = config.provider !== 'disabled';
  const available = enabled && config.worker && databaseReady;
  let credits = null;
  let submissionCredits = null;
  if (available) {
    const window = budgetWindow(config.provider, new Date());
    const [global, user, required] = await Promise.all([
      JudgeUsage.findById(window.key).lean(), JudgeUsage.findById(`${window.key}:${userId}`).lean(),
      problemSlug ? submissionCreditCost(problemSlug, config.submissionCases) : null,
    ]);
    credits = creditBalances(config, global, user, window);
    submissionCredits = required;
  }
  return {
    enabled, available,
    supportedLanguages: [{ id: java.id, label: java.label, entryPoint: java.entryPoint }],
    executionMode: enabled ? config.provider === 'mock' ? 'mock' : 'live' : 'disabled',
    maxSourceBytes: config.sourceBytes, maxStdinBytes: config.stdinBytes, maxSampleCases: config.sampleCases,
    credits, submissionCredits,
    publicMessage: available ? null : 'Code execution is currently unavailable.',
  };
}

export async function judgeUsage(config) {
  const enabled = config.provider !== 'disabled';
  const window = budgetWindow(config.provider, new Date());
  const [usage, queued, running] = await Promise.all([
    enabled ? JudgeUsage.findById(window.key).lean() : null,
    Execution.countDocuments({ status: 'queued' }), Execution.countDocuments({ status: 'running' }),
  ]);
  return {
    provider: config.provider, enabled, dailyLimit: config.dailyCredits, queued, running,
    reserved: usage?.reserved ?? 0, consumed: usage?.consumed ?? 0, uncertain: usage?.uncertain ?? 0,
    remaining: enabled ? remainingCredits(config.dailyCredits, usage) : 0,
    lastReconciledAt: usage?.checkedAt ?? null, providerReported: usage?.checkedAt ? usage.reported : null,
    providerRemaining: providerCreditsRemaining(config, usage),
    resetAt: enabled ? window.end : null,
  };
}
