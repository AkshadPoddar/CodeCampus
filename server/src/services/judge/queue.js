import { createHash, randomUUID } from 'node:crypto';
import { Execution, JudgeGate, JudgeUsage } from '../../models/execution.model.js';
import { Problem } from '../../models/problem.model.js';
import { TestCase } from '../../models/testCase.model.js';
import { dayMs, budgetWindow, judgeError, moveJobCredits, remainingCredits, reserveCredits, sharedQuotaCode, updateUsage } from './budget.js';
import { findRecoverableHolds, recoverDueHolds, recoverWindowHolds, restoreUnusedHold } from '../assessments/holds.js';
import { Assessment } from '../../models/assessment.model.js';
import { configFingerprint } from '../assessments/capacity.js';

const activeStatuses = ['queued', 'running'];
const jobAccounting = '+budgetKey +reserved +inFlight +leaseToken +leaseExpiresAt +windowEnd';
const resetBufferMs = 5000;
let initialized;

export function initializeJudge() {
  initialized ??= (async () => {
    await Promise.all([Execution.createIndexes(), JudgeUsage.createIndexes()]);
    try {
      await JudgeGate.updateOne({ _id: 'queue' }, { $setOnInsert: { sequence: 0 } }, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
    }
  })().catch((error) => { initialized = undefined; throw error; });
  return initialized;
}

// Every capacity or budget decision writes this document before taking any other reads.
export async function queueTransaction(callback) {
  await initializeJudge();
  return Execution.db.transaction(async (session) => {
    const gate = await JudgeGate.findOneAndUpdate({ _id: 'queue' }, { $inc: { sequence: 1 } }, { session }).lean();
    if (!gate) throw new Error('judge_gate_missing');
    return callback(session, gate);
  }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
}

async function captureCases(problem, body, config, type, session) {
  if (type === 'custom-run') return [{ input: body.stdin, visibility: 'custom', order: 1 }];
  const limit = type === 'submission' ? config.submissionCases : config.sampleCases;
  const filter = { problemId: problem._id };
  if (type === 'sample-run') {
    filter.visibility = 'sample';
    if (body.sampleCaseId) filter._id = body.sampleCaseId;
  }
  const cases = await TestCase.find(filter).select('input expectedOutput visibility order')
    .sort({ visibility: -1, order: 1 }).limit(limit + 1).session(session).lean();
  if (cases.length > limit) {
    throw judgeError(409, 'test_suite_limit', 'The complete requested test suite exceeds the configured case limit.');
  }
  if (!cases.length || (type === 'submission'
    && !['sample', 'hidden'].every((visibility) => cases.some((item) => item.visibility === visibility)))) {
    throw judgeError(404, 'test_cases_unavailable', 'The requested test cases are unavailable.');
  }
  if (cases.some(({ input, expectedOutput }) => Buffer.byteLength(input) > config.stdinBytes
    || Buffer.byteLength(expectedOutput) > config.outputBytes)) {
    throw judgeError(409, 'test_suite_limit', 'A required test case exceeds the configured input or output size.');
  }
  return cases.map(({ _id, ...item }) => ({ caseId: _id, ...item }));
}

export async function enqueue({ config, userId, slug, type, key, body }) {
  const fingerprint = createHash('sha256').update(JSON.stringify([slug, body])).digest('hex');
  if (config.provider === 'disabled') {
    throw judgeError(503, 'judge_disabled', 'Code execution is currently unavailable.');
  }
  return queueTransaction(async (session) => {
    const now = new Date();
    const operation = type === 'submission' ? type : 'run';
    const previous = await Execution.findOne({ userId, operation, idempotencyKey: key })
      .select('+fingerprint').session(session).lean();
    if (previous) {
      if (previous.assessmentContext || previous.fingerprint !== fingerprint) {
        throw judgeError(409, 'idempotency_conflict', 'This request key already belongs to a different execution.');
      }
      return previous;
    }
    if (!config.worker) throw judgeError(503, 'judge_disabled', 'Code execution is currently unavailable.');
    if (Buffer.byteLength(body.sourceCode) > config.sourceBytes
      || (type === 'custom-run' && Buffer.byteLength(body.stdin) > config.stdinBytes)) {
      throw judgeError(413, 'execution_size', 'The source code or standard input exceeds the byte limit.');
    }
    const window = budgetWindow(config.provider, now);
    if (config.provider === 'mock') await recoverWindowHolds(window.key, now, session);
    if (window.end.getTime() - now.getTime() <= config.requestMs + resetBufferMs) {
      throw judgeError(429, 'budget_reset', 'Daily execution credits are about to reset. Try again after the reset.', window.end);
    }
    const activeFilter = { userId, status: { $in: activeStatuses } };
    const activeCount = await Execution.countDocuments(activeFilter).session(session);
    if (activeCount >= config.userActive || (activeCount > 0 && await Execution.exists({
      ...activeFilter, assessmentContext: { $ne: null },
    }).session(session))) {
      throw judgeError(409, 'active_execution', 'Wait for your current execution to finish.');
    }
    if (await Execution.countDocuments({ status: 'queued' }).session(session) >= config.pending) {
      throw judgeError(429, 'execution_queue_full', 'The execution queue is full. Try again shortly.', new Date(now.getTime() + config.pollMs));
    }
    // The private counter makes publishing/unpublishing and admission contend without changing the revision.
    const problem = await Problem.findOneAndUpdate(
      { slug, status: 'published', supportedLanguages: body.language }, { $inc: { judgeAdmissions: 1 } },
      { session, timestamps: false },
    ).select('title slug problemNumber difficulty timeLimitMs memoryLimitMb +revision').lean();
    if (!problem) throw judgeError(404, 'problem_unavailable', 'Published problem not found.');
    const snapshot = await captureCases(problem, body, config, type, session);
    await reserveCredits(config, userId, operation, snapshot.length, now, session);
    const [job] = await Execution.create([{
      userId, type, operation, problemId: problem._id, problemSlug: problem.slug, problemTitle: problem.title,
      problemNumber: problem.problemNumber, difficulty: problem.difficulty, revision: problem.revision ?? 0,
      timeLimitMs: problem.timeLimitMs, memoryLimitMb: problem.memoryLimitMb,
      provider: config.provider, language: body.language, sourceCode: body.sourceCode, snapshot,
      idempotencyKey: key, fingerprint, totalCases: snapshot.length, reserved: snapshot.length,
      budgetKey: window.key, windowEnd: window.end,
      queueDeadline: new Date(Math.min(now.getTime() + config.jobMs, window.end.getTime() - config.requestMs - resetBufferMs)),
    }], { session });
    return job;
  });
}

async function complete(job, values, now, session) {
  if (!await restoreUnusedHold(job, job.reserved, now, session)) await moveJobCredits(job, { reserved: -job.reserved }, session);
  const set = {
    ...values, completedAt: now, reserved: 0, inFlight: false,
    durationMs: job.startedAt ? now.getTime() - job.startedAt.getTime() : null,
  };
  const unset = { snapshot: 1, leaseToken: 1, leaseExpiresAt: 1, timeLimitMs: 1, memoryLimitMb: 1 };
  if (job.type !== 'submission') {
    set.expiresAt = new Date(now.getTime() + dayMs);
    unset.sourceCode = 1;
  }
  await Execution.updateOne({ _id: job._id }, { $set: set, $unset: unset }, { session, runValidators: true });
}

// Call only inside an existing JudgeGate transaction. Scope finalization to its own event.
export async function settleExpiredExecutions(now, session, filter = {}, limit = 20) {
  const expired = await Execution.find({ ...filter, $or: [
    { status: 'queued', queueDeadline: { $lte: now } },
    { status: 'running', leaseExpiresAt: { $lte: now } },
  ] }).select(jobAccounting).limit(limit).session(session).lean();
  for (const job of expired) await complete(job, { status: 'failed', verdict: 'judge_error' }, now, session);
}

async function approvedJobMode(job, config, session) {
  if (!job.assessmentContext) return true;
  if (job.provider !== 'mock' || config.provider !== 'mock' || job.assessmentContext.gradingMode !== 'simulated' || !config.worker) return false;
  const event = await Assessment.findOne({ _id: job.assessmentContext.assessmentId,
    publishedVersion: job.assessmentContext.assessmentVersion, gradingMode: 'simulated' }).select('+budget').session(session).lean();
  return event?.budget?.configurationFingerprint === configFingerprint(config);
}

export async function claimExecution(config, { clock = () => new Date() } = {}) {
  // Avoid writing the gate during idle ticks.
  const recover = config.provider === 'mock' ? await findRecoverableHolds(clock()) : [];
  if (!recover.length && !await Execution.exists({ status: { $in: activeStatuses } })) return null;
  return queueTransaction(async (session, gate) => {
    const now = clock();
    if (recover.length) await recoverDueHolds(recover, now, session);
    await settleExpiredExecutions(now, session);
    if (gate.smokeUntil > now || await Execution.countDocuments({ status: 'running' }).session(session) >= config.concurrent) return null;
    const job = await Execution.findOne({ status: 'queued', provider: config.provider, queueDeadline: { $gt: now } })
      .sort({ createdAt: 1, _id: 1 }).select(`${jobAccounting} +snapshot +sourceCode +timeLimitMs +memoryLimitMb`)
      .session(session).lean();
    if (!job) return null;
    if (!await approvedJobMode(job, config, session)) {
      await complete(job, { status: 'failed', verdict: 'judge_error' }, now, session);
      return null;
    }
    const usage = await JudgeUsage.findById(job.budgetKey).session(session).lean();
    const quotaCode = sharedQuotaCode(config, usage);
    if (quotaCode) {
      await complete(job, { status: 'failed', verdict: 'quota_exceeded', quotaCode }, now, session);
      return null;
    }
    Object.assign(job, {
      status: 'running', startedAt: now, leaseToken: randomUUID(),
      leaseExpiresAt: new Date(Math.min(now.getTime() + config.jobMs, job.windowEnd.getTime() - resetBufferMs)),
    });
    const { status, startedAt, leaseToken, leaseExpiresAt } = job;
    const updated = await Execution.updateOne({ _id: job._id, status: 'queued' },
      { $set: { status, startedAt, leaseToken, leaseExpiresAt } }, { session });
    return updated.modifiedCount ? job : null;
  });
}

function ownedLease(job, now) {
  return { _id: job._id, status: 'running', leaseToken: job.leaseToken, leaseExpiresAt: { $gt: now } };
}

export async function beginCase(job, config, { clock = () => new Date() } = {}) {
  return queueTransaction(async (session) => {
    const now = clock();
    const record = await Execution.findOne(ownedLease(job, now)).select(jobAccounting).session(session).lean();
    if (!record) return 'lost';
    if (!await approvedJobMode(record, config, session)) return 'judge_error';
    if (record.leaseExpiresAt.getTime() - now.getTime() < config.requestMs || record.inFlight || !record.reserved) {
      return 'judge_error';
    }
    const usage = await JudgeUsage.findById(job.budgetKey).session(session).lean();
    const quotaCode = sharedQuotaCode(config, usage);
    if (quotaCode) return quotaCode;
    // Count an outbound attempt as uncertain before making the external call.
    await moveJobCredits(record, { reserved: -1, uncertain: 1 }, session);
    await Execution.updateOne({ _id: job._id }, { $set: { inFlight: true }, $inc: { reserved: -1, attempted: 1 } }, { session });
    return 'ready';
  });
}

export async function recordCase(job, result, values, final, { clock = () => new Date() } = {}) {
  return queueTransaction(async (session) => {
    const now = clock();
    const record = await Execution.findOne(ownedLease(job, now)).select(jobAccounting).session(session).lean();
    if (!record?.inFlight) return false;
    if (result.credit === 'consumed') await moveJobCredits(record, { uncertain: -1, consumed: 1 }, session);
    if (result.credit === 'none') {
      const returned = await restoreUnusedHold(record, 1, now, session);
      await moveJobCredits(record, { uncertain: -1, ...(returned && { reserved: 1 }) }, session);
    }
    if (result.status === 'quota_exceeded') await updateUsage(job.budgetKey, { $set: { blocked: true } }, session);
    if (final) await complete(record, values, now, session);
    else await Execution.updateOne({ _id: job._id }, { $set: { ...values, inFlight: false } }, { session, runValidators: true });
    return true;
  });
}

export async function stopExecution(job, verdict, quotaCode, { clock = () => new Date() } = {}) {
  return queueTransaction(async (session) => {
    const now = clock();
    const record = await Execution.findOne(ownedLease(job, now)).select(jobAccounting).session(session).lean();
    if (!record) return false;
    await complete(record, { status: 'failed', verdict, ...(quotaCode && { quotaCode }) }, now, session);
    return true;
  });
}

async function hasInFlightRequest(window, gate, session) {
  return (gate.smokeUntil > new Date()) || Boolean(await Execution.exists({
    budgetKey: window.key, status: 'running', inFlight: true,
  }).session(session));
}

export async function observeProviderUsage(provider, adapter, signal) {
  const window = budgetWindow(provider, new Date());
  const before = await queueTransaction(async (session, gate) => ({
    usage: await JudgeUsage.findById(window.key).session(session).lean(),
    inFlight: await hasInFlightRequest(window, gate, session),
  }));
  if (signal?.aborted || budgetWindow(provider, new Date()).key !== window.key) return;
  const observed = await adapter.getUsage(signal);
  const checkedAt = new Date();
  if (signal?.aborted || budgetWindow(provider, checkedAt).key !== window.key) return;
  await queueTransaction(async (session, gate) => {
    if (budgetWindow(provider, new Date()).key !== window.key) return;
    const current = await JudgeUsage.findById(window.key).session(session).lean();
    const consumed = current?.consumed ?? 0;
    const update = { $max: { reported: observed, checkedAt } };
    // A quiet observation can replace a stale estimate without guessing which overlapping call was counted.
    if (observed >= (current?.reported ?? 0) && (!current?.checkedAt || checkedAt >= current.checkedAt)
      && !before.inFlight && consumed === (before.usage?.consumed ?? 0)
      && (current?.uncertain ?? 0) === (before.usage?.uncertain ?? 0)
      && !await hasInFlightRequest(window, gate, session)) {
      update.$set = { externalEstimate: Math.max(0, observed - consumed) };
    }
    await updateUsage(window.key, update, session);
  });
  return observed;
}

export function beginProviderSmoke(config) {
  return queueTransaction(async (session, gate) => {
    const now = new Date();
    const { key, end } = budgetWindow(config.provider, now);
    if (end - now <= config.requestMs + resetBufferMs) throw new Error('reset_imminent');
    if (gate.smokeUntil > now || await Execution.exists({ status: 'running' }).session(session)) throw new Error('judge_busy');
    const usage = await JudgeUsage.findById(key).session(session).lean();
    const available = remainingCredits(config.dailyCredits, usage);
    if (!usage?.checkedAt || now - usage.checkedAt > 60000 || !available || sharedQuotaCode(config, usage)) {
      throw new Error('budget_unavailable');
    }
    const token = randomUUID();
    const smokeUntil = new Date(now.getTime() + config.requestMs + resetBufferMs);
    await JudgeGate.updateOne({ _id: 'queue' }, { $set: { smokeToken: token, smokeUntil } }, { session });
    await updateUsage(key, { $inc: { uncertain: 1 } }, session);
    return { key, token, smokeUntil, available };
  });
}

export function finishProviderSmoke({ key, token }, result) {
  return queueTransaction(async (session, gate) => {
    if (gate.smokeToken !== token) return;
    const update = {};
    if (result.credit === 'consumed') update.$inc = { uncertain: -1, consumed: 1 };
    if (result.credit === 'none') update.$inc = { uncertain: -1 };
    if (result.status === 'quota_exceeded') update.$set = { blocked: true };
    if (Object.keys(update).length) await updateUsage(key, update, session);
    await JudgeGate.updateOne({ _id: 'queue' }, { $unset: { smokeToken: 1, smokeUntil: 1 } }, { session });
  });
}
