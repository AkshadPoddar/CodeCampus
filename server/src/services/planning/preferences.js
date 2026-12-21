import { PlacementTrack } from '../../models/placementTrack.model.js';
import { User } from '../../models/user.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { preferencesBody } from '../../validators/planning.validator.js';
import { readStudentPlanningProfile } from '../tracks/enrollments.js';
import { effectivePreferences, requestTimezone, resolveCalendar } from './calendar.js';

export function preferencesView(student, calendar) {
  return { ...effectivePreferences(student, calendar), primaryEnrollmentId: student.primaryEnrollmentId ?? null,
    pendingTimezone: calendar.pendingTimezone ?? null, effectiveAt: calendar.effectiveAt ?? null };
}
export async function getPreferences(studentId, now = new Date()) {
  const student = await readStudentPlanningProfile(studentId);
  return preferencesView(student, resolveCalendar(student, now));
}
export async function updatePreferences(studentId, { expectedVersion, timezone, ...input }, clock = () => new Date()) {
  return User.db.transaction(async (session) => {
    const student = await readStudentPlanningProfile(studentId, session);
    const calendar = resolveCalendar(student, clock());
    const current = effectivePreferences(student, calendar);
    if (current.version !== expectedVersion || expectedVersion === Number.MAX_SAFE_INTEGER) throw new ApiError(409, 'Practice preferences changed. Reload and try again.');
    const next = requestTimezone(calendar, timezone);
    const preferences = preferencesBody.parse({ ...current, ...input, timezone: next.timezone, version: expectedVersion + 1 });
    if (input.placementInterests !== undefined) {
      const count = await PlacementTrack.countDocuments({ slug: { $in: preferences.placementInterests }, status: 'published' }).session(session);
      if (count !== preferences.placementInterests.length) throw new ApiError(400, 'Select currently published placement tracks', [{ field: 'placementInterests', message: 'One or more tracks are unavailable' }]);
    }
    const versionMatch = expectedVersion === 0 ? { $or: [{ 'practicePreferences.version': 0 }, { 'practicePreferences.version': { $exists: false } }] }
      : { 'practicePreferences.version': expectedVersion };
    const result = await User.updateOne({ _id: studentId, role: 'student', isActive: true, ...versionMatch },
      { $set: { practicePreferences: preferences, planningCalendar: next } }, { session, runValidators: true });
    if (!result.matchedCount) throw new ApiError(409, 'Practice preferences changed. Reload and try again.');
    return preferencesView({ ...student, practicePreferences: preferences }, next);
  }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, timeoutMS: 10000 });
}
