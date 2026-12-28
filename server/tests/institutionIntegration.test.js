import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { readConfig } from '../src/config/env.js';
import { User } from '../src/models/user.model.js';
import { Institution } from '../src/models/institution.model.js';
import { InstitutionMembership } from '../src/models/institutionMembership.model.js';
import { Batch } from '../src/models/batch.model.js';
import { BatchMembership } from '../src/models/batchMembership.model.js';
import { InstitutionalAudit } from '../src/models/institutionalAudit.model.js';
import { ensureInstitutionIndexes, models } from '../src/services/institutions/scope.js';
import { issueAccessToken } from '../src/services/token.service.js';
import { authEnvironment } from './helpers/authConfig.js';

const port = process.env.CODECAMPUS_TEST_MONGO_PORT;
const dbName = `codecampus_phase72_test_${new mongoose.Types.ObjectId()}`;
const config = readConfig({ ...authEnvironment, NODE_ENV: 'test', JUDGE_PROVIDER: 'disabled', JUDGE_ENABLED: 'false' });
const A = '/admin/institutions';
const C = '/coordinator/institutions';
const S = '/student/institutions';
const actors = {};
let app, disposable;
const call = (method, path, actor) => {
  const req = request(app)[method]('/api/v1' + path);
  return actor ? req.auth(issueAccessToken(config, actors[actor].id), { type: 'bearer' }) : req;
};
const createBody = (reference, name = 'Synthetic Engineering College') => ({ name, reference, verificationNote: 'Synthetic verified affiliation' });
const admin = (method, path, body) => {
  const req = call(method, A + path, 'admin');
  return body ? req.send(body) : req;
};
const student = (method, path, actor = 'studentA', body) => {
  const req = call(method, S + path, actor);
  return body ? req.send(body) : req;
};
const coordinator = (method, path, actor = 'coordinatorA', body) => {
  const req = call(method, C + path, actor);
  return body ? req.send(body) : req;
};
async function institution(reference, extra = {}) {
  return (await admin('post', '', { ...createBody(reference), ...extra }).expect(201)).body.data.institution;
}
async function assign(org, actor = 'coordinatorA') {
  return (await admin('post', `/${org.id}/coordinators`, { email: actors[actor].email, reason: 'Verified assignment' }).expect(201)).body.data.assignment;
}
async function ask(org, actor = 'studentA') {
  return (await student('post', '/membership-requests', actor, { reference: org.reference }).expect(201)).body.data.membership;
}
async function approve(org, membership) {
  return (await admin('patch', `/${org.id}/memberships/${membership.id}`,
    { version: membership.version, status: 'approved', reason: 'Verified membership' }).expect(200)).body.data.membership;
}
async function batch(org, name = 'AIML 2028', actor = 'coordinatorA') {
  return (await coordinator('post', `/${org.id}/batches`, actor, { name, academicYear: '2026-2027', graduationYear: 2028, department: 'AIML' })
    .expect(201)).body.data.batch;
}
async function setup() {
  const orgA = await institution('synthetic-a');
  const orgB = await institution('synthetic-b');
  const assignmentA = await assign(orgA);
  await assign(orgB, 'coordinatorB');
  const membershipA = await approve(orgA, await ask(orgA));
  const membershipB = await approve(orgB, await ask(orgB, 'studentB'));
  const batchA = await batch(orgA);
  const batchB = await batch(orgB, 'CSE 2028', 'coordinatorB');
  return { orgA, orgB, assignmentA, membershipA, membershipB, batchA, batchB };
}
const batchPath = (org, group) => `/${org.id}/batches/${group.id}`;
const add = (org, group, actor = 'studentA', coordinatorActor = 'coordinatorA') =>
  coordinator('post', batchPath(org, group) + '/students', coordinatorActor, { studentId: actors[actor].id });

