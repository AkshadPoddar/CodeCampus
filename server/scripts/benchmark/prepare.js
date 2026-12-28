import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { User } from '../../src/models/user.model.js';
import { Problem } from '../../src/models/problem.model.js';
import { TestCase } from '../../src/models/testCase.model.js';
import { Execution } from '../../src/models/execution.model.js';
import { PlacementTrack } from '../../src/models/placementTrack.model.js';
import { StudentTrackEnrollment } from '../../src/models/studentTrackEnrollment.model.js';
import { RevisionSchedule } from '../../src/models/revisionSchedule.model.js';
import { DailyStudyPlan } from '../../src/models/dailyStudyPlan.model.js';
import { windowForDay } from '../../src/services/planning/calendar.js';
import { analyticsIndexes, createAnalyticsFixtures, analyticsNow } from '../../tests/helpers/coordinatorAnalyticsFixtures.js';
import { InstitutionMembership } from '../../src/models/institutionMembership.model.js';
import { Institution } from '../../src/models/institution.model.js';
import { InstitutionalAudit } from '../../src/models/institutionalAudit.model.js';
import { Batch } from '../../src/models/batch.model.js';
import { BatchMembership } from '../../src/models/batchMembership.model.js';
import { Assessment } from '../../src/models/assessment.model.js';
import { AssessmentRoster } from '../../src/models/assessmentRoster.model.js';
import { AssessmentAttempt } from '../../src/models/assessmentAttempt.model.js';
import { AssessmentResult } from '../../src/models/assessmentResult.model.js';
import { AssessmentProblemSnapshot } from '../../src/models/assessmentProblemSnapshot.model.js';
import { captureProblemSuites, verifiedSnapshot } from '../../src/services/assessments/snapshots.js';
import { scoreAttempt, rankResults } from '../../src/services/assessments/scoring.js';
import { budgetWindow } from '../../src/services/judge/budget.js';
import { createAssessment } from '../../src/services/assessments/authoring.js';
import { publishAssessment } from '../../src/services/assessments/lifecycle.js';
import { readConfig } from '../../src/config/env.js';
import { authEnvironment } from '../../tests/helpers/authConfig.js';
import { JudgeUsage } from '../../src/models/execution.model.js';

const evidence = path.resolve(process.argv[2] ?? '');
assert.match(path.basename(evidence), /^phase83-benchmark-a[0-9a-f]{10}$/);
assert.equal(path.dirname(evidence), path.resolve('.cache'));
const owner = JSON.parse((await readFile(path.join(evidence, 'ownership.json'), 'utf8')).replace(/^\uFEFF/, ''));
assert.equal(owner.evidence, evidence);
assert.equal(owner.port, 27984);
assert.equal(owner.set, 'phase83bench');
assert.equal(owner.data, path.resolve('.cache', `phase83-mongo-${owner.run}`));
const uri = 'mongodb://127.0.0.1:27984/?directConnection=true';
const seed = 'phase83-fixtures-v1';
const now = new Date('2026-12-28T16:00:00Z');
const day = 86400000;
const date = (days, ms = 0) => new Date(+now - days * day + ms);
let scenario;
const id = (key) => new mongoose.Types.ObjectId(createHash('sha256').update(`${seed}:${scenario}:${key}`).digest('hex').slice(0, 24));
const stamped = { createdAt: now, updatedAt: now };
const result = process.argv.length > 3 ? JSON.parse(await readFile(path.join(evidence, 'fixtures.json'), 'utf8')).scenarios : {};

async function verifyReplica() {
  const admin = mongoose.connection.db.admin();
  const hello = await admin.command({ hello: 1 });
  const { parsed } = await admin.command({ getCmdLineOpts: 1 });
  assert.equal(hello.isWritablePrimary, true);
  assert.equal(hello.setName, owner.set);
  assert.deepEqual(hello.hosts, ['127.0.0.1:27984']);
  assert.equal(parsed.net.bindIp, '127.0.0.1');
  assert.equal(parsed.net.port, owner.port);
  assert.equal(parsed.storage.dbPath, owner.data);
  assert.equal((await admin.command({ serverStatus: 1 })).pid, owner.pid);
}

