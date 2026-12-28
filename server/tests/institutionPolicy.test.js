import { describe, expect, it } from 'vitest';
import { normalizeInstitutionName, consecutiveAcademicYear, membershipTransitions } from '../src/constants/institutionPolicy.js';
import * as schema from '../src/validators/institution.validator.js';

const institution = { name: 'Example College', reference: 'example-college', verificationNote: 'Checked affiliation' };
describe('Institutional validation and lifecycle policies', () => {
  it('normalizes names consistently without treating them as institutional identities', () => {
    expect(normalizeInstitutionName('  Ｃollege   of Engineering  ')).toBe('college of engineering');
    expect(schema.createInstitutionBody.parse({ ...institution, aisheCode: ' c-12345 ' }).aisheCode).toBe('C-12345');
    expect(schema.createInstitutionBody.safeParse({ ...institution, reference: 'Example College' }).success).toBe(false);
    expect(schema.createInstitutionBody.safeParse({ ...institution, status: 'active' }).success).toBe(false);
  });
  it.each([
    { name: 'x' }, { name: 'a'.repeat(121) }, { reference: 'ab' }, { reference: 'a'.repeat(81) },
    { description: 'a'.repeat(2001) }, { verificationNote: '' }, { aisheCode: 'A' },
  ])('rejects invalid institution input %j', (override) => {
    expect(schema.createInstitutionBody.safeParse({ ...institution, ...override }).success).toBe(false);
  });
  it('requires a version, editable field and suspension reason', () => {
    for (const input of [{ version: 1 }, { version: 0, name: 'Changed' }, { version: 1, status: 'suspended' },
      { version: 1, reference: 'changed' }, { version: 1, reason: 'only reason' }]) {
      expect(schema.updateInstitutionBody.safeParse(input).success).toBe(false);
    }
    expect(schema.updateInstitutionBody.safeParse({ version: 1, aisheCode: null }).success).toBe(true);
    expect(schema.updateInstitutionBody.safeParse({ version: 1, status: 'suspended', reason: 'Review affiliation' }).success).toBe(true);
  });
  it('validates academic year and graduation year', () => {
    expect(consecutiveAcademicYear('2026-2027')).toBe(true);
    expect(consecutiveAcademicYear('2026-2028')).toBe(false);
    expect(schema.createBatchBody.safeParse({ name: 'Batch', academicYear: '2026-2025' }).success).toBe(false);
    expect(schema.createBatchBody.safeParse({ name: 'Batch', graduationYear: 2101 }).success).toBe(false);
    expect(schema.updateBatchBody.safeParse({ version: 1, department: null, academicYear: null, graduationYear: null }).success).toBe(true);
    expect(schema.updateBatchBody.safeParse({ version: 1, status: 'active' }).success).toBe(false);
  });
  it.each([{ page: '0' }, { page: '1001' }, { limit: '26' }, { limit: ['1', '2'] }, { search: 'a' },
    { search: { $ne: '' } }, { status: 'deleted' }, { role: 'admin' }])('rejects invalid list query %j', (query) => {
    expect(schema.institutionQuery.safeParse(query).success).toBe(false);
  });
  it('requires explicit date offsets and bounded date ranges', () => {
    expect(schema.auditQuery.safeParse({ from: '2026-01-01T00:00:00' }).success).toBe(false);
    expect(schema.auditQuery.safeParse({ from: '2026-01-01T00:00:00Z', to: '2026-05-01T00:00:00Z' }).success).toBe(false);
    expect(schema.auditQuery.safeParse({ from: '2026-12-01T10:00:00+05:30', to: '2026-12-02T10:00:00+05:30' }).success).toBe(true);
  });
  it('exposes only approved state transitions', () => {
    expect(membershipTransitions.student).toEqual({
      pending: ['approved', 'rejected'], approved: ['revoked'], rejected: ['approved'], revoked: ['approved'],
    });
    expect(membershipTransitions.coordinator).toEqual({ approved: ['revoked'], revoked: ['approved'] });
    expect(schema.requestMembershipBody.safeParse({ reference: 'example-college', status: 'approved' }).success).toBe(false);
    expect(schema.assignStudentBody.safeParse({ studentId: '000000000000000000000001', institutionId: '000000000000000000000002' }).success).toBe(false);
  });
});
