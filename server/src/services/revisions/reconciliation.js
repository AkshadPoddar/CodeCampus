import mongoose from 'mongoose';
import { revisionPolicy as policy } from '../../constants/revisionPolicy.js';
import { User } from '../../models/user.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { readReconciliationCandidates, readSweepUpperBound, revisionDatabaseOptions } from './completions.js';
import { createMissingRevisionSchedules } from './schedules.js';

async function readStudent(studentId) {
  const student = await User.collection.findOne({ _id: studentId, role: 'student', isActive: true }, {
    ...revisionDatabaseOptions, projection: { revisionReconciliation: 1 },
  });
  if (!student) throw new ApiError(403, 'Active student account required');
  return student;
}

function progress(marker, scanned = 0, created = 0) {
  return { scanned, created, state: marker.state, nextSweepAt: marker.nextSweepAt ?? null };
}

async function startSweep(studentId, now) {
  const upper = await readSweepUpperBound(studentId, now);
  return {
    sweepStartedAt: now,
    upperCreatedAt: upper?.createdAt ?? now,
    ...(upper && { upperId: upper._id }),
  };
}

export async function reconcileRevisionSchedules(userId, { now = new Date(), logger = console } = {}) {
  const studentId = new mongoose.Types.ObjectId(userId);
  const { revisionReconciliation: previous } = await readStudent(studentId);
  if (previous?.state === 'caught-up' && previous.nextSweepAt > now) return progress(previous);

  const sweep = previous?.state === 'in-progress' ? previous : await startSweep(studentId, now);
  const candidates = sweep.upperId ? await readReconciliationCandidates(studentId, sweep) : [];
  const problemIds = [...new Map(candidates.map(({ problemId }) => [String(problemId), problemId])).values()];
  const created = await createMissingRevisionSchedules(studentId, problemIds, now, logger);
  const last = candidates.at(-1);
  const caughtUp = candidates.length < policy.reconciliationBatchLimit || last._id.equals(sweep.upperId);
  const marker = {
    ...sweep,
    ...(last && { cursorCreatedAt: last.createdAt, cursorId: last._id }),
    state: caughtUp ? 'caught-up' : 'in-progress',
    version: (previous?.version ?? 0) + 1,
    nextSweepAt: caughtUp ? new Date(now.getTime() + policy.reconciliationSweepCooldownMs) : null,
  };
  // Persist the checkpoint after all insert-only writes succeed. A competing caller may
  // repeat this batch but can never move the cursor backward or skip a later batch.
  const result = await User.updateOne({
    _id: studentId, role: 'student', isActive: true,
    'revisionReconciliation.version': previous ? previous.version : { $exists: false },
  }, { $set: { revisionReconciliation: marker } }, {
    ...revisionDatabaseOptions, runValidators: true, writeConcern: { w: 'majority' },
  });
  if (result.matchedCount) return progress(marker, candidates.length, created);
  const current = (await readStudent(studentId)).revisionReconciliation;
  return progress(current, candidates.length, created);
}