async function run(name, prepare) {
  scenario = name;
  const dbName = `b83_${owner.run}_${name}`;
  await mongoose.connect(uri, { dbName, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 5000 });
  try {
    await verifyReplica();
    assert.equal(mongoose.connection.name, dbName);
    assert.equal((await mongoose.connection.db.listCollections().toArray()).length, 0, 'Require a fresh scenario database');
    const expected = await prepare();
    const collections = {};
    for (const { name: collection } of await mongoose.connection.db.listCollections().toArray()) {
      const coll = mongoose.connection.db.collection(collection);
      collections[collection] = { count: await coll.countDocuments(), indexes: await coll.listIndexes().toArray() };
    }
    result[name] = { dbName, expected, collections };
    await writeFile(path.join(evidence, 'fixtures.json'), JSON.stringify({ seed, now, scenarios: result }, null, 2));
    console.log(name, JSON.stringify(Object.fromEntries(Object.entries(collections).map(([key, value]) => [key, value.count]))));
  } finally { await mongoose.disconnect(); }
}

async function catalog(size, owners = ['student', 'foreign', 'empty']) {
  await Promise.all([User.createIndexes(), Problem.createIndexes(), TestCase.createIndexes(), Execution.createIndexes()]);
  const actors = Object.fromEntries(['admin', ...owners].map(name => [name, id(`user:${name}`)]));
  await User.insertMany(Object.entries(actors).map(([name, _id]) => ({ _id, fullName: `Synthetic ${name}`, email: `${name}@example.test`, role: name === 'admin' ? 'admin' : name === 'coordinator' ? 'coordinator' : 'student', passwordHash: 'synthetic-no-login', ...stamped })));
  const problems = await Problem.insertMany(Array.from({ length: size }, (_, i) => ({
    _id: id(`problem:${i}`), problemNumber: i + 1, slug: `bench-${i + 1}`, title: i % 5 === 0 ? 'Literal [match] tie' : `Synthetic problem ${i + 1}`,
    status: i >= size - 4 ? (i % 2 ? 'draft' : 'archived') : 'published', difficulty: ['easy', 'medium', 'hard'][i % 3], topics: [i % 2 ? 'arrays' : 'hashing'],
    description: 'Read an integer and print it unchanged.', inputFormat: 'An integer', outputFormat: 'The same integer', starterCode: { java: 'class Main {}' },
    publishedAt: date(90), revision: 1, createdBy: actors.admin, updatedBy: actors.admin, ...stamped,
  })));
  await TestCase.insertMany(problems.flatMap((problem, i) => ['sample', 'hidden'].map((visibility, j) => ({ _id: id(`case:${i}:${j}`), problemId: problem._id, order: j + 1, visibility, input: String(i + j), expectedOutput: String(i + j), ...stamped }))));
  assert.equal(await Problem.countDocuments(), size);
  assert.equal(await TestCase.countDocuments(), size * 2);
  return { actors, problems };
}

