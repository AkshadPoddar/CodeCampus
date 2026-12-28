import mongoose from 'mongoose';
import { problemLimits as limits } from '../constants/problemTopics.js';
import { Counter } from '../models/counter.model.js';
import { Problem } from '../models/problem.model.js';
import { TestCase } from '../models/testCase.model.js';
import { ApiError } from '../utils/ApiError.js';
import { progressForProblems } from './judge/read.js';
import {
  adminDetailFields, adminProblem, detailFields, problemSummary, publicProblem, sampleFields, summaryFields,
} from '../utils/problemSerializer.js';

const problemNotFound = () => new ApiError(404, 'Problem not found');
const projection = (fields) => Object.fromEntries(fields.map((field) => [field, 1]));
let indexes;

export function ensureProblemIndexes() {
  indexes ??= Promise.all([Problem.createIndexes(), TestCase.createIndexes()]).catch((error) => {
    indexes = undefined;
    throw error;
  });
  return indexes;
}

export async function allocateProblemNumber() {
  const filter = { _id: 'problemNumber' };
  const increment = { $inc: { value: 1 } };
  const options = { returnDocument: 'after' };
  let counter;
  try {
    counter = await Counter.findOneAndUpdate(filter, increment, { ...options, upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    // A concurrent first upsert may insert the singleton before this writer.
    counter = await Counter.findOneAndUpdate(filter, increment, options);
  }
  return counter.value;
}

function titleSlug(title, problemNumber) {
  const slug = title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, limits.slug).replace(/-+$/, '');
  if (slug === 'topics') return `topics-${problemNumber}`;
  return slug || `problem-${problemNumber}`;
}

export async function listProblems(query, administrator = false, studentId, { includeAssessmentReference = false } = {}) {
  const { search, difficulty, topic, status, sort, order, page, limit } = query;
  const filter = {};
  if (!administrator || status) filter.status = administrator ? status : 'published';
  if (search) filter.title = new RegExp(RegExp.escape(search), 'i');
  if (difficulty) filter.difficulty = difficulty;
  if (topic) filter.topics = topic;

  const direction = order === 'asc' ? 1 : -1;
  const sorting = { [sort]: direction, problemNumber: direction };
  const [documents, totalItems] = await Promise.all([
    Problem.find(filter)
      .select(administrator ? [...summaryFields, 'status', 'updatedAt', 'publishedAt'] : summaryFields)
      .sort(sorting).skip((page - 1) * limit).limit(limit).lean(),
    Problem.countDocuments(filter),
  ]);
  const totalPages = Math.ceil(totalItems / limit);
  const progress = studentId ? await progressForProblems(studentId, documents.map(({ _id }) => _id)) : null;
  return {
    items: documents.map((problem) => ({
      ...problemSummary(problem, administrator),
      ...(includeAssessmentReference && { id: String(problem._id) }),
      ...(progress && { progress: progress.get(String(problem._id)) ?? 'not_attempted' }),
    })),
    pagination: { page, limit, totalItems, totalPages, hasNextPage: page < totalPages, hasPreviousPage: page > 1 },
  };
}

export async function getPublishedProblem(slug, student = false) {
  return getProblemWithSamples({ slug, status: 'published' }, student);
}

export async function previewProblem(id) {
  return getProblemWithSamples({ _id: new mongoose.Types.ObjectId(id) });
}

async function getProblemWithSamples(filter, student = false) {
  const [problem] = await Problem.aggregate([
    { $match: filter },
    { $lookup: {
      from: TestCase.collection.name,
      localField: '_id',
      foreignField: 'problemId',
      pipeline: [
        { $match: { visibility: 'sample' } },
        { $sort: { order: 1 } },
        { $project: { ...projection(sampleFields), _id: student ? 1 : 0 } },
      ],
      as: 'sampleTestCases',
    } },
    { $project: {
      ...projection(detailFields.filter((field) => field !== 'starterCode')),
      'starterCode.java': 1, sampleTestCases: 1, _id: student ? 1 : 0, ...(student && { revision: 1 }),
    } },
  ]).readConcern('snapshot');
  if (!problem) throw problemNotFound();
  const result = publicProblem(problem);
  if (!student) return result;
  return {
    ...result, id: String(problem._id), revision: problem.revision ?? 0,
    sampleTestCases: result.sampleTestCases.map((item, index) => ({ ...item, id: String(problem.sampleTestCases[index]._id) })),
  };
}

export function publicationChecklist(problem, counts) {
  const checks = [
    ['title', 'Enter a title', problem.title.trim().length >= 2],
    ['description', 'Write a problem description', Boolean(problem.description.trim())],
    ['difficulty', 'Select a difficulty', Boolean(problem.difficulty)],
    ['topics', 'Select at least one topic', problem.topics.length > 0],
    ['inputFormat', 'Describe standard input', Boolean(problem.inputFormat.trim())],
    ['outputFormat', 'Describe standard output', Boolean(problem.outputFormat.trim())],
    ['constraints', 'Add at least one constraint', problem.constraints.some((item) => item.trim())],
    ['supportedLanguages', 'Enable Java', problem.supportedLanguages.includes('java')],
    ['starterCode.java', 'Add Java starter code with a Main class and main method',
      hasJavaEntryPoint(problem.starterCode.java)],
    ['timeLimitMs', 'Set a valid time limit', withinLimit(problem.timeLimitMs, limits.time)],
    ['memoryLimitMb', 'Set a valid memory limit', withinLimit(problem.memoryLimitMb, limits.memory)],
    ['sampleTestCases', `Add at least ${limits.minimumSamples} sample test cases (${counts.sample} added)`,
      counts.sample >= limits.minimumSamples],
    ['hiddenTestCases', `Add at least ${limits.minimumHidden} hidden test cases (${counts.hidden} added)`,
      counts.hidden >= limits.minimumHidden],
  ].map(([field, message, complete]) => ({ field, message, complete }));
  return { checks, counts, ready: checks.every(({ complete }) => complete) };
}

function withinLimit(value, [min, max]) {
  return Number.isInteger(value) && value >= min && value <= max;
}

function hasJavaEntryPoint(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, ' ');
  const mainClass = /\bclass\s+Main\b/.test(code);
  const mainMethod = /\b(?:public\s+static|static\s+public)\s+void\s+main\s*\(\s*(?:java\.lang\.)?String\s*(?:\[\s*\]\s*\w+|\.\.\.\s*\w+|\w+\s*\[\s*\])\s*\)/.test(code);
  return mainClass && mainMethod && !/\bpackage\s+[\w.]+\s*;/.test(code);
}

