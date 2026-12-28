import { JudgeUsage } from '../../models/execution.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { jdoodleDailyLimit } from '../../config/judge.js';

export const dayMs = 86400000;
const resetOffsetMs = 5 * 60000;

export function budgetWindow(provider, now) {
  const offset = provider === 'jdoodle' ? resetOffsetMs : 0;
  const start = Math.floor((now.getTime() + offset) / dayMs) * dayMs - offset;
  return { key: `${provider}:${start}`, end: new Date(start + dayMs) };
}

export function judgeError(status, code, message, retryAt) {
  const error = new ApiError(status, message);
  error.publicCode = code;
  error.retryAt = retryAt;
  return error;
}

export const spentCredits = (usage) => Math.max(usage?.reported ?? 0,
  (usage?.consumed ?? 0) + (usage?.uncertain ?? 0) + (usage?.externalEstimate ?? 0));
const availableCredits = (limit, usage) => Math.max(0,
  limit - (usage?.reserved ?? 0) - spentCredits(usage));
export const remainingCredits = (limit, usage) => usage?.blocked ? 0 : availableCredits(limit, usage);

export const quotaMessages = {
  provider_quota: 'JDoodle’s daily API credits are exhausted.',
  global_daily_credits: 'CodeCampus’s shared daily credit budget has been reached.',
  user_daily_credits: 'You have reached your CodeCampus student credit limit for today.',
};

export function providerCreditsRemaining(config, global) {
  if (config.provider !== 'jdoodle') return null;
  if (global?.blocked) return 0;
  return global?.checkedAt ? Math.max(0, jdoodleDailyLimit - (global.reported ?? 0)) : null;
}

export function sharedQuotaCode(config, global) {
  if (global?.blocked || providerCreditsRemaining(config, global) === 0) return 'provider_quota';
  if (spentCredits(global) >= config.dailyCredits) return 'global_daily_credits';
  return null;
}

export function creditBalances(config, global, user, window) {
  return {
    providerRemaining: providerCreditsRemaining(config, global),
    providerCheckedAt: global?.checkedAt ?? null,
    applicationRemaining: availableCredits(config.dailyCredits, global),
    studentRemaining: remainingCredits(config.userCredits, user),
    resetAt: window.end,
  };
}

function checkCreditReservation(config, global, user, operation, required, window) {
  const balances = creditBalances(config, global, user, window);
  const providerExhausted = sharedQuotaCode(config, global) === 'provider_quota';
  const studentLimited = balances.studentRemaining < balances.applicationRemaining;
  const available = providerExhausted ? 0 : Math.min(balances.studentRemaining, balances.applicationRemaining);
  if (available >= required) return;

  const scope = providerExhausted ? 'provider_quota' : studentLimited ? 'user_daily_credits' : 'global_daily_credits';
  const dailyLimit = studentLimited ? config.userCredits : config.dailyCredits;
  const spent = spentCredits(studentLimited ? user : global);
  const limitName = studentLimited ? 'Your CodeCampus student budget' : 'The CodeCampus shared budget';
  const detail = `This ${operation} needs ${required} ${required === 1 ? 'credit' : 'credits'}.`;
  const message = providerExhausted || spent >= dailyLimit
    ? `${quotaMessages[scope]} ${detail}`
    : `${detail} ${limitName} currently has ${available} available.`;
  const retryAt = providerExhausted || (required <= dailyLimit && spent + required > dailyLimit) ? window.end : undefined;
  const code = operation === 'submission' && available > 0 ? 'submission_credits_insufficient' : scope;
  const error = judgeError(429, code, message, retryAt);
  error.credits = { ...balances, required, scope };
  throw error;
}

export async function updateUsage(id, update, session) {
  return JudgeUsage.updateOne({ _id: id }, update, { upsert: true, session });
}

export async function reserveExecutionRate(config, userId, operation, now, session) {
  const minute = Math.floor(now.getTime() / 60000);
  const rateKey = `rate:${userId}:${operation}:${minute}`;
  const minuteEnd = new Date((minute + 1) * 60000);
  const rate = await JudgeUsage.findById(rateKey).session(session).lean();
  const rateLimit = operation === 'submission' ? config.submissionsPerMinute : config.runsPerMinute;
  if ((rate?.requests ?? 0) >= rateLimit) {
    throw judgeError(429, 'execution_rate_limit', 'Too many execution requests. Try again shortly.', minuteEnd);
  }
  await updateUsage(rateKey, { $inc: { requests: 1 }, $setOnInsert: { expiresAt: minuteEnd } }, session);
}

export async function reserveCredits(config, userId, operation, count, now, session) {
  const window = budgetWindow(config.provider, now);
  const userKey = `${window.key}:${userId}`;
  await reserveExecutionRate(config, userId, operation, now, session);
  const global = await JudgeUsage.findById(window.key).session(session).lean();
  const user = await JudgeUsage.findById(userKey).session(session).lean();
  checkCreditReservation(config, global, user, operation, count, window);
  for (const key of [window.key, userKey]) {
    await updateUsage(key, { $inc: { reserved: count } }, session);
  }
  return window;
}

export async function moveJobCredits(job, increments, session) {
  for (const key of [job.budgetKey, `${job.budgetKey}:${job.userId}`]) {
    const floor = Object.fromEntries(Object.entries(increments).filter(([, amount]) => amount < 0)
      .map(([field, amount]) => [field, { $gte: -amount }]));
    const updated = await JudgeUsage.updateOne({ _id: key, ...floor }, { $inc: increments }, { session });
    if (!updated.matchedCount) throw new Error('judge_ledger_missing');
  }
}
