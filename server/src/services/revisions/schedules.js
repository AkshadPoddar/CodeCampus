import { java } from '../../config/judge.js';
import { revisionPolicy as policy } from '../../constants/revisionPolicy.js';
import { Problem } from '../../models/problem.model.js';
import { RevisionSchedule } from '../../models/revisionSchedule.model.js';
import { User } from '../../models/user.model.js';
import { readEligibleCompletion, readFirstCompletions, revisionDatabaseOptions, revisionReadOptions } from './completions.js';
import { revisionDueAt } from './scheduling.js';

let indexes;

export function ensureRevisionIndexes() {
  indexes ??= RevisionSchedule.createIndexes(revisionDatabaseOptions).catch((error) => {
    indexes = undefined;
    throw error;
  });
  return indexes;
}

async function scheduleInsert(studentId, completion, now) {
  const document = new RevisionSchedule({
    studentId, problemId: completion._id,
    originatingSubmissionId: completion.first.submissionId,
    firstCompletedAt: completion.first.completedAt,
    nextReviewAt: revisionDueAt(completion.first.completedAt),
    createdAt: now, updatedAt: now,
  });
  await document.validate();
  const { _id, __v, ...fields } = document.toObject();
  // Set timestamps only on insertion too; a repeated success must leave the whole schedule intact.
  return { updateOne: {
    filter: { studentId: fields.studentId, problemId: fields.problemId },
    update: { $setOnInsert: fields },
    upsert: true,
  } };
}

async function insertSchedules(operations) {
  if (!operations.length) return 0;
  try {
    const result = await RevisionSchedule.collection.bulkWrite(operations, {
      ...revisionDatabaseOptions, ordered: false, writeConcern: { w: 'majority' },
    });
    return result.upsertedCount;
  } catch (error) {
    // An unordered batch can partly succeed before a concurrent initializer wins an upsert.
    if (!Array.isArray(error.writeErrors) || !error.writeErrors.length
      || error.writeErrors.some(({ code }) => code !== 11000)
      || !error.result || error.result.getWriteConcernError()) throw error;
    const studentId = operations[0].updateOne.filter.studentId;
    const problemIds = operations.map(({ updateOne }) => updateOne.filter.problemId);
    const count = await RevisionSchedule.collection.countDocuments({
      studentId, problemId: { $in: problemIds },
    }, revisionReadOptions);
    if (count !== operations.length) throw error;
    return error.result.upsertedCount;
  }
}

export async function createMissingRevisionSchedules(studentId, problemIds, now, logger = console) {
  if (!problemIds.length) return 0;
  if (problemIds.length > policy.reconciliationBatchLimit) throw new RangeError('Revision batch is too large');
  await ensureRevisionIndexes();
  const [completions, available, existing] = await Promise.all([
    readFirstCompletions(studentId, problemIds, now),
    Problem.collection.find({ _id: { $in: problemIds }, status: 'published', supportedLanguages: java.id }, {
      ...revisionReadOptions, projection: { _id: 1 },
    }).toArray(),
    RevisionSchedule.collection.find({ studentId, problemId: { $in: problemIds } }, {
      ...revisionReadOptions, projection: { problemId: 1, firstCompletedAt: 1 },
    }).toArray(),
  ]);
  const availableIds = new Set(available.map(({ _id }) => String(_id)));
  const existingByProblem = new Map(existing.map((schedule) => [String(schedule.problemId), schedule]));
  const operations = [];
  for (const completion of completions) {
    const id = String(completion._id);
    const schedule = existingByProblem.get(id);
    if (schedule) {
      if (completion.first.completedAt < schedule.firstCompletedAt) {
        logger.warn('[revision] Earlier eligible completion found; schedule preserved for reconciliation review.', {
          scheduleId: String(schedule._id),
        });
      }
    } else if (availableIds.has(id)) {
      operations.push(await scheduleInsert(studentId, completion, now));
    }
  }
  return insertSchedules(operations);
}

export async function initializeRevisionSchedule(executionId, { now = new Date(), logger = console } = {}) {
  const execution = await readEligibleCompletion(executionId, now);
  if (!execution) return null;
  const student = await User.collection.findOne({ _id: execution.userId, role: 'student', isActive: true }, {
    ...revisionDatabaseOptions, projection: { _id: 1 },
  });
  if (!student) return null;
  await createMissingRevisionSchedules(execution.userId, [execution.problemId], now, logger);
  return RevisionSchedule.collection.findOne({
    studentId: execution.userId, problemId: execution.problemId,
  }, revisionReadOptions);
}