function execution(owner, problem, i, successOnly = false) {
  const key = `${owner}:${i}`;
  const completedAt = date(1 + i % 80, -i * 1000);
  const kind = successOnly ? 0 : i % 5;
  const success = kind !== 1 && kind !== 4;
  return { _id: id(`execution:${key}`), userId: owner, problemId: problem._id, problemNumber: problem.problemNumber, problemSlug: problem.slug,
    problemTitle: problem.title, difficulty: problem.difficulty, revision: 1, type: 'submission', operation: 'submission', provider: kind === 3 ? 'mock' : 'jdoodle',
    language: 'java', sourceCode: 'class Main {}', idempotencyKey: key, fingerprint: key, budgetKey: 'synthetic-history', windowEnd: completedAt, queueDeadline: completedAt,
    status: kind === 4 ? 'failed' : 'completed', verdict: ['accepted_output_based', 'wrong_answer_output_based', 'accepted', 'accepted_output_based', 'judge_error'][kind],
    gradingMethod: kind === 2 ? 'verified_execution' : 'output_based', countsForProgress: kind === 2, totalCases: 2, executedCases: kind === 4 ? 0 : 2,
    comparedCases: kind === 4 ? 0 : 2, matchedCases: success ? 2 : 0, verifiedCases: kind === 2 ? 2 : 0, reserved: 0,
    ...(kind === 4 ? { failureReason: 'provider_timeout' } : {}), createdAt: new Date(+completedAt - 1000), completedAt, updatedAt: completedAt };
}

async function history(size) {
  const { actors, problems } = await catalog(size);
  if (size === 252) {
    await Execution.insertMany([['student', 1200], ['foreign', 1500]].flatMap(([name, count]) => Array.from({ length: count }, (_, i) => execution(actors[name], problems[i % problems.length], i))));
    for (const [name, count] of [['student', 1200], ['foreign', 1500], ['empty', 0]]) assert.equal(await Execution.countDocuments({ userId: actors[name] }), count);
  }
  return { actors, published: Math.max(0, size - 4), problems: size, owned: size === 252 ? 1200 : 0, foreign: size === 252 ? 1500 : 0 };
}

async function tracks() {
  const { actors, problems } = await catalog(84);
  await Promise.all([PlacementTrack.createIndexes(), StudentTrackEnrollment.createIndexes()]);
  const modules = Array.from({ length: 4 }, (_, i) => ({ title: `Module ${i + 1}`, problems: problems.slice(i * 20, i * 20 + 20).map(p => ({ problemId: p._id, required: true })) }));
  const tracks = await PlacementTrack.insertMany(Array.from({ length: 300 }, (_, i) => ({ _id: id(`track:${i}`), title: `Synthetic track ${i}`, slug: `track-${i}`, status: 'published', version: 1, modules, createdBy: actors.admin, updatedBy: actors.admin, publishedAt: date(90), ...stamped })));
  const snapshots = modules.map((module, i) => ({ ...module, problems: problems.slice(i * 20, i * 20 + 20).map(p => ({ problemId: p._id, required: true, title: p.title, slug: p.slug, difficulty: p.difficulty, topics: p.topics })) }));
  const enrollments = await StudentTrackEnrollment.insertMany([['student', 201], ['foreign', 200]].flatMap(([name, count]) => tracks.slice(0, count).map((track, i) => ({ _id: id(`enrollment:${name}:${i}`), studentId: actors[name], trackId: track._id, enrolledTrackVersion: 1, curriculum: { title: track.title, slug: track.slug, modules: snapshots }, enrolledAt: date(85), ...stamped }))));
  await User.updateOne({ _id: actors.student }, { primaryEnrollmentId: enrollments[0]._id });
  await Execution.insertMany(['student', 'foreign'].flatMap(name => Array.from({ length: 602 }, (_, i) => execution(actors[name], problems[i % 80], i))));
  assert.equal(await PlacementTrack.countDocuments(), 300); assert.equal(await StudentTrackEnrollment.countDocuments(), 401); assert.equal(await Execution.countDocuments(), 1204);
  return { actors, primaryEnrollment: enrollments[0]._id, tracks: 300, curriculumSize: 80, enrollmentCounts: [201, 200], executionCounts: [602, 602] };
}

