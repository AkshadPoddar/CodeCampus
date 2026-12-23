import mongoose from 'mongoose';
import { PlacementTrack } from '../../models/placementTrack.model.js';
import { StudentTrackEnrollment } from '../../models/studentTrackEnrollment.model.js';
import { User } from '../../models/user.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { resolveCalendar } from '../planning/calendar.js';
import { readFirstCompletions } from '../revisions/completions.js';
import { paginated } from '../revisions/dto.js';
import { available, independentPracticeNotice, readTrackProblems, trackDetail, trackFields, trackProblems } from './admin.js';

let indexes;
export function ensureEnrollmentIndexes() {
  indexes ??= StudentTrackEnrollment.createIndexes().catch((error) => { indexes = undefined; throw error; });
  return indexes;
}
const transactionOptions = { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, timeoutMS: 10000 };
const notFound = () => new ApiError(404, 'Placement track enrollment not found');
const conflict = () => new ApiError(409, 'Enrollment changed or the requested state conflicts. Reload and try again.');
const select = (document, keys) => Object.fromEntries(keys.map((key) => [key, document[key]]));
export async function readPublishedTrack(slug) {
  const track = await PlacementTrack.findOne({ slug, status: 'published' }).lean();
  if (!track) throw new ApiError(404, 'Placement track not found');
  return trackDetail(track, await readTrackProblems([track]));
}
export async function readStudentPlanningProfile(studentId, session = null) {
  const student = await User.collection.findOne({ _id: new mongoose.Types.ObjectId(studentId), role: 'student', isActive: true },
    { session: session ?? undefined, projection: { primaryEnrollmentId: 1, practicePreferences: 1, planningCalendar: 1 }, maxTimeMS: 4000 });
  if (!student) throw new ApiError(401, 'Active student account required');
  return student;
}
function validateTarget(date, student, now) {
  if (date !== null && date < resolveCalendar(student, now).localDate) {
    throw new ApiError(400, 'Target completion date must be today or later', [{ field: 'targetCompletionDate', message: 'Choose today or a future date' }]);
  }
}
function snapshot(track, problems) {
  return { ...select(track, [...trackFields, 'prerequisites', 'objectives']), modules: track.modules.map((module) => ({
    title: module.title, description: module.description, problems: module.problems.map(({ problemId, required }) => {
      const problem = problems.get(String(problemId));
      if (!problem) throw new ApiError(409, 'A curriculum problem is missing. Contact an administrator.');
      return { problemId, required, ...select(problem, ['slug', 'title', 'difficulty', 'topics']) };
    }),
  })) };
}
export function completionMap(rows) {
  return new Map(rows.map(({ _id, first }) => [String(_id), first.completedAt]));
}
export function progressCounts(problems, completions) {
  const required = problems.filter(({ required }) => required);
  const optional = problems.filter(({ required }) => !required);
  const count = (items) => items.filter(({ problemId }) => completions.has(String(problemId))).length;
  const requiredCompleted = count(required);
  return { requiredTotal: required.length, requiredCompleted,
    requiredPercentage: required.length ? Math.round(1000 * requiredCompleted / required.length) / 10 : null,
    optionalTotal: optional.length, optionalCompleted: count(optional) };
}
export function enrollmentProgress(enrollment, completions) {
  const problems = trackProblems(enrollment.curriculum);
  const totals = progressCounts(problems, completions);
  const met = totals.requiredTotal > 0 && totals.requiredTotal === totals.requiredCompleted;
  const requirementsMetAt = met ? new Date(Math.max(...problems.filter(({ required }) => required)
    .map(({ problemId }) => completions.get(String(problemId)).getTime()))) : null;
  return { ...totals, requirementsMetAt, completedAt: met ? new Date(Math.max(requirementsMetAt.getTime(), enrollment.enrolledAt.getTime())) : null,
    modules: enrollment.curriculum.modules.map(({ problems }, index) => ({ index, ...progressCounts(problems, completions) })) };
}
export async function enrollmentViews(studentId, enrollments, now = new Date()) {
  if (!enrollments.length) return [];
  const curricula = enrollments.map(({ curriculum }) => curriculum);
  const ids = [...new Map(curricula.flatMap(trackProblems).map(({ problemId }) => [String(problemId), problemId])).values()];
  const [student, problems, rows] = await Promise.all([
    readStudentPlanningProfile(studentId), readTrackProblems(curricula), readFirstCompletions(studentId, ids, now),
  ]);
  const completions = completionMap(rows);
  return enrollments.map((enrollment) => ({ id: String(enrollment._id),
    ...select(enrollment, ['trackId', 'enrolledTrackVersion', 'enrolledAt', 'status', 'targetCompletionDate', 'version']),
    isPrimary: String(student.primaryEnrollmentId) === String(enrollment._id),
    curriculum: { ...select(enrollment.curriculum, [...trackFields, 'prerequisites', 'objectives']), independentPracticeNotice,
      modules: enrollment.curriculum.modules.map(({ title, description, problems: entries }) => ({ title, description,
        problems: entries.map((entry) => ({ ...select(entry, ['problemId', 'required', 'slug', 'title', 'difficulty', 'topics']),
          availability: available(problems.get(String(entry.problemId))) ? 'available' : 'unavailable' })),
      })) }, progress: enrollmentProgress(enrollment, completions) }));
}
export async function enrollmentView(studentId, enrollment, now) {
  return (await enrollmentViews(studentId, [enrollment], now))[0];
}
export async function readEnrollment(studentId, trackId) {
  const enrollment = await StudentTrackEnrollment.findOne({ studentId, trackId }).lean();
  if (!enrollment) throw notFound();
  return enrollmentView(studentId, enrollment);
}
export async function listEnrollments(studentId, { status, page, limit }) {
  const filter = { studentId, ...(status && { status }) };
  const [rows, count] = await Promise.all([
    StudentTrackEnrollment.find(filter).sort({ enrolledAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).maxTimeMS(4000).lean(),
    StudentTrackEnrollment.countDocuments(filter).maxTimeMS(4000),
  ]);
  return paginated(await enrollmentViews(studentId, rows), count, page, limit);
}
export async function enrollStudent(studentId, trackId, { targetCompletionDate }, clock = () => new Date()) {
  await ensureEnrollmentIndexes();
  let result;
  try {
    result = await StudentTrackEnrollment.db.transaction(async (session) => {
      const student = await readStudentPlanningProfile(studentId, session);
      const existing = await StudentTrackEnrollment.findOne({ studentId, trackId }).session(session).lean();
      if (existing) return { created: false, enrollment: existing };
      const now = clock();
      validateTarget(targetCompletionDate, student, now);
      const track = await PlacementTrack.findOne({ _id: trackId, status: 'published' }).session(session).lean();
      if (!track) throw new ApiError(404, 'Placement track not found');
      // Coordinate against every lifecycle transition without changing the authoring version or timestamp.
      const locked = await PlacementTrack.updateOne({ _id: trackId, status: 'published', version: track.version, editVersion: track.editVersion },
        { $inc: { coordination: 1 } }, { session, timestamps: false });
      if (!locked.matchedCount) throw conflict();
      const curriculum = snapshot(track, await readTrackProblems([track], session));
      const [enrollment] = await StudentTrackEnrollment.create([{ studentId, trackId, curriculum,
        enrolledTrackVersion: track.version, enrolledAt: now, targetCompletionDate }], { session });
      return { created: true, enrollment: enrollment.toObject() };
    }, transactionOptions);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const enrollment = await StudentTrackEnrollment.findOne({ studentId, trackId }).lean();
    if (!enrollment) throw error;
    result = { created: false, enrollment };
  }
  return { created: result.created, enrollment: await enrollmentView(studentId, result.enrollment, clock()) };
}
export async function updateEnrollment(studentId, trackId, { expectedVersion, primary, ...fields }, clock = () => new Date()) {
  const updated = await StudentTrackEnrollment.db.transaction(async (session) => {
    const student = await readStudentPlanningProfile(studentId, session);
    const enrollment = await StudentTrackEnrollment.findOne({ studentId, trackId }).session(session).lean();
    if (!enrollment) throw notFound();
    if (enrollment.version !== expectedVersion || expectedVersion === Number.MAX_SAFE_INTEGER) throw conflict();
    const status = fields.status ?? enrollment.status;
    if (primary === true && status !== 'active') throw conflict();
    if (fields.targetCompletionDate !== undefined) validateTarget(fields.targetCompletionDate, student, clock());
    const result = await StudentTrackEnrollment.findOneAndUpdate({ _id: enrollment._id, studentId, version: expectedVersion },
      { $set: fields, $inc: { version: 1 } }, { session, returnDocument: 'after' }).lean();
    if (!result) throw conflict();
    if (primary === true || (String(student.primaryEnrollmentId) === String(enrollment._id) && (primary === false || status !== 'active'))) {
      const pointer = primary === true ? enrollment._id : null;
      await User.updateOne({ _id: studentId, isActive: true, role: 'student' }, { $set: { primaryEnrollmentId: pointer } }, { session });
    }
    return result;
  }, transactionOptions);
  return enrollmentView(studentId, updated, clock());
}
