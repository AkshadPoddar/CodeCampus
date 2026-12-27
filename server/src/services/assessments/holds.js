import { Assessment } from '../../models/assessment.model.js';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../../models/assessmentAttempt.model.js';
import { Institution } from '../../models/institution.model.js';
import { InstitutionMembership } from '../../models/institutionMembership.model.js';
import { BatchMembership } from '../../models/batchMembership.model.js';
import { User } from '../../models/user.model.js';
import { JudgeUsage } from '../../models/execution.model.js';
import { aggregate, sameId } from '../institutions/scope.js';
import { batchMembershipPipeline } from '../institutions/views.js';
import { budgetWindow } from '../judge/budget.js';
import { assessmentPolicy as policy } from '../../constants/assessmentPolicy.js';
import { jdoodleDailyLimit } from '../../config/judge.js';
import { effectiveAttempt } from './attemptPolicy.js';

const heldFields = '+budgetKey +holdRemaining +holdInitial';
const byId = (rows) => new Map(rows.map((row) => [String(row._id), row]));

// The caller holds JudgeGate; never debit an uncertain or already allocated job credit.
export async function releaseHold(row, session, now, reason = null) {
  const set = { holdRemaining: 0, holdReleasedAt: row.holdReleasedAt ?? now };
  if (reason && !row.withdrawnAt) Object.assign(set, { withdrawnAt: now, withdrawalReason: reason });
  const updated = await AssessmentRoster.updateOne({ _id: row._id, budgetKey: row.budgetKey, holdRemaining: row.holdRemaining }, { $set: set }, { session });
  if (!updated.matchedCount) throw new Error('assessment_hold_changed');
  if (!row.holdRemaining) return;
  for (const key of [row.budgetKey, row.budgetKey + ':' + row.studentId]) {
    const result = await JudgeUsage.updateOne({ _id: key, reserved: { $gte: row.holdRemaining } },
      { $inc: { reserved: -row.holdRemaining } }, { session });
    if (!result.matchedCount) throw new Error('assessment_hold_ledger_inconsistent');
  }
}

export async function releaseAssessmentHolds(assessmentId, session, now, reason) {
  const rows = await AssessmentRoster.find({ assessmentId }).select(heldFields).limit(policy.maxParticipants + 1).session(session).lean();
  if (rows.length > policy.maxParticipants) throw new Error('assessment_roster_limit');
  for (const state of await inspectRoster(rows, now, session, reason)) await settleRosterState(state, now, session);
}

