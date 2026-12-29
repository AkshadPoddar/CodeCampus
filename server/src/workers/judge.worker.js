import { createJudgeProvider, executionResult } from '../services/judge/providers.js';
import { budgetWindow } from '../services/judge/budget.js';
import { beginCase, claimExecution, observeProviderUsage, recordCase, stopExecution } from '../services/judge/queue.js';
import { caseVerdict, practiceVerdicts, verifiedOutcomes, verifiedSubmissionVerdicts } from '../services/judge/verdicts.js';
import { successfulVerdicts } from '../constants/analyticsPolicy.js';
import { initializeRevisionSchedule } from '../services/revisions/schedules.js';

const infrastructureVerdicts = ['judge_error', 'quota_exceeded', 'cancelled'];
const maxMetric = (previous, next) => Number.isFinite(next) && next >= 0 ? Math.max(previous ?? 0, next) : previous;
const comparedVerdicts = ['accepted', 'wrong_answer', 'output_matched', 'output_differs'];
const matchingVerdicts = ['accepted', 'output_matched'];
const providerFailureReasons = ['provider_timeout', 'provider_credentials', 'provider_response'];

function publicCase(item, result, verdict, config) {
  function safe(value) {
    if (typeof value !== 'string') return null;
    let redacted = value;
    for (const secret of [config.clientId, config.clientSecret]) {
      if (secret && redacted.includes(secret)) redacted = redacted.replaceAll(secret, '[redacted]');
    }
    return Buffer.byteLength(redacted) <= config.outputBytes ? redacted : null;
  }
  return {
    caseId: item.caseId, order: item.order, input: item.input, expectedOutput: item.expectedOutput,
    output: safe(result.stdout), stderr: safe(result.stderr), compileOutput: safe(result.compileOutput), verdict,
    runtimeMs: maxMetric(null, result.runtimeMs), memoryKb: maxMetric(null, result.memoryKb),
    reportedMetrics: {
      cpuTime: maxMetric(null, result.reportedMetrics?.cpuTime),
      memory: maxMetric(null, result.reportedMetrics?.memory),
    },
    executionVerified: verifiedOutcomes.includes(verdict),
  };
}

export async function judgeExecution(job, config, provider, signal, logger = console, { clock = () => new Date() } = {}) {
  const timing = { clock };
  if (!job.totalCases || job.snapshot?.length !== job.totalCases) return stopExecution(job, 'judge_error', undefined, timing);
  const officialLive = job.type === 'submission' && job.provider === 'jdoodle' && !job.assessmentContext;
  let passedCases = 0;
  let executedCases = 0;
  let comparedCases = 0;
  let matchedCases = 0;
  let verifiedCases = 0;
  let runtimeMs = null;
  let memoryKb = null;
  const reportedMetrics = { cpuTime: null, memory: null };
  let sampleFailure;
  const publicCases = [];
  for (const [index, item] of job.snapshot.entries()) {
    if (signal.aborted) return stopExecution(job, 'judge_error', undefined, timing);
    const permit = await beginCase(job, config, timing);
    if (permit === 'lost') return false;
    if (permit === 'provider_quota' || permit === 'global_daily_credits') return stopExecution(job, 'quota_exceeded', permit, timing);
    if (permit !== 'ready') return stopExecution(job, permit, undefined, timing);
    const timeoutMs = Math.min(config.requestMs, job.leaseExpiresAt.getTime() - clock().getTime());
    if (timeoutMs <= 0 || signal.aborted) {
      // The reservation was moved to uncertain, but no request was dispatched.
      return recordCase(job, executionResult('judge_error', { credit: 'none' }), {
        status: 'failed', verdict: 'judge_error',
      }, true, timing);
    }
    let result;
    try {
      result = await provider.execute({
        sourceCode: job.sourceCode, language: job.language, stdin: item.input,
        timeLimitMs: job.timeLimitMs, memoryLimitMb: job.memoryLimitMb, timeoutMs, signal,
      });
    } catch {
      result = executionResult('judge_error', { credit: 'uncertain', errorCode: 'provider_response' });
    }
    const individual = caseVerdict(result, item.expectedOutput, config.outputBytes);
    const infrastructure = infrastructureVerdicts.includes(individual);
    if (!infrastructure) executedCases += 1;
    if (individual === 'accepted') passedCases += 1;
    if (comparedVerdicts.includes(individual)) comparedCases += 1;
    if (matchingVerdicts.includes(individual)) matchedCases += 1;
    if (verifiedOutcomes.includes(individual)) verifiedCases += 1;
    runtimeMs = maxMetric(runtimeMs, result.runtimeMs);
    memoryKb = maxMetric(memoryKb, result.memoryKb);
    reportedMetrics.cpuTime = maxMetric(reportedMetrics.cpuTime, result.reportedMetrics?.cpuTime);
    reportedMetrics.memory = maxMetric(reportedMetrics.memory, result.reportedMetrics?.memory);
    if (job.type !== 'submission') publicCases.push(publicCase(item, result, individual, config));
    const last = index === job.totalCases - 1;
    const keepRunningSamples = job.type === 'sample-run' && ['wrong_answer', 'execution_error'].includes(individual);
    if (keepRunningSamples && sampleFailure !== 'execution_error') sampleFailure = individual;
    const assessingOutput = ['output_matched', 'output_differs'].includes(individual);
    const continueSuite = individual === 'accepted' || assessingOutput || keepRunningSamples;
    const final = last || !continueSuite;
    const values = { passedCases, executedCases, comparedCases, matchedCases, verifiedCases, runtimeMs, memoryKb, reportedMetrics };
    if (job.type !== 'submission') values.publicCases = publicCases;
    if (final) {
      let verdict = individual;
      if (continueSuite) {
        const suiteEvaluated = executedCases === job.totalCases && comparedCases === job.totalCases;
        if (officialLive && !suiteEvaluated) verdict = 'judge_error';
        else if (sampleFailure) verdict = sampleFailure;
        else if (passedCases === job.totalCases) verdict = 'accepted';
        else if (officialLive) verdict = matchedCases === job.totalCases ? 'accepted_output_based' : 'wrong_answer_output_based';
        else if (matchedCases < job.totalCases) verdict = 'output_differs';
        else verdict = job.type === 'submission' ? 'all_outputs_matched_unverified' : 'output_matched';
      }
      const countsForProgress = officialLive && verifiedSubmissionVerdicts.includes(verdict);
      Object.assign(values, {
        status: infrastructure || verdict === 'judge_error' ? 'failed' : 'completed', verdict,
        countsForProgress,
      });
      if (practiceVerdicts.includes(verdict)) values.gradingMethod = 'output_based';
      if (countsForProgress || (job.assessmentContext && job.type === 'submission' && verifiedSubmissionVerdicts.includes(verdict))) {
        values.gradingMethod = 'verified_execution';
      }
      if (verdict === 'quota_exceeded') values.quotaCode = 'provider_quota';
      if (infrastructure && providerFailureReasons.includes(result.errorCode)) values.failureReason = result.errorCode;
    }
    if (!await recordCase(job, result, values, final, timing)) return false;
    if (final) {
      logger.info('[judge] Execution finished.', { id: String(job._id), provider: job.provider, verdict: values.verdict });
      if (officialLive && successfulVerdicts.includes(values.verdict)) {
        // recordCase has already committed the terminal result and credit ledger.
        try {
          await initializeRevisionSchedule(job._id, { logger });
        } catch {
          logger.warn('[revision] Schedule initialization failed; reconciliation can recover it.', { id: String(job._id) });
        }
      }
      return true;
    }
  }
  return stopExecution(job, 'judge_error', undefined, timing);
}