async function planner() {
  const { actors, problems } = await catalog(252);
  await Promise.all([RevisionSchedule.createIndexes(), DailyStudyPlan.createIndexes()]);
  const scheduledProblems = [...problems.slice(0, 120), problems[248], problems[250]];
  const executions = ['student', 'foreign'].flatMap(name => Array.from({ length: 922 }, (_, i) => execution(actors[name], scheduledProblems[i % 122], i, true)));
  await Execution.insertMany(executions);
  const origin = new Map();
  for (const row of executions) {
    const key = `${row.userId}:${row.problemId}`;
    if (!origin.has(key) || row.completedAt < origin.get(key).completedAt) origin.set(key, row);
  }
  await RevisionSchedule.insertMany([...origin.values()].map(row => ({ _id: id(`schedule:${row.userId}:${row.problemId}`), studentId: row.userId, problemId: row.problemId, originatingSubmissionId: row._id, firstCompletedAt: row.completedAt, nextReviewAt: new Date(+row.completedAt + day), ...stamped })));
  const plans = ['student', 'foreign'].flatMap(name => Array.from({ length: 30 }, (_, i) => {
    const localDate = date(i + 1).toISOString().slice(0, 10);
    const window = windowForDay('Asia/Kolkata', date(i + 1));
    return { _id: id(`plan:${name}:${i}`), studentId: actors[name], localDate, timezone: 'Asia/Kolkata', ...window, targets: { availableMinutes: 60, newProblems: 2, revisions: 3 }, preferenceSnapshot: {}, items: [{ problemId: problems[130 + i]._id, activityType: 'new-practice', source: 'foundation', reasons: ['Synthetic prior plan'], estimatedMinutes: [15, 30, 45][(130 + i) % 3], selectedAt: window.windowStartAt }], generatedAt: window.windowStartAt, ...stamped };
  }));
  await DailyStudyPlan.insertMany(plans);
  assert.equal(await RevisionSchedule.countDocuments(), 244); assert.equal(await Execution.countDocuments(), 1844); assert.equal(await DailyStudyPlan.countDocuments(), 60);
  return { actors, scheduleCount: 244, executionCount: 1844, priorPlanCount: 60 };
}

async function benchmarkAnalyticsIndexes() {
  await analyticsIndexes();
  // Existing lazy initialization is process-local. Recreate declared indexes when changing scenario databases.
  await Promise.all([Institution, InstitutionMembership, Batch, BatchMembership, InstitutionalAudit, Assessment, AssessmentProblemSnapshot, AssessmentRoster, AssessmentAttempt, AssessmentResult].map(model => model.createIndexes()));
}

async function coordinator(large, overflow = false) {
  await benchmarkAnalyticsIndexes();
  const fixture = await createAnalyticsFixtures();
  const additions = Array.from({ length: large ? (overflow ? 197 : 196) : 0 }, (_, i) => ({ _id: id(`cohort:${i}`), fullName: `Synthetic member ${i}`, email: `member-${i}@example.test`, role: 'student', isActive: true, passwordHash: 'synthetic' }));
  if (large) {
    await User.collection.insertMany(additions);
    await InstitutionMembership.collection.insertMany(additions.map(user => ({ _id: id(`membership:${user._id}`), institutionId: fixture.org._id, userId: user._id, membershipRole: 'student', status: 'approved', generation: 1, approvedAt: analyticsNow })));
    const rows = additions.slice(0, 196).flatMap(user => Array.from({ length: 10 }, (_, i) => execution(user._id, fixture.problems[i % 5], i, true)));
    await Execution.collection.insertMany(rows);
    await Execution.collection.insertMany(Array.from({ length: 600 }, (_, i) => execution(fixture.actors.foreign._id, fixture.problems[i % 5], i, true)));
    assert.equal(await Execution.countDocuments({ userId: { $in: additions.map(u => u._id) } }), 1960);
  }
  const members = await InstitutionMembership.find({ institutionId: fixture.org._id, membershipRole: 'student', status: 'approved' }).distinct('userId');
  assert.equal(await User.countDocuments({ _id: { $in: members }, isActive: true }), large ? (overflow ? 201 : 200) : 4);
  return { institution: fixture.org._id, actors: Object.fromEntries(Object.entries(fixture.actors).map(([key, actor]) => [key, actor._id])), batches: [fixture.batch._id, fixture.secondBatch._id], events: Object.fromEntries(Object.entries(fixture.events).map(([key, event]) => [key, event._id])), cohort: large ? (overflow ? 201 : 200) : 4, additionalPractice: large ? 1960 : 0, foreignDecoys: large ? 600 : 0 };
}