export async function inspectRoster(rows, now, session, forcedReason = null) {
  if (!rows.length) return [];
  const lookup = async (model, ids, projection) => byId(await model.find({ _id: { $in: ids } }).select(projection).session(session ?? null).lean());
  const assessments = await lookup(Assessment, rows.map(({ assessmentId }) => assessmentId), 'status startAt endAt cancelledAt');
  const institutions = await lookup(Institution, rows.map(({ institutionId }) => institutionId), 'status');
  const approvals = await lookup(InstitutionMembership, rows.map(({ membershipId }) => membershipId), 'institutionId userId membershipRole status generation revokedAt');
  const students = await lookup(User, rows.map(({ studentId }) => studentId), 'role isActive');
  const qualifyingIds = rows.flatMap(({ qualifyingBatches }) => qualifyingBatches.map(({ batchMembershipId }) => batchMembershipId));
  const batchRows = qualifyingIds.length ? await aggregate(BatchMembership, [
    ...batchMembershipPipeline({ _id: { $in: qualifyingIds }, status: 'active' }), { $match: { effectiveStatus: 'active' } },
    { $project: { institutionId: 1, studentId: 1, batchId: 1, generation: 1 } },
  ], session ?? null) : [];
  const batches = byId(batchRows);
  const attempts = await AssessmentAttempt.find({ $or: rows.map(({ assessmentId, studentId }) => ({ assessmentId, studentId })) }).session(session ?? null).lean();
  const attemptsByRoster = new Map(attempts.map((attempt) => [String(attempt.rosterId), attempt]));
  const selected = [];
  for (const row of rows) {
    const event = assessments.get(String(row.assessmentId));
    if (!event) throw new Error('assessment_hold_parent_missing');
    const attempt = attemptsByRoster.get(String(row._id));
    let reason = forcedReason ?? row.withdrawalReason;
    let reasonAt = row.withdrawnAt ?? now;
    if (event.status === 'cancelled' || event.cancelledAt) reason ??= 'event-cancelled';
    else if (!['published', 'archived'].includes(event.status)) throw new Error('assessment_hold_state_invalid');
    else if (institutions.get(String(row.institutionId))?.status !== 'active') reason ??= 'institution-suspended';
    else {
      const student = students.get(String(row.studentId));
      const approval = approvals.get(String(row.membershipId));
      if (student?.role !== 'student' || !student.isActive) reason ??= 'inactive-account';
      else if (approval?.status !== 'approved' || approval.membershipRole !== 'student' ||
          !sameId(approval.institutionId, row.institutionId) || !sameId(approval.userId, row.studentId) ||
          approval.generation !== row.membershipGeneration) {
        reason ??= 'membership-revoked';
        reasonAt = approval?.revokedAt ?? reasonAt;
      } else if (!attempt && row.eligibilityPolicy === 'batches' && !row.qualifyingBatches.some((frozen) => {
        const batch = batches.get(String(frozen.batchMembershipId));
        return batch && sameId(batch.institutionId, row.institutionId) && sameId(batch.studentId, row.studentId)
          && sameId(batch.batchId, frozen.batchId) && batch.generation === frozen.generation;
      })) reason ??= 'batch-no-longer-eligible';
    }
    const effective = effectiveAttempt(attempt, event, now, reason, reasonAt);
    // Previously closed events keep their historical roster denominator and withdrawal state.
    const withdrawal = event.endAt <= now && !forcedReason ? null : reason;
    selected.push({ row, event, attempt, effective, reason, withdrawal });
  }
  return selected;
}

function needsRecovery({ row, event, attempt, effective, withdrawal }, now) {
  return Boolean((attempt && attempt.status !== effective.status) ||
    (row.holdRemaining && (event.endAt <= now || withdrawal || (effective && effective.status !== 'in-progress'))) ||
    (withdrawal && !row.withdrawnAt));
}

export async function settleRosterState(state, now, session) {
  const { row, attempt, effective, withdrawal } = state;
  if (attempt && attempt.status !== effective.status) {
    const { status, finishedAt, closureReason } = effective;
    const result = await AssessmentAttempt.updateOne({ _id: attempt._id, status: 'in-progress', version: attempt.version },
      { $set: { status, finishedAt, closureReason }, $inc: { version: 1 } }, { session });
    if (!result.matchedCount) throw new Error('assessment_attempt_changed');
  }
  if (needsRecovery(state, now) && (row.holdRemaining || (withdrawal && !row.withdrawnAt) || (attempt && attempt.status !== effective.status && !row.holdReleasedAt))) {
    await releaseHold(row, session, now, withdrawal);
  }
  return effective;
}

// A job already owns its reservation. Returning unused units changes ownership, not the ledger total.
export async function restoreUnusedHold(job, amount, now, session) {
  if (!job.assessmentContext || amount <= 0) return false;
  const context = job.assessmentContext;
  const row = await AssessmentRoster.findOne({ _id: context.rosterId, assessmentId: context.assessmentId,
    studentId: job.userId, institutionId: context.institutionId, publishedVersion: context.assessmentVersion,
    budgetKey: job.budgetKey }).select(heldFields).session(session).lean();
  if (!row) return false;
  const [state] = await inspectRoster([row], now, session);
  if (!state.effective || !sameId(state.effective._id, context.attemptId) ||
      state.effective.status !== 'in-progress' || state.reason || row.withdrawnAt || state.event.status !== 'published') {
    await settleRosterState(state, now, session);
    return false;
  }
  const result = await AssessmentRoster.updateOne({ _id: row._id, holdRemaining: row.holdRemaining,
    withdrawnAt: null, holdInitial: { $gte: row.holdRemaining + amount } },
  { $inc: { holdRemaining: amount } }, { session });
  if (!result.matchedCount) throw new Error('assessment_hold_return_inconsistent');
  return true;
}

async function releasable(rows, now, session) {
  return (await inspectRoster(rows, now, session)).filter((state) => needsRecovery(state, now));
}

