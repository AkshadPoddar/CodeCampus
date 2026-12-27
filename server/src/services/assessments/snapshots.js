import { createHash } from 'node:crypto';
import mongoose from 'mongoose';
import { Problem } from '../../models/problem.model.js';
import { TestCase } from '../../models/testCase.model.js';
import { AssessmentProblemSnapshot } from '../../models/assessmentProblemSnapshot.model.js';
import { assessmentPolicy as policy } from '../../constants/assessmentPolicy.js';
import { invalidConfiguration } from './authoring.js';
import { institutionError } from '../institutions/scope.js';

const issue = (message) => invalidConfiguration([{ field: 'problems', message }], 409);
const frozenFields = ['problemId', 'revision', 'statementVersion', 'testCaseVersion', 'problemNumber', 'title', 'slug',
  'difficulty', 'topics', 'description', 'constraints', 'inputFormat', 'outputFormat', 'starterCode', 'timeLimitMs',
  'memoryLimitMb', 'judgeMode', 'languages', 'sampleCases', 'hiddenCases', 'caseCount'];
export const contentUnavailable = () => institutionError(503, 'assessment_content_unavailable', 'Assessment problem content is unavailable.');

export async function verifiedSnapshot(problem, session) {
  const snapshot = await AssessmentProblemSnapshot.findOne({ _id: problem.snapshotId, problemId: problem.problemId, revision: problem.revision })
    .select('+digest +sampleCases +hiddenCases').session(session).lean();
  if (!snapshot || snapshot.caseCount !== problem.caseCount || !Array.isArray(snapshot.sampleCases) || !Array.isArray(snapshot.hiddenCases) ||
      snapshot.sampleCases.length !== problem.sampleCount || snapshot.sampleCases.length + snapshot.hiddenCases.length !== snapshot.caseCount) throw contentUnavailable();
  const content = Object.fromEntries(frozenFields.map((key) => [key, snapshot[key]]));
  if (createHash('sha256').update(JSON.stringify(content)).digest('hex') !== snapshot.digest) throw contentUnavailable();
  return snapshot;
}
const fields = (problem, cases) => {
  const revision = problem.revision ?? 0;
  const sampleCases = cases.filter(({ visibility }) => visibility === 'sample')
    .map(({ _id, order, input, expectedOutput, explanation }) => ({ caseId: _id, order, input, expectedOutput, explanation }));
  const hiddenCases = cases.filter(({ visibility }) => visibility === 'hidden')
    .map(({ _id, order, input, expectedOutput }) => ({ caseId: _id, order, input, expectedOutput }));
  return {
    problemId: problem._id, revision, statementVersion: revision, testCaseVersion: revision,
    problemNumber: problem.problemNumber, title: problem.title, slug: problem.slug, difficulty: problem.difficulty,
    topics: problem.topics, description: problem.description, constraints: problem.constraints,
    inputFormat: problem.inputFormat, outputFormat: problem.outputFormat, starterCode: { java: problem.starterCode.java },
    timeLimitMs: problem.timeLimitMs, memoryLimitMb: problem.memoryLimitMb, judgeMode: problem.judgeMode,
    languages: problem.supportedLanguages, sampleCases, hiddenCases, caseCount: cases.length,
  };
};

export async function captureProblemSuites(assessment, config, session, { lock = false } = {}) {
  const byId = new Map();
  // Lock the same parent document as the practice judge and all problem/case edits, without changing its revision.
  const sorted = assessment.draftProblems.map(({ problemId }) => String(problemId)).sort();
  for (const id of sorted) {
    const filter = { _id: id, status: 'published', supportedLanguages: 'java', judgeMode: 'stdio' };
    const query = lock
      ? Problem.findOneAndUpdate(filter, { $inc: { judgeAdmissions: 1 } }, { session, timestamps: false, returnDocument: 'after' })
      : Problem.findOne(filter).session(session);
    const problem = await query.select('+revision').lean();
    if (!problem) throw issue('A selected problem is unavailable');
    const limit = Math.min(config.submissionCases, policy.maxCases);
    const cases = await TestCase.find({ problemId: id }).sort({ order: 1 }).limit(limit + 1).session(session).lean();
    if (cases.length > limit || new Set(cases.map(({ order }) => order)).size !== cases.length ||
        !cases.some(({ visibility }) => visibility === 'sample') || !cases.some(({ visibility }) => visibility === 'hidden') ||
        cases.some(({ input, expectedOutput }) => typeof input !== 'string' || typeof expectedOutput !== 'string' ||
          Buffer.byteLength(input) > config.stdinBytes || Buffer.byteLength(expectedOutput) > config.outputBytes) ||
        typeof problem.starterCode?.java !== 'string' || Buffer.byteLength(problem.starterCode.java) > config.sourceBytes) {
      throw issue('A selected problem has an unavailable or incompatible test suite');
    }
    const data = fields(problem, cases);
    const digest = createHash('sha256').update(JSON.stringify(data)).digest('hex');
    if (mongoose.mongo.BSON.calculateObjectSize({ ...data, digest, _id: new mongoose.Types.ObjectId(), createdAt: new Date() }) > policy.maxSnapshotBytes) {
      throw issue('A selected problem exceeds the snapshot size limit');
    }
    byId.set(id, { ...data, digest });
  }
  return assessment.draftProblems.map(({ problemId, points }) => ({ data: byId.get(String(problemId)), points }));
}

export async function freezeSnapshots(suites, session) {
  const frozen = [];
  for (const [index, { data, points }] of suites.entries()) {
    const key = { problemId: data.problemId, revision: data.revision };
    let snapshot = await AssessmentProblemSnapshot.findOne(key).select('+digest +sampleCases +hiddenCases').session(session).lean();
    if (snapshot) {
      const captured = Object.fromEntries(Object.keys(data).filter((name) => name !== 'digest').map((name) => [name, snapshot[name]]));
      const storedDigest = createHash('sha256').update(JSON.stringify(captured)).digest('hex');
      if (snapshot.digest !== data.digest || snapshot.digest !== storedDigest) throw issue('A problem snapshot is inconsistent with its revision');
    }
    if (!snapshot) [snapshot] = await AssessmentProblemSnapshot.create([data], { session });
    frozen.push({ problemId: data.problemId, snapshotId: snapshot._id, revision: data.revision, order: index + 1,
      points, caseCount: data.caseCount, sampleCount: data.sampleCases.length, title: data.title, difficulty: data.difficulty, topics: data.topics });
  }
  return frozen;
}