async function institutions() {
  const students = Array.from({ length: 21 }, (_, i) => `member-${i}`);
  const { actors, problems } = await catalog(30, ['coordinator', 'foreign', ...students]);
  await benchmarkAnalyticsIndexes();
  const orgs = await Institution.insertMany(['Primary', 'Foreign', 'Empty'].map(name => ({ _id: id(`institution:${name}`), name: `${name} Institute`, normalizedName: `${name.toLowerCase()} institute`, reference: `bench-${name.toLowerCase()}`, verifiedBy: actors.admin, verifiedAt: date(100), createdBy: actors.admin, updatedBy: actors.admin, verificationNote: 'Synthetic historical fixture', ...stamped })));
  const [org, foreignOrg] = orgs;
  const memberships = await InstitutionMembership.insertMany([['coordinator', org, 'coordinator'], ['foreign', foreignOrg, 'student'], ...students.map(name => [name, org, 'student']), ['member-0', foreignOrg, 'student']].map(([name, institution, role]) => ({ _id: id(`membership:${name}:${institution._id}`), institutionId: institution._id, userId: actors[name], membershipRole: role, status: name === 'member-20' ? 'revoked' : 'approved', generation: 1, approvedAt: date(100), approvedBy: actors.admin, ...(role === 'student' ? { consentVersion: '1' } : {}), ...(name === 'member-20' ? { revokedAt: date(1) } : {}), ...stamped })));
  const batches = await Batch.insertMany(['One', 'Two', 'Archived'].map((name, i) => ({ _id: id(`batch:${name}`), institutionId: org._id, name, normalizedName: name.toLowerCase(), status: i === 2 ? 'archived' : 'active', createdBy: actors.coordinator, updatedBy: actors.coordinator, ...stamped })));
  const member = name => memberships.find(row => String(row.userId) === String(actors[name]) && String(row.institutionId) === String(org._id));
  await BatchMembership.insertMany(students.flatMap((name, i) => batches.filter((_, j) => (i + j) % 3 !== 0).map(batch => ({ _id: id(`batch:${name}:${batch._id}`), institutionId: org._id, batchId: batch._id, studentId: actors[name], membershipId: member(name)._id, membershipGeneration: 1, assignedBy: actors.coordinator, joinedAt: date(90), ...stamped }))));
  const suites = await captureProblemSuites({ draftProblems: [{ problemId: problems[0]._id, points: 100 }] }, { submissionCases: 10, stdinBytes: 16384, outputBytes: 32768, sourceBytes: 32768 }, null);
  const { data, points } = suites[0];
  const snapshot = await AssessmentProblemSnapshot.create({ _id: id('snapshot'), ...data, createdAt: date(80) });
  const frozen = [{ problemId: data.problemId, snapshotId: snapshot._id, revision: data.revision, order: 1, points, caseCount: data.caseCount, sampleCount: 1, title: data.title, difficulty: data.difficulty, topics: data.topics }];
  await verifiedSnapshot(frozen[0], null);
  const events = {};
  for (const [name, mode, days, finalized, released] of [['ended', 'simulated', 6, false, false], ['finalized', 'simulated', 5, true, false], ['released', 'output-based-practice', 4, true, true]]) {
    const startAt = date(days), endAt = new Date(+startAt + 3600000);
    const provider = mode === 'simulated' ? 'mock' : 'jdoodle';
    const window = budgetWindow(provider, startAt);
    const event = await Assessment.create({ _id: id(`event:${name}`), institutionId: org._id, createdBy: actors.coordinator, updatedBy: actors.coordinator, title: `Synthetic ${name}`, status: 'published', startAt, endAt, durationMinutes: 30, eligibility: { policy: 'institution' }, problems: frozen, maximumScore: 100, problemCount: 1, eligibleCount: 20, participationLimit: 20, gradingMode: mode, resultVisibility: 'manual-release', leaderboardVisibility: 'after-release', publishedVersion: 1, publishedAt: date(days + 1), publishedBy: actors.coordinator, version: finalized ? 2 : 1, resultState: finalized ? 'finalized' : 'pending', ...(finalized ? { finalizedAt: endAt, finalizedBy: actors.coordinator } : {}), ...(released ? { releasedAt: endAt, releasedBy: actors.coordinator } : {}), budget: { provider, windowKey: window.key, windowEnd: window.end, totalHeldAtPublication: 40, perStudentWorstCredits: 2, policyVersion: '1', configurationFingerprint: 'synthetic-historical' }, ...stamped });
    const eventWithBudget = await Assessment.findById(event._id).select('+budget').lean();
    const rows = [];
    for (const [i, nameOfStudent] of [...students.slice(0, 19), 'member-20'].entries()) {
      const studentId = actors[nameOfStudent];
      const roster = await AssessmentRoster.create({ _id: id(`roster:${name}:${i}`), institutionId: org._id, assessmentId: event._id, studentId, membershipId: member(nameOfStudent)._id, membershipGeneration: 1, publishedVersion: 1, displayName: `Synthetic ${nameOfStudent}`, eligibilityPolicy: 'institution', qualifyingBatches: [], analyticsBatchIds: batches.filter((_, j) => j < 2 && (i+j)%3 !== 0).map(b => b._id), frozenAt: date(days + 1), budgetKey: window.key, holdInitial: 2, holdRemaining: 0, holdReleasedAt: endAt });
      const attempt = await AssessmentAttempt.create({ _id: id(`attempt:${name}:${i}`), institutionId: org._id, assessmentId: event._id, studentId, rosterId: roster._id, assessmentVersion: 1, gradingMode: mode, status: 'submitted', startedAt: startAt, deadlineAt: new Date(+startAt + 1800000), finishedAt: new Date(+startAt + 600000), closureReason: 'manual-finish', admissions: [{ snapshotId: snapshot._id, submissions: 1, sampleRuns: 0 }], ...stamped });
      const accepted = i % 2 === 0;
      const receivedAt = new Date(+startAt + 1000);
      const job = { ...execution(studentId, problems[0], i + days * 100, true), _id: id(`assessment-job:${name}:${i}`), provider, verdict: mode === 'simulated' ? (accepted ? 'accepted' : 'wrong_answer') : (accepted ? 'accepted_output_based' : 'wrong_answer_output_based'), gradingMethod: mode === 'simulated' ? 'verified_execution' : 'output_based', countsForProgress: false, passedCases: accepted ? 2 : 0, matchedCases: accepted ? 2 : 0, verifiedCases: mode === 'simulated' ? 2 : 0, createdAt: receivedAt, completedAt: new Date(+receivedAt + 100), assessmentContext: { institutionId: org._id, assessmentId: event._id, assessmentVersion: 1, attemptId: attempt._id, rosterId: roster._id, snapshotId: snapshot._id, receivedAt, admittedAt: receivedAt, gradingMode: mode, eligibleAtAdmission: true } };
      await Execution.create(job);
      rows.push(scoreAttempt(eventWithBudget, roster, attempt, [job], now));
    }
    const ranked = rankResults(rows);
    assert.equal(ranked.filter(r => r.rank === 1).length, 10);
    assert.equal(ranked.filter(r => r.rank === 11).length, 10);
    if (finalized) await AssessmentResult.insertMany(ranked.map(row => ({ _id: id(`result:${name}:${row.studentId}`), ...row, finalizedAt: endAt, createdAt: endAt })));
    assert.equal(await AssessmentRoster.countDocuments({ assessmentId: event._id }), 20);
    events[name] = { id: event._id, attempt: id(`attempt:${name}:0`), participants: 20, expectedRanks: [1, 11] };
  }
  const draft = await Assessment.create({ _id: id('draft'), institutionId: org._id, createdBy: actors.coordinator, updatedBy: actors.coordinator, title: 'Synthetic unpublished', resultVisibility: 'manual-release', leaderboardVisibility: 'hidden', ...stamped });
  return { actors, institution: org._id, foreignInstitution: foreignOrg._id, batches: batches.map(b => b._id), events, draft: draft._id };
}
async function assessmentQueue() {
  const studentNames = Array.from({ length: 4 }, (_, i) => `queue-${i}`);
  const { actors, problems } = await catalog(30, ['coordinator', ...studentNames]);
  await benchmarkAnalyticsIndexes();
  const org = await Institution.create({ _id: id('institution'), name: 'Synthetic queue institution', normalizedName: 'synthetic queue institution', reference: 'queue-institution', verifiedBy: actors.admin, verifiedAt: date(10), verificationNote: 'Synthetic', createdBy: actors.admin, updatedBy: actors.admin, ...stamped });
  await InstitutionMembership.insertMany(['coordinator', ...studentNames].map(name => ({ _id: id(`membership:${name}`), institutionId: org._id, userId: actors[name], membershipRole: name === 'coordinator' ? 'coordinator' : 'student', status: 'approved', generation: 1, approvedAt: date(10), approvedBy: actors.admin, ...(name === 'coordinator' ? {} : { consentVersion: '1' }), ...stamped })));
  const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', JUDGE_ENABLED: 'true', JUDGE_PROVIDER: 'mock', JUDGE_REQUEST_TIMEOUT_MS: '500', JUDGE_JOB_TIMEOUT_MS: '60000' });
  const coordinator = { id: String(actors.coordinator), role: 'coordinator' };
  const events = {};
  for (const [name, startAt] of [['open', new Date(+now - 300000)], ['upcoming', new Date(+now + day)]]) {
    const endAt = new Date(+startAt + 2 * 3600000);
    const draft = await createAssessment(coordinator, org.id, { title: `Synthetic ${name}`, instructions: 'Read and echo the integer.', startAt, endAt, durationMinutes: 30, problems: [{ problemId: problems[0].id, points: 100 }], eligibility: { policy: 'students', studentIds: studentNames.map(name => String(actors[name])), batchIds: [] }, participationLimit: 4, submissionsPerProblem: 1, sampleRunsPerProblem: 0 });
    const event = await publishAssessment(coordinator, org.id, draft.id, { version: draft.version }, config.judge, 'test', { clock: () => new Date(+startAt - 60000) });
    const roster = await AssessmentRoster.find({ assessmentId: event.id }).select('+holdRemaining').lean();
    assert.equal(roster.length, 4);
    assert.equal(roster.reduce((sum, row) => sum + row.holdRemaining, 0), 8);
    const window = budgetWindow('mock', startAt);
    assert.equal((await JudgeUsage.findById(window.key)).reserved, 8);
    events[name] = { id: event.id, startAt, endAt, participants: 4, reservedCredits: 8 };
  }
  return { actors, institution: org._id, events, clock: now, judge: config.judge };
}
for (const [name, prepare] of [['empty', () => history(0)], ['small', () => history(30)], ['history', () => history(252)], ['tracks', tracks], ['planner', planner], ['assessment_queue', assessmentQueue], ['institutions', institutions], ['coord_small', () => coordinator(false)], ['coord_large', () => coordinator(true)], ['coord_overflow', () => coordinator(true, true)], ['queue', () => catalog(30, Array.from({ length: 32 }, (_, i) => `queue-${i}`))]]) {
  if (process.argv.length === 3 || process.argv.slice(3).includes(name)) await run(name, prepare);
}