export async function caseCounts(problemId, session) {
  const counts = { sample: 0, hidden: 0 };
  const groups = await TestCase.aggregate([
    { $match: { problemId } },
    { $group: { _id: '$visibility', count: { $sum: 1 } } },
  ]).session(session ?? null);
  for (const { _id, count } of groups) counts[_id] = count;
  return counts;
}

export async function getAdminProblem(id) {
  const problem = await Problem.findById(id).select(adminDetailFields).lean();
  if (!problem) throw problemNotFound();
  return adminProblem(problem, publicationChecklist(problem, await caseCounts(problem._id)));
}

export function duplicateProblemError(error) {
  if (error.code !== 11000) return error;
  if (error.keyPattern?.slug) return new ApiError(409, 'A problem with this URL slug already exists. Choose a different title.');
  if (error.keyPattern?.seedKey) return new ApiError(409, 'A problem with this starter identifier already exists.');
  return new ApiError(409, 'A problem with this number already exists.');
}

export async function createDraft(input, administratorId) {
  await ensureProblemIndexes();
  const problemNumber = await allocateProblemNumber();
  try {
    const problem = await Problem.create({
      ...input, problemNumber, slug: titleSlug(input.title, problemNumber),
      createdBy: administratorId, updatedBy: administratorId,
    });
    return adminProblem(problem, publicationChecklist(problem, { sample: 0, hidden: 0 }));
  } catch (error) {
    throw duplicateProblemError(error);
  }
}

export async function changeProblem(id, allowedStatuses, fields, conflictMessage, session) {
  const problem = await Problem.findOneAndUpdate(
    { _id: id, status: { $in: allowedStatuses } },
    { $set: fields, $inc: { revision: 1 } },
    { returnDocument: 'after', runValidators: true, session },
  );
  if (problem) return problem;
  if (!await Problem.exists({ _id: id }).session(session ?? null)) throw problemNotFound();
  throw new ApiError(409, conflictMessage);
}

export async function updateDraft(id, fields, administratorId) {
  const problem = await changeProblem(id, ['draft'], { ...fields, updatedBy: administratorId }, 'Only drafts can be edited');
  return adminProblem(problem, publicationChecklist(problem, await caseCounts(problem._id)));
}

export function requirePublication(problem, counts) {
  const { ready, checks } = publicationChecklist(problem, counts);
  if (!ready) {
    const errors = checks.filter(({ complete }) => !complete).map(({ field, message }) => ({ field, message }));
    throw new ApiError(400, 'Complete the publication requirements', errors);
  }
}

export const problemTransitions = {
  publish: { from: ['draft'], to: 'published' },
  unpublish: { from: ['published'], to: 'draft' },
  archive: { from: ['draft', 'published'], to: 'archived' },
  restore: { from: ['archived'], to: 'draft' },
};

export async function transitionProblem(id, action, administratorId) {
  const { from, to } = problemTransitions[action];
  const message = `Cannot ${action} the problem in its current status`;
  if (action === 'publish') {
    return Problem.db.transaction(async (session) => {
      // This writes the same parent that case mutations lock, before reading any case counts.
      const problem = await changeProblem(id, from, {
        status: to, updatedBy: administratorId, publishedAt: new Date(),
      }, message, session);
      const counts = await caseCounts(problem._id, session);
      requirePublication(problem, counts);
      return adminProblem(problem, publicationChecklist(problem, counts));
    });
  }
  const problem = await changeProblem(id, from, { status: to, updatedBy: administratorId }, message);
  return adminProblem(problem, publicationChecklist(problem, await caseCounts(problem._id)));
}
