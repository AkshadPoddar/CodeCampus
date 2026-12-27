# Milestone 7.4 — Independent final acceptance audit

**Audit date:** December 26, 2026

**Branch:** `feature/phase-7-contests-and-coordinator`

**Starting and current HEAD:** `566ca2c` (audited and committed Milestone 7.3)

**Current acceptance after focused remediation:** **PASS — user approval and commit pending.** See the [December 27 final re-audit](#focused-remediation-and-final-re-audit--december-27-2026).

**Original final acceptance (historical):** **FAIL — focused remediation and re-audit required.**

## Executive summary

The student participation and simulated judging implementation passed the recorded implementation verification and fresh isolated automated checks. Independent probes also confirmed guarded deadline retry, authorization on all twelve routes, cancellation/claim/settlement contention, duplicate terminal settlement fencing, and concurrent account deactivation. One medium-severity functional defect was reproduced in the historical staff participant view. Both staff endpoints report a student as withdrawn after a post-closure membership revocation, despite the historical roster having no withdrawal. The frozen roster and ledger remain intact, but the participant lifecycle classification and filtered counts are wrong.

| Acceptance measure | Result |
| --- | --- |
| Mandatory implementation criteria | 19 PASS / 1 FAIL / 0 BLOCKED (20 total) |
| Exact approved Phase 7 plan gates | 9 PASS / 0 FAIL / 0 BLOCKED (9 total) |
| Findings | Critical 0, high 0, medium 1, low 0 |
| Fresh targeted tests | 71/71 across four files |
| Fresh Milestone 7.4 Newman | 44 requests, 229 assertions, 44 test scripts, 70 pre-request scripts, zero failures or pending |
| Fresh export validation | 333 requests, all twelve Milestone 7.4 routes |
| Milestone 7.3 F-01 regression | PASS |
| Audit replica set | Cleaned up and listener closed |
| User approval and commit | Pending focused remediation and re-audit |

The mandatory criteria include lifecycle history and the approved roster contract beyond the nine abbreviated plan gates. The implementation's recorded test counts remain valid for the scenarios tested. No production implementation, frontend or test assertion was changed in this audit.

## Scope and architectural review

Reviewed AGENTS.md, [Phase 7 plan](PHASE_7_PLAN.md), [Phase 7 contracts](PHASE_7_CONTRACTS.md), [participation implementation guide](ASSESSMENT_PARTICIPATION.md), [assessment management](ASSESSMENT_MANAGEMENT.md), [7.3 audit](MILESTONE_7_3_AUDIT.md), [7.2 audit](MILESTONE_7_2_AUDIT.md), [API specification](API_SPEC.md), [database schema](DATABASE_SCHEMA.md), [architecture](ARCHITECTURE.md), [project specification](PROJECT_SPEC.md) and [progress](PROGRESS.md). Inspected the tracked and untracked implementation against `566ca2c`. The plan and contract edits update implementation status and leave the approved normative requirements intact.

The application retains a single Express backend, MongoDB deployment, existing persistent judge worker and provider adapter. Controllers dispatch to focused services with strict Zod validation. Participation uses immutable event, roster and attempt references, and the existing Execution collection carries optional assessment context. Gate-first transactions coordinate publication, start, finish, cancellation, revocation, suspension, admission and settlement. No result finalization, scoring engine, ranking, leaderboard publication, coordinator analytics or frontend assessment functionality was introduced. No package/dependency or infrastructure configuration changes were found.

## Authentication, authorization and route inventory

All paths below are relative to `/api/v1`. The audit directly exercised each endpoint with an anonymous request and a valid JWT carrying a disallowed global role. Discovery of foreign events was checked in the fresh integration suite. The nine remaining student endpoint paths were also exercised using a foreign student's JWT and known event/attempt/problem IDs (the matrix used a nonexistent job ID for the detail path, supplemented by actual foreign job ID tests and Newman). The coordinator endpoint was exercised with a coordinator from a different institution. Actual authorized success paths are exercised in the fresh 44-request Newman and 35 real integration scenarios.

| Method and route | Anonymous | Wrong role | Scope/owner and functionality |
| --- | --- | --- | --- |
| GET `/student/assessments` | 401 | 403 | PASS, own frozen roster only; foreign list empty |
| GET `/student/assessments/:assessmentId` | 401 | 403 | PASS, foreign 404, safe prestart detail |
| POST `/student/assessments/:assessmentId/start` | 401 | 403 | PASS, foreign 404, 201/200 replay |
| GET `/student/assessment-attempts/:attemptId` | 401 | 403 | PASS, foreign 404, terminal summary only |
| GET `/student/assessment-attempts/:attemptId/problems/:problemId` | 401 | 403 | PASS, foreign 404, selected snapshot and active state |
| POST `/student/assessment-attempts/:attemptId/run` | 401 | 403 | PASS, foreign 404, one permitted sample |
| POST `/student/assessment-attempts/:attemptId/submit` | 401 | 403 | PASS, foreign 404, atomic admission and idempotency |
| GET `/student/assessment-attempts/:attemptId/executions` | 401 | 403 | PASS, foreign 404, scoped safe list |
| GET `/student/assessment-attempts/:attemptId/executions/:executionId` | 401 | 403 | PASS, foreign 404, actual foreign execution test and terminal redaction |
| POST `/student/assessment-attempts/:attemptId/finish` | 401 | 403 | PASS, foreign 404, replay and terminal transition |
| GET `/coordinator/institutions/:institutionId/assessments/:assessmentId/participants` | 401 | 403 | Scope PASS, foreign coordinator 404. Historical status FAIL (7.4-F-01). |
| GET `/admin/institutions/:institutionId/assessments/:assessmentId/participants` | 401 | 403 | Scope PASS, explicit admin oversight. Historical status FAIL (same finding). |

All 24 anonymous/wrong-role checks and ten foreign-ID/assignment checks returned expected statuses. Additional direct probes used a NoSQL operator object as `problemId` and attempted to assign verdict and reservation fields. Both returned 400. No new execution was admitted. Review of `authenticate.js`, `auth.service.js`, `institution.routes.js`, `studentAssessment.routes.js`, `assessment.routes.js`, `assessmentAttempt.validator.js`, `scope.js`, `participation.js` and `execution.js` confirms current account role/activity is reloaded from the database, scoped reads recheck authority, and mutations coordinate the institution and student. Matching roster identity, institution, approval generation, current role and eligibility are required to unlock an attempt. Batch removal after starting preserves that attempt while approval remains, as explicitly approved. An inactive student cannot use a previously issued JWT. Existing unexpired access JWT semantics following ordinary logout remain the established authentication contract.

Student discovery may retain safe metadata for withdrawn roster owners. Workspace and execution mutations enforce current effective state, and polling after closure returns only permitted aggregate metadata. Staff have no student impersonation, source, hidden suite, provider diagnostic or private ledger access. Source is private and owner-only while active, and list responses omit it. The middleware uses no-store; strict IDs, bounded pagination, body/query validation, account and persistent rate limits are applied. No authorization bypass was observed in the tested scenarios. The historical view defect is a functional classification problem, with no demonstrated disclosure across institutions or admission bypass.

## Attempt lifecycle and authoritative deadlines

`AssessmentAttempt` stores immutable authoritative start, clipped deadline, event/roster/student ownership and grading mode. Unique `(assessmentId, studentId)` prevents multiple attempts for one event; the gate and User coordination prevent competing effective active attempts across events. Start is inclusive, event end and attempt deadline are exclusive. In-progress can become submitted, expired or cancelled. Terminal replay preserves the original deadline and finish time. Expiration before cancellation records the deadline; admitted work can settle after closure. The permitted status reads remain available to the owner with content redacted.

Fresh integration scenarios exercised early and exact-end start, concurrent same-event and cross-event start, delayed receipt/admission, exact deadline, manual finish, expiry, membership generation, batch removal after start, revocation/suspension, event cancellation and recovery of fully allocated attempts. Client-supplied deadline fields are rejected. Server clock injection is internal to the app and never a client API. Audit of `startAttempt`, `finishAttempt`, `admitAssessmentJob`, `effectiveAttempt` and transaction sequencing confirmed clock evaluation inside the gate transaction, including recalculation on retry. The fresh retry probe below reached execution insertion before the deadline and rejected the retried transaction at the deadline with no partial writes. The observed historical staff participant classification defect fails the broader lifecycle criterion.

## Immutable snapshot and execution review

Publication persists the ordered exact problem revision, case visibility, limits and canonical content digest. `verifiedSnapshot` matches event reference, problem, revision, case counts and digest on start/workspace/admission. The frozen event selects the correct problem and snapshot. Source is strict Java with configured UTF-8 limit; a sample run selects exactly one sample by ID, and a submission captures all ordered sample/hidden cases in the private job snapshot. No library revision substitution occurs. A corrupt snapshot fails safely with 503 and sanitized incident logging. Fresh integration tests edited/archived the live practice problem and changed hidden cases after publication, verified the original frozen cases were dispatched and checked that hidden content and private diagnostics did not appear in DTOs.

Admission records a fingerprint over attempt/version/snapshot/action/language/source/sample ID. Existing unique user/operation/key and payload comparison protect against duplicate and changed-payload replay across practice and assessment contexts. Identical replay returns the admitted job even after closure, subject to existing sample TTL. A different key consumes a slot only on successful insertion. Per-snapshot counters and hold transfer occur with the rate bucket and job insertion in one transaction. Worker claim and pre-dispatch `approvedJobMode` match mock provider, worker enablement, immutable event mode/version and configuration fingerprint. The worker validates the job suite length and uses the private suite captured during admission. Terminal settlement removes the transient suite; there is no external path to modify it. The approved job-specific snapshot design permits already admitted jobs to use their captured suite even if the library changes. No live provider request was made.

## Judge accounting, concurrency and recovery

The unchanged JudgeGate queue transaction obtains a write on the gate before institution and user coordination, resource checks and persistence, using snapshot read concern and majority write concern. This serializes both ordinary and assessment capacity decisions. Publication includes unallocated roster credits in both shared and per-student `JudgeUsage.reserved`. Assessment admission transfers ownership of N units from `holdRemaining` to `Execution.reserved`; aggregate reserved totals are unchanged. `beginCase` moves one reserved unit into uncertain before dispatch; `recordCase` moves it to consumed for a known consumed call, removes uncertainty for a known unused call, or preserves uncertainty for an ambiguous outcome. Known unused reservation returns to a still-active valid roster or is released on closure. Cancellation, expiry and withdrawal release only the unallocated balance. Already admitted jobs retain their allocated credit and can settle after closure. Conditional nonnegative ledger debits, lease token/status/in-flight fencing and gate serialization prevent duplicate charges and negative balances. Stale leases are reconciled without redispatching uncertain work.

The fresh Newman fixture reconciles exactly: two permitted full two-case submissions and one sample generate initial hold `2 × 2 + 1 = 5`. One two-case submission and one one-case sample transfer and consume three units. The two unallocated units are released when the attempt expires. Thus each applicable ledger is reserved 0, consumed 3, uncertain 0; the roster hold remaining is zero. There is one event, one unique owned expired attempt, one frozen roster, one immutable snapshot, two distinct completed simulated jobs, two rate buckets and two institutional authoring audit events. Three simulated provider calls and zero live calls were observed. These counts describe this scenario only. The targeted suite also exercised consumed/none/uncertain outcomes, wrong answer, compiler/runtime/time-limit failures, stale lease/interruption, rate/queue exhaustion and rollback of a failed job insertion. The audit probes additionally tested duplicate terminal settlement and cancellation contention.

### Independent probes (fresh synthetic isolated database)

The temporary audit probe used existing fixture setup and actual HTTP handlers with synthetic accounts, current schema indexes, explicit test mock config, MongoDB transactions and controlled clocks. It was removed after execution. The provider was an injected mock. Independent results follow.

| Probe | Observed result | Status |
| --- | --- | --- |
| All 12 anonymous and wrong-role endpoint requests, foreign student/coordinator IDs, NoSQL injection and mass assignment | 12 × 401, 12 × 403, 10 × 404; operator object and client verdict/reserved fields 400 | PASS |
| Transient transaction retry across exact deadline | Injected MongoServerError code 112 with `TransientTransactionError` label at `Execution.create` after unallocated hold, counter and rate writes. Receipt 2026-12-27 10:29:59.999Z, retry clock 10:30:00.000Z. One insert attempt, three clock reads, `attempt_expired`. Zero executions/counter increments, hold still 5, both ledgers reserved 5/consumed 0/uncertain 0. | PASS |
| Terminal settlement versus event cancellation and duplicate callback | Concurrent `recordCase` and cancellation returned true and HTTP 200. Replay returned false, both ledgers remained reserved 0/consumed 1/uncertain 0 and hold 0. | PASS |
| Admission versus account deactivation | Concurrent account update and submit returned modifiedCount 1 and 401. Stale JWT subsequent submit 401. Actual worker claim recovery cancelled the attempt. Both ledgers settled to 0/0/0. | PASS |
| Worker claim versus event cancellation | Previously admitted two-case job claimed while cancellation returned 200. Actual mock worker settled job. Both ledgers reserved 0/consumed 2/uncertain 0. | PASS |
| Historical unstarted participant after post-end membership revocation | Coordinator not-started count changed 1 → 0; coordinator and admin withdrawn count changed 0 → 1. Stored withdrawnAt and withdrawalReason remained null; returned eligibilityStatus withdrawn with null withdrawnAt; persisted roster count 1 and hold 0. | FAIL (7.4-F-01) |

The first deadline probe setup omitted the explicit test mode and therefore did not reach insertion. It was corrected and the result above is from the successful retry probe. A subsequent temporary probe's ledger assertion included the rate bucket alongside daily ledgers; the corrected probe filtered the two `mock:` ledgers and passed. Those harness-only corrections changed no repository implementation or tests. The transient error is a deterministic injected driver-labeled error inside a real transaction. No network-induced unknown commit acknowledgement or multi-node failover was deliberately injected. Driver transaction retries and exact idempotency replay were checked; production distributed-failure and repeated contention stress remain unverified.

Fresh targeted tests also cover same-key and distinct-key competing admissions, last available hold, finish versus admission, cancellation/revocation/suspension versus admission, guarded boundary and fully allocated attempt expiry; the separate probes extend that coverage. In the deactivation race, deactivation won this observed schedule. The opposite order is covered by admitted-work settlement behavior and the common gate/account write conflict; it was not independently forced in the deactivation probe.

### Milestone 7.3 F-01 regression — PASS

All 26 authoring integration tests in the targeted run passed, including the seven worker-claim recovery cases for future inactive account, valid future reservation, current and expired windows, bounded rotation across four future windows, concurrent cancellation/recovery and debit-failure rollback/retry. These tests exercise `claimExecution`, the same production recovery entry invoked by `startJudgeWorker`, rather than relying only on direct recovery helpers. Review of `findRecoverableHolds`, `nextRecoveryWindow` and `recoverDueHolds` confirms that each claim probes current plus one rotating noncurrent window, at most 20 positive rows per window, advancing past valid holds. It additionally reads at most 20 overdue and 20 still-active attempt references, deduplicates against known rows and revalidates releasable IDs under JudgeGate. Idle valid future holds remain intact, noncurrent windows are eventually visited, and concurrent release cannot repeat a ledger debit. The bounds are per poll, with eventual processing over subsequent polls. The new history finding does not regress F-01 hold release or its accounting.

## Existing practice and analytics isolation

`ordinaryPracticeMatch` explicitly matches null or missing assessment context for both legacy and current ordinary records. Practice job history/detail and progress pipelines use this guard. `officialSubmissionMatch` incorporates it, so analytics aggregation, unique solved problems, topic/difficulty mastery, readiness, streaks and activity heatmaps exclude assessment submissions even if they resemble genuine practice records. Revision completion eligibility, schedule initialization/reconciliation and review evidence share the guard. Placement progress and daily planner allocation/activity derive from these guarded first-completion facts. The worker also suppresses ordinary progress and revision initialization for assessment context. Shared quota/rate accounting intentionally remains common to both activities; only unheld capacity is available to practice.

The initial implementation full regression was 618/619 when the existing exact equality assertion expected the pre-7.4 `officialSubmissionMatch`. The new required object includes `assessmentContext: null` in addition to the original type, operation and JDoodle provider constraints. The test expectation was strengthened by precisely that additional predicate, preserving the original exact-object check. No prior assertion was removed or relaxed. Fresh analytics policy tests passed, and a fresh integration test deliberately relabeled a synthetic assessment execution as live-looking JDoodle with countsForProgress true and verified zero practice completions, history and solved count. This was a database fixture mutation only, with no live provider request. Full prior backend and frontend evidence covers unchanged consumers. All changed execution queries and shared evidence predicates were inspected; queue/accounting queries intentionally include both contexts.

## Database, indexes and performance

Reviewed `assessmentAttempt.model.js`, `execution.model.js`, authoring index initialization and existing roster/snapshot/usage schemas. Attempt uniqueness is a database unique constraint; other indexes cover student/status/deadline, event/status/student, institution/student/status/deadline, and global status/deadline recovery. Immutable attempt references and dates, bounded admissions, immutable optional execution context and partial attempt/type/snapshot/received and event/type/status/attempt indexes match the approved schema. Existing unique roster, snapshot revision and idempotency constraints and ledger IDs remain authoritative. Writes use conditional guards/CAS and the real replica-set transaction. Historical staff list loads a maximum of 21 to detect violation of the 20-person roster cap, then filters and paginates exact results. Student listing uses bounded paginated aggregation and explicit projection. Job counts are constrained by per-problem admission limits; temporary samples retain the existing TTL. Existing query timeout and no-disk-use aggregation safeguards are preserved. Fresh Newman explain used `assessmentId_1_studentId_1`, the context attempt/type/snapshot/receivedAt index, and ordinary `userId_1_type_1_createdAt_-1__id_-1`, each examining one document, with zero ordinary history rows returned. Realistic large historical datasets and multi-process load were not benchmarked; one-row explain evidence confirms index selection for the fixture.

## Findings

### 7.4-F-01 — Historical participant withdrawal misclassification (Medium)

- **Affected files** `server/src/services/assessments/participation.js` (lines 232–249, `listParticipants`) and `server/src/services/assessments/holds.js` (lines 59–82, `inspectRoster`). Both staff routes use the same service.
- **Requirement** The approved contract §2 AssessmentRoster freezes historical eligibility/analytics identities, records withdrawals for matching open events, and forbids retroactive changes to past denominators after end or started eligibility after batch removal. The staff participant DTO exposes eligibilityStatus/withdrawnAt and supports not-started/withdrawn filters. The plan requires historical participation based on frozen roster facts.
- **Root cause** `inspectRoster` distinguishes current eligibility `reason` from effective open-event `withdrawal`, suppressing retrospective persisted withdrawals after end. `listParticipants` uses the current `reason` directly to derive historical eligibilityStatus, ignoring that distinction and the stored historical withdrawal fact. Filtered pagination then uses the incorrect classification.
- **Reproduction** On a disposable primary, publish a simulated one-student event, leave the student unstarted and advance the server clock to one millisecond after event end. Trigger worker claim recovery so the unused hold is zero. Read coordinator participants with `status=not-started` (one row). Revoke the existing approval via the admin membership PATCH using the same post-end clock. Read both approved staff participant routes with `status=withdrawn` and the coordinator route with `status=not-started`.
- **Expected** The historic unstarted participant remains classified as eligible/not-started for the closed event, with withdrawnAt null. A present-day revoked relationship still denies future starts/workspace according to the live authorization contract. The historic roster and released holds remain intact.
- **Actual** Coordinator not-started total became 0, both withdrawn totals became 1, and the returned row reported `eligibilityStatus: withdrawn` with `withdrawnAt: null`. Stored `withdrawnAt` and `withdrawalReason` remained null. Stored roster count was 1 and remaining hold 0.
- **Impact** Incorrect historical attendance/withdrawal classification for authorized staff and inconsistent DTO/filter semantics. This creates misleading historical participation breakdowns. No demonstrated cross-institution disclosure, unauthorized admission, persisted roster loss, or ledger corruption. The total frozen denominator in storage remains one.
- **Focused remediation proposed** Derive historical staff eligibilityStatus/filter from frozen recorded withdrawal and only applicable open-event effective withdrawal, preserving current eligibility checks for student access and allowing genuine pre-end withdrawals to remain visible. Add focused real integration regression for coordinator and administrator following post-end revocation, also verifying before-end withdrawal, started batch-removal behavior, and historical row/count integrity. Re-audit the lifecycle gate and affected participant responses after explicit approval.

Severity summary: critical 0, high 0, medium 1, low 0. This is one shared root cause affecting both staff views. No production fix was applied.

## Mandatory implementation acceptance criteria (20)

Exact criterion names follow the approved implementation guide. All prior evidence is from implementation verification, with fresh evidence identified separately. A PASS is limited to the approved scope and tested behavior.

| # | Exact requirement | Implementation and prior evidence | Fresh audit evidence / limitation | Status |
| --- | --- | --- | --- | --- |
| 1 | Authorized student participation | Current account/roster/approval generation and worker/mode checks; previous 35 integration cases | Endpoint matrix, scoped discovery/start and stale JWT tests. Safe historical metadata remains approved. | PASS |
| 2 | Correct attempt ownership | Unique student/event, ownedParticipation verifies immutable refs, prior foreign job/attempt denial | Foreign-ID matrix, fresh Newman and integration actual job denial. | PASS |
| 3 | Server-controlled deadlines | Immutable clipped deadline, receipt/guard checks, prior controlled-clock tests | Exact boundary, transient retry with 1 insertion attempt and no writes, refresh/replay/late start. No forced network failover. | PASS |
| 4 | Valid lifecycle transitions | Effective start/finish/expiry/cancel and historical roster, prior lifecycle tests | Fresh attempt transitions pass; historical withdrawal misclassification, 7.4-F-01. | FAIL |
| 5 | Immutable assessment problem execution | Publication digest and captured suite, prior edits/corruption cases | Fresh original-revision worker execution and corruption rejection. | PASS |
| 6 | Secure assessment submission admission | Strict body, owned snapshot, Java/byte checks, gated counters and idempotency | Fresh invalid source/sample/problem, injection/mass assignment, timing and limits. | PASS |
| 7 | Correct reserved credit consumption | Shared and user ledger plus roster/job ownership; prior failure cases and fixture | Fresh 5 = 3 consumed + 2 released, terminal/cancel and deactivation balances; known/uncertain failure tests. | PASS |
| 8 | Judge worker integration | Existing claim/lease/provider, mode fingerprint, prior mock worker tests | Fresh actual claim and mock settlement, stale lease/recovery, claim vs cancel; live gate closed. | PASS |
| 9 | Duplicate execution prevention | Unique user/operation/key and fingerprint, prior replay tests | Fresh same/distinct key races, changed payload conflict, 2 unique Newman jobs. Existing sample TTL applies. | PASS |
| 10 | Concurrent operation safety | Gate/User/Institution CAS, prior simultaneous starts/jobs/mutations | Fresh distinct keys, finish/expiry/cancel/revoke/suspend races, terminal/deactivation/claim probes. No stress/failover claim. | PASS |
| 11 | Idempotent recovery | Fenced lease, conditional release, current/noncurrent sweep, prior tests | Fresh stale lease, zero-hold expiry, terminal replay and F-01 recovery. | PASS |
| 12 | Transaction rollback | Gate transaction includes rate/hold/count/Execution, prior injected failure | Fresh insertion failure test and transient retry at deadline; real rollback, no driver network commit-ack fault injection. | PASS |
| 13 | Institutional isolation | Scoped current account/role/assignment and immutable references; prior scope tests | Fresh 12-route authorization matrix, foreign and generation denial, staff scope. | PASS |
| 14 | Hidden test-case protection | Private digest/suite, explicit student/staff DTOs, prior redaction tests | Fresh sample selector, hidden sentinel, source and terminal projection tests; no cross-owner read. | PASS |
| 15 | Existing practice functionality preserved | Null/absent context and legacy practice policy, prior 624 full backend | Fresh analytics policy/context fixture, ordinary history explain; previous unaffected frontend evidence reused. | PASS |
| 16 | F-01 remediation preserved | Bounded current/noncurrent sweep under gate, prior regression | All seven targeted F-01 worker-claim cases pass, including rotation and duplicate release. | PASS |
| 17 | Zero live JDoodle credits | Mock-only simulated mode, prior isolated runners | Three simulated Newman calls, injected probes/mock tests, no live dispatch. | PASS |
| 18 | Zero unauthorized Atlas operations | Previously isolated loopback test setup | All fresh DB work on verified writable `phase74audit` loopback primary only. | PASS |
| 19 | Successful automated verification | 624/624 backend, 44/229 Newman and prior regressions | 71/71, 44/229, 333-request validation passed. Independent functional discrepancy separately tracked under criterion 4. | PASS |
| 20 | Updated documentation | Guide/API/schema/spec/architecture/plan/progress | Independent audit and progress record actual failure, evidence and cleanup. | PASS |

## Exact approved Phase 7 plan criteria (9)

The gate labels are reproduced from the approved plan's Milestone 7.4 row and implementation guide. The broader historical roster lifecycle failure remains tracked above.

| # | Plan gate | Prior evidence | Fresh audit evidence / limitation | Status |
| --- | --- | --- | --- | --- |
| 1 | Early/late/eligible/ineligible start | Controlled clock, role/scope/frozen generation tests | Fresh same tests and endpoint matrix; no client timing override. | PASS |
| 2 | Concurrent replay and finish | Unique attempt, competing start/admission and finish tests | Fresh concurrent same-event/cross-event starts and finish/admission, exact replay. | PASS |
| 3 | Exact deadline/late start/expiry | Half-open boundaries and clipped persisted deadline | Fresh exact boundary and transaction-retry probe, zero-allocation recovery. | PASS |
| 4 | Wrong owner/problem/language | Foreign student, unsupported language/problem/sample tests | Fresh 12-route matrix plus actual scoped access and Java tests. | PASS |
| 5 | Queue/credit/rate exhaustion | Shared queue/credits and rate checks | Fresh rate/queue refusal and hold preservation, independent ledger probes. | PASS |
| 6 | Provider failure/lease expiry | Mock outcome/lease recovery cases | Fresh known none/consumed/uncertain, stale lease, terminal replay; live provider disabled. | PASS |
| 7 | Pending after deadline | Predeadline admission, postdeadline polling/settlement | Fresh Newman exact boundary and postdeadline jobs, fresh integration. | PASS |
| 8 | No bypass/leak/mode or practice contamination | Authorization/digest/strict mode and evidence predicates | Fresh roles/ID/injection, snapshot and synthetic live-looking practice exclusion. Historical staff classification is distinct from these security/evidence gates. | PASS |
| 9 | Assessment Discovery, Participation, Execution folders | Guarded collection inventory and prior Newman/export | Fresh all six folder groups, 44/229, 333 export includes all twelve routes. | PASS |

## Verification evidence

| Verification | Prior implementation evidence | Fresh independent audit |
| --- | --- | --- |
| Full backend sequential regression | 624/624, 31 files, 102.32s | Reused, full suite not repeated |
| New attempt unit/integration | 4/4 unit, 35/35 isolated integration within full total | 39/39 passed within targeted 71 |
| Assessment authoring and analytics policies | Passed in full regression | 26/26 authoring integration, 6/6 analytics policy; total targeted 71/71, four files, 24.79s |
| 7.4 Newman | 44 requests, 229 assertions, 44 response scripts, 70 pre-request scripts | Same actual counts, all zero failed/pending |
| 7.3 Newman | 42 requests, 196 assertions | Prior verified, reused |
| 7.2 Newman | 68 requests, 331 assertions | Prior verified, reused |
| Phase 6 Newman | 73 requests, 267 assertions | Prior verified, reused |
| Postman export validator | 333 requests | 333, all scripts and 12/13/23/25 routes for 7.4/7.3/7.2/6 |
| Frontend | 101/101 tests, lint and production build passed | Prior unaffected evidence reused; no frontend files or dependencies changed |
| Independent probes | Not part of prior implementation totals | Five PASS groups and one reproduced historical classification FAIL above |

Fresh commands used in the audit-owned loopback environment:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27974'
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentAttemptPolicy.test.js tests/assessmentAttemptIntegration.test.js tests/assessmentIntegration.test.js tests/analyticsPolicy.test.js
node server/tests/manual/phase74Postman.js
node scripts/validate-postman.mjs
git diff --check
```

The earlier Newman `MongoExpiredSessionError` occurred during initialization/cleanup. The prior implementation log records an orphaned generated DB containing only an empty batches collection, safely removed on the verified disposable primary. Sequential index initialization removed the observed failure; the runner now calls each initializer sequentially. This is a reasonable fixture setup correction with no weakened assertions. Fresh Newman completed successfully and its DB disappeared. The underlying cause of the earlier driver session error was not independently established. Newman reported non-blocking DEP0176; the previous Monaco bundle size warning and Windows Vite EPERM/cache issue (cleared cache and successful sequential frontend run) remain historical. Manual Postman Desktop is optional/unverified; earlier Desktop environment import/auth failures remain of unconfirmed cause.

## Repository and credential review

Starting inventory matched the expected 30 tracked modifications plus 11 untracked implementation files. All files reviewed by category:

| Category | Files |
| --- | --- |
| Tracked docs (8) | README.md; docs/API_SPEC.md, ARCHITECTURE.md, DATABASE_SCHEMA.md, PHASE_7_CONTRACTS.md, PHASE_7_PLAN.md, PROGRESS.md, PROJECT_SPEC.md |
| Tracked Postman/tooling (3) | postman/CodeCampus.local.postman_environment.json, CodeCampus.postman_collection.json; scripts/validate-postman.mjs |
| Tracked application (14) | server/src/app.js, constants/analyticsPolicy.js, controllers/assessment.controller.js, controllers/institution.controller.js, middleware/errorHandler.js, models/execution.model.js, routes/assessment.routes.js, services/assessments/authoring.js, holds.js, snapshots.js, services/institutions/institutions.js, memberships.js, services/judge/budget.js, queue.js |
| Tracked remaining application/tests (5) | server/src/services/judge/read.js, verdicts.js; services/revisions/reviews.js; workers/judge.worker.js; server/tests/analyticsPolicy.test.js |
| New implementation doc (1) | docs/ASSESSMENT_PARTICIPATION.md |
| New backend implementation (7) | server/src/controllers/assessmentAttempt.controller.js, models/assessmentAttempt.model.js, routes/studentAssessment.routes.js, services/assessments/attemptPolicy.js, execution.js, participation.js, validators/assessmentAttempt.validator.js |
| New tests/runner (3) | server/tests/assessmentAttemptIntegration.test.js, assessmentAttemptPolicy.test.js, manual/phase74Postman.js |

The exports add 44 requests (289 → 333); structural comparison established that every prior request object and environment entry was preserved. All 72 environment entries matching credential/token/fixture/ID/key patterns were blank. The ten new Phase 7.4 fixture variables are blank. Redacted pattern checks over all changed files found no populated external MongoDB URI, private key, JWT or common credential-token pattern. Synthetic fixture-only accounts and fake provider values were inspected in context. Real `.env` paths remain ignored/untracked and their contents were never read. `.cache` is ignored; no staged files, client files, dependency manifests/locks, generated databases, logs or build artifacts were in the change inventory. Tracked `git diff --check` passed (ordinary Windows LF/CRLF warnings). Untracked file whitespace/conflict-marker checks returned no findings, and `git diff --no-index --check` produced no whitespace diagnostics for each new file. No commit, push, merge or PR.

## Disposable environment cleanup

The audit verified port 27974 was available and created its distinct audit-owned MongoDB Community 8.0.38 disposable replica `phase74audit`, bind `127.0.0.1`, port `27974`. `hello` confirmed writable primary and `getCmdLineOpts` confirmed the exact data path. Initial database list contained only `admin`, `config`, `local`. The targeted test and Newman runners use uniquely generated fixture databases and remove only their own. Temporary audit probe databases used the distinct `codecampus_phase74_audit_` prefix and each was dropped in its `finally` block. Before stopping the process, an independent admin-list check again returned only `admin`, `config`, `local`. The test/probe scripts were removed and their environment was process-local.

Verified exact audit-owned directory `C:\Users\aksha\CodeCampus\.cache\phase74-audit-mongo-f489e8203ef647cb9c9e945a51e1fdc2` against server-reported dbPath, resolved it to a direct child of the workspace `.cache`, verified it was no reparse point, and matched listener PID `33480` with the cached MongoDB executable. Stopped only PID 33480, waited for exit, confirmed there was no remaining listener on 127.0.0.1:27974, and removed only that exact directory. Post-removal path existence was false. Cleanup is complete. For any future disposable run, first independently match the replica name, loopback listener, exact PID, server-reported directory and owned synthetic database name. Stop only that verified process and remove only the verified exclusive directory after the listener has closed. Never drop databases based on a broad prefix or remove a shared MongoDB directory. No Atlas, unrelated local DB, real env or live provider operations occurred.

## Final recommendation and known limitations

**FAIL, 19/20 mandatory, 9/9 approved plan gates.** Request explicit approval for focused remediation of 7.4-F-01, followed by targeted regression and independent re-audit. All other reviewed gates passed in the approved simulated scope. Optional Postman Desktop import/authentication remains unverified, as do live pilot entitlement, production load, multi-node failover and unknown-commit network fault testing. No live pilot is authorized. These are non-blocking limitations within the current simulated milestone; the historical participant finding is the mandatory blocker.

Suggested commit message after remediation and passing final re-audit: `feat: implement assessment attempts and judging (milestone 7.4)`.

User acceptance and Git commit remain pending. Milestones 7.5–7.8 remain unstarted and require separate approval.

## Focused remediation and final re-audit — December 27, 2026

The user explicitly approved remediation of 7.4-F-01 only. Before altering production code, reproduced the defect on a fresh writable loopback replica `phase74qa` at 127.0.0.1:27974 with synthetic HTTP-published data. Both staff views originally returned one eligible not-started participant and zero withdrawn. One millisecond after event end, worker claim recovery had released the entire five-credit hold. The admin membership revocation then changed both staff views to withdrawn, with not-started 0 and withdrawn 1. The complete frozen roster and both daily ledger records were identical before and after the membership mutation. Stored withdrawal time and reason remained null, holdInitial 5 and holdRemaining 0. Both ledgers were reserved 0, consumed 0 and uncertain 0, with zero attempts and executions. The student could not start the closed assessment.

The two new historical regression cases failed against the original implementation at both exactly event end and one millisecond after it, returning withdrawn instead of eligible with null withdrawnAt (2 failed, 41 intentionally unselected at that point). The root cause is the shared `listParticipants` projection using `inspectRoster`'s live eligibility `reason` after the assessment closes. The existing `withdrawal` value already applies the exclusive end boundary to open-event withdrawal persistence. The staff projection must use that applicable withdrawal together with the frozen roster's recorded `withdrawnAt`, while the current student authorization path continues using the live eligibility reason.

### Focused change and independent re-audit

The production change is limited to `server/src/services/assessments/participation.js`. `listParticipants` now derives eligibilityStatus from `withdrawal || row.withdrawnAt`, using the existing `inspectRoster` result. Both coordinator and administrator routes use this same projection. The status filters, filtered totals and pagination continue operating on the projected rows. Open assessments still report applicable current withdrawal, including inactive accounts before lazy recovery. Closed assessments report the recorded historical withdrawal. The authorization, effective attempt status, hold release, recovery, admission and settlement paths retain their existing `reason` checks and transaction logic. No schema, migration, new state, public DTO field or API route is introduced.

Repeated the original probe independently using a new synthetic database and the same HTTP paths after remediation. The complete roster, both daily ledger records and stored withdrawal fields stayed identical across membership revocation. The following values were observed after post-end revocation in the two runs:

| Measure | Before fix | After fix |
| --- | --- | --- |
| Administrator participant classification | withdrawn | eligible |
| Coordinator participant classification | withdrawn | eligible |
| Not-started count, each staff view | 0 | 1 |
| Withdrawn count, each staff view | 1 | 0 |
| Total frozen participant count | 1 | 1 |
| DTO and stored withdrawnAt | null | null |
| Stored withdrawalReason | null | null |
| Frozen roster record | unchanged | unchanged |
| Initial / remaining hold | 5 / 0 | 5 / 0 |
| Shared and per-student ledger (reserved / consumed / uncertain) | 0 / 0 / 0 each, unchanged | 0 / 0 / 0 each, unchanged |
| Attempt / execution records | 0 / 0 | 0 / 0 |
| Student start after closure | 409 | 409 |

An additional independent active-event probe started an attempt and revoked its membership. Both staff lists returned withdrawn, not-started 0 and withdrawn 1. The roster recorded the exact server clock time and membership-revoked, its hold fell to zero, the attempt became cancelled, new submission returned 409 and both ledgers were zeroed. No execution was created. These probes used actual HTTP handlers and real MongoDB transactions with a deterministic clock. Both probe databases were dropped and the temporary script was removed.

### New regression coverage

Added ten isolated integration cases to `server/tests/assessmentAttemptIntegration.test.js`, preserving the original 35:

- Post-end revocation at +1 ms and exactly at end, with concurrent scoped reads during revocation, both staff views and filters, exact pagination, complete roster/ledger equality and closed-start rejection.
- Historical submitted and expired attempts, settled simulated execution history and ledger equality across post-end revocation, with new submission denied.
- Genuine upcoming withdrawal with repeated revocation, reapproval and attempted start denial, preserved historical withdrawal time/reason and released hold.
- Genuine active withdrawal, cancellation of the owned attempt, denied workspace/submission, settlement of previously admitted work and historical status preservation.
- Post-end account deactivation and institution suspension, including inactive-account authentication rejection and coordinator scope denial while the institution is suspended, followed by restored authorized oversight.
- Mixed two-student frozen roster where one genuinely withdrew and the other was revoked after closure. Both staff views return consistent distinct filters, page totals and stable roster/ledger records.
- Effective open-event withdrawal before worker recovery and persisted inactive-account withdrawal after recovery and closure.

The first post-fix selected run passed nine cases, while the mixed-roster setup correctly failed publication because it used the default participant limit of one. Explicitly set the approved limit to two for that test fixture. The corrected selected run passed all ten tests, with the existing 35 intentionally unselected, and the independent probes above passed. No production limit or existing assertion was changed for this correction.

### Automated verification after remediation

| Verification | Actual passed | Failed / skipped / pending |
| --- | ---: | ---: |
| New historical/lifecycle regression selection | 10 | 0 failed, 35 intentionally unselected |
| Attempt policy and participation/attempt integration | 4 unit + 45 integration = 49 | 0 |
| Assessment authoring policy and integration | 19 unit + 26 integration = 45 | 0 |
| Institutional policy and integration | 38 | 0 |
| Judge policy and integration | 95 | 0 |
| Analytics policy | 6 | 0 |
| Focused nine-file suite (includes above) | 233 across 9 files, 59.45s | 0 |
| Full sequential backend (includes above) | 634 across 31 files, 107.99s | 0 |
| Milestone 7.4 Newman | 44 requests / 229 assertions / 44 test scripts / 70 pre-request scripts | 0 |
| Milestone 7.3 Newman | 42 requests / 196 assertions / 42 test scripts / 46 pre-request scripts | 0 |
| Milestone 7.2 Newman | 68 requests / 331 assertions / 68 test scripts / 73 pre-request scripts | 0 |
| Postman export validator | 333 requests including all 12/13/23/25 respective routes | 0 |
| Independent before/after and active probes | PASS after remediation | 0 remaining discrepancies |

The full total increased from 624 to 634 because of the ten additional cases. All seven Milestone 7.3 F-01 real worker claim tests passed within both the focused and full suites, including future inactive holds, valid future holds, current and expired windows, bounded rotation, concurrent release and failed-debit rollback. The guard and recovery services are identical to the audited implementation. The new open-event inactive-account test also verifies effective withdrawal before worker recovery and persisted withdrawal afterward. Existing ownership, scoped staff access, deadline, execution and accounting tests and practice/analytics isolation tests passed again. The independent prior 12-route security matrix, transient deadline retry, deactivation and settlement probes remain valid because their code paths did not change.

All three Newman commands exited successfully. Milestone 7.4 again verified one assessment, unique attempt, immutable snapshot and roster, two admitted and settled simulated jobs, three simulated calls, two zero-reserved ledgers with three consumed credits each, no uncertainty, two rate buckets and two audit events. The hold reconciles as five initial units, three consumed and two released. The attempt unique index, context job index and ordinary history index each examined one document, with zero ordinary practice rows returned. Milestone 7.3 verified four assessments (two archived, two cancelled), one reused immutable snapshot, two retained roster rows, two zeroed ledgers, thirteen audits and zero executions. Milestone 7.2 verified two institutions, four approved relationships, three batches (one archived), two batch memberships, twenty-three audit events and zero executions/usage rows. No live calls occurred. DEP0176 is an existing non-blocking Newman warning. Postman exports were left as previously verified because the API contract and route coverage did not change.

Commands used with the remediation-owned disposable primary:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27974'
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentAttemptIntegration.test.js -t 'preserves historical|retains genuine|keeps historical|keeps filtered historical|continues reporting open-event'
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentAttemptPolicy.test.js tests/assessmentAttemptIntegration.test.js tests/assessmentPolicy.test.js tests/assessmentIntegration.test.js tests/institutionPolicy.test.js tests/institutionIntegration.test.js tests/judge.test.js tests/judgeIntegration.test.js tests/analyticsPolicy.test.js
npm.cmd --prefix server test -- --maxWorkers=1
node server/tests/manual/phase74Postman.js
node server/tests/manual/phase73Postman.js
node server/tests/manual/phase72Postman.js
node scripts/validate-postman.mjs
git diff --check
```

The prior Phase 6 Newman 73 requests/267 assertions and frontend 101 tests, lint and production build remain reused evidence. The remediation changes one staff participant classification expression and associated backend tests, while frontend source, dependencies and existing practice response shapes are unchanged. No frontend rerun was warranted.

### Final mandatory acceptance re-evaluation (20)

The original criterion-by-criterion findings above remain historical. The following is the current re-audit decision using fresh targeted/full verification and the independent affected-path probes, with unaffected original audit evidence reused.

| # | Exact requirement | Re-audit evidence | Status |
| --- | --- | --- | --- |
| 1 | Authorized student participation | Existing live eligibility checks, fresh denial of revoked and inactive students before start/workspace/admission, previous 12-route matrix and fresh Newman. | PASS |
| 2 | Correct attempt ownership | Owned attempt/roster checks, fresh participation suite and Newman foreign-resource denial. | PASS |
| 3 | Server-controlled deadlines | Fresh exact start/deadline/end and expiry cases, retained prior independent deadline retry with rollback. | PASS |
| 4 | Valid lifecycle transitions | Both staff API independent probes corrected the historical defect, ten new regressions pass for historical and real withdrawals, attempts and lifecycle boundaries. | PASS |
| 5 | Immutable assessment problem execution | Fresh snapshot tamper, original library revision mutation tests and simulated worker job suite. | PASS |
| 6 | Secure assessment submission admission | Fresh strict validation, owner/sample checks, counter/rate/hold transaction, revoked submission 409 and prior injection/mass-assignment probes. | PASS |
| 7 | Correct reserved credit consumption | Fresh ledger equality, active hold release and admitted job settlement, all judge outcomes and 7.4 Newman invariants. | PASS |
| 8 | Judge worker integration | Fresh existing claim, lease, mock dispatch and terminal settlement/recovery tests. | PASS |
| 9 | Duplicate execution prevention | Fresh same-key/changed-payload and distinct-key races, two unique Newman jobs, prior duplicate settlement probe. | PASS |
| 10 | Concurrent operation safety | Fresh start/admission/revocation/cancellation/suspension races, new concurrent historical classification reads, prior independent settlement and account probes. | PASS |
| 11 | Idempotent recovery | Fresh worker expiry and stale lease, repeated revocation and bounded F-01 release tests. | PASS |
| 12 | Transaction rollback | Fresh insertion and debit failure rollback tests, prior driver-labeled deadline retry proof. | PASS |
| 13 | Institutional isolation | Fresh coordinator and admin separate scope, foreign reads, suspended coordinator 404 and student current eligibility tests. | PASS |
| 14 | Hidden test-case protection | Fresh selected snapshot/safe projections and hidden sentinel tests, prior endpoint privacy audit. | PASS |
| 15 | Existing practice functionality preserved | Fresh full regression 634, context-null practice/analytics and revision/track/planner tests, prior unaffected frontend evidence. | PASS |
| 16 | F-01 remediation preserved | Seven fresh real worker-claim cases pass, including bounded rotation and no double debit. | PASS |
| 17 | Zero live JDoodle credits | Mock/disabled/injected adapters on synthetic tests, three simulated 7.4 Newman calls, zero live provider dispatch. | PASS |
| 18 | Zero unauthorized Atlas operations | Verified isolated loopback primary for all fresh fixtures and probes. | PASS |
| 19 | Successful automated verification | 10 new / 233 focused / 634 full backend, three Newman regressions, export validator all passed. | PASS |
| 20 | Updated documentation | Original failure, red/green and independent evidence preserved, guide and progress updated with actual cleanup. | PASS |

### Final approved Phase 7 plan re-evaluation (9)

| # | Exact plan gate | Re-audit evidence | Status |
| --- | --- | --- | --- |
| 1 | Early/late/eligible/ineligible start | Fresh boundary, current membership and reapproval/withdrawal tests. | PASS |
| 2 | Concurrent replay and finish | Fresh same-event and competing starts, finish/admission and idempotency tests. | PASS |
| 3 | Exact deadline/late start/expiry | Fresh time clipping, boundary, zero-hold expiry and historical exact-end tests, prior transaction retry. | PASS |
| 4 | Wrong owner/problem/language | Fresh ownership, invalid source/language/problem/sample and route scoping. | PASS |
| 5 | Queue/credit/rate exhaustion | Fresh rate/queue/hold/active limit tests and ledger constraints. | PASS |
| 6 | Provider failure/lease expiry | Fresh judge outcomes, stale lease, rollback and uncertain recovery. | PASS |
| 7 | Pending after deadline | Fresh predeadline admission, postdeadline closure and settlement, Newman timing. | PASS |
| 8 | No bypass/leak/mode or practice contamination | Fresh auth/DTO/digest, mock-only gate and null-context legacy evidence tests, original independent security audit. | PASS |
| 9 | Assessment Discovery, Participation, Execution folders | Fresh 44/229 Newman and 333 export validation, all twelve routes present. | PASS |

### Repository, cleanup and final recommendation

The five files changed during remediation are `server/src/services/assessments/participation.js`, `server/tests/assessmentAttemptIntegration.test.js`, `docs/MILESTONE_7_4_AUDIT.md`, `docs/ASSESSMENT_PARTICIPATION.md` and `docs/PROGRESS.md`. They are part of the existing 30 tracked modifications and 12 untracked milestone files (including this audit), with no added persistent project file during remediation. Branch remains `feature/phase-7-contests-and-coordinator`, HEAD `566ca2c`. The redacted credential review of all 42 milestone files found zero matching populated external DB URIs, private keys, JWTs or common credential tokens, all 72 matching exported credential/fixture/ID/key variables blank, no tracked real environments, no staged files, no unrelated frontend/dependency or generated paths, and all 289 pre-7.4 request objects unchanged within the 333-request export. No real .env values were read or modified. Tracked `git diff --check` exited 0 and untracked `git diff --no-index --check` emitted zero whitespace diagnostics across the 12 new milestone files. Git and credential review PASS, with only ordinary Windows line-ending warnings.

A fresh remediation-owned replica set `phase74qa` was started after confirming port 27974 unused, using the cached MongoDB Community 8.0.38 executable. Verified one writable primary at 127.0.0.1:27974 with exclusive data directory `C:\Users\aksha\CodeCampus\.cache\phase74-remediation-mongo-fe8e7523105d4cdba4447bc4b2f19e8a`. Initial and final database lists contained only admin, config and local. All test/Newman/probe synthetic databases were therefore removed. The probe script was also removed. Verified exact PID 24308, matching executable, loopback listener, server-reported dbpath and resolved direct-child directory with no reparse point. The first stop check found the process had not yet exited within ten seconds, so the directory was retained until a subsequent check confirmed PID absent and listener closed. Removed only the exact verified owned directory, and verified its absence. Cleanup is complete. Zero Atlas operations and zero live JDoodle requests. No shared cache directory or unrelated database was removed.

**Final re-audit PASS — 20/20 mandatory criteria, 9/9 plan criteria. Finding 7.4-F-01 resolved. Critical 0, high 0, medium 0, low 0 remaining. No mandatory blocker.** The previously documented optional manual Postman Desktop check remains unverified. Live pilot approval/entitlement, production load and network-level unknown commit acknowledgement/failover remain outside the current simulated milestone. No frontend changes, new feature, separate schema or migration, production live activation or Milestone 7.5 work. User approval and commit remain pending.

Recommended commit message after explicit approval: `feat: implement assessment attempts and judging (milestone 7.4)`.
