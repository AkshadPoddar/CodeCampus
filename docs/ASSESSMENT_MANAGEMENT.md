# Milestone 7.3 — Assessment authoring and management

**Implementation status:** backend authoring and simulated capacity policy implemented. Final re-audit PASS after F-01 remediation, pending user approval and commit. Manual Postman Desktop sign-off remains optional and unverified. The [final audit](MILESTONE_7_3_AUDIT.md) preserves the original failed finding and records its resolution. This guide follows the approved [Phase 7 contracts](PHASE_7_CONTRACTS.md) and [plan](PHASE_7_PLAN.md).

## Architecture decisions and checkpoint plan

The milestone extends the verified institution foundation at starting HEAD 98a7102. Checkpoint A reviewed the existing schemas, endpoints, problem parent lock and judge gate. B/C implement three new models, strict draft validation and scoped coordinator/admin management. D/E capture immutable problem revisions and frozen roster generations under transaction. F uses shared JudgeUsage reservations, gate-first ordering, revocation/suspension integration, release and lifecycle checks. G mounts the remaining routes, adds the automated Postman folder and runs full regression. The assessment type is shared by timed assessments and private contests. Execution, attempts and scoring remain later milestones.

## Models and indexes

| Collection | Purpose and indexes |
| --- | --- |
| assessments | Draft configuration and published immutable authoring references, schedule, state, version, visibility and private frozen budget. Indexes institutionId/status/startAt/_id and institutionId/status/endAt/_id. |
| assessmentproblemsnapshots | One immutable problem revision snapshot, private ordered sample/hidden cases and digest. Unique problemId/revision. |
| assessmentrosters | Frozen institution, assessment, student, membership generation, qualifying batch generations and analytics batch labels. Unique assessmentId/studentId; studentId/assessmentId; institutionId/studentId/assessmentId; partial budgetKey/holdReleasedAt/assessmentId where holdRemaining > 0. |
| judgeusages (existing) | Existing global and per-user reserved totals include unallocated assessment holds, separately from consumed and uncertain credits. Existing key/TTL indexes remain. |
| judgegates (existing), institutions, users, problems | Existing serialized queue gate, institutional coordination, user coordination and problem admission counter are reused. No new global lock or ledger. |
| institutionalaudits (existing) | Assessment-created/updated/published/cancelled/archived actions and assessment resource type. Original institutional audit index is reused. |