describe.skipIf(!port)('Milestone 7.2 isolated institutional APIs', () => {
  beforeAll(async () => {
    if (!/^\d{4,5}$/.test(port) || Number(port) > 65535) throw new Error('Select a disposable loopback replica-set port');
    await mongoose.connect(`mongodb://127.0.0.1:${port}/?directConnection=true`, { dbName, serverSelectionTimeoutMS: 4000 });
    const hello = await mongoose.connection.db.admin().command({ hello: 1 });
    if (!hello.setName || !hello.isWritablePrimary) throw new Error('Require disposable writable primary');
    disposable = true;
    await Promise.all([User.createIndexes(), ensureInstitutionIndexes()]);
    for (const [name, role] of Object.entries({ admin: 'admin', coordinatorA: 'coordinator', coordinatorB: 'coordinator',
      studentA: 'student', studentB: 'student', unapproved: 'student' })) {
      actors[name] = await User.create({ fullName: `Synthetic ${name}`, email: `${name.toLowerCase()}@example.test`,
        passwordHash: 'SYNTHETIC-PRIVATE-HASH', role, college: 'Synthetic Engineering College' });
    }
  });
  beforeEach(async () => {
    app = createApp({ config, logger: { error: vi.fn() } });
    for (const model of models) await model.deleteMany({});
    await User.updateMany({}, { $set: { isActive: true }, $unset: { assessmentCoordination: 1 } });
    await User.deleteMany({ email: /^extra-/ });
  });
  afterAll(async () => {
    if (disposable && mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('creates institutions with a stable identity, unique references and optional AISHE codes', async () => {
    const org = await institution('example-a', { aisheCode: ' c-12345 ' });
    expect(org).toMatchObject({ reference: 'example-a', aisheCode: 'C-12345', status: 'active', version: 1 });
    await admin('post', '', createBody('example-a')).expect(409);
    await admin('post', '', { ...createBody('example-b'), aisheCode: 'C-12345' }).expect(409);
    await institution('example-b');
    await institution('example-c');
    const result = await admin('get', '?search=Engineering&limit=1&page=2').expect(200);
    expect(result.body.data.pagination).toMatchObject({ page: 2, limit: 1, totalItems: 3, totalPages: 3 });
    expect(result.headers['cache-control']).toBe('no-store');
    expect((await admin('get', `/${org.id}`).expect(200)).body.data.institution.verificationNote).toBe('Synthetic verified affiliation');
    const edited = (await admin('patch', `/${org.id}`, { version: 1, name: 'Renamed College', aisheCode: null }).expect(200)).body.data.institution;
    expect(edited).toMatchObject({ reference: 'example-a', name: 'Renamed College', version: 2 });
    expect(edited.aisheCode).toBeUndefined();
    await admin('patch', `/${org.id}`, { version: 1, name: 'Stale' }).expect(409);
    await institution('example-d', { aisheCode: 'C-12345' });
    expect(await InstitutionalAudit.countDocuments({ institutionId: org.id })).toBe(2);
  });

  it('enforces roles, strict validation, pagination and no profile-based approval', async () => {
    const org = await institution('example-a');
    for (const [actor, status] of [[null, 401], ['studentA', 403], ['coordinatorA', 403]]) {
      await call('get', A, actor).expect(status);
      await call('post', A, actor).send(createBody('forbidden')).expect(status);
    }
    await admin('get', '/not-an-id').expect(400);
    await admin('get', '?limit=26').expect(400);
    await admin('get', '?page=1&page=2').expect(400);
    await admin('get', '?search%5B%24ne%5D=x').expect(400);
    await admin('post', '', { ...createBody('injected'), createdBy: actors.studentA.id }).expect(400);
    expect((await student('get', '').expect(200)).body.data.items).toEqual([]);
    await student('get', `/${org.id}/batches`).expect(404);
    expect((await coordinator('get', '').expect(200)).body.data.items).toEqual([]);
    await coordinator('post', `/${org.id}/batches`, 'coordinatorA', { name: 'Forbidden' }).expect(404);
    await call('get', '/student/dashboard', 'studentA').expect(200);
  });

  it('assigns and revokes coordinators with live tokens, generation and idempotent create', async () => {
    const org = await institution('example-a');
    await admin('post', `/${org.id}/coordinators`, { email: actors.studentA.email, reason: 'Wrong role' }).expect(404);
    await admin('post', `/${org.id}/coordinators`, { email: 'missing@example.test', reason: 'Missing' }).expect(404);
    const assignment = await assign(org);
    const replay = (await admin('post', `/${org.id}/coordinators`, { email: actors.coordinatorA.email, reason: 'Replay' }).expect(200)).body.data.assignment;
    expect(replay).toMatchObject({ id: assignment.id, generation: 1, version: 1 });
    expect((await coordinator('get', '').expect(200)).body.data.items[0]).toMatchObject({ id: org.id });
    expect((await coordinator('get', '').expect(200)).text).not.toContain('verificationNote');
    const token = issueAccessToken(config, actors.coordinatorA.id);
    const revoke = (await admin('patch', `/${org.id}/coordinators/${actors.coordinatorA.id}`,
      { version: 1, status: 'revoked', reason: 'Revoked' }).expect(200)).body.data.assignment;
    expect(revoke).toMatchObject({ id: assignment.id, generation: 1, status: 'revoked', version: 2 });
    await request(app).get('/api/v1' + C + `/${org.id}/batches`).auth(token, { type: 'bearer' }).expect(404);
    await admin('post', `/${org.id}/coordinators`, { email: actors.coordinatorA.email, reason: 'Retry' }).expect(409);
    const approved = (await admin('patch', `/${org.id}/coordinators/${actors.coordinatorA.id}`,
      { version: 2, status: 'approved', reason: 'Verified again' }).expect(200)).body.data.assignment;
    expect(approved).toMatchObject({ id: assignment.id, generation: 2, version: 3 });
    expect(approved.revokedAt).not.toBeNull();
    await request(app).get('/api/v1' + C + `/${org.id}/batches`).auth(token, { type: 'bearer' }).expect(200);
    expect((await admin('get', `/${org.id}/coordinators?status=approved&search=coordinatora`).expect(200)).body.data.items).toHaveLength(1);
    expect(await InstitutionMembership.countDocuments({ institutionId: org.id })).toBe(1);
  });

  it('requests, rejects, approves and revokes student memberships and preserves history', async () => {
    const org = await institution('example-a');
    const pending = await ask(org);
    expect(pending).toMatchObject({ status: 'pending', generation: 0, version: 1, userId: actors.studentA.id });
    const repeat = (await student('post', '/membership-requests', 'studentA', { reference: org.reference }).expect(200)).body.data.membership;
    expect(repeat.id).toBe(pending.id);
    await student('get', `/${org.id}/batches`).expect(403);
    const rejected = (await admin('patch', `/${org.id}/memberships/${pending.id}`,
      { version: 1, status: 'rejected', reason: 'Private review rationale' }).expect(200)).body.data.membership;
    const own = await student('get', '').expect(200);
    expect(own.body.data.items[0]).toMatchObject({ status: 'rejected', message: 'Your membership request was rejected.' });
    expect(own.text).not.toContain('Private review rationale');
    const approved = await approve(org, rejected);
    expect(approved).toMatchObject({ id: pending.id, generation: 1, version: 3 });
    expect((await admin('get', `/${org.id}/memberships?status=approved`).expect(200)).body.data.items[0].email).toBe(actors.studentA.email);
    await admin('patch', `/${org.id}/memberships/${pending.id}`, { version: 3, status: 'rejected', reason: 'Invalid transition' }).expect(409);
    const revoked = (await admin('patch', `/${org.id}/memberships/${pending.id}`,
      { version: 3, status: 'revoked', reason: 'Revoked' }).expect(200)).body.data.membership;
    expect(revoked).toMatchObject({ generation: 1, version: 4 });
    await student('get', `/${org.id}/batches`).expect(403);
    const reapproved = await approve(org, revoked);
    expect(reapproved).toMatchObject({ id: pending.id, generation: 2, version: 5 });
    const stored = await InstitutionMembership.findById(pending.id);
    expect(stored.rejectedAt).not.toBeNull();
    expect(stored.revokedAt).not.toBeNull();
    expect(await InstitutionMembership.countDocuments({ userId: actors.studentA.id })).toBe(1);
    expect(await InstitutionalAudit.countDocuments({ resourceId: pending.id })).toBe(5);
  });

  it('suspends and restores institution access without deleting records', async () => {
    const { orgA, batchA } = await setup();
    await add(orgA, batchA).expect(201);
    const suspended = (await admin('patch', `/${orgA.id}`, { version: 1, status: 'suspended', reason: 'Review institution' }).expect(200)).body.data.institution;
    expect(suspended.suspendedAt).not.toBeNull();
    await coordinator('get', `/${orgA.id}/batches`).expect(404);
    expect((await coordinator('get', '').expect(200)).body.data.items).toEqual([]);
    await student('get', `/${orgA.id}/batches`).expect(403);
    await student('post', '/membership-requests', 'studentA', { reference: orgA.reference }).expect(404);
    expect((await student('get', '').expect(200)).body.data.items[0].batches).toEqual([]);
    await admin('get', `/${orgA.id}`).expect(200);
    await admin('patch', `/${orgA.id}`, { version: 2, status: 'active' }).expect(200);
    expect((await student('get', `/${orgA.id}/batches`).expect(200)).body.data.items).toHaveLength(1);
    expect(await BatchMembership.countDocuments({ batchId: batchA.id })).toBe(1);
  });

  it('lists and edits scoped batches, filters and archives while retaining rows', async () => {
    const { orgA, batchA } = await setup();
    await add(orgA, batchA).expect(201);
    await coordinator('post', `/${orgA.id}/batches`, 'coordinatorA', { name: '  aiml  2028 ' }).expect(409);
    await coordinator('post', `/${orgA.id}/batches`, 'coordinatorA', { name: 'Invalid', academicYear: '2026-2030' }).expect(400);
    await batch(orgA, 'Product Preparation');
    const list = await coordinator('get', `/${orgA.id}/batches?status=active&search=aiml&department=AIML&graduationYear=2028&limit=1`).expect(200);
    expect(list.body.data.items).toEqual([expect.objectContaining({ id: batchA.id, studentCount: 1 })]);
    expect(list.body.data.pagination.totalItems).toBe(1);
    const path = batchPath(orgA, batchA);
    await coordinator('patch', path, 'coordinatorA', { version: 1, department: null, academicYear: null, graduationYear: null }).expect(200);
    const archived = (await coordinator('patch', path, 'coordinatorA', { version: 2, status: 'archived', reason: 'Completed cohort' }).expect(200)).body.data.batch;
    expect(archived).toMatchObject({ status: 'archived', studentCount: 0, version: 3 });
    await coordinator('patch', path, 'coordinatorA', { version: 3, name: 'Changed' }).expect(409);
    await add(orgA, batchA).expect(409);
    const removed = (await coordinator('get', path + '/students?status=removed').expect(200)).body.data;
    expect(removed.items).toHaveLength(1);
    expect(removed.items[0].status).toBe('removed');
    expect((await student('get', `/${orgA.id}/batches`).expect(200)).body.data.items).toEqual([]);
    expect(await BatchMembership.countDocuments({ batchId: batchA.id })).toBe(1);
  });

  it('prevents duplicate starts of a membership across concurrent requests and preserves rejoining history', async () => {
    const { orgA, batchA, membershipA } = await setup();
    const replies = await Promise.all([add(orgA, batchA), add(orgA, batchA)]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 201]);
    const first = replies.find(({ status }) => status === 201).body.data.membership;
    expect(await BatchMembership.countDocuments({ batchId: batchA.id })).toBe(1);
    expect(await InstitutionalAudit.countDocuments({ action: 'batch-student-assigned', resourceId: first.batchMembershipId })).toBe(1);
    const path = batchPath(orgA, batchA) + '/students';
    const roster = await coordinator('get', path + '?status=active').expect(200);
    expect(roster.body.data.items).toEqual([expect.objectContaining({ studentId: actors.studentA.id, status: 'active' })]);
    expect(roster.text).not.toMatch(/email|SYNTHETIC-PRIVATE-HASH|membershipGeneration/);
    const removed = (await coordinator('patch', path + `/${actors.studentA.id}`, 'coordinatorA', { version: 1, status: 'removed' }).expect(200)).body.data.membership;
    expect(removed).toMatchObject({ batchMembershipId: first.batchMembershipId, status: 'removed', version: 2 });
    const rejoined = (await add(orgA, batchA).expect(200)).body.data.membership;
    expect(rejoined).toMatchObject({ batchMembershipId: first.batchMembershipId, status: 'active', version: 3 });
    const revoked = (await admin('patch', `/${orgA.id}/memberships/${membershipA.id}`, { version: membershipA.version, status: 'revoked', reason: 'No affiliation' }).expect(200)).body.data.membership;
    expect((await coordinator('get', path + '?status=active').expect(200)).body.data.items).toEqual([]);
    await add(orgA, batchA).expect(404);
    await approve(orgA, revoked);
    expect((await coordinator('get', batchPath(orgA, batchA)).expect(200)).body.data.batch.studentCount).toBe(0);
    await add(orgA, batchA).expect(200);
    const persisted = await BatchMembership.findById(first.batchMembershipId);
    expect(persisted).toMatchObject({ generation: 3, membershipGeneration: 2, version: 4 });
    expect(persisted.removedAt).not.toBeNull();
    expect((await student('get', '').expect(200)).body.data.items[0].batches).toEqual([{ id: batchA.id, name: batchA.name }]);
  });

  it('scopes every batch and student API, denies foreign and unapproved IDs, and avoids count leakage', async () => {
    const { orgA, orgB, batchA, batchB, membershipB } = await setup();
    await add(orgA, batchA).expect(201);
    await add(orgB, batchB, 'studentB', 'coordinatorB').expect(201);
    await coordinator('get', `/${orgB.id}/batches`).expect(404);
    await coordinator('get', `/${orgA.id}/batches/${batchB.id}`).expect(404);
    await coordinator('patch', `/${orgA.id}/batches/${batchB.id}`, 'coordinatorA', { version: 1, name: 'Forged' }).expect(404);
    await coordinator('get', `/${orgB.id}/students`).expect(404);
    await coordinator('get', `/${orgA.id}/students?batchId=${batchB.id}`).expect(404);
    await coordinator('get', `/${orgA.id}/batches/${batchB.id}/students`).expect(404);
    await add(orgA, batchB).expect(404);
    const foreign = await add(orgA, batchA, 'studentB').expect(404);
    const unapproved = await add(orgA, batchA, 'unapproved').expect(404);
    expect(foreign.body).toEqual(unapproved.body);
    await coordinator('patch', batchPath(orgA, batchA) + `/students/${actors.studentB.id}`, 'coordinatorA', { version: 1, status: 'removed' }).expect(404);
    await admin('patch', `/${orgA.id}/memberships/${membershipB.id}`, { version: 2, status: 'revoked', reason: 'Foreign' }).expect(404);
    const list = await coordinator('get', `/${orgA.id}/students`).expect(200);
    expect(list.body.data.pagination.totalItems).toBe(1);
    expect(list.body.data.items[0]).toMatchObject({ studentId: actors.studentA.id, batches: [{ id: batchA.id, name: batchA.name }] });
    expect(list.text).not.toMatch(/studentb|example\.test|password|SYNTHETIC-PRIVATE-HASH|verificationNote/i);
    expect((await coordinator('get', `/${orgA.id}/students?batchId=${batchA.id}&search=Synthetic`).expect(200)).body.data.items).toHaveLength(1);
    await student('get', `/${orgB.id}/batches`).expect(404);
    await call('get', C + `/${orgA.id}/students`, 'studentA').expect(403);
    await call('patch', A + `/${orgA.id}/memberships/${membershipB.id}`, 'coordinatorA').send({ status: 'approved', version: 2, reason: 'Escalate' }).expect(403);
    await call('post', S + '/membership-requests', 'coordinatorA').send({ reference: orgA.reference }).expect(403);
  });

  it('handles concurrent duplicate membership requests and coordinator assignments atomically', async () => {
    const org = await institution('example-a');
    const requests = await Promise.all([student('post', '/membership-requests', 'studentA', { reference: org.reference }),
      student('post', '/membership-requests', 'studentA', { reference: org.reference })]);
    expect(requests.map(({ status }) => status).sort()).toEqual([200, 201]);
    const assignments = await Promise.all([admin('post', `/${org.id}/coordinators`, { email: actors.coordinatorA.email, reason: 'Valid' }),
      admin('post', `/${org.id}/coordinators`, { email: actors.coordinatorA.email, reason: 'Valid' })]);
    expect(assignments.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect(await InstitutionMembership.countDocuments({ institutionId: org.id })).toBe(2);
    expect(await InstitutionalAudit.countDocuments({ institutionId: org.id })).toBe(3);
  });

  it('serializes cross-institution membership caps even with concurrent approvals', async () => {
    const orgs = [];
    const pending = [];
    for (let i = 0; i < 6; i++) {
      orgs.push(await institution(`org-${i}`));
      if (i < 4) await approve(orgs[i], await ask(orgs[i]));
      else pending.push(await ask(orgs[i]));
    }
    app = createApp({ config });
    const replies = await Promise.all(pending.map((row, i) => admin('patch', `/${orgs[i + 4].id}/memberships/${row.id}`,
      { version: 1, status: 'approved', reason: 'Concurrent approval' })));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await InstitutionMembership.countDocuments({ userId: actors.studentA.id, status: 'approved' })).toBe(5);
  });

  it('enforces pending-request and coordinator institution caps', async () => {
    const orgs = [];
    for (let i = 0; i < 6; i++) orgs.push(await institution(`cap-${i}`));
    for (const org of orgs.slice(0, 5)) await ask(org);
    await student('post', '/membership-requests', 'studentA', { reference: orgs[5].reference }).expect(409);
    for (const org of orgs.slice(0, 5)) await assign(org);
    await admin('post', `/${orgs[5].id}/coordinators`, { email: actors.coordinatorA.email, reason: 'Cap' }).expect(409);
  });

  it('serializes institution student capacity under concurrent approvals', async () => {
    const org = await institution('capacity');
    const extras = await User.insertMany(Array.from({ length: 199 }, (_, i) => ({
      fullName: `Synthetic extra ${i}`, email: `extra-${i}@example.test`, passwordHash: 'synthetic', role: 'student',
    })));
    await InstitutionMembership.insertMany(extras.map((user) => ({
      institutionId: org.id, userId: user._id, membershipRole: 'student', consentVersion: '1', status: 'approved',
      generation: 1, approvedAt: new Date(), approvedBy: actors.admin.id, decidedBy: actors.admin.id,
    })));
    const first = await ask(org);
    const second = await ask(org, 'studentB');
    const replies = await Promise.all([first, second].map((row) => admin('patch', `/${org.id}/memberships/${row.id}`,
      { version: 1, status: 'approved', reason: 'Capacity test' })));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await InstitutionMembership.countDocuments({ institutionId: org.id, status: 'approved' })).toBe(200);
  });

  it('enforces active batch and per-student batch limits while permitting valid rejoin', async () => {
    const org = await institution('capacity');
    await assign(org);
    const membership = await approve(org, await ask(org));
    const groups = await Batch.insertMany(Array.from({ length: 19 }, (_, i) => ({
      institutionId: org.id, name: `Synthetic batch ${i}`, normalizedName: `synthetic batch ${i}`,
      createdBy: actors.coordinatorA.id, updatedBy: actors.coordinatorA.id,
    })));
    const replies = await Promise.all(['AIML', 'CSE'].map((name) =>
      coordinator('post', `/${org.id}/batches`, 'coordinatorA', { name })));
    expect(replies.map(({ status }) => status).sort()).toEqual([201, 409]);
    await BatchMembership.insertMany(groups.slice(0, 9).map((group) => ({
      institutionId: org.id, batchId: group._id, studentId: actors.studentA.id, membershipId: membership.id,
      membershipGeneration: 1, assignedBy: actors.coordinatorA.id, joinedAt: new Date(),
    })));
    const joins = await Promise.all([add(org, { id: groups[9].id }), add(org, { id: groups[10].id })]);
    expect(joins.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await BatchMembership.countDocuments({ institutionId: org.id, studentId: actors.studentA.id })).toBe(10);
  });

  it('serializes revocation with batch assignment and applies current effective membership', async () => {
    const { orgA, batchA, membershipA } = await setup();
    const [assignment, revoke] = await Promise.all([
      add(orgA, batchA),
      admin('patch', `/${orgA.id}/memberships/${membershipA.id}`, { version: 2, status: 'revoked', reason: 'Concurrent revoke' }),
    ]);
    expect(revoke.status).toBe(200);
    expect([201, 404]).toContain(assignment.status);
    expect((await coordinator('get', batchPath(orgA, batchA)).expect(200)).body.data.batch.studentCount).toBe(0);
    await add(orgA, batchA).expect(404);
  });

  it('bounds account-level write rate without admitting invalid payloads', async () => {
    for (let i = 0; i < 15; i++) await admin('post', '', {}).expect(400);
    await admin('post', '', createBody('throttled')).expect(429);
    expect(await Institution.countDocuments()).toBe(0);
  });

  it('blocks inactive accounts and rejects stale role authorization', async () => {
    const { orgA, batchA } = await setup();
    await User.updateOne({ _id: actors.studentA.id }, { $set: { isActive: false } });
    await add(orgA, batchA).expect(404);
    expect((await coordinator('get', `/${orgA.id}/students`).expect(200)).body.data.items).toEqual([]);
    await student('get', '').expect(401);
    const token = issueAccessToken(config, actors.coordinatorA.id);
    await User.updateOne({ _id: actors.coordinatorA.id }, { $set: { role: 'student' } });
    try { await request(app).get('/api/v1' + C).auth(token, { type: 'bearer' }).expect(403); }
    finally { await User.updateOne({ _id: actors.coordinatorA.id }, { $set: { role: 'coordinator' } }); }
  });

  it('audits scope safely, computes institution activity and rolls back on audit failure', async () => {
    const { orgA, batchA } = await setup();
    await add(orgA, batchA).expect(201);
    const activity = await admin('get', `/${orgA.id}/activity`).expect(200);
    expect(activity.body.data).toMatchObject({ approvedStudentCount: 1, coordinatorCount: 1, activeBatchCount: 1 });
    const audit = await admin('get', `/${orgA.id}/audit?action=batch-student-assigned&limit=1`).expect(200);
    expect(audit.body.data.items).toHaveLength(1);
    expect(audit.text).not.toMatch(/reason|verificationNote|SYNTHETIC-PRIVATE-HASH/);
    const implementation = vi.spyOn(InstitutionalAudit, 'create').mockRejectedValueOnce(new Error('Injected audit write failure'));
    try { await coordinator('post', `/${orgA.id}/batches`, 'coordinatorA', { name: 'Rollback batch' }).expect(500); }
    finally { implementation.mockRestore(); }
    expect(await Batch.exists({ institutionId: orgA.id, name: 'Rollback batch' })).toBeNull();
    expect(await Batch.countDocuments({ institutionId: orgA.id })).toBe(1);
  });

  it('creates database uniqueness constraints and indexed scoped lookups', async () => {
    const { orgA, batchA } = await setup();
    await add(orgA, batchA).expect(201);
    for (const [model, key] of [
      [Institution, { reference: 1 }], [Institution, { aisheCode: 1 }],
      [InstitutionMembership, { institutionId: 1, userId: 1, membershipRole: 1 }],
      [Batch, { institutionId: 1, normalizedName: 1 }], [BatchMembership, { batchId: 1, studentId: 1 }],
    ]) {
      expect(await model.collection.indexes()).toEqual(expect.arrayContaining([expect.objectContaining({ key, unique: true })]));
    }
    const record = await BatchMembership.findOne({ batchId: batchA.id }).lean();
    const { _id, ...fields } = record;
    await expect(BatchMembership.create(fields)).rejects.toMatchObject({ code: 11000 });
    const lookups = [
      [InstitutionMembership, { userId: actors.coordinatorA._id, membershipRole: 'coordinator', status: 'approved', institutionId: new mongoose.Types.ObjectId(orgA.id) }, { userId: 1, membershipRole: 1, status: 1, institutionId: 1 }],
      [Batch, { institutionId: new mongoose.Types.ObjectId(orgA.id), status: 'active' }, { institutionId: 1, status: 1, normalizedName: 1, _id: 1 }],
      [BatchMembership, { institutionId: new mongoose.Types.ObjectId(orgA.id), batchId: new mongoose.Types.ObjectId(batchA.id), status: 'active' }, { institutionId: 1, batchId: 1, status: 1, studentId: 1 }],
    ];
    for (const [model, filter, index] of lookups) {
      const explain = await model.collection.find(filter).hint(index).explain('executionStats');
      expect(explain.executionStats.nReturned).toBe(1);
      expect(explain.executionStats.totalDocsExamined).toBe(1);
    }
  });
});
