import { createHash } from 'node:crypto';
import { Execution, JudgeUsage } from '../../models/execution.model.js';
import { budgetWindow, remainingCredits, updateUsage } from '../judge/budget.js';
import { assessmentPolicy as policy } from '../../constants/assessmentPolicy.js';

export function jobServiceMs(cases, config) {
  return cases * config.requestMs + policy.processingGuardMs;
}

export function workload(suites, assessment, count, config) {
  const perStudentWorstCredits = suites.reduce((sum, { data }) => sum + assessment.submissionsPerProblem * data.caseCount + assessment.sampleRunsPerProblem, 0);
  const worstService = suites.reduce((max, { data }) => Math.max(max, jobServiceMs(data.caseCount, config)), 0);
  const totalWork = count * suites.reduce((sum, { data }) => sum + assessment.submissionsPerProblem * jobServiceMs(data.caseCount, config)
    + assessment.sampleRunsPerProblem * jobServiceMs(1, config), 0);
  return { perStudentWorstCredits, totalRequiredCredits: count * perStudentWorstCredits, worstService, totalWork };
}

export function configFingerprint(config) {
  const { provider, dailyCredits, userCredits, concurrent, userActive, pending, requestMs, jobMs, sourceBytes,
    stdinBytes, outputBytes, submissionCases, sampleCases, runsPerMinute, submissionsPerMinute, worker } = config;
  return createHash('sha256').update(JSON.stringify({ provider, dailyCredits, userCredits, concurrent, userActive, pending,
    requestMs, jobMs, sourceBytes, stdinBytes, outputBytes, submissionCases, sampleCases, runsPerMinute, submissionsPerMinute, worker })).digest('hex');
}

export async function evaluateCapacity(assessment, suites, roster, config, environment, now, session) {
  const blockers = [];
  const modeAvailable = assessment.gradingMode === 'simulated' && config.provider === 'mock' &&
    ['development', 'test'].includes(environment) && config.worker;
  if (!modeAvailable) blockers.push('grading_mode_unavailable');
  const window = budgetWindow(config.provider, assessment.startAt ?? now);
  const stats = workload(suites, assessment, roster.length, config);
  const global = await JudgeUsage.findById(window.key).session(session).lean();
  const users = await JudgeUsage.find({ _id: { $in: roster.map(({ studentId }) => window.key + ':' + studentId) } }).session(session).lean();
  const usage = new Map(users.map((row) => [row._id, row]));
  const applicationAvailable = remainingCredits(config.dailyCredits, global);
  const minimumStudentAvailable = roster.length ? Math.min(...roster.map(({ studentId }) =>
    remainingCredits(config.userCredits, usage.get(window.key + ':' + studentId)))) : null;
  if (global?.blocked || stats.totalRequiredCredits > applicationAvailable) blockers.push('global_daily_credits');
  if (minimumStudentAvailable != null && stats.perStudentWorstCredits > minimumStudentAvailable) blockers.push('user_daily_credits');
  const queued = await Execution.countDocuments({ status: 'queued' }).session(session);
  const running = await Execution.countDocuments({ status: 'running' }).session(session);
  const current = await Execution.find({ status: { $in: ['queued', 'running'] } })
    .select('userId status totalCases +leaseExpiresAt').limit(config.pending + config.concurrent + 1).session(session).lean();
  if (queued + roster.length > config.pending || running > config.concurrent || current.length !== queued + running) blockers.push('execution_queue_full');
  if (current.some((job) => roster.some(({ studentId }) => String(studentId) === String(job.userId)))) blockers.push('active_execution');
  const existingWork = current.reduce((sum, job) => sum + (job.status === 'running'
    ? Math.max(0, job.leaseExpiresAt ? job.leaseExpiresAt - now : config.jobMs)
    : config.jobMs), 0);
  const wait = Math.ceil(Math.max(0, roster.length - 1) / config.concurrent) * stats.worstService + existingWork;
  const drain = wait + stats.worstService;
  if (stats.worstService >= config.jobMs || wait >= config.jobMs) blockers.push('queue_time_unavailable');
  if (assessment.startAt && assessment.endAt) {
    if (assessment.endAt.getTime() + drain + config.requestMs + policy.processingGuardMs > window.end.getTime()) blockers.push('budget_window');
    if (Math.ceil(stats.totalWork / config.concurrent) + existingWork > assessment.endAt - assessment.startAt + drain) blockers.push('workload_exceeds_window');
  }
  const capacity = {
    gradingMode: assessment.gradingMode, provider: config.provider, eligibleCount: roster.length,
    perStudentWorstCredits: stats.perStudentWorstCredits, totalRequiredCredits: stats.totalRequiredCredits,
    applicationAvailable, providerRemaining: null, providerCheckedAt: null, minimumStudentAvailable,
    queued, running, maxPending: config.pending, maxConcurrent: config.concurrent,
    estimatedWorstWaitMs: wait, estimatedWorstServiceMs: stats.worstService, resetAt: window.end, blockers,
  };
  return { capacity, window, budget: {
    provider: config.provider, windowKey: window.key, windowEnd: window.end,
    totalHeldAtPublication: stats.totalRequiredCredits, perStudentWorstCredits: stats.perStudentWorstCredits,
    policyVersion: policy.capacityVersion, configurationFingerprint: configFingerprint(config),
  } };
}

// Called only under JudgeGate after evaluateCapacity has checked both account and shared balances.
export async function reserveRosterCredits(roster, budget, session) {
  await updateUsage(budget.windowKey, { $inc: { reserved: budget.totalHeldAtPublication } }, session);
  for (const { studentId } of roster) {
    await updateUsage(budget.windowKey + ':' + studentId, { $inc: { reserved: budget.perStudentWorstCredits } }, session);
  }
}