All new index creation is explicit/lazy with autoIndex and autoCreate disabled. The [full schema](PHASE_7_CONTRACTS.md#2-models-and-indexes) defines fields and bounds. Existing ordinary practice data requires no migration.

## Permission matrix

| Operation | Coordinator | Administrator | Student |
| --- | --- | --- | --- |
| List/detail | Currently assigned active institution | Scoped oversight, including suspended history | No assessment endpoints in 7.3 |
| Draft create/update and capacity preview | Currently assigned active institution | Oversight reads only | No |
| Publish | Currently assigned active institution | No | No |
| Cancel/Archive | Currently assigned active institution | Explicit scoped oversight | No |
| Live capacity confirmation | No | Conditional route rejects with 409 while live pilot is disabled | No |

Every route reuses live account authentication, role middleware, strict request schemas, no-store and per-account rate limits. Scope is verified at the service layer using the institution and current assignment. The approved permission policy denies foreign IDs and revoked coordinators with generic 404 responses. Admin oversight can inspect historical records even after institution suspension. No private case streams, digests, provider credentials, internal hold keys or counters, unrelated roster identities or verification notes are returned.

## Lifecycle and immutable publication

Drafts can be incomplete. Selected references must be valid, and full publication requires a title, instructions, an explicit UTC-offset window and duration, 1–5 distinct published Java stdio problems and 1–20 valid eligible participants. The duration is 5–180 minutes within a window of at most 12 hours. Publication occurs before the configured start. Maximum 10 open/upcoming published assessments per institution. Draft status permits editing. Closed availability is derived from timestamps; cancellation is allowed before end only. A draft may be archived terminally. Published/cancelled archival remains gated until finalization is available in 7.5, following the draft-only 7.3–7.4 contract. Identical completed transition replay returns the same committed record; stale different operations conflict. No historical deletion.

```mermaid
flowchart TD
  D[Editable draft] --> G[Existing judge gate]
  G --> I[Institution coordination and live authorization]
  I --> R[Resolve and coordinate eligible user accounts]
  R --> P[Lock problem parents in sorted ID order and capture exact revision]
  P --> C[Recheck capacity and reserve shared and per-user credits]
  C --> S[Insert or verify snapshots and freeze roster]
  S --> A[Publish version and append audit]
  A --> T[Commit together]
```

The published problem references contain frozen title, revision, order, points and compact metadata. The snapshot uses canonical ordered fields with SHA-256 digest, verifies stored content on reuse, bounds each case stream, case count and BSON size (1.5 MiB), and keeps the hidden and sample case arrays private. The existing problem revision/parent coordination mechanism prevents mixing revisions during concurrent edits or archival. Normal library changes cannot alter the assessment version. The roster resolves currently active approved accounts, union-deduplicates eligible batches, and preserves the original institutional and qualifying batch membership generations plus analytics batch IDs.

Membership revocation marks the matching open roster row withdrawn and releases its unused hold. Removing/archiving the last valid frozen qualifying batch does likewise. Rejoining or reapproval never rewrites frozen identity or resurrects withdrawal. Institution suspension cancels its future/open events and releases their holds atomically. Closed historical denominators remain stable. Inactive account recovery occurs through the bounded hold checks when current account state is observed.

## Capacity and accounting

Only simulated authoring publication with the existing mock configuration and worker capability in development/test is supported. The verified mode and output-based live practice mode fail closed. A live confirmation requires separately approved dispatch rate/entitlement controls; the conditional admin route returns 409 grading_mode_unavailable and no CapacityConfirmation collection is created. This is the approved default gate, so no JDoodle credit lookup or execution request is needed.

Worst participant credits = sum of (full suite case count × submissions per problem + single-sample run limit) over the selected problems. Multiply by frozen roster size. Publication protects both application and per-student remaining balances using the existing consumed, uncertain, reported and external estimate accounting. Pending/running job limits, per-job request timeout plus five-second processing guard, queue wait, worst total workload and reset-window drain must fit. Existing queued job bounds use the configured job timeout conservatively and running jobs use remaining leases. All eligible students' credits are held atomically or publication fails. Capacity preview is read-only and can conservatively show blockers until lazy recovery of expired holds; publication rechecks under the gate.

Holds are recorded by exact provider daily window key, including future mock dates, and included in JudgeUsage.reserved. Each roster row is the authority for its unallocated portion. Cancel/suspend/revoke/withdraw and expiration release only that remaining reservation with conditional nonnegative ledger updates in the same transaction. Replays cannot double-release. After F-01 remediation, each mock worker claim checks the current window plus one rotating noncurrent window (expired or future), using the existing partial positive-hold index. The read-only cursor advances through valid windows and wraps; each complete window has at most 20 positive hold rows, and there are at most 40 candidates per poll. The worker re-reads and revalidates only releasable candidate IDs inside the existing JudgeGate transaction. An idle poll with only valid holds requires no gate write. Each worker process maintains its scan position and restarts the sweep after a process restart. Existing practice admission and publication continue to recover their exact budget window under the gate. No new scheduler, collection, index or assessment execution jobs were introduced; the live provider path is unchanged. Future milestones transfer hold ownership to actual admitted assessment jobs and settle those under the approved rules.

## API inventory and examples

Prefix all paths with /api/v1. All successes use the existing {success,message,data} envelope. List responses include items and bounded pagination. Strict bodies reject unknown fields. See [exact request contracts](PHASE_7_CONTRACTS.md#assessment-authoring-and-capacity-73).

| Method | Path | Role | Purpose | Status |
| --- | --- | --- | --- | --- |
| GET | /coordinator/institutions/:institutionId/assessments | Coordinator | List scoped assessments | 200 |
| POST | /coordinator/institutions/:institutionId/assessments | Coordinator | Create draft | 201 |
| GET | /coordinator/institutions/:institutionId/assessments/:assessmentId | Coordinator | Detail | 200 |
| PATCH | /coordinator/institutions/:institutionId/assessments/:assessmentId | Coordinator | Edit draft with version | 200 |
| GET | /coordinator/institutions/:institutionId/assessments/:assessmentId/capacity | Coordinator | Read-only draft capacity | 200 |
| POST | /coordinator/institutions/:institutionId/assessments/:assessmentId/publish | Coordinator | Atomic freeze/reserve and publish | 200 |
| POST | /coordinator/institutions/:institutionId/assessments/:assessmentId/cancel | Coordinator | Cancel and release | 200 |
| POST | /coordinator/institutions/:institutionId/assessments/:assessmentId/archive | Coordinator | Archive draft | 200 |
| GET | /admin/institutions/:institutionId/assessments | Administrator | Oversight list | 200 |
| GET | /admin/institutions/:institutionId/assessments/:assessmentId | Administrator | Oversight detail | 200 |
| POST | /admin/institutions/:institutionId/assessments/:assessmentId/cancel | Administrator | Oversight cancellation | 200 |
| POST | /admin/institutions/:institutionId/assessments/:assessmentId/archive | Administrator | Oversight draft archival | 200 |
| POST | /admin/institutions/:institutionId/capacity-confirmations | Administrator | Conditional live-pilot gate | 409 (closed) |

Example draft body (use actual authorized synthetic ObjectIds and future dates within the same UTC budget window):

```json
{
  "title": "Synthetic practice contest",
  "type": "private-contest",
  "instructions": "Submit Java solutions",
  "startAt": "2027-01-10T10:00:00Z",
  "endAt": "2027-01-10T11:00:00Z",
  "durationMinutes": 30,
  "eligibility": {"policy":"batches","batchIds":["000000000000000000000001"]},
  "problems": [{"problemId":"000000000000000000000002","points":100}],
  "participationLimit": 1,
  "submissionsPerProblem": 1,
  "gradingMode": "simulated"
}
```

The response's data.assessment has status draft, version 1, draftProblems, schedule, safe eligibility configuration and visibility. GET capacity returns canPublish, configurationErrors, capacity and serverTime. Publication uses {"version":1}, responds with status published, version/publishedVersion 2, frozen problem summaries, maximumScore, eligibleCount and sanitized capacity summary. Cancellation uses {"version":2,"reason":"Cancel synthetic event"}. A capacity failure returns HTTP 409 with code capacity_unavailable; a disabled grading mode returns grading_mode_unavailable. A version conflict returns version_conflict. Cross-institution IDs receive resource_not_found. Admin institution activity additionally includes assessmentCounts by stored state.

## Local isolated verification commands

From the repository root, start a fresh disposable MongoDB primary on an unused loopback port. The verification used port 27973 and replica-set name phase73qa; choose a free port and keep its generated directory name for cleanup. The existing MongoDB Community binary is available in the ignored cache if mongod is outside PATH.

```powershell
$phase73Port = 27973
$probe = [System.Net.Sockets.TcpClient]::new()
try {
  try { $probe.Connect('127.0.0.1', $phase73Port) } catch [System.Net.Sockets.SocketException] {}
  if ($probe.Connected) { throw 'Choose an unused loopback port' }
} finally { $probe.Dispose() }
$phase73Data = Join-Path (Get-Location) ('.cache\phase73-mongo-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $phase73Data | Out-Null
mongod --bind_ip 127.0.0.1 --port $phase73Port --replSet phase73qa --dbpath $phase73Data
```

In a separate terminal initialize the disposable primary using the exact chosen port (substitute it in this snippet):

```powershell
@'
import mongoose from './server/node_modules/mongoose/index.js';
const c = new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27973/?directConnection=true', {serverSelectionTimeoutMS:10000});
try {
  await c.connect();
  const admin = c.db('admin');
  await admin.command({replSetInitiate:{_id:'phase73qa',members:[{_id:0,host:'127.0.0.1:27973'}]}});
  for(let i=0;i<40;i++){
    const h=await admin.command({hello:1});
    if(h.setName==='phase73qa'&&h.isWritablePrimary){console.log('Disposable primary ready');break;}
    if(i===39)throw Error('No writable primary');
    await new Promise(r=>setTimeout(r,500));
  }
} finally { await c.close(); }
'@ | node --input-type=module
$env:CODECAMPUS_TEST_MONGO_PORT = '27973'
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentPolicy.test.js tests/assessmentIntegration.test.js tests/institutionPolicy.test.js tests/institutionIntegration.test.js
npm.cmd --prefix server test -- --maxWorkers=1
node scripts/validate-postman.mjs
node server/tests/manual/phase73Postman.js
node server/tests/manual/phase72Postman.js
node server/tests/manual/phase6Postman.js
Push-Location client
try { node --test --test-concurrency=1 tests/*.test.js } finally { Pop-Location }
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
git diff --check
git status --short
git check-ignore -- server/.env
git ls-files -- server/.env
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
```

The runners verify the writable replica-set primary on loopback, create uniquely named test databases, ephemeral credentials and fixture accounts, exercise actual HTTP endpoints and clean up their own databases. The assessment runner starts only the app using simulated mock configuration. No judge worker or live provider is created. Existing Newman module reuse follows the [Phase 6 audit instructions](PHASE_6_AUDIT.md#reproduce-the-audit).

## Optional manual Postman Desktop verification

Manual Desktop sign-off remains an optional, unverified follow-up. In the reported 7.3 Desktop attempt, the imported environment did not display the Phase 7.3 variables. The repository export contains all 13 Phase 7.3 variables with blank values and the Assessment Management folder. The exact Desktop import issue and the earlier 7.2 authentication failure cause remain unconfirmed. The final automated verification below passed using the repository exports. Use the runner's optional manual fixture mode against the verified disposable primary to obtain exactly the same synthetic setup as automated Newman. In the dedicated PowerShell terminal, choose a fresh synthetic test password (8–72 UTF-8 bytes) to supply locally. The runner prints only fixture IDs, email fields, dates and the ephemeral loopback URL, plus its generated disposable database name; it does not print passwords or tokens.

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27973'
$phase73Secret = Read-Host 'Choose a temporary synthetic password' -AsSecureString
$phase73Ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($phase73Secret)
try {
  $env:CODECAMPUS_PHASE73_MANUAL_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($phase73Ptr)
  node server/tests/manual/phase73Postman.js --manual
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($phase73Ptr)
  Remove-Item Env:CODECAMPUS_PHASE73_MANUAL_PASSWORD -ErrorAction SilentlyContinue
}
```

1. Import the CodeCampus collection and local environment, select that environment, and copy the printed non-secret fixture values into the local environment. Set the five synthetic password fields to the chosen password. The login requests save role tokens. The folder guard requires phase73FixtureMode isolated and a 127.0.0.1 URL.
2. Run Assessment Management once in the order below. The fixture creates two institutions with approved relationships, active batches and a two-case synthetic published Java problem. Expected final invariants are four assessments (two archived drafts and two cancelled published events), one reused snapshot, two historical roster rows with holdInitial = 6 and holdRemaining = 0, two zeroed JudgeUsage ledgers, 13 audit events (11 assessment actions, two coordinator transitions), and zero Execution records.
3. Inspect assessments, assessmentproblemsnapshots, assessmentrosters, judgeusages, institutionalaudits and executions in MongoDB Compass using the specific printed disposable database at the verified loopback primary. Avoid displaying hidden-case contents or credentials in shared screenshots.
4. Stop the manual runner with Ctrl+C so it closes its HTTP listener and drops its own generated database. If it was interrupted, inspect the exact generated database name on the verified disposable server before cleanup. Clear local Postman token/password and fixture variables.

### Safe cleanup

After all tests/runners have completed, verify the only remaining databases on the disposable instance are admin, config and local (or account for any user-owned manual fixture). Stop the disposable mongod in its original terminal with Ctrl+C. Verify port 27973 is no longer listening. Inspect the exact generated path from the startup terminal. Only delete that verified directory under .cache. The following guard assumes the same dedicated PowerShell terminal has retained phase73Data and phase73Port:

```powershell
$phase73Target = (Resolve-Path -LiteralPath $phase73Data).Path
$phase73Root = (Resolve-Path -LiteralPath '.cache').Path
$phase73Item = Get-Item -LiteralPath $phase73Target -Force
if ((Split-Path -Parent $phase73Target) -ne $phase73Root -or
    $phase73Item.Name -notmatch '^phase73-mongo-[0-9a-f]{32}$' -or
    ($phase73Item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected cleanup target' }
if (netstat -ano -p tcp | Select-String (':' + $phase73Port + '\s.*LISTENING')) { throw 'Disposable listener still running' }
Get-Item -LiteralPath $phase73Target
# Execute only after confirming exclusive disposable ownership and the exact resolved path:
Remove-Item -LiteralPath $phase73Target -Recurse -Force
```

Retain any unverified or unrelated database, including the earlier 7.2 manual environment. Close dedicated temporary terminals to clear overrides; no changes to existing server/.env are needed. Development Atlas is outside this verification workflow.

## Exact Assessment Management Postman sequence

All paths use the fixture's {{baseUrl}}. Expected status and response assertions are encoded in the collection.

The paths below are relative to {{baseUrl}}/api/v1. Login bodies are populated by the pre-request scripts, and the test scripts save fixture state for later requests. A 4xx response is a passing assertion when explicitly expected.

| # | Request / expectation | Actor | Method and path | JSON body | HTTP |
| ---: | --- | --- | --- | --- | ---: |
| 1 | Sign in admin | Anonymous | POST /auth/login | `{"email":"{{adminEmail}}","password":"{{adminPassword}}"}` | 200 |
| 2 | Sign in coordinator | Anonymous | POST /auth/login | `{"email":"{{coordinatorEmail}}","password":"{{coordinatorPassword}}"}` | 200 |
| 3 | Sign in other | Anonymous | POST /auth/login | `{"email":"{{phase72OtherCoordinatorEmail}}","password":"{{phase72OtherCoordinatorPassword}}"}` | 200 |
| 4 | Sign in student | Anonymous | POST /auth/login | `{"email":"{{studentEmail}}","password":"{{studentPassword}}"}` | 200 |
| 5 | Create empty draft | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments | `{}` | 201 |
| 6 | Archive empty draft | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73EmptyId}}/archive | `{"version":1,"reason":"Archive draft"}` | 200 |
| 7 | Create configured draft | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments | `{"title":"Synthetic assessment","instructions":"Submit Java","startAt":"{{phase73StartAt}}","endAt":"{{phase73EndAt}}","durationMinutes":30,"problems":[{"problemId":"{{phase73ProblemId}}","points":100}],"eligibility":{"policy":"batches","batchIds":["{{phase73BatchAId}}"]},"submissionsPerProblem":3}` | 201 |
| 8 | List scoped drafts | Coordinator A | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments?status=draft | None | 200 |
| 9 | Read draft | Coordinator A | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}} | None | 200 |
| 10 | Admin list assessments | Admin | GET /admin/institutions/{{phase73InstitutionAId}}/assessments | None | 200 |
| 11 | Admin assessment detail | Admin | GET /admin/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}} | None | 200 |
| 12 | Edit draft | Coordinator A | PATCH /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}} | `{"version":1,"title":"Updated synthetic assessment"}` | 200 |
| 13 | Reject stale draft version | Coordinator A | PATCH /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}} | `{"version":1,"title":"Stale"}` | 409 |
| 14 | Reject duplicate problems | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments | `{"title":"Synthetic assessment","instructions":"Submit Java","startAt":"{{phase73StartAt}}","endAt":"{{phase73EndAt}}","durationMinutes":30,"problems":[{"problemId":"{{phase73ProblemId}}","points":100},{"problemId":"{{phase73ProblemId}}","points":100}],"eligibility":{"policy":"batches","batchIds":["{{phase73BatchAId}}"]},"submissionsPerProblem":3}` | 400 |
| 15 | Reject foreign batch | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments | `{"title":"Synthetic assessment","instructions":"Submit Java","startAt":"{{phase73StartAt}}","endAt":"{{phase73EndAt}}","durationMinutes":30,"problems":[{"problemId":"{{phase73ProblemId}}","points":100}],"eligibility":{"policy":"batches","batchIds":["{{phase73BatchBId}}"]},"submissionsPerProblem":3}` | 400 |
| 16 | Reject invalid duration | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments | `{"title":"Synthetic assessment","instructions":"Submit Java","startAt":"{{phase73StartAt}}","endAt":"{{phase73EndAt}}","durationMinutes":181,"problems":[{"problemId":"{{phase73ProblemId}}","points":100}],"eligibility":{"policy":"batches","batchIds":["{{phase73BatchAId}}"]},"submissionsPerProblem":3}` | 400 |
| 17 | Reject student authoring | Student | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments | `{}` | 403 |
| 18 | Reject anonymous access | Anonymous | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments | None | 401 |
| 19 | Reject foreign coordinator list | Coordinator B | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments | None | 404 |
| 20 | Reject forged assessment id | Coordinator B | GET /coordinator/institutions/{{phase73InstitutionBId}}/assessments/{{phase73DraftId}} | None | 404 |
| 21 | Preview capacity | Coordinator A | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}}/capacity | None | 200 |
| 22 | Publish assessment | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}}/publish | `{"version":2}` | 200 |
| 23 | Replay publication | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}}/publish | `{"version":2}` | 200 |
| 24 | Reject published edit | Coordinator A | PATCH /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}} | `{"version":3,"title":"Forbidden"}` | 409 |
| 25 | Create competing draft | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments | `{"title":"Synthetic assessment","instructions":"Submit Java","startAt":"{{phase73StartAt}}","endAt":"{{phase73EndAt}}","durationMinutes":30,"problems":[{"problemId":"{{phase73ProblemId}}","points":100}],"eligibility":{"policy":"batches","batchIds":["{{phase73BatchAId}}"]},"submissionsPerProblem":3}` | 201 |
| 26 | Preview insufficient shared capacity | Coordinator A | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73SecondId}}/capacity | None | 200 |
| 27 | Reject overbooking | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73SecondId}}/publish | `{"version":1}` | 409 |
| 28 | Admin cancel published assessment | Admin | POST /admin/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}}/cancel | `{"version":3,"reason":"Cancel synthetic event"}` | 200 |
| 29 | Replay cancellation | Admin | POST /admin/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}}/cancel | `{"version":3,"reason":"Cancel synthetic event"}` | 200 |
| 30 | Reject cancelled archive before finalization | Admin | POST /admin/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}}/archive | `{"version":4,"reason":"Archive"}` | 409 |
| 31 | Publish after hold release | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73SecondId}}/publish | `{"version":1}` | 200 |
| 32 | Coordinator cancel second assessment | Coordinator A | POST /coordinator/institutions/{{phase73InstitutionAId}}/assessments/{{phase73SecondId}}/cancel | `{"version":2,"reason":"Cancel second"}` | 200 |
| 33 | Create live-mode draft | Coordinator B | POST /coordinator/institutions/{{phase73InstitutionBId}}/assessments | `{"title":"Synthetic assessment","instructions":"Submit Java","startAt":"{{phase73StartAt}}","endAt":"{{phase73EndAt}}","durationMinutes":30,"problems":[{"problemId":"{{phase73ProblemId}}","points":100}],"eligibility":{"policy":"batches","batchIds":["{{phase73BatchBId}}"]},"submissionsPerProblem":3,"gradingMode":"output-based-practice"}` | 201 |
| 34 | Preview unsupported live mode | Coordinator B | GET /coordinator/institutions/{{phase73InstitutionBId}}/assessments/{{phase73LiveId}}/capacity | None | 200 |
| 35 | Reject unsupported live publication | Coordinator B | POST /coordinator/institutions/{{phase73InstitutionBId}}/assessments/{{phase73LiveId}}/publish | `{"version":1}` | 409 |
| 36 | Admin archive live-mode draft | Admin | POST /admin/institutions/{{phase73InstitutionBId}}/assessments/{{phase73LiveId}}/archive | `{"version":1,"reason":"Archive draft"}` | 200 |
| 37 | Reject unapproved capacity confirmation | Admin | POST /admin/institutions/{{phase73InstitutionAId}}/capacity-confirmations | `{"confirmedDailyLimit":20,"confirmedConcurrent":1,"confirmedRatePerMinute":1,"expiresAt":"{{phase73EndAt}}","reason":"Synthetic"}` | 409 |
| 38 | Revoke coordinator | Admin | PATCH /admin/institutions/{{phase73InstitutionAId}}/coordinators/{{phase73CoordinatorId}} | `{"version":1,"status":"revoked","reason":"Synthetic revoke"}` | 200 |
| 39 | Revoked token cannot read assessments | Coordinator A | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments | None | 404 |
| 40 | Admin oversight retains cancelled history | Admin | GET /admin/institutions/{{phase73InstitutionAId}}/assessments/{{phase73DraftId}} | None | 200 |
| 41 | Reapprove coordinator | Admin | PATCH /admin/institutions/{{phase73InstitutionAId}}/coordinators/{{phase73CoordinatorId}} | `{"version":2,"status":"approved","reason":"Synthetic reapproval"}` | 200 |
| 42 | Reapproved coordinator reads history | Coordinator A | GET /coordinator/institutions/{{phase73InstitutionAId}}/assessments?status=cancelled | None | 200 |

## Implementation verification — December 25, 2026

Branch `feature/phase-7-contests-and-coordinator`, starting clean at `98a7102`. All checkpoints passed before advancing. The results below support implementation readiness for a separate final acceptance audit.

| Checkpoint | Work and verification | Passed | Failed | Status |
| --- | --- | ---: | ---: | --- |
| A | Repository and approved contract review, model/API inventory and transaction plan | Review complete | 0 blockers | PASS |
| B–C | Models, draft policy, validation, current authority, scope and HTTP tests | 22 | 0 | PASS |
| D–E | Frozen revision and roster queries, deduplication, generation checks | 24 | 0 | PASS |
| F | Publication, shared holds, rollback, cancellation and existing institutional integration | 73 | 0 | PASS |
| G | Final focused assessment suite, HTTP Postman, full backend and frontend regression | 38 assessment tests; all regression checks below | 0 | PASS |

Checkpoint runs overlap. The 38 final assessment tests (19 unit, 19 real-DB integration) are included in the full backend total, as are the 38 institutional tests. There are no remaining mandatory test blockers.

| Verification | Passed | Failed / skipped / pending |
| --- | ---: | ---: |
| Backend, sequential Vitest | 578 across 29 files (167 integration) | 0 |
| Assessment Management Newman | 42 requests, 196 assertions, 42 test scripts, 46 pre-request scripts | 0 |
| Milestone 7.2 Newman regression | 68 requests, 331 assertions, 68 test scripts, 73 pre-request scripts | 0 |
| Phase 6 Newman regression | 73 requests, 267 assertions, 73 test scripts, 74 pre-request scripts | 0 |
| Postman export validation | 289 requests, all 13 assessment routes, 23 institutional routes, 25 Phase 6 routes | 0 |
| Frontend sequential Node tests | 101 across 9 suites | 0 |
| Frontend lint | Passed | 0 |
| Frontend production build | Passed | 0 |

Full backend elapsed time was 83.05 seconds. The sequential frontend run passed in 11.44 seconds. The prior Windows Vite cache EPERM issue informed the sequential test approach; the current run passed without assertion changes. The existing 2,733.11 kB Monaco chunk warning and Newman DEP0176 warning remain. The optional manual runner is available for Desktop sign-off; its interactive mode and Desktop remain unverified. The automated default mode passed after the manual option was added.

The isolated 7.3 HTTP runner verified four assessments (two archived drafts, two cancelled events), one reused immutable snapshot, two retained roster rows (initial hold six each, remaining zero), two JudgeUsage ledgers (reserved, consumed and uncertain credits all zero), 13 committed audit events (11 assessment actions and two coordinator transitions), zero Execution records and zero live provider requests. The 7.2 replay retained its expected 2 institutions, 4 approved relationships, 3 batches (one archived), 2 batch memberships, 23 audits and zero executions/usage records. Phase 6 retained 4 revision schedules, 2 immutable reviews, 1 enrollment and 1 plan, with unchanged execution history and zero usage entries.

The verification-owned loopback replica set phase73qa on port 27973 was checked after verification. Only admin, config and local remained. The exact owned process was stopped, its generated data directory was removed, and port 27973 was confirmed closed. The existing 7.2 manual environment was outside this cleanup.

## Acceptance criteria

| Mandatory implementation requirement | Evidence | Status |
| --- | --- | --- |
| Approved authoring functionality | 13 routes, draft policy, scoped list/detail, lifecycle, simulated capacity and closed conditional live gate | PASS |
| Invalid configurations and dates | Strict unit/HTTP validation, merged schedule and publication checks | PASS |
| Duplicate and unavailable problems | Unique selection, revision and availability checks with rejection tests | PASS |
| Atomic publication | Real-DB publication, coordination and rollback tests | PASS |
| Immutable snapshots | Revision lock, ordered cases, digest, reuse and library edit tests | PASS |
| Frozen rosters | Deduplication, approval/batch generations, account and withdrawal tests | PASS |
| Consistent capacity reservations | Shared/per-student ledger and exact hold/release invariants | PASS |
| Concurrent publication cannot overbook | Concurrent same-event, cross-institution and shared/per-user tests | PASS |
| Cancellation and archival accounting | Replays, publication/cancel race, draft archive and finalization gate; hold release tests | PASS |
| Institutional isolation | Cross-parent and role rejection through real HTTP | PASS |
| Revoked coordinator rejection | Existing token denied after revocation in tests and Newman | PASS |
| Transaction failure consistency | Injected audit failure rolls back assessment state, snapshot, roster and ledgers | PASS |
| Required audit records | Transactional actions, replay/rollback and 13-event final fixture count | PASS |
| All required automated tests | 578 backend, 101 client, lint/build and export validation | PASS |
| Automated Postman | 42 requests and 196 assertions | PASS |
| Existing phases and 7.2 functionality | Full backend/frontend suites plus Phase 6 and 7.2 real HTTP regressions | PASS |
| Frontend source unchanged | Git review of client path | PASS |
| Documentation | Guide, API, schema, architecture, project spec, README and progress | PASS |
| Zero live JDoodle credits | Mock/disabled/injected providers and zero execution/provider calls in assessment fixture | PASS |
| No unauthorized Atlas changes | Disposable loopback primary exclusively used for DB tests and cleanup | PASS |
| Repository credential/artifact review | Final Git and export checks recorded below | PASS |

The exact approved Phase 7 plan row is evaluated separately.

| Phase 7 plan criterion | Evidence | Status |
| --- | --- | --- |
| Invalid configs and dates | Strict draft schema and merged publication validation | PASS |
| Duplicate/unavailable problems | Draft and publish reference validation | PASS |
| Available published snapshot atomic vs concurrent edit | Existing problem parent coordination and real concurrent lifecycle-writer test | PASS |
| Immutable content | Frozen metadata/cases and rejected published edits | PASS |
| Capacity/mode rejection and concurrent reserve/cancel/archive/rollback | Ledger concurrency tests, lifecycle and audit failure rollback, unsupported mode and finalization rejection | PASS |
| Scoped authoring | Live institution authority, anti-IDOR tests and revoked-token regression | PASS |
| Assessment Management folder | All 42 requests and 196 assertions passed | PASS |

### Remaining limitations and follow-ups

- Manual Desktop authentication and verification are pending (7.2's earlier cause remains unconfirmed). A separate optional live pilot still requires explicit approval and provider entitlement, dispatch and capacity confirmation. Simulated publication is restricted to the existing nonproduction mock configuration.
- Student discovery, attempts, deadlines, assessment execution, hold transfer/settlement, scoring, result finalization, published-event archival after finalization, rankings, analytics and UI belong to 7.4–7.8. Existing historical rows are retained.
- Final acceptance audit and user approval are pending. Production scale, Atlas connectivity and provider entitlement have not been exercised in this milestone.

## Final automated Postman verification — December 25, 2026

**PASS.** At the user's request, reran the existing Newman runner using the disposable replica set already started for the manual session. Preflight verified a single-node writable primary, set name phase73qa, host and bind address 127.0.0.1, port 27973, and the exact disposable dbpath `.cache/phase73-mongo-cc41df6b6591448a9b0017d7b944be52`. No manual fixture API listener or remaining fixture database was observed. Only admin, config and local existed before the run.

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27973'
try {
  node server/tests/manual/phase73Postman.js
  $runnerExit = $LASTEXITCODE
  node scripts/validate-postman.mjs
  $validatorExit = $LASTEXITCODE
  if ($runnerExit -ne 0 -or $validatorExit -ne 0) { throw 'Verification failed' }
} finally {
  Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT -ErrorAction SilentlyContinue
}
```

| Check | Actual result | Status |
| --- | --- | --- |
| Newman runner | Exit code 0 | PASS |
| Requests | 42/42, zero failed or pending | PASS |
| Assertions | 196/196, zero failed or pending | PASS |
| Response scripts | 42/42, zero failed or pending | PASS |
| Pre-request scripts | 46/46, zero failed or pending | PASS |
| Assessments | 4 total, 2 archived and 2 cancelled | PASS |
| Immutable problem snapshots | 1 reused snapshot | PASS |
| Historical roster records | 2, each with holdInitial = 6, holdRemaining = 0, membershipGeneration = 1 and event-cancelled withdrawal | PASS |
| JudgeUsage | 2 ledgers, reserved = consumed = uncertain = 0 | PASS |
| InstitutionalAudit | 13 total, 11 assessment actions | PASS |
| Execution records | 0 | PASS |
| Live JDoodle requests | 0, mock configuration and no worker | PASS |
| Export validator | Exit code 0, 289 requests and all scripts; 25 Phase 6, 23 Milestone 7.2 and 13 Milestone 7.3 routes | PASS |
| Phase 7.3 environment variables | 13, all blank in the export; Assessment Management folder contains 42 requests | PASS |
| Automated runner cleanup | Only admin, config and local remained on the same verified instance | PASS |

All requested results matched, without test failures or discrepancies. The existing Newman DEP0176 deprecation warning appeared. The full regression suite was not rerun. The manual Desktop attempt remains unverified because the imported environment did not display the Phase 7.3 variables; its exact cause is unconfirmed. No Atlas connection or live JDoodle request was made.

The user's disposable mongod remains running on port 27973 (observed PID 27436). There is no fixture database left to delete. When finished with the instance, stop mongod with Ctrl+C in its original terminal, ensure port 27973 is no longer listening, and use the guarded [safe cleanup procedure](#safe-cleanup) with the exact dbpath above. Delete only that verified disposable directory after confirming exclusive ownership and the stopped process. The earlier 7.2 environment and other local databases are outside this cleanup.

Final automated Postman verification is complete. Final acceptance audit and user approval remain pending.

## F-01 remediation and final re-audit

The initial independent acceptance audit uncovered that ordinary mock worker claims did not scan future budget windows for inactive accounts. The exact two-day future regression failed before the fix (two credits reserved and no withdrawal), while the direct future-window helper passed. The approved focused remediation checks the current window and one rotating noncurrent window per poll using the existing index and revalidates releasable candidate IDs inside the judge transaction. Valid future reservations remain reserved, while observed ineligible accounts have their unused holds released to both ledgers and their withdrawal reason recorded. The worker uses its existing polls and advances a process-local cursor through valid windows, wrapping to revisit every candidate under continued polling.

Seven new isolated worker-path cases verify future inactive release, active future retention without idle gate writes, current and expired windows, bounded rotation of four windows, concurrent cancellation/recovery, repeated recovery and rollback/retry on insufficient ledger balance. The independent future-window HTTP probe confirmed the ordinary claim path reduced both ledgers from two held credits to zero, recorded inactive-account withdrawal, and preserved that withdrawal after reactivation and replay. The actual selector query used the existing partial budget index, examining one key and zero documents for the synthetic fixture.

| Fresh remediation verification | Actual |
| --- | --- |
| Focused assessment, institutional and judge suites | 178/178 |
| Assessment suite (included above) | 45/45, including 26 isolated integration cases |
| Full backend regression | 585/585 across 29 files |
| Milestone 7.3 Newman | 42 requests, 196 assertions, 42 test scripts, 46 pre-request scripts |
| Milestone 7.2 Newman | 68 requests, 331 assertions, 68 test scripts, 73 pre-request scripts |
| Phase 6 Newman | 73 requests, 267 assertions, 73 test scripts, 74 pre-request scripts |
| Postman export validation | 289 requests, all 13 Milestone 7.3 routes |
| Independent re-audit probe | PASS |
| Git whitespace, credential and path review | PASS |

No failed/skipped mandatory backend tests or failed/pending Newman results. All 11 original database invariants were verified again, and the 7.2/Phase 6 prior invariants matched. No live JDoodle or Atlas use. No frontend or dependency changes occurred; prior 101/101 frontend tests, lint and production build evidence was reused. Manual Desktop verification stays optional and unverified, and earlier reported import and authentication issues remain unconfirmed.

All verification-owned databases were removed. The verified user-owned phase73qa instance on 127.0.0.1:27973 remains running with only admin, config and local. Use the exact guarded cleanup instructions in the [audit](MILESTONE_7_3_AUDIT.md#remaining-cleanup) after completing any desired local inspection.

**F-01 resolved. Final re-audit PASS (21/21 mandatory criteria, 7/7 approved plan criteria), ready for user approval and commit.** The earlier failed audit is preserved and the full criterion-by-criterion re-audit is available in [MILESTONE_7_3_AUDIT.md](MILESTONE_7_3_AUDIT.md#focused-remediation-and-final-re-audit--december-25-2026). Milestone 7.4 remains unstarted.

## File inventory and repository review

17 new files and 19 modified files, all within the milestone scope.

| Area | Created |
| --- | --- |
| Domain policy and validation | `server/src/constants/assessmentPolicy.js`, `server/src/validators/assessment.validator.js` |
| Models | `server/src/models/assessment.model.js`, `server/src/models/assessmentProblemSnapshot.model.js`, `server/src/models/assessmentRoster.model.js` |
| Services | `server/src/services/assessments/authoring.js`, `snapshots.js`, `roster.js`, `capacity.js`, `holds.js`, `lifecycle.js` (same directory) |
| HTTP | `server/src/controllers/assessment.controller.js`, `server/src/routes/assessment.routes.js` |
| Tests and runtime | `server/tests/assessmentPolicy.test.js`, `server/tests/assessmentIntegration.test.js`, `server/tests/manual/phase73Postman.js` |
| Documentation | `docs/ASSESSMENT_MANAGEMENT.md` |

| Area | Modified |
| --- | --- |
| Institution integration | `server/src/constants/institutionPolicy.js`, `server/src/controllers/institution.controller.js`, `server/src/models/institutionalAudit.model.js`, `server/src/routes/institution.routes.js`, `server/src/services/institutions/batches.js`, `institutions.js`, `memberships.js` (same directory) |
| Judge transaction and hold recovery | `server/src/services/judge/queue.js` |
| Postman | `postman/CodeCampus.postman_collection.json`, `postman/CodeCampus.local.postman_environment.json`, `scripts/validate-postman.mjs` |
| Documentation | `README.md`, `docs/API_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE_SCHEMA.md`, `docs/PHASE_7_CONTRACTS.md`, `docs/PHASE_7_PLAN.md`, `docs/PROJECT_SPEC.md`, `docs/PROGRESS.md` |

Git whitespace validation passed, including a separate trailing-whitespace scan of all 17 untracked files. Git emitted its normal LF-to-CRLF conversion notices. The 36-file review found zero matching literal credential patterns (credential-bearing MongoDB URIs, JWTs, private keys or common API key prefixes), zero generated artifact paths, and no frontend or dependency changes. All 24 exported environment fields matching password/token/secret or phase73 fixture names are blank. `server/.env` is ignored and untracked; no staged files. Client build output remains ignored. No unexpected working-tree changes, commits, pushes, pull requests or merges were made.
