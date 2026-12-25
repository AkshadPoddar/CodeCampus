import { Assessment } from '../../models/assessment.model.js';
import { AssessmentRoster } from '../../models/assessmentRoster.model.js';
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

const heldFields = '+budgetKey +holdRemaining';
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
  for (const row of rows) {
    if (row.holdRemaining || !row.withdrawnAt) await releaseHold(row, session, now, reason);
  }
}

async function releasable(rows, now, session) {
  if (!rows.length) return [];
  const lookup = async (model, ids, projection) => byId(await model.find({ _id: { $in: ids } }).select(projection).session(session ?? null).lean());
  const assessments = await lookup(Assessment, rows.map(({ assessmentId }) => assessmentId), 'status endAt');
  const institutions = await lookup(Institution, rows.map(({ institutionId }) => institutionId), 'status');
  const approvals = await lookup(InstitutionMembership, rows.map(({ membershipId }) => membershipId), 'institutionId userId membershipRole status generation');
  const students = await lookup(User, rows.map(({ studentId }) => studentId), 'role isActive');
  const qualifyingIds = rows.flatMap(({ qualifyingBatches }) => qualifyingBatches.map(({ batchMembershipId }) => batchMembershipId));
  const batchRows = qualifyingIds.length ? await aggregate(BatchMembership, [
    ...batchMembershipPipeline({ _id: { $in: qualifyingIds }, status: 'active' }), { $match: { effectiveStatus: 'active' } },
    { $project: { institutionId: 1, studentId: 1, batchId: 1, generation: 1 } },
  ], session ?? null) : [];
  const batches = byId(batchRows);
  const selected = [];
  for (const row of rows) {
    const event = assessments.get(String(row.assessmentId));
    if (!event) throw new Error('assessment_hold_parent_missing');
    if (event.endAt <= now) { if (row.holdRemaining) selected.push({ row, reason: null }); continue; }
    let reason = row.withdrawalReason;
    if (event.status === 'cancelled') reason ??= 'event-cancelled';
    else if (event.status !== 'published') throw new Error('assessment_hold_state_invalid');
    else if (institutions.get(String(row.institutionId))?.status !== 'active') reason ??= 'institution-suspended';
    else {
      const student = students.get(String(row.studentId));
      const approval = approvals.get(String(row.membershipId));
      if (student?.role !== 'student' || !student.isActive) reason ??= 'inactive-account';
      else if (approval?.status !== 'approved' || approval.membershipRole !== 'student' ||
          !sameId(approval.institutionId, row.institutionId) || !sameId(approval.userId, row.studentId) ||
          approval.generation !== row.membershipGeneration) reason ??= 'membership-revoked';
      else if (row.eligibilityPolicy === 'batches' && !row.qualifyingBatches.some((frozen) => {
        const batch = batches.get(String(frozen.batchMembershipId));
        return batch && sameId(batch.institutionId, row.institutionId) && sameId(batch.studentId, row.studentId)
          && sameId(batch.batchId, frozen.batchId) && batch.generation === frozen.generation;
      })) reason ??= 'batch-no-longer-eligible';
    }
    if (reason && (row.holdRemaining || !row.withdrawnAt)) selected.push({ row, reason });
  }
  return selected;
}

// Each simulated window can contain at most the configured daily credit cap in positive holds.
async function windowRows(windowKey, session) {
  const rows = await AssessmentRoster.find({ budgetKey: windowKey, holdRemaining: { $gt: 0 } }).select(heldFields)
    .sort({ budgetKey: 1, holdReleasedAt: 1, assessmentId: 1 }).limit(jdoodleDailyLimit + 1).session(session ?? null).lean();
  if (rows.length > jdoodleDailyLimit) throw new Error('assessment_window_hold_limit');
  return rows;
}
export async function recoverWindowHolds(windowKey, now, session) {
  for (const { row, reason } of await releasable(await windowRows(windowKey, session), now, session)) await releaseHold(row, session, now, reason);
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
  return (await releasable(rows, now, null)).map(({ row }) => row._id);
}

export async function recoverDueHolds(ids, now, session) {
  // Re-read only the bounded candidates from the probe inside the gate transaction.
  // Cancellation or another worker may already have released them.
  const rows = await AssessmentRoster.find({ _id: { $in: ids }, holdRemaining: { $gt: 0 } })
    .select(heldFields).session(session).lean();
  for (const { row, reason } of await releasable(rows, now, session)) await releaseHold(row, session, now, reason);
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
  for (const { row, reason } of await releasable(rows, now, session)) await releaseHold(row, session, now, reason);
}
