# Milestone 7.2 — Institutional and batch management

The backend implements the institution, coordinator assignment, student approval and batch contracts in [PHASE_7_CONTRACTS.md](PHASE_7_CONTRACTS.md). The [December 24 final acceptance audit](MILESTONE_7_2_AUDIT.md) records PASS for the mandatory milestone criteria and outstanding manual follow-ups. Later assessment, results, coordinator analytics and frontend milestones remain pending approval.

## Architecture and lifecycle

The registration picker stores optional college-name text. An existing student can practice independently. A verified Institution has an immutable platform reference and optional administrator-confirmed AISHE code. A student requests the exact institution reference. An administrator verifies the affiliation and explicitly approves membership. Administrator-controlled InstitutionMembership records represent both coordinator assignments and student relationships. A coordinator must have an active account with the current coordinator role and an approved relationship to an active institution.

| Record | Lifecycle |
| --- | --- |
| Institution | active → suspended → active. Suspension blocks scoped access; admin history remains available. |
| Student membership | pending → approved/rejected; approved → revoked; rejected/revoked → approved after admin verification. |
| Coordinator assignment | Administrator approval → revoked → explicit reapproval. |
| Batch | active → archived (terminal). Edits and membership mutations on an archived batch are rejected. |
| Batch membership | active → removed → explicit rejoin while eligible. |

Approval increments the institutional membership generation. Batch membership records the original approval generation. Revocation invalidates old batch assignments immediately. Reapproval requires explicit reassignment to reactivate the historical batch row. Batch membership has a separate generation that increments on its reactivation and will support future assessment eligibility. History remains in the same relationship documents and append-only audit.

```mermaid
flowchart TD
  U[Active authenticated User] --> A[Global role]
  A --> I[Active verified Institution]
  I --> M[Approved institutional membership]
  M --> B[Active institution-owned Batch]
  B --> G[Batch membership references current approval generation]
  G --> P[Effective authorized batch membership]
```