export function startJudgeWorker(config, { databaseReady, logger = console, provider = createJudgeProvider(config) }) {
  const shutdown = new AbortController();
  const active = new Set();
  let timer;
  let tick;
  let polling = false;
  let wakePending = false;
  let nextIdlePollAt = 0;
  let nextUsageCheck = 0;
  let lastUsageWindow;

  function schedule(delay, wake = false) {
    clearTimeout(timer);
    timer = setTimeout(() => { tick = poll(wake); }, delay);
  }

  function wakeAfterSettlement() {
    if (shutdown.signal.aborted) return;
    if (polling) wakePending = true;
    else schedule(0, true);
  }

  async function checkUsage() {
    try {
      await observeProviderUsage(config.provider, provider, shutdown.signal);
    } catch {
      if (!shutdown.signal.aborted) logger.warn('[judge] Provider usage could not be reconciled.');
    }
  }

  async function poll(wake = false) {
    polling = true;
    wakePending = false;
    try {
      if (shutdown.signal.aborted || !databaseReady()) return;
      const now = new Date();
      const window = budgetWindow(config.provider, now);
      if (provider.getUsage && active.size === 0 && (window.key !== lastUsageWindow || now.getTime() >= nextUsageCheck)) {
        lastUsageWindow = window.key;
        nextUsageCheck = now.getTime() + 5 * 60000;
        await checkUsage();
      }
      while (!shutdown.signal.aborted && active.size < config.concurrent) {
        // This claim services any settlement that completed before it began.
        wakePending = false;
        const job = await claimExecution(config);
        if (!job) break;
        let settled = false;
        const work = judgeExecution(job, config, provider, shutdown.signal, logger)
          .then((result) => { settled = result === true; })
          .catch(() => logger.error('[judge] Execution interrupted. The lease will be reconciled.', { id: String(job._id) }))
          .finally(() => {
            active.delete(work);
            if (settled) wakeAfterSettlement();
          });
        active.add(work);
      }
    } catch {
      if (!shutdown.signal.aborted) logger.warn('[judge] Queue unavailable. Polling will resume.');
    } finally {
      polling = false;
      if (!shutdown.signal.aborted) {
        // An empty wake must not postpone the regular idle poll for later admissions.
        if (!wake) nextIdlePollAt = performance.now() + config.pollMs;
        if (wakePending) schedule(0, true);
        else schedule(Math.max(0, nextIdlePollAt - performance.now()));
      }
    }
  }

  if (provider && config.worker) tick = poll();
  return async () => {
    shutdown.abort();
    clearTimeout(timer);
    await tick;
    await Promise.allSettled(active);
  };
}