// Each simulated window can contain at most the configured daily credit cap in positive holds.
async function windowRows(windowKey, session) {
  const rows = await AssessmentRoster.find({ budgetKey: windowKey, holdRemaining: { $gt: 0 } }).select(heldFields)
    .sort({ budgetKey: 1, holdReleasedAt: 1, assessmentId: 1 }).limit(jdoodleDailyLimit + 1).session(session ?? null).lean();
  if (rows.length > jdoodleDailyLimit) throw new Error('assessment_window_hold_limit');
  return rows;
}
export async function recoverWindowHolds(windowKey, now, session) {
  for (const state of await releasable(await windowRows(windowKey, session), now, session)) await settleRosterState(state, now, session);
}

// Visit one complete noncurrent window per worker poll, including expired and future windows.
// A process-local cursor rotates even when every hold in a window is still valid. It is a
// scan position only; eligibility and release correctness are always rechecked under JudgeGate.
let recoveryCursor = 'mock:';
async function nextRecoveryWindow(currentKey) {
  const cursor = recoveryCursor;
  const nextAfter = (after) => AssessmentRoster.findOne({
    budgetKey: { $gt: after, $lt: 'mock;', $ne: currentKey }, holdRemaining: { $gt: 0 },
  }).sort({ budgetKey: 1 }).select('budgetKey -_id').lean();
  let next = await nextAfter(cursor);
  if (!next && cursor !== 'mock:') next = await nextAfter('mock:');
  // Concurrent probes may visit the same window; a delayed probe must not rewind the cursor.
  if (recoveryCursor === cursor) recoveryCursor = next?.budgetKey ?? 'mock:';
  return next?.budgetKey;
}

export async function findRecoverableHolds(now) {
  const currentKey = budgetWindow('mock', now).key;
  const otherKey = await nextRecoveryWindow(currentKey);
  const rows = await windowRows(currentKey, null);
  if (otherKey) rows.push(...await windowRows(otherKey, null));
  // A fully allocated attempt has no positive hold. Recover overdue and current active attempts too.
  const due = await AssessmentAttempt.find({ status: 'in-progress', deadlineAt: { $lte: now } })
    .sort({ deadlineAt: 1, _id: 1 }).limit(jdoodleDailyLimit).select('rosterId').lean();
  const active = await AssessmentAttempt.find({ status: 'in-progress', deadlineAt: { $gt: now } })
    .sort({ deadlineAt: 1, _id: 1 }).limit(jdoodleDailyLimit).select('rosterId').lean();
  const known = new Set(rows.map(({ _id }) => String(_id)));
  const extra = [...due, ...active].map(({ rosterId }) => rosterId).filter((id) => !known.has(String(id)));
  if (extra.length) rows.push(...await AssessmentRoster.find({ _id: { $in: extra } }).select(heldFields).lean());
  return (await releasable(rows, now, null)).map(({ row }) => row._id);
}

export async function recoverDueHolds(ids, now, session) {
  // Re-read only the bounded candidates from the probe inside the gate transaction.
  // Cancellation or another worker may already have released them.
  const rows = await AssessmentRoster.find({ _id: { $in: ids } })
    .select(heldFields).session(session).lean();
  for (const state of await releasable(rows, now, session)) await settleRosterState(state, now, session);
}

// Called by milestone 7.2 mutations under the same institution and judge gate transaction.
export async function reconcileInstitutionRosters(institutionId, now, session, studentId = null) {
  const events = await Assessment.find({ institutionId, status: 'published', endAt: { $gt: now } })
    .select('_id').limit(policy.maxOpen + 1).session(session).lean();
  if (events.length > policy.maxOpen) throw new Error('assessment_open_event_limit');
  const rows = await AssessmentRoster.find({ institutionId, assessmentId: { $in: events.map(({ _id }) => _id) },
    withdrawnAt: null, ...(studentId && { studentId }) }).select(heldFields)
    .limit(policy.maxOpen * policy.maxParticipants + 1).session(session).lean();
  if (rows.length > policy.maxOpen * policy.maxParticipants) throw new Error('assessment_roster_limit');
  for (const state of await releasable(rows, now, session)) await settleRosterState(state, now, session);
}