An institution coordination write serializes scoped approvals, assignments, archive and suspension in a MongoDB snapshot transaction. Membership mutations also write a private counter on the target User before checking cross-institution caps. Unique indexes, conditional versions and scoped lookups prevent duplicates and stale writes; audit and mutation commit together. A failure during audit insertion rolls back the business mutation. Reads use consistent snapshots and field projections. A request seeing the pre-revocation snapshot can complete; subsequent requests observe the revoked relationship. Coordinator access always checks the current assignment and institution, even with an existing valid token. The [permission matrix](PHASE_7_CONTRACTS.md#4-institutional-permission-matrix) defines admin, coordinator and student access. A college string cannot establish any membership. Each account can have up to five approved institutions. Students can have five pending requests and at most ten active batches per institution. Each institution supports at most 200 approved students and 20 active batches.

## Implementation map

| File or directory | Responsibility |
| --- | --- |
| server/src/constants/institutionPolicy.js | Statuses, limits, transitions and normalization |
| server/src/models/institution.model.js, institutionMembership.model.js, batch.model.js, batchMembership.model.js, institutionalAudit.model.js, institutionSchemas.js | Five collections, shared field definitions and indexes |
| server/src/models/user.model.js | Optional private assessmentCoordination field for membership cap serialization |
| server/src/services/institutions/scope.js | Transaction, shared scope and error handling, audit, pagination, index initialization |
| server/src/services/institutions/institutions.js, memberships.js, batches.js, views.js | CRUD rules, approval lifecycle, membership generation, scoped views and counts |
| server/src/validators/institution.validator.js, controllers/institution.controller.js, routes/institution.routes.js, app.js | Strict validation and 23 routes using the existing middleware and response envelope |
| server/tests/institutionPolicy.test.js, institutionIntegration.test.js, tests/manual/phase72Postman.js | Unit, isolated integration and Newman tests |
| postman/CodeCampus.postman_collection.json, CodeCampus.local.postman_environment.json, scripts/validate-postman.mjs | Milestone 7.2 requests, synthetic fixture variable slots, export validation |

### Collections and indexes

Inspect these collection names in a manually created disposable database:

| Collection | Verify |
| --- | --- |
| institutions | Stable unique reference, optional partial unique AISHE code, verification/status/version |
| institutionmemberships | Unique institution/user/role, approval status/generation, timestamps |
| batches | Institution-scoped normalized-name uniqueness, active/archived status and version |
| batchmemberships | Unique batch/student, matching institutional membership generation, removal and rejoin history |
| institutionalaudits | Actor/action/resource/version history, one event per successful change |
| users | College profile unchanged; optional private counter for coordinated account operations |

See [implemented indexes](DATABASE_SCHEMA.md#implemented-in-milestone-72) and [model definitions](PHASE_7_CONTRACTS.md#2-models-and-indexes). Aggregations use indexed scope filters, bounded pages, batch projections, four-second query limits and no disk spilling. Effective group caps limit active data. Historical and audit records can grow, so monitor storage, indexes and query performance. Local index execution-statistics tests verify scoped coordinator, batch and batch membership lookups. Shared Atlas and hosting capacity need measurement for production use.

Individual practice and existing users require no migration or membership backfill. Index initialization follows the existing explicit createIndexes-on-mutation convention with autoIndex/autoCreate disabled; reads do not initialize collections. Development data creation/index initialization is user-controlled. All automated tests connect only to a generated local database.

## API examples

Administrator POST /api/v1/admin/institutions:

```json
{
  "name": "Synthetic College A",
  "reference": "phase72-institution-a",
  "verificationNote": "Synthetic affiliation verified"
}
```

HTTP 201 returns data.institution with id, reference, active status and version 1. Student POST /api/v1/student/institutions/membership-requests with {"reference":"phase72-institution-a"} returns 201 and data.membership with pending status, generation 0 and version 1. This explicit request represents the institutional participation policy allowing permitted coordinator summaries in later milestones. Repeating it returns the same record. Administrator PATCH /api/v1/admin/institutions/{institutionId}/memberships/{membershipId}:

```json
{
  "version": 1,
  "status": "approved",
  "reason": "Verified synthetic student"
}
```

HTTP 200 returns approved, generation 1 and version 2. Coordinator POST /api/v1/coordinator/institutions/{institutionId}/batches with {"name":"AIML 2028","department":"AIML","academicYear":"2026-2027","graduationYear":2028} returns 201 and data.batch with studentCount 0. POST to that batch's /students subroute with {"studentId":"<approved student ObjectId>"} gives 201, data.membership status active, batchMembershipId and version 1. Repeated active assignment returns 200. PATCH /students/{studentId} with {"version":1,"status":"removed"} gives 200, removed and version 2. A restored institutional approval alone cannot reactivate the old batch row.

Unrelated resources yield {"success":false,"message":"Resource not found","code":"resource_not_found"} with HTTP 404. A valid bearer token belonging to a revoked coordinator receives the same generic error. Malformed input is HTTP 400, stale versions and invalid lifecycle actions are 409. Coordinator/student DTOs exclude other students' email, private verification notes, passwords, tokens, counters and private execution data.

## Automated verification

Start a new disposable writable loopback replica set following the [exact existing setup, initiation and cleanup procedure](PHASE_6_AUDIT.md#reproduce-the-audit). Substitute its actual free port.

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27972'
npm.cmd --prefix server test -- --maxWorkers=1 tests/institutionPolicy.test.js tests/institutionIntegration.test.js
npm.cmd --prefix server test -- --maxWorkers=1
node scripts/validate-postman.mjs
node server/tests/manual/phase72Postman.js
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
```

The user's later Windows frontend run encountered a Vite cache EPERM error. After clearing the Vite cache and executing the tests sequentially with `node --test --test-concurrency=1 tests/*.test.js` from client, all 101 tests passed. The precise filesystem cause is unconfirmed. See the [final audit verification results](MILESTONE_7_2_AUDIT.md#verified-results).

The Newman runner requires a writable loopback primary, uses synthetic accounts and ephemeral credentials, starts a real API with judging disabled, verifies all 23 new routes and persisted invariants, and drops only its uniquely generated database. See [observed results](PROGRESS.md#milestone-72--institution-batch-and-student-management). The cached Newman module uses the existing Phase 6 convention. Sequential backend workers preserve all existing assertions/timeouts while preventing the prior machine contention.

## Manual Postman verification sequence

The following sequence is available as the **Milestone 7.2** folder. Run it once in a fresh synthetic database. All URLs use {{baseUrl}}/api/v1. The login requests save role-specific access tokens; subsequent tests save the institution, membership, batch and actor IDs. The folder guard requires phase72FixtureMode set to isolated and baseUrl using 127.0.0.1.

Earlier Postman Desktop authentication failures were reported by the user. Their cause remains unconfirmed. The isolated automated runner passed all 68 requests and 331 assertions, including actual HTTP authentication with synthetic accounts. Follow the [safe manual environment cleanup procedure](MILESTONE_7_2_AUDIT.md#safe-manual-environment-cleanup) when finished. The audit observed a separate manual session still running and preserved it.

To use Postman Desktop and inspect the data while it exists, start a new disposable primary by following the Phase 6 procedure. In a separate PowerShell terminal at the repository root, set the local primary port and unique database URI. Use the existing interactive provisioning script with synthetic accounts.

```powershell
$phase72ManualPort = 27972
$phase72ManualName = 'codecampus_phase72_manual_' + [guid]::NewGuid().ToString('N')
$env:MONGODB_URI = "mongodb://127.0.0.1:${phase72ManualPort}/${phase72ManualName}?directConnection=true"
$env:NODE_ENV = 'development'
$env:PORT = '5099'
$env:CORS_ORIGIN = 'http://127.0.0.1:5198'
$env:JUDGE_ENABLED = 'false'
$env:JUDGE_PROVIDER = 'disabled'
$env:JUDGE_WORKER_ENABLED = 'false'
$env:JWT_ACCESS_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
$env:JWT_REFRESH_SECRET = node -e "process.stdout.write(require('node:crypto').randomBytes(32).toString('hex'))"
npm.cmd --prefix server run provision-user -- admin
npm.cmd --prefix server run provision-user -- coordinator
npm.cmd --prefix server run provision-user -- coordinator
npm.cmd --prefix server start
```

1. Provision synthetic admin@example.test, coordinator@example.test and coordinatorb@example.test with passwords chosen locally. Check GET http://127.0.0.1:5099/api/v1/health/ready returns HTTP 200 for the isolated API.
2. Register student@example.test and second@example.test through POST /api/v1/auth/register with synthetic fullName, email, password and optional college.
3. Import the collection and select CodeCampus Local. Set baseUrl to http://127.0.0.1:5099, frontendOrigin to http://127.0.0.1:5198, phase72FixtureMode to isolated, and the relevant adminPassword, coordinatorPassword, studentPassword, secondStudentPassword, phase72OtherCoordinatorEmail and phase72OtherCoordinatorPassword environment entries. Use the actual synthetic credentials. Leave fixture IDs blank before running the folder.
4. Run the following requests in order. The collection's Tests tab verifies response status and schema plus the specific success, isolation or lifecycle condition. Inspect the collections in the disposable database named by phase72ManualName. Afterward stop the API and the disposable primary; remove only the verified generated data directory according to the setup guide.

The manual sequence creates synthetic data in the isolated database. Development Atlas writes require separate authorization.


### Institution Management

| # / Request | Method and URL path | Authorization | Request body | Expected response and purpose |
| --- | --- | --- | --- | --- |
| 1. Sign in admin | POST /api/v1/auth/login | None, login with trusted Origin | {"email":"{{adminEmail}}","password":"{{adminPassword}}"} | 200 Access token and sanitized user |
| 2. Create institution A | POST /api/v1/admin/institutions | Admin | {"reference":"phase72-institution-a","name":"Synthetic College A","verificationNote":"Synthetic affiliation verified"} | 201 data.institution (active, version 1) |
| 3. Create institution B | POST /api/v1/admin/institutions | Admin | {"reference":"phase72-institution-b","name":"Synthetic College B","verificationNote":"Synthetic affiliation verified"} | 201 data.institution |
| 4. Reject duplicate institution reference | POST /api/v1/admin/institutions | Admin | {"reference":"phase72-institution-a","name":"Duplicate","verificationNote":"Synthetic affiliation verified"} | 409 Conflict |
| 5. List institutions | GET /api/v1/admin/institutions?search=Synthetic&limit=1 | Admin | None | 200 Scoped items and pagination (total 2) |
| 6. Retrieve institution A | GET /api/v1/admin/institutions/{{phase72InstitutionAId}} | Admin | None | 200 data.institution |
| 7. Edit institution A | PATCH /api/v1/admin/institutions/{{phase72InstitutionAId}} | Admin | {"version":1,"description":"Synthetic institutional foundation"} | 200 data.institution (active, version 2) |
| 8. Institution activity before assignment | GET /api/v1/admin/institutions/{{phase72InstitutionAId}}/activity | Admin | None | 200 Scoped current counts |
| 9. Institution audit | GET /api/v1/admin/institutions/{{phase72InstitutionAId}}/audit | Admin | None | 200 Paginated safe audit metadata (2 events) |

### Coordinator Assignment

| # / Request | Method and URL path | Authorization | Request body | Expected response and purpose |
| --- | --- | --- | --- | --- |
| 10. Assign coordinator A | POST /api/v1/admin/institutions/{{phase72InstitutionAId}}/coordinators | Admin | {"email":"{{coordinatorEmail}}","reason":"Verified synthetic coordinator"} | 201 data.assignment (approved, version 1) |
| 11. Assign coordinator B | POST /api/v1/admin/institutions/{{phase72InstitutionBId}}/coordinators | Admin | {"email":"{{phase72OtherCoordinatorEmail}}","reason":"Verified synthetic coordinator"} | 201 data.assignment (approved, version 1) |
| 12. Replay coordinator assignment | POST /api/v1/admin/institutions/{{phase72InstitutionAId}}/coordinators | Admin | {"email":"{{coordinatorEmail}}","reason":"Verified synthetic coordinator"} | 200 data.assignment (approved, version 1) |
| 13. List institution A coordinators | GET /api/v1/admin/institutions/{{phase72InstitutionAId}}/coordinators | Admin | None | 200 Scoped items and pagination (total 1) |
| 14. Sign in coordinator | POST /api/v1/auth/login | None, login with trusted Origin | {"email":"{{coordinatorEmail}}","password":"{{coordinatorPassword}}"} | 200 Access token and sanitized user |
| 15. Sign in coordinatorB | POST /api/v1/auth/login | None, login with trusted Origin | {"email":"{{phase72OtherCoordinatorEmail}}","password":"{{phase72OtherCoordinatorPassword}}"} | 200 Access token and sanitized user |
| 16. List coordinator A institutions | GET /api/v1/coordinator/institutions | Coordinator A | None | 200 Scoped items and pagination (total 1) |
| 17. List coordinator B institutions | GET /api/v1/coordinator/institutions | Coordinator B | None | 200 Scoped items and pagination (total 1) |

### Institutional Membership

| # / Request | Method and URL path | Authorization | Request body | Expected response and purpose |
| --- | --- | --- | --- | --- |
| 18. Sign in student | POST /api/v1/auth/login | None, login with trusted Origin | {"email":"{{studentEmail}}","password":"{{studentPassword}}"} | 200 Access token and sanitized user |
| 19. Sign in studentB | POST /api/v1/auth/login | None, login with trusted Origin | {"email":"{{secondStudentEmail}}","password":"{{secondStudentPassword}}"} | 200 Access token and sanitized user |
| 20. List memberships before request | GET /api/v1/student/institutions | Student A | None | 200 Scoped items and pagination (total 0) |
| 21. Request institution A membership | POST /api/v1/student/institutions/membership-requests | Student A | {"reference":"phase72-institution-a"} | 201 data.membership (pending, version 1) |
| 22. Replay membership request | POST /api/v1/student/institutions/membership-requests | Student A | {"reference":"phase72-institution-a"} | 200 data.membership (pending) |
| 23. Request institution B membership | POST /api/v1/student/institutions/membership-requests | Student B | {"reference":"phase72-institution-b"} | 201 data.membership |
| 24. List pending memberships | GET /api/v1/admin/institutions/{{phase72InstitutionAId}}/memberships?status=pending | Admin | None | 200 Scoped items and pagination (total 1) |
| 25. Approve membership A | PATCH /api/v1/admin/institutions/{{phase72InstitutionAId}}/memberships/{{phase72MembershipAId}} | Admin | {"version":1,"status":"approved","reason":"Verified synthetic student"} | 200 data.membership (approved, version 2) |
| 26. Approve membership B | PATCH /api/v1/admin/institutions/{{phase72InstitutionBId}}/memberships/{{phase72MembershipBId}} | Admin | {"version":1,"status":"approved","reason":"Verified synthetic student"} | 200 data.membership (approved, version 2) |
| 27. View own approved membership | GET /api/v1/student/institutions | Student A | None | 200 Scoped items and pagination (total 1) |

### Batch Management

| # / Request | Method and URL path | Authorization | Request body | Expected response and purpose |
| --- | --- | --- | --- | --- |
| 28. Create batch A | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches | Coordinator A | {"name":"AIML 2028","department":"AIML","academicYear":"2026-2027","graduationYear":2028} | 201 data.batch |
| 29. Create batch B | POST /api/v1/coordinator/institutions/{{phase72InstitutionBId}}/batches | Coordinator B | {"name":"CSE 2028"} | 201 data.batch |
| 30. Reject duplicate normalized batch name | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches | Coordinator A | {"name":" aiml  2028 "} | 409 Conflict |
| 31. List scoped batches | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches?search=AIML&status=active&graduationYear=2028 | Coordinator A | None | 200 Scoped items and pagination (total 1) |
| 32. Retrieve batch A | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}} | Coordinator A | None | 200 data.batch |
| 33. Edit batch A | PATCH /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}} | Coordinator A | {"version":1,"description":"Placement training"} | 200 data.batch (active, version 2) |
| 34. Create batch for archive exercise | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches | Coordinator A | {"name":"Archived training"} | 201 data.batch |
| 35. Archive batch | PATCH /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72ArchivedBatchId}} | Coordinator A | {"version":1,"status":"archived","reason":"Synthetic archive"} | 200 data.batch (archived, version 2) |

### Batch Student Membership

| # / Request | Method and URL path | Authorization | Request body | Expected response and purpose |
| --- | --- | --- | --- | --- |
| 36. List approved students A | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/students | Coordinator A | None | 200 Scoped items and pagination (total 1) |
| 37. Assign student A to batch A | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students | Coordinator A | {"studentId":"{{phase72StudentAId}}"} | 201 data.membership (active, version 1) |
| 38. Replay batch assignment | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students | Coordinator A | {"studentId":"{{phase72StudentAId}}"} | 200 data.membership |
| 39. Assign student B to batch B | POST /api/v1/coordinator/institutions/{{phase72InstitutionBId}}/batches/{{phase72BatchBId}}/students | Coordinator B | {"studentId":"{{phase72StudentBId}}"} | 201 data.membership |
| 40. List batch students | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students | Coordinator A | None | 200 Scoped items and pagination (total 1) |
| 41. Filter students by batch | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/students?batchId={{phase72BatchAId}} | Coordinator A | None | 200 Scoped items and pagination (total 1) |
| 42. View own batches | GET /api/v1/student/institutions/{{phase72InstitutionAId}}/batches | Student A | None | 200 Scoped items and pagination (total 1) |
| 43. Remove batch membership | PATCH /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students/{{phase72StudentAId}} | Coordinator A | {"version":1,"status":"removed"} | 200 data.membership (removed, version 2) |
| 44. List removed batch membership | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students?status=removed | Coordinator A | None | 200 Scoped items and pagination (total 1) |
| 45. Rejoin existing batch membership | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students | Coordinator A | {"studentId":"{{phase72StudentAId}}"} | 200 data.membership (active, version 3) |

### Authorization and Negative Tests

| # / Request | Method and URL path | Authorization | Request body | Expected response and purpose |
| --- | --- | --- | --- | --- |
| 46. Reject anonymous institution access | GET /api/v1/admin/institutions | None | None | 401 Authentication required |
| 47. Reject student batch management | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches | Student A | {"name":"Attempted escalation"} | 403 Forbidden |
| 48. Reject foreign institution batches | GET /api/v1/coordinator/institutions/{{phase72InstitutionBId}}/batches | Coordinator A | None | 404 Generic resource not found |
| 49. Reject foreign institution students | GET /api/v1/coordinator/institutions/{{phase72InstitutionBId}}/students | Coordinator A | None | 404 Generic resource not found |
| 50. Reject forged batch identifier | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchBId}} | Coordinator A | None | 404 Generic resource not found |
| 51. Reject foreign student assignment | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students | Coordinator A | {"studentId":"{{phase72StudentBId}}"} | 404 Generic resource not found |
| 52. Reject foreign student batch read | GET /api/v1/student/institutions/{{phase72InstitutionBId}}/batches | Student A | None | 404 Generic resource not found |
| 53. Reject assignment to archived batch | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72ArchivedBatchId}}/students | Coordinator A | {"studentId":"{{phase72StudentAId}}"} | 409 Conflict |
| 54. Reject forged approval status | POST /api/v1/student/institutions/membership-requests | Student A | {"reference":"phase72-institution-a","status":"approved"} | 400 Validation error |
| 55. Reject excess pagination | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches?limit=26 | Coordinator A | None | 400 Validation error |
| 56. Reject injected query operator | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/students?search[$ne]=x | Coordinator A | None | 400 Validation error |
| 57. Reject stale batch version | PATCH /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}} | Coordinator A | {"version":1,"name":"Stale"} | 409 Conflict |
| 58. Revoke coordinator A | PATCH /api/v1/admin/institutions/{{phase72InstitutionAId}}/coordinators/{{phase72CoordinatorAId}} | Admin | {"version":1,"status":"revoked","reason":"Revoke synthetic assignment"} | 200 data.assignment (revoked, version 2) |
| 59. Reject revoked coordinator token | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches | Coordinator A | None | 404 Generic resource not found |
| 60. Revoked coordinator has no institutions | GET /api/v1/coordinator/institutions | Coordinator A | None | 200 Scoped items and pagination (total 0) |
| 61. Reapprove coordinator A | PATCH /api/v1/admin/institutions/{{phase72InstitutionAId}}/coordinators/{{phase72CoordinatorAId}} | Admin | {"version":2,"status":"approved","reason":"Verified again"} | 200 data.assignment (approved, version 3) |
| 62. Revoke student membership | PATCH /api/v1/admin/institutions/{{phase72InstitutionAId}}/memberships/{{phase72MembershipAId}} | Admin | {"version":2,"status":"revoked","reason":"Revoke synthetic student"} | 200 data.membership (revoked, version 3) |
| 63. Reject revoked student batch access | GET /api/v1/student/institutions/{{phase72InstitutionAId}}/batches | Student A | None | 403 Forbidden |
| 64. Revoked student absent from active roster | GET /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students?status=active | Coordinator A | None | 200 Scoped items and pagination (total 0) |
| 65. Reapprove student membership | PATCH /api/v1/admin/institutions/{{phase72InstitutionAId}}/memberships/{{phase72MembershipAId}} | Admin | {"version":3,"status":"approved","reason":"Verified again"} | 200 data.membership (approved, version 4) |
| 66. Reapproval does not restore batch membership | GET /api/v1/student/institutions/{{phase72InstitutionAId}}/batches | Student A | None | 200 Scoped items and pagination (total 0) |
| 67. Explicitly reassign student after reapproval | POST /api/v1/coordinator/institutions/{{phase72InstitutionAId}}/batches/{{phase72BatchAId}}/students | Coordinator A | {"studentId":"{{phase72StudentAId}}"} | 200 data.membership (active, version 4) |
| 68. Verify institution activity after operations | GET /api/v1/admin/institutions/{{phase72InstitutionAId}}/activity | Admin | None | 200 Scoped current counts |

## Milestone file inventory

Created (19 files).

- docs/INSTITUTION_MANAGEMENT.md
- server/src/constants/institutionPolicy.js
- server/src/controllers/institution.controller.js
- server/src/models/batch.model.js
- server/src/models/batchMembership.model.js
- server/src/models/institution.model.js
- server/src/models/institutionMembership.model.js
- server/src/models/institutionSchemas.js
- server/src/models/institutionalAudit.model.js
- server/src/routes/institution.routes.js
- server/src/services/institutions/batches.js
- server/src/services/institutions/institutions.js
- server/src/services/institutions/memberships.js
- server/src/services/institutions/scope.js
- server/src/services/institutions/views.js
- server/src/validators/institution.validator.js
- server/tests/institutionIntegration.test.js
- server/tests/institutionPolicy.test.js
- server/tests/manual/phase72Postman.js

Modified (13 files).

- README.md
- docs/API_SPEC.md
- docs/ARCHITECTURE.md
- docs/DATABASE_SCHEMA.md
- docs/PHASE_7_CONTRACTS.md
- docs/PHASE_7_PLAN.md
- docs/PROGRESS.md
- docs/PROJECT_SPEC.md
- postman/CodeCampus.local.postman_environment.json
- postman/CodeCampus.postman_collection.json
- scripts/validate-postman.mjs
- server/src/app.js
- server/src/models/user.model.js

The pre-existing working-tree change to server/tests/manual/phase6Postman.js was preserved.
