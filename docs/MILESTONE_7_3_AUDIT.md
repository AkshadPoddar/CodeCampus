# Milestone 7.3 — Final acceptance audit

**Audit date:** December 25, 2026

**Branch:** `feature/phase-7-contests-and-coordinator`

**Starting HEAD:** `98a7102` (committed Milestone 7.2)

**Current acceptance recommendation after F-01 remediation:** **PASS — user approval and commit pending.** See the [focused remediation and final re-audit](#focused-remediation-and-final-re-audit--december-25-2026) at the end of this document.

**Original acceptance recommendation (historical audit):** **FAIL — remediation required.**

The approved assessment authoring API, scoped administration, transactional publication and most lifecycle behavior meet the contracts. All previously recorded automated suites and final Newman verification passed. Independent review found a reproducible gap in the existing mock worker's recovery of unallocated holds for future-dated assessments when an eligible account becomes inactive. The current/future/expired bounded recovery requirement is therefore incomplete. No production code or test assertions were changed during this audit.

| Acceptance summary | Result |
| --- | --- |
| Mandatory implementation criteria | 18 PASS / 3 FAIL / 0 BLOCKED (21 total) |
| Exact Phase 7 plan criteria | 7 PASS / 0 FAIL / 0 BLOCKED (7 total) |
| Findings by severity | Critical 0, high 0, medium 1, low 0 |
| Prior full backend regression | 578/578 PASS |
| Prior final assessment Newman | 42/42 requests, 196/196 assertions PASS |
| Fresh targeted probes | Future-window recovery FAIL; administrator publication denial and concurrent archive/publication PASS |
| User approval and commit | Pending remediation and re-audit |

The seven exact plan gates are evaluated individually below. The broader mandatory requirements and approved schema/transaction contracts cover future hold recovery as well. Previous implementation verification counts remain valid for the scenarios exercised.

## Scope and approved requirements

Reviewed AGENTS.md, the [Phase 7 plan](PHASE_7_PLAN.md), [Phase 7 contracts](PHASE_7_CONTRACTS.md), [assessment implementation and verification guide](ASSESSMENT_MANAGEMENT.md), [progress](PROGRESS.md), [Milestone 7.2 audit](MILESTONE_7_2_AUDIT.md), [API specification](API_SPEC.md), [database schema](DATABASE_SCHEMA.md), project specification and [architecture](ARCHITECTURE.md). Compared all modified files with HEAD and inspected all untracked implementation files, including services, schemas, routes, policy, tests and runner. The plan and contracts changes are implementation-status updates. The original approved acceptance gates remain intact.

The assessment routes are mounted through existing institution routers at `/api/v1`. All 13 approved routes are represented by the following inventory and exercised by the final Assessment Management collection.

| Role | Method and route relative to institutional prefix | Result |
| --- | --- | --- |
| Coordinator | GET /assessments | PASS |
| Coordinator | POST /assessments | PASS |
| Coordinator | GET /assessments/:assessmentId | PASS |
| Coordinator | PATCH /assessments/:assessmentId | PASS |
| Coordinator | GET /assessments/:assessmentId/capacity | PASS |
| Coordinator | POST /assessments/:assessmentId/publish | PASS |
| Coordinator | POST /assessments/:assessmentId/cancel | PASS |
| Coordinator | POST /assessments/:assessmentId/archive | PASS |
| Administrator | GET /assessments | PASS |
| Administrator | GET /assessments/:assessmentId | PASS |
| Administrator | POST /assessments/:assessmentId/cancel | PASS |
| Administrator | POST /assessments/:assessmentId/archive | PASS |
| Administrator | POST /capacity-confirmations | PASS (conditional gate, HTTP 409) |

Coordinator prefix is `/coordinator/institutions/:institutionId`; administrator prefix is `/admin/institutions/:institutionId`. The existing administrator activity endpoint gains the approved assessment status counts. Student assessment attempts, timed submission endpoints, scored executions, result computation, rankings, leaderboards, assessment analytics and frontend functionality are outside the changed implementation. There are no frontend files, package manifests or dependency lockfiles in the diff. The conditional live pilot remains disabled and no CapacityConfirmation collection is introduced. Milestone 7.4 has not started.

## Architecture and security review

- `institution.routes.js` uses existing no-store, authentication, live global-role authorization and shared per-account read/write rate limits (60/15 per minute). `assessment.routes.js` mounts draft creation, update, preview and publication only under the coordinator router. Administrator oversight is limited to explicit scoped list/detail, cancellation/archive and the closed confirmation route. A fresh probe returned 404 for an administrator publication path and 403 for an administrator using the coordinator publication route.
- `institutions/scope.js` validates an active current account and the current approved coordinator relationship. Scoped reads verify institution status and use snapshot transactions, and mutations serialize with institution coordination. `authoring.js` looks up each assessment by both institution ID and assessment ID. Revocation invalidates a prior token's authorization. Administrators retain explicit historical oversight after suspension; coordinators lose access. Foreign resources return generic 404. A read already observing an authorized pre-revocation snapshot can complete consistently.
- `assessment.validator.js` provides strict Zod bodies, nested eligibility and problem objects, ObjectId parsing, unique references, explicit-offset dates, merged schedule checks, safe integer versions and bounds for pagination/search. Server-assigned ownership, status, budget, published revision, scoring-related results and role cannot be injected. Version/state guards reject stale or forbidden lifecycle changes. User-supplied descriptions and instructions are ordinary staff text.
- `staffView` constructs an explicit assessment DTO. It keeps private budget keys, confirmation/fingerprint fields, withdrawal accounting, private audit reasons, full snapshots and case streams out of the response. Authorized staff can read the expressly approved compact problem summaries and capacity data. Snapshot sample/hidden arrays and digest are select:false. Existing tests and Newman assert the absence of hidden-case contents, passwords, verification notes and internal fields, and assert no-store. The audit identified no public hidden-case or credential disclosure.
- List queries use institution filters, escaped literal search, at most 25 results per page, a maximum page of 1,000 and the shared aggregation timeout. Some count/filter work scales with retained institution history; production-scale query performance is unmeasured. Publication bounds reference arrays, snapshots, qualifying relationships and open-event reconciliation. Rate limits remain process-local as in 7.2.
- The expanded InstitutionalAudit enums cover five assessment lifecycle events and their before/after states. Audit insertion occurs within the corresponding transaction. Safe field names and bounded reasons follow the existing audit mechanism; there is no public audit mutation route. Replays avoid duplicates. The real database test injecting an audit insertion error demonstrates rollback of the assessment, snapshot, roster and usage writes.

## Database and concurrency review

| Collection / coordination | Reviewed implementation |
| --- | --- |
| assessments | Institution-scoped draft fields, immutable-by-service published configuration, expected version filters, published version, server-owned budget and transition metadata; indexes (institutionId, status, startAt, _id) and (institutionId, status, endAt, _id). |
| assessmentproblemsnapshots | Private ordered cases, canonical captured-field SHA-256 and unique (problemId, revision); no update/delete route. Reuse verifies both stored and new digest. Strict case count, byte and BSON bounds. |
| assessmentrosters | Unique (assessmentId, studentId), student/event and institution/student/event lookup indexes; partial positive-hold budgetKey/holdReleasedAt/assessmentId index. Frozen identity, generation, qualifying batch and analytics tags; mutable withdrawal and unallocated-hold state. |
| JudgeUsage / JudgeGate | Existing shared and per-user provider-window ledgers and single transaction gate; no additional usage ledger. |
| Institution / User / Problem | Reuse institution coordination, sorted eligible account writes and existing problem parent admission counter. |
| InstitutionalAudit | Existing institution/time index and append-only lifecycle metadata. |

The three new model indexes are explicitly initialized before mutations. Publication enters `queueTransaction` and writes JudgeGate first, locks/validates the institution and current assignment, resolves the frozen roster and coordinates eligible users, captures published problem parents in sorted ID order and reads their exact cases. The same transaction verifies capacity, inserts or verifies snapshots, reserves the shared and per-student envelope, inserts roster rows and conditionally advances the assessment version with its audit. Snapshot isolation with majority writes, unique keys and document contention align the path with existing parent-first library changes. No provider request occurs inside the transaction.

Roster resolution requires current approved institutional membership and active student account. Batch eligibility unions matching active frozen relationships and deduplicates students. The frozen membership generation, qualifying batch generation and active analytics batch tags are retained independently of later assignment changes. Membership revocation, batch removal/archive and institution suspension use gate-first transactions when they affect holds, preserving prior rows. The membership reapproval test confirms the generation is retained; batch-union and suspension tests confirm appropriate release. Finding F-01 below limits the independent account-inactivity recovery path.

`cancelAssessment` is open/upcoming only and `archiveAssessment` is draft-only in 7.3–7.4, as required until finalization. Cancellation/archival and publication replay exact versions, and distinct stale requests conflict. Cancellation and release run under JudgeGate. Each hold debit uses the exact window key and conditionally sufficient reserved balance; the row is zeroed in the same transaction as both ledgers. Consumed and uncertain credit totals are never released as unused holds. Existing tests cover same-event publication/cancellation, cross-institution shared reservation contention, practice-credit protection, cancellation/publication race, expiry and audit rollback. The new audit probe additionally raced archive with publication at version 1: publish returned 200, archive returned 409, one transition audit and one snapshot/roster committed. Cancellation then zeroed both usage ledgers. No execution was created.

## Execution capacity review

`capacity.js` checks simulated mode, mock provider, development/test environment and enabled worker. The existing configuration maps disabled judging to a disabled provider; production mock is rejected. Output-based live and verified modes fail closed. The closed administrator confirmation endpoint checks authority/scope and returns `grading_mode_unavailable`; a confirmation cannot bypass policy. Capacity preview is read-only and publishes only after rechecking under the gate.

Worst credits are the sum of full-suite case count times allowed submissions plus allowed single-sample runs, multiplied by roster size. Shared and per-student available balances subtract consumed/uncertain/reported/external-estimate and reserved amounts. The queue burst, current active jobs, service time, wait, workload, reset window and drain checks are bounded per the approved plan. Future mock windows are reserved independently by key. Ordinary practice still uses the existing ledger and cannot spend held credits. Current/expired window recovery and explicit cancellation, suspension, membership and batch withdrawal releases are protected by the same gate. The targeted defect concerns recovery of ineligible **future-window** holds in normal worker processing.

## Material finding

### F-01 — Future-window inactive-account hold skipped by ordinary worker recovery

**Severity: Medium. Status: FAIL, blocks final acceptance.**

**Affected code:** [holds.js](../server/src/services/assessments/holds.js), especially `recoveryRows` (lines 91–95), `hasRecoverableHolds` and `recoverDueHolds`; [queue.js](../server/src/services/judge/queue.js), `claimExecution` (lines 127–133); coverage in [assessmentIntegration.test.js](../server/tests/assessmentIntegration.test.js), the deactivated-account test (lines 332–342).

**Contract:** The AssessmentRoster index contract calls for lazy cleanup of current, future and expired holds in bounded batches. The plan requires release of unallocated holds for ineligibility through existing recovery entry points and worker ticks. Current activity remains necessary for eligibility and a recorded withdrawal is terminal.

**Implementation:** `recoveryRows` selects older mock budget keys and the current key only. Worker claim calls `hasRecoverableHolds` through this selector. A future-published event whose account becomes inactive cannot be detected by ordinary mock worker ticks until the budget window becomes current, unless an operation explicitly recovers that future key. Institutional revocation, batch removal and suspension each have a separate immediate reconciliation hook and are unaffected by this finding.

**Fresh isolated reproduction:** Created a uniquely named audit database on the verified loopback `phase73qa` primary, started the HTTP app with test/mock configuration, published a synthetic event two days in the future with one eligible student and two held credits, then set that synthetic account inactive (the existing integration test uses the same direct account-state change). Called the normal `claimExecution(config.judge)` path, with no jobs and no provider dispatch. Observed:

| Observation | After ordinary worker claim | After explicit recovery of future budget key |
| --- | ---: | ---: |
| Roster holdRemaining | 2 | 0 |
| Withdrawn | No | Yes, inactive-account |
| Shared reserved credits | 2 | 0 |
| Execution records | 0 | 0 |

The helper `recoverWindowHolds` correctly releases the hold when explicitly given its exact future key, explaining why the existing deactivated-account integration test passes. The audit probe completed successfully as a reproduction of the defect; the behavior fails the requirement. The synthetic audit database was dropped on disconnect.

**Impact:** Stale reservations unnecessarily reduce available simulated credits for the future event window and leave the roster without a terminal withdrawal while the account remains inactive. If activity returns before the worker observes that window, the transient inactivity can be missed altogether. Direct numeric reservation consistency and no-overbooking protections still hold. Current student attempt access is outside 7.3, and live activation is disabled; this is a bounded simulation-capacity and lifecycle defect rather than an observed live execution or institutional access bypass.

**Proposed remediation:** Add bounded, starvation-safe recovery for future positive-hold windows to the existing recovery path and preserve the gate-first transactional revalidation and exact conditional ledger debits. Consider coordination with any account status mutation that becomes supported so withdrawals cannot be lost across reactivation. Add a real isolated integration test that invokes the normal worker claim path for a future inactive account, checks both ledgers, verifies idempotent withdrawal/replay and ensures valid future reservations remain held. Retest the focused assessment/institution/judge suites and Newman after remediation. No later milestone features are required.

## Acceptance criteria

PASS denotes satisfaction based on reviewed implementation plus prior or fresh applicable evidence. FAIL identifies an established deviation. These are the 21 mandatory criteria from the implementation brief, evaluated independently of the prior implementation-ready summary.

| # | Requirement | Supporting implementation evidence | Supporting verification evidence | Limitation / status |
| ---: | --- | --- | --- | --- |
| 1 | All approved authoring functionality | 13 routes, three models, scoped drafts, snapshots, roster and holds | 42 requests/196 assertions; working-tree review | **FAIL** F-01 leaves future hold recovery incomplete. |
| 2 | Invalid configurations and dates rejected | Strict Zod, merged schedule checks, publication validation | 19 policy tests and invalid draft/publication cases | PASS |
| 3 | Duplicate/unavailable problems rejected | Unique selection and published Java reference/case checks | Unit duplicate and real missing/unavailable suite tests; Newman 400 | PASS |
| 4 | Publication atomic | Gate/parent coordination, one transaction for all writes | Real audit-failure rollback and concurrent publication | PASS |
| 5 | Published snapshots immutable | Parent revision lock, canonical digest, unique revision and private snapshot | Existing capture/reuse, library mutation and concurrent lifecycle tests | PASS |
| 6 | Participant rosters frozen according to contracts | Resolve approved active accounts, freeze approval/batch generation and immutable identity | Union deduplication, reapproval and withdrawal tests; fresh future-inactivity probe | **FAIL** Frozen fields are correct; F-01 leaves a future ineligible row without withdrawal. |
| 7 | Execution capacity reservations consistent | Shared/per-student reservations, exact-key conditional release | Real credit/uncertainty tests, Newman zeroed ledger invariants; future-inactivity probe | **FAIL** F-01 retains unneeded future holds. Numeric nonnegative accounting is intact. |
| 8 | Concurrent publication cannot overbook | Shared gate serializes global/user capacity checks | Same-event, same-user and cross-institution concurrency tests | PASS |
| 9 | Cancellation and archival obey lifecycle/accounting | Conditional state/version, draft-only archive and hold release | Cancellation/archival replay, published archive rejection, fresh archive vs publish race | PASS |
| 10 | Cross-institution access prevented | Active assignment, institution+assessment parent filters | Real HTTP and Newman foreign coordinator/forged ID denial | PASS |
| 11 | Revoked coordinators denied | Current relationship within scope, independent live JWT account lookup | Existing-token revocation test and Newman revoke/reapprove | PASS |
| 12 | Transaction failures leave no partial records | Single transaction and rollback, guarded updates | Injected audit failure, no residual snapshots/rosters/usage | PASS |
| 13 | Required audit events generated | Enumerated lifecycle actions, same transaction and replay guard | 13 Newman audits including 11 assessment actions, fresh race one transition audit | PASS |
| 14 | All required automated tests pass | Existing unmodified test and export workflow | 578 backend, 101 client, lint/build, export checks all passed | PASS for executed suites; fresh F-01 demonstrates a coverage gap separately. |
| 15 | Automated Postman verification passes | Guarded isolated fixture, actual HTTP logins, DB assertions, finally cleanup | Final 42/42 requests, 196/196 assertions and zero failures | PASS |
| 16 | Existing Phases 1–6 and Milestone 7.2 functional | Reused judge/institution interfaces; no learning/Frontend changes | Full regression; 7.2 Newman 68/331, Phase 6 Newman 73/267 | PASS |
| 17 | Frontend source unchanged | No client paths in diff | Git inventory plus prior client regression | PASS |
| 18 | Documentation updated | Guide, project/API/architecture/schema/progress and audit report | Documentation and whitespace review | PASS, audit finding supersedes prior acceptance-ready summary. |
| 19 | Zero live JDoodle credits | Test/mock or disabled/injected provider; no dispatch in probes | Prior runner and probes zero execution/provider requests | PASS |
| 20 | No unauthorized Atlas modifications | Explicit loopback fixture connections, controlled test db names | Verified local primary and post-probe cleanup | PASS |
| 21 | Credential/artifact review passes | Export variables blank, no tracked real environment or generated path | Fresh redacted content scan and Git checks | PASS |

### Exact approved Phase 7 plan criteria (Milestone 7.3 row)

| Requirement | Supporting implementation | Supporting verification | Limitation / status |
| --- | --- | --- | --- |
| Invalid configs and dates | Draft/schema/schedule policy | Unit and invalid publication integration | PASS |
| Duplicate/unavailable problems | Unique references and availability checks | Unit, HTTP and Newman rejection | PASS |
| Available published snapshot atomic vs concurrent edit | Existing problem-parent coordination | Concurrent lifecycle writer vs publication, one revision or clean rejection | PASS |
| Immutable content | Versioned frozen snapshot and published-state guard | Reuse/library change test, published edit denied | PASS |
| Capacity/mode rejection and concurrent reserve/cancel/archive/rollback | Gate, version checks, transaction, mode gate | Same-event and cross-institution races, cancellation and fresh archive race, audit rollback, live-mode rejection | PASS for named checks; F-01 relates to additional future-window recovery contract. |
| Scoped authoring | Current account and assignment, role-specific route mounting | Real cross-scope, revoked-token, administrator publication denial probes | PASS |
| Assessment Management folder | All 13 routes and guarded fixture | 42 requests, 196 assertions; export validator 289 total | PASS |

## Verification evidence

The historical figures are actual implementation and final automated verification results reported earlier in this session and recorded in PROGRESS.md and ASSESSMENT_MANAGEMENT.md. The final audit reused those runs. It performed only the two specific isolated probes above to investigate the future recovery defect and directly confirm the archive/publication concurrency and administrator publication boundary. No full suite or complete Newman run was repeated.

| Prior verification | Passed | Failed/skipped/pending |
| --- | ---: | ---: |
| Assessment unit tests | 19 | 0 |
| Assessment integration tests | 19 | 0 |
| Existing institutional tests | 38 | 0 |
| Full backend regression (includes all above) | 578 across 29 files, 167 integration | 0 |
| Final Milestone 7.3 Newman requests / assertions | 42 / 196 | 0 |
| Milestone 7.3 response / pre-request scripts | 42 / 46 | 0 |
| Milestone 7.2 Newman requests / assertions | 68 / 331 | 0 |
| Phase 6 Newman requests / assertions | 73 / 267 | 0 |
| Postman export validator | 289 requests; all 13/23/25 Milestone 7.3, 7.2 and Phase 6 routes | 0 |
| Sequential frontend tests | 101 | 0 |
| Frontend lint and production build | Both passed | 0 |

The final Newman run exited 0. All eleven expected invariants matched: 4 assessments, 2 archived drafts, 2 cancelled published events, 1 immutable reused snapshot, 2 historical roster rows, each holdInitial = 6, each holdRemaining = 0, 2 ledgers with reserved/consumed/uncertain = 0, 13 audits and 0 executions and 0 live provider requests. The 7.2 runner retained its expected institutions, relationships, batches, memberships and audits; Phase 6 preserved revision schedules, reviews, enrollment, daily plan, practice history and zero usage. The prior Windows Vite cache EPERM issue informed the successful sequential client approach using `--test-concurrency=1`. The existing Monaco 2,733.11 kB chunk warning and Newman DEP0176 warning remain.

The two current probes used fresh uniquely named fixture databases on the verified local writable primary, synthetic accounts and only simulated mock configuration. The HTTP app was closed and only each probe-owned database was dropped. The claim probe returned no job; both probes confirmed zero Execution records. No provider was dispatched.

## Repository and credential review

Before this audit's documentation changes, Git listed 19 tracked files with modifications and 17 new untracked files. This matches the implementation guide's [file inventory](ASSESSMENT_MANAGEMENT.md#file-inventory-and-repository-review). The complete inventory follows.

| Area | Modified files |
| --- | --- |
| Documentation | README.md, docs/API_SPEC.md, docs/ARCHITECTURE.md, docs/DATABASE_SCHEMA.md, docs/PHASE_7_CONTRACTS.md, docs/PHASE_7_PLAN.md, docs/PROGRESS.md, docs/PROJECT_SPEC.md |
| Postman | postman/CodeCampus.postman_collection.json, postman/CodeCampus.local.postman_environment.json, scripts/validate-postman.mjs |
| Institution integration | server/src/constants/institutionPolicy.js, server/src/controllers/institution.controller.js, server/src/models/institutionalAudit.model.js, server/src/routes/institution.routes.js, server/src/services/institutions/batches.js, institutions.js, memberships.js (same directory) |
| Judge integration | server/src/services/judge/queue.js |

| Area | New files |
| --- | --- |
| Documentation | docs/ASSESSMENT_MANAGEMENT.md |
| Policy, validation | server/src/constants/assessmentPolicy.js, server/src/validators/assessment.validator.js |
| Models | server/src/models/assessment.model.js, assessmentProblemSnapshot.model.js, assessmentRoster.model.js (same directory) |
| Services | server/src/services/assessments/authoring.js, capacity.js, holds.js, lifecycle.js, roster.js, snapshots.js (same directory) |
| HTTP | server/src/controllers/assessment.controller.js, server/src/routes/assessment.routes.js |
| Verification | server/tests/assessmentPolicy.test.js, server/tests/assessmentIntegration.test.js, server/tests/manual/phase73Postman.js |

The old Postman collection and environment are structurally identical to HEAD once the new folder and 13 new variables are removed. All 11 exported password/token/secret fields and all 42 Phase 6/7.2/7.3 fixture fields were blank; of those fixture fields, 13 are Phase 7.3. New requests reference variable-based tokens. The folder guard permits only explicitly isolated loopback use. No credentials were printed. A targeted 36-file pattern scan found no credential-bearing MongoDB URI, literal JWT, private key marker, common API key prefix or literal JWT/JDoodle secret assignment. Real environment files were inspected by path only; server/.env is ignored and untracked, root/client environment paths are ignored, and only .env.example files are tracked. The cache and frontend build outputs are ignored. No staged files, generated artifacts, frontend or dependency changes, or unrelated production changes were found. Git whitespace checks for tracked and untracked files passed; normal LF-to-CRLF notices remain. This audit adds only this report and the progress entry.

## Optional manual verification and limitations

Postman Desktop remains optional and unverified. The user reported the imported environment did not display Milestone 7.3 variables; repository exports contain all 13 blank fixture variables and the Assessment Management folder. The exact cause remains unconfirmed, as does the cause of the earlier 7.2 Desktop authentication issue. Actual synthetic HTTP logins and all Automated Newman assertions passed. Do not repeat Desktop verification as a prerequisite for the automated result.

Real provider entitlement, production security/load verification, history retention, multi-process rate limiting, actual Atlas behavior and institution affiliation verification remain the already documented operational considerations. Scored execution and attempts require the later approved milestones. The identified simulated future-hold recovery gap is the only material finding in this audit. No live JDoodle credits or Atlas operations occurred.

## Remaining cleanup

Read-only inspection both before and after the two audit probes verified the same disposable single-node writable MongoDB replica set `phase73qa`, bind address 127.0.0.1, port 27973, host 127.0.0.1:27973. Only admin, config and local databases remained. The prior manual fixture and automated runner databases were absent. The exact dbpath from getCmdLineOpts is `C:\Users\aksha\CodeCampus\.cache\phase73-mongo-cc41df6b6591448a9b0017d7b944be52`. Observed mongod PID 27436, the cached MongoDB Community binary. It remains running in the user's original terminal for possible remediation verification. No directory was deleted.

Before eventual cleanup, run the following read-only preflight from the repository root using the exact expected path. If the topology, path, or database names differ, stop and retain the data until its ownership is established.

```powershell
@'
import mongoose from './server/node_modules/mongoose/index.js';
const client = new mongoose.mongo.MongoClient('mongodb://127.0.0.1:27973/?directConnection=true', {serverSelectionTimeoutMS:5000});
try {
  await client.connect();
  const admin = client.db('admin');
  const hello = await admin.command({hello:1});
  const opts = await admin.command({getCmdLineOpts:1});
  const names = (await admin.admin().listDatabases({nameOnly:true})).databases.map(d => d.name).sort();
  if (hello.setName !== 'phase73qa' || !hello.isWritablePrimary ||
      hello.hosts?.length !== 1 || hello.hosts[0] !== '127.0.0.1:27973' ||
      opts.parsed.net.bindIp !== '127.0.0.1' || opts.parsed.net.port !== 27973 ||
      opts.parsed.storage.dbPath !== 'C:\\Users\\aksha\\CodeCampus\\.cache\\phase73-mongo-cc41df6b6591448a9b0017d7b944be52' ||
      JSON.stringify(names) !== JSON.stringify(['admin','config','local'])) {
    throw Error('Unexpected instance or database inventory; retain data');
  }
  console.log('Confirmed disposable phase73qa; only internal databases remain');
} finally { await client.close(); }
'@ | node --input-type=module
if ($LASTEXITCODE -ne 0) { throw 'Cleanup preflight failed' }
netstat -ano -p tcp | Select-String ':27973\s.*LISTENING'
Get-Process -Name mongod -ErrorAction SilentlyContinue | Select-Object Id,Path,StartTime
```

Confirm the startup terminal and exclusive disposable ownership. Press Ctrl+C in that original mongod terminal and wait for it to exit. Then use the following guard from the repository root. Do not apply it to another directory. If the instance has restarted, repeat the preflight.

```powershell
$phase73Root = (Resolve-Path -LiteralPath '.cache').Path
$phase73Path = (Resolve-Path -LiteralPath '.cache\phase73-mongo-cc41df6b6591448a9b0017d7b944be52').Path
$phase73Expected = 'C:\Users\aksha\CodeCampus\.cache\phase73-mongo-cc41df6b6591448a9b0017d7b944be52'
$phase73Item = Get-Item -LiteralPath $phase73Path -Force
if ($phase73Path -ne $phase73Expected -or
    (Split-Path -Parent $phase73Path) -ne $phase73Root -or
    $phase73Item.Name -ne 'phase73-mongo-cc41df6b6591448a9b0017d7b944be52' -or
    ($phase73Item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
  throw 'Unexpected cleanup target'
}
if (netstat -ano -p tcp | Select-String ':27973\s.*LISTENING') {
  throw 'Disposable listener is still running'
}
if (Get-ChildItem -LiteralPath $phase73Path -Recurse -Force |
    Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }) {
  throw 'Linked directory or file detected; retain data'
}
Get-Item -LiteralPath $phase73Path
# Only after confirming the displayed target and exclusive disposable ownership:
Remove-Item -LiteralPath $phase73Path -Recurse -Force
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT -ErrorAction SilentlyContinue
```

Clear temporary fixture passwords/tokens and close dedicated test terminals. Preserve actual .env files, unrelated databases and caches, including any prior 7.2 environment. Never use Atlas for this cleanup.

## Handoff

Final acceptance is FAIL until F-01 is resolved and its normal worker-path regression test passes. The earlier successful Newman and regression checks remain valid evidence of their covered scenarios. Keep live activation disabled. Review the finding, authorize a focused 7.3 remediation, then re-audit the affected gate and obtain explicit approval before commit. Suggested eventual commit message: `feat: implement assessment authoring and management (milestone 7.3)`. No automatic commit, push, merge, PR or Milestone 7.4 work was performed.

## Focused remediation and final re-audit — December 25, 2026

**Final acceptance: PASS.** The user authorized remediation of F-01. The original failed audit above is preserved as historical evidence. Its three failed mandatory criteria (1, 6 and 7) now pass, and all remaining mandatory and exact plan criteria were re-evaluated. There are no unresolved critical, high, medium or low findings.

### Root cause and remediation

The old worker selector considered only older and current mock budget keys. The existing direct recovery helper accepted any exact future key, which masked the normal worker-path gap in the prior tests.

The focused implementation changes three code/test files:

| File | Remediation |
| --- | --- |
| `server/src/services/assessments/holds.js` | The read-only recovery probe checks the current window and one complete noncurrent mock window (future or expired). A process-local keyset cursor advances through every inspected window, including those containing only valid reservations, and wraps when exhausted. The selector is confined to mock keys by range and uses the existing partial positive-hold index. At most 20 positive rows per window and 40 per poll are inspected. The probe returns only releasable candidate IDs, which are reloaded and revalidated under JudgeGate before release. |
| `server/src/services/judge/queue.js` | Uses the bounded candidate IDs with the existing claim transaction. An idle tick containing only valid holds avoids a gate write. The default real clock is unchanged; an injected clock supports deterministic current/expired-window tests. |
| `server/tests/assessmentIntegration.test.js` | Added seven real-DB integration cases, preserving the prior tests and adjusting the direct-helper case to the same two-day future fixture. |

The current window is checked every poll; noncurrent windows are visited in rotating key order without an unbounded scan. Wraparound makes later candidates reachable even while earlier valid reservations persist. Workers can independently scan the same candidates, but all actual releases contend on the existing gate and load only rows whose hold remains positive. Transaction rollback and exact-window conditional ledger debits are unchanged. Ordinary practice admission and assessment publication continue using the existing exact-window helper. No new model, index, worker, collection, dependency, frontend or execution functionality was introduced. The cursor restarts its sweep after a process restart; inactivity is materialized when observed by the bounded polling and transactional recheck.

### Red, green and independent evidence

Before production changes, ran the two selected integration cases for a simulated event scheduled two days ahead. The direct future-window recovery helper passed, and the new actual worker claim regression failed with holdInitial=2, holdRemaining=2, withdrawalReason=null, where zero and inactive-account were expected. The intentionally filtered red run reported one pass, one fail and 24 unselected cases. The final complete suite has no skipped mandatory tests.

Seven new cases ran successfully after remediation:

| Regression case | Evidence | Status |
| --- | --- | --- |
| Future inactive account | Actual mock worker claim releases both ledger reservations, records withdrawal, preserves frozen generation and identity on reactivation/replay | PASS |
| Future active account | Valid reservation and both ledger balances persist through two idle polls; gate sequence unchanged | PASS |
| Current window | Injected worker clock; inactive account withdrawal, consumed and uncertain values preserved | PASS |
| Expired window | Injected worker clock; expired unallocated hold released, frozen history preserved, repeated claim idempotent | PASS |
| Multiple future windows | Four distinct future windows, two valid and two inactive; at most one noncurrent window released per idle poll and both inactive windows recovered within four polls, with exact shared/user ledger checks | PASS |
| Concurrent worker recovery and cancellation | Two concurrent mock claims and cancellation, one lifecycle audit, both reserved balances zero, no negative debit or duplicate release | PASS |
| Transaction rollback | Deliberately insufficient synthetic per-student ledger causes the release transaction to fail; verifies global debit and roster update roll back, restores fixture consistency, then verifies successful retry | PASS |

The original independent audit probe was repeated separately on a new disposable re-audit database using the actual HTTP API and normal `claimExecution(config.judge)` entry point. The event was scheduled two days ahead, the sole eligible student reserved two credits, and the account was made inactive. The independent result matched the new regression without requiring the explicit window helper.

| Observation | Original implementation after worker claim | Remediated implementation after worker claim |
| --- | --- | --- |
| holdInitial | 2 | 2 |
| holdRemaining | 2 | 0 |
| Withdrawal reason | null | inactive-account |
| Shared reserved credits | 2 | 0 |
| Per-student reserved credits | 2 | 0 |
| Execution records | 0 | 0 |

The re-audit confirmed repeat recovery after account reactivation preserved the recorded withdrawal and both zeroed ledgers. The new noncurrent selector's actual MongoDB execution plan used `budgetKey_1_holdReleasedAt_1_assessmentId_1` with one key examined, zero documents examined and one result on the synthetic fixture. No provider dispatch occurred. No unauthorized database was accessed.

### Actual automated verification after remediation

All database verification used the verified disposable single-node writable `phase73qa` primary (127.0.0.1:27973). The pre-fix test was intentionally filtered to establish the defect. Every required post-fix command passed.

| Command or check | Observed passed | Failed / skipped / pending |
| --- | ---: | ---: |
| Assessment policy and integration (included in focused/full) | 45 (19 unit, 26 integration) | 0 |
| Institutional tests (included in focused/full) | 38 | 0 |
| Judge policy and integration (included in focused/full) | 95 | 0 |
| `npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentPolicy.test.js tests/assessmentIntegration.test.js tests/institutionPolicy.test.js tests/institutionIntegration.test.js tests/judge.test.js tests/judgeIntegration.test.js` | 178, six files, 60.07 seconds | 0 |
| `npm.cmd --prefix server test -- --maxWorkers=1` | 585, 29 files, 144.63 seconds | 0 |
| `node server/tests/manual/phase73Postman.js` | 42 requests / 196 assertions / 42 tests / 46 pre-request scripts | 0 |
| `node server/tests/manual/phase72Postman.js` | 68 requests / 331 assertions / 68 tests / 73 pre-request scripts | 0 |
| `node server/tests/manual/phase6Postman.js` | 73 requests / 267 assertions / 73 tests / 74 pre-request scripts | 0 |
| `node scripts/validate-postman.mjs` | 289 requests; 13 Milestone 7.3, 23 Milestone 7.2, 25 Phase 6 routes and all scripts | 0 |
| Independent future-window claim and indexed query plan probe | Passed | 0 |
| Git whitespace, credential, export and scope inspections | Passed | 0 |

The 585 full backend tests include all focused cases; the total is seven tests higher than the original 578. Each Newman runner exited 0. The assessment runner verified all eleven original fixture invariants:

| Invariant | Actual |
| --- | --- |
| Total assessments | 4 |
| Archived drafts | 2 |
| Cancelled published events | 2 |
| Immutable reused snapshots | 1 |
| Retained historical roster rows | 2 |
| Initial hold per roster | 6 |
| Remaining hold per roster | 0 |
| Zeroed JudgeUsage ledgers (reserved, consumed, uncertain) | 2 |
| Institutional audit events | 13 (11 assessment actions) |
| Execution records | 0 |
| Live provider requests | 0 |

Milestone 7.2 verified two institutions, four approved relationships, three batches (one archived), two batch memberships, 23 audits and zero executions/usage rows. Phase 6 verified four schedules, two immutable reviews, one enrollment, one plan, unchanged execution history and zero usage. Frontend tests (101/101), lint and production build from the original implementation were reused because no client or dependency files changed; these three frontend checks were not rerun for F-01. Existing Newman DEP0176 and Monaco bundle-size warnings remain. Prior Desktop import/authentication causes remain unconfirmed, and optional manual Desktop verification is unverified.

### Final re-audit criteria (supersedes original failed checklist)

All 21 mandatory criteria were independently re-evaluated against the unchanged approved contract, source changes and fresh relevant evidence.

| # | Requirement | Implementation and verification evidence | Final status |
| ---: | --- | --- | --- |
| 1 | All approved authoring functionality | All 13 routes and approved lifecycle; F-01 recovery fixed, independent probe and Newman pass | PASS |
| 2 | Invalid configurations and dates rejected | Unchanged strict validators/schedule rules, 45 assessment tests and Newman | PASS |
| 3 | Duplicate/unavailable problems rejected | Unchanged reference and revision checks, isolated rejections | PASS |
| 4 | Publication atomic | Existing same-transaction publication and rollback tests passed | PASS |
| 5 | Published snapshots immutable | Unchanged digest, unique revision, parent lock and concurrent library mutation tests | PASS |
| 6 | Participant rosters frozen according to contract | Current, future and expired recovery, generation/reapproval, qualifying batch union, suspension and revocation tests; confirmed inactive withdrawal with frozen identity | PASS |
| 7 | Execution capacity reservations consistent | Two-ledger exact conditional release; bounded rotation, valid future protection, rollback, concurrent release and fresh independent probe | PASS |
| 8 | Concurrent publication cannot overbook | Gate-first shared and per-user tests passed | PASS |
| 9 | Cancellation and archival lifecycle/accounting | Existing state/version gates; concurrent recovery/cancel and prior archive/publish verification | PASS |
| 10 | Cross-institution access prevented | Unchanged parent-scoped filters, live assignment and HTTP denial tests | PASS |
| 11 | Revoked coordinators denied | Existing token cannot access revoked scope; fresh Newman replay | PASS |
| 12 | Transaction failures leave no partial records | Publication/audit failure tests and new recovery debit failure rollback | PASS |
| 13 | Audit records generated | Existing transactional audit and replay guard, 13 Newman audits | PASS |
| 14 | All required automated tests pass | 585/585 backend; unaffected frontend evidence reused; lint/build and export pass | PASS |
| 15 | Automated Postman succeeds | 42/196 with zero failures and all verified fixture invariants | PASS |
| 16 | Existing Phases 1–6 and 7.2 functional | Full backend, 7.2 and Phase 6 Newman reruns, prior frontend verification | PASS |
| 17 | Frontend source unchanged | Git path inventory and prior frontend tests | PASS |
| 18 | Documentation updated | Original failed audit preserved, remediation and current verification recorded | PASS |
| 19 | Zero live JDoodle credits | Loopback test/mock fixtures, no dispatch in independent probe and no assessment executions | PASS |
| 20 | No unauthorized Atlas modifications | Exact verified loopback dbpath, isolated fixture databases and guarded cleanup | PASS |
| 21 | Credential/artifact review passes | All relevant variables blank, ignored/untracked real environment, no generated/dependency changes or matching credential patterns | PASS |

| Exact Phase 7 plan criterion | Re-audit evidence | Final status |
| --- | --- | --- |
| Invalid configs and dates | Strict schema and merged schedule rejection, fresh assessment suite | PASS |
| Duplicate/unavailable problems | Unique selection and published refs, fresh HTTP and unit tests | PASS |
| Available published snapshot atomic vs concurrent edit | Existing parent lock integration test in passing backend suite | PASS |
| Immutable content | Frozen reference and immutable snapshot/revision tests | PASS |
| Capacity/mode rejection and concurrent reserve/cancel/archive/rollback | Fresh 178 focused tests and 585 full regression, normal worker recovery fixed, prior archive/publish race still conforms to unchanged gate, Newman capacity/mode rejection | PASS |
| Scoped authoring | Current account, institution and role requirements, fresh HTTP/Newman results and prior admin-publication boundary probe | PASS |
| Assessment Management folder | 42 requests, 196 assertions, all 13 routes covered | PASS |

### Repository review, cleanup and recommendation

The branch remains `feature/phase-7-contests-and-coordinator` at `98a7102`; the worktree now has 19 modified files and 18 untracked files including this audit. Re-scanned all 37 for common literal credential patterns, generated artifact paths, frontend and dependency changes and later-milestone files; no matches or unexpected paths. All 11 credential and 42 fixture export fields remain blank, including the 13 Milestone 7.3 variables. Git whitespace passed for tracked and untracked files. Only .env.example files are tracked, and real .env paths are ignored. No staged files. All modifications in this remediation are the three listed source/test files and the three requested documentation files.

After the red/focused/full tests, all three Newman runs and the independent re-audit probe, the same disposable primary was verified to contain only admin, config and local. Its user-owned mongod remains on port 27973 at the exact original dbpath, with observed PID 27436. All verification-owned fixture databases were removed. Follow the guarded [remaining cleanup instructions](#remaining-cleanup) when finished; retain the instance if further verification is needed. No unrelated directories or databases were removed.

**F-01 resolved. Final acceptance PASS, 21/21 mandatory criteria and 7/7 approved plan criteria. Zero remaining findings or mandatory blockers.** Existing environment-dependent caveats (optional Desktop verification, production performance and live pilot approval) remain. Milestone 7.3 is ready for explicit user approval and commit. Suggested commit message: `feat: implement assessment authoring and management (milestone 7.3)`. No frontend, real .env or Atlas changes, live JDoodle requests, new dependencies, automatic commit, push, merge or PR. Milestone 7.4 remains unstarted.
