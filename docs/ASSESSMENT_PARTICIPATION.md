# Milestone 7.4 — Assessment participation and judging

**Scope:** implementation of the approved student discovery, attempts, submission admission and shared judge execution contracts. Final re-audit PASS after 7.4-F-01 remediation. User approval and commit are pending.

Starting branch `feature/phase-7-contests-and-coordinator`, clean HEAD `566ca2c` (committed 7.3). See [Phase 7 contracts](PHASE_7_CONTRACTS.md#student-discovery-attempts-and-execution-74), [Phase 7 plan](PHASE_7_PLAN.md) and the [7.3 audit with F-01 remediation](MILESTONE_7_3_AUDIT.md).

## Checkpoint mapping

| Checkpoint | Approved contract and implementation |
| --- | --- |
| A | Models, DTOs, role matrix, one active attempt, exact half-open deadline, gate-first transaction, shared credit accounting, mock-only mode. |
| B | AssessmentAttempt, frozen roster/current institutional approval, student discovery, one attempt per event and one effective active attempt per student. |
| C | Server-authored start and clipped immutable deadline, effective expiry/cancel, manual finish, terminal replay and revocation/suspension reconciliation. |
| D | Strict sample/submit contracts, owner and snapshot scope, digest verification, immutable Execution assessmentContext, counters and fingerprint. |
| E | Existing JudgeGate, Execution, JudgeUsage, persistent rate buckets, provider adapter and worker; transfer unallocated hold without reserving aggregate credits twice. |
| F | Concurrent starts/admissions/finish/cancel, expiry after zero unallocated hold, fenced job recovery, conditional ledger updates and F-01 rotation. |
| G | Twelve routes, staff participant oversight, no-store/roles/validation and bounded DTOs, isolated Newman folders, regression and documentation. |

## Models and indexes

| Collection | Fields and indexes |
| --- | --- |
| assessmentattempts | Immutable assessment/institution/student/roster/published version, startedAt, deadlineAt and gradingMode; status in-progress/submitted/expired/cancelled; nullable finishedAt/closureReason; version and at most five per-snapshot admissions counters. Unique assessmentId/studentId; studentId/status/deadlineAt/_id; assessmentId/status/studentId; institutionId/studentId/status/deadlineAt; status/deadlineAt/_id for bounded global worker recovery. |
| executions (existing) | Optional immutable assessmentContext with institutionId, assessmentId, assessmentVersion, attemptId, rosterId, snapshotId, receivedAt, admittedAt, gradingMode, eligibleAtAdmission. Context absent/null on ordinary practice. Existing unique userId/operation/idempotencyKey; new partial attemptId/type/snapshotId/receivedAt/_id and assessmentId/type/status/attemptId indexes on context paths. Source, lease, case snapshot and ledger origin remain private. |
| assessmentrosters, judgeusages, judgegates (existing) | Unallocated holds remain bounded, shared/per-student ledgers include both unallocated and allocated reservations, and the existing single gate serializes transfer, release and job settlement. |
| institutionalaudits (existing) | Existing enumerated staff/membership/batch/event lifecycle actions still commit transactionally; student attempt timestamps and execution context are the persistent participation history. No scoring, result or new audit API. |

Indexes use explicit existing initialization. No migration is required for legacy ordinary practice documents or existing users. The additional attempt recovery index supports worker scans without an institution/student scope.

## Permission and timing

All student endpoints require current active authentication and the student role. Discovery starts from the owning frozen roster and exposes safe metadata to a withdrawn roster owner. A student cannot enumerate another institution's event by foreign ObjectId, access another attempt, select another event's problem, or retrieve another owner's job. Staff have only the approved institution-scoped participant list; no impersonation, source or workspace access. Student reads use a consistent read snapshot and role-scoped lookups. Wrong role yields 403; unrelated resource yields generic 404.

Start requires a published active event, valid institutional generation, active account and valid frozen batch generation (if applicable), current mode/worker configuration and available reserved capacity. Existing starts return the same owned attempt. The same JudgeGate transaction coordinates the institution and User record and checks other effective active attempts across institutions. Frozen batch removal after a valid start preserves that attempt while institutional approval remains. Institutional revocation, suspension and cancellation terminate active access; historical records are retained. Inactive accounts cannot authenticate.

```mermaid
flowchart LR
  R[Frozen roster] --> S[Start under JudgeGate]
  S --> A[In progress]
  A --> F[Submitted by manual finish]
  A --> E[Expired at deadline]
  A --> C[Cancelled on eligibility or event loss]
  F --> J[Previously admitted jobs settle]
  E --> J
  C --> J
```

The event starts inclusively, ends exclusively. The server persists `startedAt` and `deadlineAt = min(startedAt + durationMinutes, endAt)`. Both validated server receipt and guarded admission must precede the deadline; elapsed waiting inside admission cannot extend it. Reads derive effective terminal state. Finish and worker recovery materialize it with authoritative timestamps, releasing only unused unallocated holds. Deadline precedes later cancellation when the deadline occurred first. A finished/expired/cancelled attempt never restarts. A late identical execution key returns safe original job state without a new admission.

## Immutable execution and accounting

Every problem is resolved from the event's frozen reference and immutable revision snapshot. The server validates the canonical stored digest on start, workspace read and admission. Corrupt or missing content returns 503 `assessment_content_unavailable` with a safe content-specific message and a sanitized integrity-incident log; no substitute library revision or partial admission is used. Staff can cancel via the existing scoped lifecycle route when the assessment cannot be conducted fairly. Only sample-case projections appear in workspace reads. Submission captures the complete selected snapshot suite; runs take exactly one selected sampleCaseId. Strict Java source, byte limits, problem membership, per-problem limits, mode, queue and actual per-window hold are rechecked inside admission. The source and receipt/deadline/ownership/credit context are server-controlled.

Gate-first admission writes Institution and User coordination records, reads current membership/event/roster/attempt, verifies content and capacity, checks shared persistent rate bucket, conditionally decrements roster holdRemaining, increments exactly one admission count, and inserts the existing Execution job with frozen cases and assessment context in one transaction. Global and per-user reserved totals do not change on hold-to-job transfer. Fingerprint binds attempt/version/snapshot/action/source/sample; same key and fingerprint replays, different request conflicts. Ordinary practice shares the same active-job limit, pending queue and rate buckets. It cannot draw the reserved assessment credits.

The existing mock worker claims only the approved mock-mode assessment jobs with matching configuration, using its existing lease. Dispatch moves one reserved credit to uncertain; provider evidence moves that credit to consumed or clears known unused uncertainty. Unused job units return to the live authorized attempt's hold (no aggregate debit) or release from both ledgers when closed. The worker rechecks under JudgeGate, keeps uncertain calls charged until settled and rejects stale leases. Finishing/cancelling does not discard an admitted job; its result and accounting can settle after the deadline. No new provider, scored-attempt retry or scheduler is introduced.

F-01 rotation still checks the current budget window and one rotating noncurrent window in bounded pages, advancing past valid holds. The worker also checks bounded overdue and current in-progress attempt pages so all-allocated attempts can expire or cancel even with no positive hold. Membership/batch/suspension mutation hooks use the same gate and reconcile attempt status. No negative ledger debit, duplicate release, or double reservation is allowed.

Mock outcomes are explicitly simulated. Official practice history/detail/progress, Phase 5 analytics, Phase 6 revision review/completion, placement-track and daily-planning completion queries exclude non-null assessmentContext. The existing revision initializer does not run for assessment jobs and countsForProgress is false. No attempt score, rank, report, result release or leaderboard is computed.

## API inventory

Prefix /api/v1. Student operations require student role; staff participant reads require the explicit role and live institutional assignment (administrator oversight may read suspended history).

| Method | Endpoint | Role | Expected success |
| --- | --- | --- | --- |
| GET | /student/assessments | Student | 200 |
| GET | /student/assessments/:assessmentId | Student | 200 |
| POST | /student/assessments/:assessmentId/start | Student | 201 new / 200 replay |
| GET | /student/assessment-attempts/:attemptId | Student | 200 |
| GET | /student/assessment-attempts/:attemptId/problems/:problemId | Student | 200 active only |
| POST | /student/assessment-attempts/:attemptId/run | Student | 202 new / 200 replay |
| POST | /student/assessment-attempts/:attemptId/submit | Student | 202 new / 200 replay |
| GET | /student/assessment-attempts/:attemptId/executions | Student | 200 |
| GET | /student/assessment-attempts/:attemptId/executions/:executionId | Student | 200 |
| POST | /student/assessment-attempts/:attemptId/finish | Student | 200 |
| GET | /coordinator/institutions/:institutionId/assessments/:assessmentId/participants | Coordinator | 200 |
| GET | /admin/institutions/:institutionId/assessments/:assessmentId/participants | Administrator | 200 |

Discovery filters availability/type/institutionId and bounded pagination. Execution list filters type/problemId and paging. Staff participants filter effective status. Start and finish require strict empty JSON objects. Submit requires an Idempotency-Key 8–128 ASCII alnum/dot/underscore/hyphen and body:

```json
{"problemId":"000000000000000000000001","language":"java","sourceCode":"class Main {}"}
```

Run uses the same body plus sampleCaseId from the authorized snapshot sample list. Error codes include assessment_not_started, assessment_closed, attempt_expired, attempt_cancelled, attempt_finished, eligibility_changed, active_attempt, active_execution, submission_limit, sample_run_limit, idempotency_conflict, capacity_unavailable, grading_mode_unavailable, execution_rate_limit and execution_queue_full. Hidden case IDs/contents, raw errors, private digests, staff notes and provider credentials are omitted. Job list/replay omits source; active owned submission detail may return source, and active sample detail may return its single sample output. Terminal/withdrawn workspace denies problem/source/sample content and returns safe aggregate job/history metadata only. All routes use no-store and bounded account limits; run/submit use existing execution rate and quota enforcement.

## Verification workflow

Use a dedicated writable loopback MongoDB replica set. This milestone used `phase74qa` on 127.0.0.1:27974, with the cached MongoDB Community 8.0.38 executable. Set `CODECAMPUS_TEST_MONGO_PORT` in a dedicated PowerShell terminal:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27974'
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentAttemptPolicy.test.js tests/assessmentAttemptIntegration.test.js tests/assessmentPolicy.test.js tests/assessmentIntegration.test.js tests/institutionPolicy.test.js tests/institutionIntegration.test.js tests/judge.test.js tests/judgeIntegration.test.js
npm.cmd --prefix server test -- --maxWorkers=1
node server/tests/manual/phase74Postman.js
node server/tests/manual/phase73Postman.js
node server/tests/manual/phase72Postman.js
node server/tests/manual/phase6Postman.js
node scripts/validate-postman.mjs
git diff --check
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT -ErrorAction SilentlyContinue
```

The Phase 7.4 runner generates uniquely named synthetic DB, accounts, two institutions/batches, a published simulated event backed by one immutable synthetic sample/hidden suite. It starts a real loopback Express API and authenticates actual HTTP logins. A server-only injected clock advances from upcoming to start, then to one millisecond before deadline and exactly deadline. The runner processes admitted jobs through the same `claimExecution` and `judgeExecution` functions with an injected mock provider and the same controlled clock; receipt, admission, claim and completion are checked in chronological order. The default runtime uses the real server clock. This avoids time sleeps or public test-only endpoints. The exact collection folders are Assessment Discovery, Assessment Participation and Assessment Execution (the latter has Sample Admission, Submission Admission, Deadline and Closure, and Execution Settlement subfolders). The Postman environment's ten phase74 fixture values are blank in the export; each folder is guarded to isolated loopback. Manual Desktop remains optional and unverified.

### Fresh Milestone 7.4 Newman evidence

| Folder | Requests | Assertions |
| --- | ---: | ---: |
| Assessment Discovery | 14 | 75 |
| Assessment Participation | 9 | 46 |
| Assessment Sample Admission | 5 | 23 |
| Assessment Submission Admission | 6 | 31 |
| Assessment Deadline and Closure | 5 | 26 |
| Assessment Execution Settlement | 5 | 28 |
| Total | 44 | 229 |

All 44 response scripts and 70 pre-request scripts passed with zero failed or pending. Earlier first runner attempt encountered a MongoExpiredSessionError during index initialization/cleanup. Its identified generated database had only an empty batches collection and was safely removed on the verified disposable primary. Sequential index initialization recovered the run; no production data or tests were changed to bypass it. The existing Newman DEP0176 warning remains.

### Actual persisted scenario

| Invariant | Verified value |
| --- | --- |
| Assessment / attempt / roster / snapshot | 1 each, ownership and frozen revision match |
| Attempt | expired, exact persisted start/deadline/finish, one submission and one sample admission despite replay |
| Executions | 2 completed simulated accepted jobs, correct context, no duplicate keys, no practice progress, private transient case suites removed |
| Hold | initial 5 (two full two-case submissions plus one sample); remaining 0 after expiry |
| Shared and student JudgeUsage | 2 ledgers each reserved 0, consumed 3, uncertain 0; no negative reservations |
| Rate buckets | 2, shared practice/assessment mechanism |
| Assessment audits | 2 (creation and publication) |
| Provider | 3 simulated calls, 0 live JDoodle calls |

Actual fixture explains used assessmentId_1_studentId_1 for attempt lookup (one document examined), the new context attempt/type/snapshot/receivedAt index for job lookup (one document examined), and userId_1_type_1_createdAt_-1__id_-1 for ordinary history with context-null filtering (one document examined, zero returned).

## Safe isolated environment setup and cleanup

From repository root, choose an unused port and generate a dedicated dbpath. See the existing [7.3 setup](ASSESSMENT_MANAGEMENT.md#local-isolated-verification-commands). For 7.4 the preferred port and replica-set name are 27974/phase74qa. Run the cached binary in a dedicated terminal:

```powershell
$phase74Port = 27974
$probe = [System.Net.Sockets.TcpClient]::new()
try {
  try { $probe.Connect('127.0.0.1', $phase74Port) } catch [System.Net.Sockets.SocketException] {}
  if ($probe.Connected) { throw 'Choose an unused loopback port' }
} finally { $probe.Dispose() }
$phase74Data = Join-Path (Get-Location) ('.cache\phase74-mongo-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $phase74Data | Out-Null
$mongo = (Resolve-Path -LiteralPath '.cache\phase4\mongo\mongodb-win32-x86_64-windows-8.0.38\bin\mongod.exe').Path
& $mongo --bind_ip 127.0.0.1 --port $phase74Port --replSet phase74qa --dbpath $phase74Data
```

In a separate terminal initialize and check the primary:

```powershell
@'
import mongoose from './server/node_modules/mongoose/index.js';
const client=new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27974/?directConnection=true',{serverSelectionTimeoutMS:10000});
try {
  await client.connect();
  const admin=client.db('admin');
  await admin.command({replSetInitiate:{_id:'phase74qa',members:[{_id:0,host:'127.0.0.1:27974'}]}});
  for(let i=0;i<40;i++) {
    const hello=await admin.command({hello:1});
    if(hello.setName==='phase74qa'&&hello.isWritablePrimary){console.log('Disposable primary ready');break;}
    if(i===39)throw Error('Primary unavailable');
    await new Promise(resolve=>setTimeout(resolve,500));
  }
} finally {await client.close();}
'@ | node --input-type=module
```

After runners return, verify `hello`, `getCmdLineOpts` and database names against the exact owned dbpath. Only admin, config and local should remain. In a separate terminal, run the following read-only check using the exact path printed by the original startup terminal.

```powershell
@'
import mongoose from './server/node_modules/mongoose/index.js';
const client=new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27974/?directConnection=true',{serverSelectionTimeoutMS:5000});
try {
  await client.connect();
  const admin=client.db('admin');
  const hello=await admin.command({hello:1});
  const opts=await admin.command({getCmdLineOpts:1});
  const names=(await admin.admin().listDatabases({nameOnly:true})).databases.map(d=>d.name).sort();
  if(hello.setName!=='phase74qa'||!hello.isWritablePrimary||
     hello.hosts?.length!==1||hello.hosts[0]!=='127.0.0.1:27974'||
     opts.parsed.net.bindIp!=='127.0.0.1'||opts.parsed.net.port!==27974||
     JSON.stringify(names)!==JSON.stringify(['admin','config','local'])) throw Error('Unexpected replica or database inventory');
  console.log({dbPath:opts.parsed.storage.dbPath,databases:names});
} finally {await client.close();}
'@ | node --input-type=module
if ($LASTEXITCODE -ne 0) { throw 'Cleanup preflight failed' }
netstat -ano -p tcp | Select-String ':27974\s.*LISTENING'
Get-Process -Name mongod -ErrorAction SilentlyContinue | Select-Object Id,Path,StartTime
```

Compare the returned dbPath exactly with the original uniquely generated path and confirm that the listener belongs to the original mongod. Stop the original mongod with Ctrl+C, wait for it to exit, and use this guarded cleanup from repository root in the original terminal (retain the exact generated phase74Data variable). If the expected directory or process ownership is uncertain, retain it.

```powershell
$phase74Root = (Resolve-Path -LiteralPath '.cache').Path
$phase74Target = (Resolve-Path -LiteralPath $phase74Data).Path
$phase74Item = Get-Item -LiteralPath $phase74Target -Force
if ((Split-Path -Parent $phase74Target) -ne $phase74Root -or
    $phase74Item.Name -notmatch '^phase74-mongo-[0-9a-f]{32}$' -or
    ($phase74Item.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'Unexpected cleanup target' }
if (netstat -ano -p tcp | Select-String ':27974\s.*LISTENING') { throw 'Disposable listener still running' }
if (Get-ChildItem -LiteralPath $phase74Target -Recurse -Force | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }) {
  throw 'Linked directory detected; retain data'
}
Get-Item -LiteralPath $phase74Target
# Only after confirming the exact resolved path and exclusive disposable ownership:
Remove-Item -LiteralPath $phase74Target -Recurse -Force
```

Never apply to development Atlas, unrelated local data or the entire cache. Preserve real .env files. Scope boundaries for 7.5–7.8 remain final scoring, result finalization/release, rankings and leaderboards, coordinator analytics, React integration and final Phase 7 acceptance.

## Complete file inventory

| Area | Created files |
| --- | --- |
| Model | server/src/models/assessmentAttempt.model.js |
| Domain | server/src/services/assessments/attemptPolicy.js, participation.js, execution.js (same directory) |
| HTTP | server/src/validators/assessmentAttempt.validator.js, server/src/controllers/assessmentAttempt.controller.js, server/src/routes/studentAssessment.routes.js |
| Verification | server/tests/assessmentAttemptPolicy.test.js, server/tests/assessmentAttemptIntegration.test.js, server/tests/manual/phase74Postman.js |
| Guide | docs/ASSESSMENT_PARTICIPATION.md |

| Area | Modified files |
| --- | --- |
| HTTP integration | server/src/app.js, server/src/routes/assessment.routes.js, server/src/controllers/assessment.controller.js, server/src/controllers/institution.controller.js, server/src/middleware/errorHandler.js |
| Shared model and institution/assessment integration | server/src/models/execution.model.js, server/src/services/assessments/authoring.js, holds.js, snapshots.js (same directory), server/src/services/institutions/institutions.js, memberships.js (same directory) |
| Judge and practice isolation | server/src/services/judge/budget.js, queue.js, read.js, verdicts.js (same directory), server/src/workers/judge.worker.js, server/src/constants/analyticsPolicy.js, server/src/services/revisions/reviews.js |
| Strengthened existing test | server/tests/analyticsPolicy.test.js |
| Postman | postman/CodeCampus.postman_collection.json, postman/CodeCampus.local.postman_environment.json, scripts/validate-postman.mjs |
| Documentation | README.md, docs/PROJECT_SPEC.md, docs/ARCHITECTURE.md, docs/API_SPEC.md, docs/DATABASE_SCHEMA.md, docs/PROGRESS.md, docs/PHASE_7_PLAN.md, docs/PHASE_7_CONTRACTS.md (status headers only for plan/contracts) |

The final worktree contains 30 modified files and 11 new files (41 total). The prior Milestone 7.3 audit remains unchanged. There are no client or dependency changes. Existing Postman folders are structurally identical to HEAD. The source scope is the new attempt model/HTTP domain, directly related hold/job coordination, clock injection and practice isolation. The final redacted scan found no matching credential patterns, generated artifact paths, nonblank exported credential/fixture fields or whitespace issues. Real environment paths are ignored; only .env.example files are tracked. No staged changes. Git emitted its existing line-ending conversion notices.

## Implementation acceptance verification — December 26, 2026

| Checkpoint | Actual verification | Status |
| --- | --- | --- |
| A | Clean committed 7.3 baseline, approved contract/model/route/transaction mapping, disposable primary ownership | PASS |
| B | Roster-only discovery, exact role and owner checks, immutable version and unique attempt creation; initial focused suite plus final test run | PASS |
| C | Exact half-open time, clipped late start, same-deadline replay, concurrent starts, expiry, cancellation/revocation and finish; final controlled-clock tests | PASS |
| D | Immutable snapshot and digest, Java/source/single sample restrictions, duplicate keys, distinct-request race, frozen job context and privacy | PASS |
| E | Shared ledger/rate/queue, mock verdict/failure/uncertainty/unused hold, practice isolation and state-consistent job settlement | PASS |
| F | Real transaction rollback, concurrent admission/finish/revocation/suspension/cancellation, stale lease, inactive/zero-hold recovery and 7.3 F-01 regressions | PASS |
| G | All twelve routes, all three approved collection groups, isolated Newman, final backend regression and documentation | PASS |

The initial focused attempt policy/integration run passed 23 tests. The expanded focused eight-file assessment, institution and judge run passed 212. The first full suite had 618 passes and one failure because the old analytics-policy test asserted an exact match without the new required assessment-context exclusion. Strengthened that assertion to include `assessmentContext: null`. Subsequent full runs passed 620/620, including the aligned controlled worker clock. The final full suite includes four additional contention/recovery cases and the safe integrity incident response.

| Final verification | Observed result | Failed / skipped / pending |
| --- | --- | --- |
| New Milestone 7.4 tests (included in full) | 39 (4 unit, 35 real integration) | 0 |
| Expanded focused run before five additional cases | 212 across 8 files | 0 |
| Full sequential backend | 624 across 31 files, 102.32 seconds | 0 |
| Milestone 7.4 Newman | 44 requests / 229 assertions / 44 response scripts / 70 prerequest scripts | 0 |
| Milestone 7.3 Newman regression | 42 / 196 / 42 / 46 | 0 |
| Milestone 7.2 Newman regression | 68 / 331 / 68 / 73 | 0 |
| Phase 6 Newman regression | 73 / 267 / 73 / 74 | 0 |
| Postman export | 333 requests, all 12/13/23/25 corresponding milestone routes | 0 |
| Frontend (prior verified run, reused) | 101/101; lint/build passed | 0 |
| Git whitespace, credential/artifact/path review | PASS | 0 |

Full backend totals include focused cases. Frontend tests, lint and build were not rerun because there are no client/dependency changes or changes to existing practice response shapes. The prior Phase 6 browser evidence remains historical. The existing Monaco bundle warning and Newman DEP0176 warning are non-blocking.

### Mandatory implementation requirements (20)

| Requirement | Reviewed implementation and test evidence | Status |
| --- | --- | --- |
| Authorized student participation | Frozen roster, live account/approval, early/end/mode denial, staff routes scoped | PASS |
| Correct attempt ownership | Own attempt and roster IDs, foreign student/read/admission denial | PASS |
| Server-controlled deadlines | Immutable clipped deadline, exact start/end/deadline, injected guarded receipt vs admission test | PASS |
| Valid lifecycle transitions | Start/finish/replay, expiry, revocation, suspension, event cancellation; terminal history | PASS |
| Immutable assessment problem execution | Frozen snapshot digest, rejected corruption, library mutation does not affect jobs | PASS |
| Secure assessment submission admission | Strict Java/payload/bytes, snapshot problem and sample ownership, limits, guard timing | PASS |
| Correct reserved credit consumption | Exact unallocated hold transfer, shared plus per-user ledgers, unused/uncertain handling | PASS |
| Judge worker integration | Existing claim, lease, mock provider, verdict persistence, failure/recovery | PASS |
| Duplicate execution prevention | Unique user/operation/key, assessment fingerprint, same-key and changed-payload checks | PASS |
| Concurrent operation safety | Distinct and duplicate starts/jobs, finish and institution mutation races, no negative credit | PASS |
| Idempotent recovery | Expiry with zero hold, stale lease, cancellation/finish replay and F-01 current/noncurrent sweep | PASS |
| Transaction rollback | Injected Execution insertion failure rolls back counters, hold and rate; prior publication/audit tests | PASS |
| Institutional isolation | Current generations, own scope, administrator/coordinator participant lists, revoked membership rejection | PASS |
| Hidden test-case protection | Private snapshots, safe sample projection, no hidden diagnostics, terminal DTO redaction | PASS |
| Existing practice functionality preserved | Shared queue/rate/credit rules, null/absent context filter, unchanged practice/analytics/revision/track/planning regression | PASS |
| F-01 remediation preserved | Existing future inactive, valid future, rotation, current/expired and rollback tests passed within full suite | PASS |
| Zero live JDoodle credits | Only mock/disabled/injected adapters, no live assessment activation; runner 3 synthetic calls | PASS |
| Zero unauthorized Atlas operations | Isolated 127.0.0.1:27974 disposable fixture DBs | PASS |
| Successful automated verification | 624 backend, fresh Newman and export suite, no failed/skipped mandatory tests | PASS |
| Updated documentation | Guide, API/schema/architecture/spec/README/progress and plan/contract status headers | PASS |

### Exact acceptance gates from the approved Phase 7 plan milestone 7.4 row (9)

| Approved gate | Evidence | Status |
| --- | --- | --- |
| Early/late/eligible/ineligible start | Early and exact-end rejection, late clipped start, frozen roster, approval generation, inactive and wrong-role denial | PASS |
| Concurrent replay and finish | Same-event and competing starts, idempotent finish, concurrent finish/admission and replay | PASS |
| Exact deadline/late start/expiry | Half-open clock policy, guarded admission boundary, deadline finish/worker expiry and late start clipping | PASS |
| Wrong owner/problem/language | Foreign attempt/job/workspace denial, invalid problem, language and hidden sample selector | PASS |
| Queue/credit/rate exhaustion | Real practice queue constraint, protected hold, rate rejection, shared/single active-job enforcement and retained counts | PASS |
| Provider failure/lease expiry | Mock consumed/none/uncertain outcomes, wrong/compiler/runtime/time-limit verdicts, stale lease recovery without a second debit | PASS |
| Pending after deadline | Admission just before exclusive deadline, finish pending count, exact replay, post-deadline settlement with chronological timestamps | PASS |
| No bypass/leak/mode or practice contamination | Gate and authorization, digest verification, mock-only config checks, source and hidden-case privacy, official evidence predicates and full legacy regression | PASS |
| Assessment Discovery, Participation, Execution folders | All three guarded folders, all 12 routes, 44/229 actual Newman and 333-request export | PASS |

**Implementation-ready PASS — all 20 mandatory implementation requirements and all 9 exact plan gates passed.** Independent final acceptance audit and user approval remain pending. No live assessment activation, score, ranking, result release, analytics or frontend assessment pages were introduced.

## Actual disposable environment cleanup

The verification-owned replica set phase74qa was started with the cached MongoDB Community 8.0.38 binary (PID 7688, 127.0.0.1:27974), at `C:\Users\aksha\CodeCampus\.cache\phase74-mongo-542b3e520acf437d887280ee88b9b6f3`. After all suites and Newman runners, the read-only preflight confirmed the replica name, exact loopback bind, primary status, exact dbpath and only admin, config and local databases. Verified the listener's PID, executable, direct-child resolved path and absence of linked files; stopped only that owned process and waited for exit. Port 27974 was confirmed closed and only the exact generated directory was recursively removed. The failed runner's earlier empty orphan database had already been separately verified and dropped within this owned primary. Cleanup is complete; the guarded instructions above are for a future disposable setup. No unrelated local data, Atlas data, cache roots or real environment files were touched.

## Focused 7.4-F-01 remediation — December 27, 2026

The independent December 26 audit failed the historical participant lifecycle criterion. Both staff participant views used current ineligibility to report a withdrawal after the assessment ended, even where the frozen row had no recorded withdrawal. The user approved focused remediation. The original audit and its finding are preserved in [MILESTONE_7_4_AUDIT.md](MILESTONE_7_4_AUDIT.md#focused-remediation-and-final-re-audit--december-27-2026).

The shared `listParticipants` service projects eligibilityStatus from the existing applicable open-event `withdrawal` value or the roster's persisted `withdrawnAt`. This preserves historical classifications, including genuine prior withdrawals, while live student eligibility continues to use `inspectRoster`'s current reason. Staff filters and counts use the same projection. No schema, new state, credit accounting, authorization, or route contract changed.

Before remediation, a post-end membership revocation changed both staff views from eligible to withdrawn, not-started 1 to 0 and withdrawn 0 to 1, with a null withdrawal time/reason. After remediation, both views remain eligible with not-started 1 and withdrawn 0. Complete frozen roster and ledger records were unchanged in both probes (initial hold 5, remaining 0, each daily ledger 0 reserved/consumed/uncertain). The independent active scenario still reports a real withdrawal with timestamp/reason, cancelled attempt and 409 for a new submission. Ten new isolated integration cases cover end boundary, historical submitted/expired attempts and settled executions, upcoming and active withdrawal, repeated revocation and reapproval, deactivation, suspension, mixed pagination and open-event lazy recovery. All ten selected regressions passed after the fix.

| Final re-audit verification | Actual result |
| --- | --- |
| New historical and lifecycle cases | 10/10 PASS, 35 intentionally unselected in targeted run |
| Nine-file focused backend suite | 233/233 PASS, 59.45s |
| Full sequential backend | 634/634 across 31 files, 107.99s |
| Milestone 7.4 Newman | 44 requests, 229 assertions, 44 response scripts, 70 pre-request scripts, zero failed or pending |
| Milestone 7.3 Newman | 42 requests, 196 assertions, 42 response scripts, 46 pre-request scripts, zero failed or pending |
| Milestone 7.2 Newman | 68 requests, 331 assertions, 68 response scripts, 73 pre-request scripts, zero failed or pending |
| Postman export validator | 333 requests, all milestone routes and scripts passed |
| 7.3 F-01 worker recovery | All seven fresh real worker-claim regression cases passed |
| Independent historical and active probes | PASS after fix |

All three Newman persisted fixture invariants matched. The 7.4 scenario consumed three simulated credits and released two of the five reserved, with no remaining reserved or uncertain credits. The previous Phase 6 Newman and frontend 101/101 tests, lint and build are reused as unaffected evidence. Manual Postman Desktop remains optional and unverified. The initial mixed-roster test setup used the default one-person limit and failed publication, then passed after setting the authorized two-person limit in the test fixture.

The new remediation-only `phase74qa` replica was verified writable on loopback port 27974. All synthetic databases were dropped (only admin/config/local remained), the exact owned PID 24308 exited, the listener closed and only `.cache/phase74-remediation-mongo-fe8e7523105d4cdba4447bc4b2f19e8a` was removed. No live provider or Atlas operations, no real .env changes. **Final re-audit PASS, 20/20 mandatory and 9/9 plan gates, zero remaining findings or mandatory blockers.** Awaiting explicit user approval to commit. Milestone 7.5 has not started.
