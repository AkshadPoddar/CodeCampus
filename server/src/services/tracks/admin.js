import { PlacementTrack } from '../../models/placementTrack.model.js';
import { Problem } from '../../models/problem.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { completeTrackBody, authoringFields } from '../../validators/placementTrack.validator.js';
import { paginated, publicProblemProjection, availableProblemMatch } from '../revisions/dto.js';

let indexes;
export function ensureTrackIndexes() {
  indexes ??= PlacementTrack.createIndexes().catch((error) => { indexes = undefined; throw error; });
  return indexes;
}
export const trackOrder = { title: 1, _id: 1 };
const notFound = () => new ApiError(404, 'Placement track not found');
const conflict = () => new ApiError(409, 'The track changed or its lifecycle does not permit this action. Reload and try again.');
export const trackFields = ['title', 'slug', 'description', 'category', 'companyLabel', 'difficulty', 'estimatedDurationDays'];
const pick = (record, keys) => Object.fromEntries(keys.map((key) => [key, record[key]]));
export const trackProblems = (track) => track.modules.flatMap(({ problems }) => problems);
export const independentPracticeNotice = 'Independent CodeCampus practice resource. No company affiliation or endorsement is implied.';
export function trackSummary(track) {
  const problems = trackProblems(track);
  const requiredProblemCount = problems.filter(({ required }) => required).length;
  return { id: String(track._id), ...pick(track, trackFields), version: track.version, moduleCount: track.modules.length,
    requiredProblemCount, optionalProblemCount: problems.length - requiredProblemCount, independentPracticeNotice };
}
export function trackFilter({ search, category, difficulty, status }) {
  return { ...(status && { status }), ...(search && { title: new RegExp(RegExp.escape(search), 'i') }),
    ...(category && { category }), ...(difficulty && { difficulty }) };
}
export async function readTrackProblems(tracks, session) {
  const ids = [...new Set(tracks.flatMap(trackProblems).map(({ problemId }) => String(problemId)))];
  const rows = await Problem.find({ _id: { $in: ids } }).select({ ...publicProblemProjection, status: 1, supportedLanguages: 1 })
    .session(session ?? null).maxTimeMS(4000).lean();
  return new Map(rows.map((row) => [String(row._id), row]));
}
export const available = (problem) => problem?.status === 'published' && problem.supportedLanguages?.includes('java');
export function publicMetadata(problem) {
  return problem ? { id: String(problem._id), ...pick(problem, Object.keys(publicProblemProjection)) } : null;
}
export function publicationIssues(track, problems) {
  const issues = [];
  const add = (field, message) => issues.push({ field, message });
  if (!track.description.trim()) add('description', 'Enter a description');
  if (!track.objectives.length) add('objectives', 'Add at least one objective');
  if (!track.modules.length) add('modules', 'Add at least one module');
  if (!trackProblems(track).some(({ required }) => required)) add('modules', 'Add at least one required problem');
  track.modules.forEach((module, index) => {
    if (!module.problems.length) add(`modules.${index}.problems`, 'Add at least one problem');
    module.problems.forEach(({ problemId }, position) => {
      if (!available(problems.get(String(problemId)))) add(`modules.${index}.problems.${position}.problemId`, 'Select an existing published Java problem');
    });
  });
  return issues;
}
export function trackDetail(track, problems, administrator = false) {
  return { ...trackSummary(track), prerequisites: track.prerequisites, objectives: track.objectives,
    modules: track.modules.map(({ title, description, problems: entries }) => ({ title, description,
      problems: entries.map(({ problemId, required }) => {
        const problem = problems.get(String(problemId));
        return { problemId: String(problemId), required, problem: administrator || available(problem) ? publicMetadata(problem) : null,
          availability: available(problem) ? 'available' : 'unavailable' };
      }) })),
    ...(administrator && { ...pick(track, ['status', 'editVersion', 'createdBy', 'updatedBy', 'createdAt', 'updatedAt', 'publishedAt']),
      publicationIssues: publicationIssues(track, problems) }) };
}
export async function getAdminTrack(id) {
  const track = await PlacementTrack.findById(id).lean();
  if (!track) throw notFound();
  return trackDetail(track, await readTrackProblems([track]), true);
}
export async function listTracks(query, administrator = false) {
  const { page, limit } = query;
  const filter = trackFilter(administrator ? query : { ...query, status: 'published' });
  const [rows, count] = await Promise.all([
    PlacementTrack.find(filter).select([...trackFields, 'version', 'modules.problems.required', ...(administrator ? ['status', 'editVersion', 'updatedAt'] : [])])
      .sort(trackOrder).skip((page - 1) * limit).limit(limit).maxTimeMS(4000).lean(),
    PlacementTrack.countDocuments(filter).maxTimeMS(4000),
  ]);
  return paginated(rows.map((track) => ({ ...trackSummary(track),
    ...(administrator && pick(track, ['status', 'editVersion', 'updatedAt'])) })), count, page, limit);
}
function normalizedAuthoring(track) {
  return completeTrackBody.parse({ ...pick(track, Object.keys(authoringFields)), slug: track.slug,
    modules: track.modules.map(({ title, description, problems }) => ({ title, description,
      problems: problems.map(({ problemId, required }) => ({ problemId: String(problemId), required })) })) });
}
async function requireReferences(track) {
  const problems = await readTrackProblems([track]);
  const missing = trackProblems(track).filter(({ problemId }) => !problems.has(String(problemId)));
  if (missing.length) throw new ApiError(400, 'Curriculum contains missing problems', [{ field: 'modules', message: 'Select existing problems' }]);
}
export async function createTrack(input, actor) {
  const fields = completeTrackBody.parse(input);
  await requireReferences(fields);
  await ensureTrackIndexes();
  try {
    const track = await PlacementTrack.create({ ...fields, createdBy: actor, updatedBy: actor });
    return getAdminTrack(track._id);
  } catch (error) {
    if (error.code === 11000) throw new ApiError(409, 'This track slug already exists');
    throw error;
  }
}
export async function updateTrack(id, { expectedVersion, ...input }, actor) {
  const track = await PlacementTrack.findById(id).lean();
  if (!track) throw notFound();
  if (track.status !== 'draft' || track.editVersion !== expectedVersion || expectedVersion === Number.MAX_SAFE_INTEGER) throw conflict();
  const { slug, ...fields } = normalizedAuthoring({ ...track, ...input });
  await requireReferences(fields);
  const result = await PlacementTrack.findOneAndUpdate({ _id: id, status: 'draft', editVersion: expectedVersion },
    { $set: { ...fields, updatedBy: actor }, $inc: { editVersion: 1 } }, { returnDocument: 'after' }).lean();
  if (!result) throw conflict();
  return trackDetail(result, await readTrackProblems([result]), true);
}
export async function lockPublishedProblems(track, session) {
  const problems = await readTrackProblems([track], session);
  const issues = publicationIssues(track, problems);
  if (issues.length) throw new ApiError(400, 'Complete the publication requirements', issues);
  // Write the same parent documents as existing problem lifecycle operations, without changing judge revision.
  const writes = [...problems.keys()].sort().map((id) => ({ updateOne: {
    filter: { _id: id, ...availableProblemMatch }, update: { $inc: { trackCoordination: 1 } }, timestamps: false,
  } }));
  const result = await Problem.bulkWrite(writes, { session, ordered: true });
  if (result.matchedCount !== writes.length) throw conflict();
  return problems;
}
const transitions = { publish: ['draft'], revise: ['published'], archive: ['draft', 'published'] };
export async function transitionTrack(id, action, expectedVersion, actor) {
  await ensureTrackIndexes();
  return PlacementTrack.db.transaction(async (session) => {
    const track = await PlacementTrack.findById(id).session(session).lean();
    if (!track) throw notFound();
    if (!transitions[action].includes(track.status) || track.editVersion !== expectedVersion || expectedVersion === Number.MAX_SAFE_INTEGER
      || (action === 'publish' && track.version === Number.MAX_SAFE_INTEGER)) throw conflict();
    const status = { publish: 'published', revise: 'draft', archive: 'archived' }[action];
    if (action === 'publish') normalizedAuthoring(track);
    const updated = await PlacementTrack.findOneAndUpdate({ _id: id, status: track.status, editVersion: expectedVersion },
      { $set: { status, updatedBy: actor, ...(action === 'publish' && { publishedAt: new Date() }) },
        $inc: { editVersion: 1, ...(action === 'publish' && { version: 1 }) } },
      { session, returnDocument: 'after' }).lean();
    if (!updated) throw conflict();
    const problems = action === 'publish' ? await lockPublishedProblems(track, session) : await readTrackProblems([track], session);
    return trackDetail(updated, problems, true);
  }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, timeoutMS: 10000 });
}
