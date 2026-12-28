# Milestone 7.5 — Assessment results, ranking and finalization

Starting branch `feature/phase-7-contests-and-coordinator`, clean commit `5b0b664` (Milestone 7.4 accepted and committed). User approved implementation of 7.5. The [Phase 7 plan §6](PHASE_7_PLAN.md#6-scoring-rankings-and-releases), [contracts §2 and §6](PHASE_7_CONTRACTS.md#6-execution-evidence-and-results-75) and existing 7.3/7.4 audits govern the milestone.

## Checkpoint A — approved implementation map

| Checkpoint | Contract and implementation plan |
| --- | --- |
| A | Plan §6 and contracts §2/3/4/6: full-problem-v1, integer frozen weights (max 5,000), first eligible accepted receipt, no sample/practice points or penalty, unresolved infrastructure incomplete, pending provisional, nonparticipants no result row, cancelled unranked. |
| B | Pure eligibility, score, problem evidence and rank functions. Match immutable event/version/attempt/student/roster/snapshot/provider/mode, authoritative receipt/admission and terminal evidence. Use the central verdict policy. Reuse frozen snapshot digest validation. |
| C | Immutable `AssessmentResult` per attempt with the three contract indexes. Explicit finalize after end/cancel, gate-first transaction, resolve expired queued/leased jobs using the existing settlement path, materialize attempt closure, release unused holds, reject unsettled work, atomically insert results and update event/audit. Replay reads stored result metadata. |
| D | Sort rankable results by raw score descending then latest first counted receipt minus own start ascending. Equal public keys share competition rank (1,1,3). Zero-score elapsed null. Stable student/attempt ID order and pagination after ranking. |
| E | Staff provisional/final results and board; scoped coordinator/admin finalize and release. Own historical released result survives membership revocation, while student board requires current approval, frozen eligibility and eligible completed attempt. No unreleased score or hidden board rank disclosure. After-close or explicit release gates. |
| F | Real transaction/race tests. Preserve 7.3 bounded worker recovery and 7.4 historical withdrawal. Closed-finalized or cancelled-finalized archival preserves facts and releases; draft archival remains supported. |
| G | Ten approved routes in contracts §6 (eight staff, two student) with strict validation and existing role/no-store/rate/scope controls. Assessment Results and Leaderboards Postman folders, isolated Newman fixture, regression and evidence. |

The live output-based and verified activation policies remain closed. Mode-specific evidence validation does not enable either provider mode. No analytics, frontend, new judge or automated finalization scheduler is introduced. Explicit finalization and the existing worker are the approved recovery entry points.

## Scoring and ranking policy

`full-problem-v1` uses the ordered published problem references and integer points (1–1,000 per problem, at most five problems, maximum 5,000). For an owned attempt, group official submission records by immutable snapshot. Validate institution/event/published version, attempt, roster, student, snapshot, practice problem ID and revision, provider and grading mode, Java and eligibleAtAdmission, total cases, admission counters, half-open server receipt/admission timestamps and terminal completion. An inconsistent admitted record or corrupt snapshot prevents finalization with a safe 409. Ordinary practice, sample/custom executions and other assessments' records are excluded from the scoring query. The finalization path validates each snapshot digest via the existing snapshot service. Published weights/titles remain authoritative when the original practice problem changes.

| Evidence | Effect |
| --- | --- |
| Simulated full accepted submission | All frozen cases executed, passed, compared, matched and independently simulated successful evidence. Award points once, retain earliest eligible receipt (execution ID resolves identical receipts). |
| Approved output-based evidence | For the pinned mode, JDoodle `accepted_output_based`, `output_based` grading method and all required cases executed/compared/matched. The live activation gate remains closed. |
| Verified mode | No current independently attested provider. No verified score can be inferred from existing output or mock records. |
| Academically eligible wrong answer or program failure | Zero points, counts an attempted problem. Mock wrong/compiler/runtime/time/memory/output-limit outcomes require executed evidence. Pinned output-based wrong answer needs a full compared suite with fewer matches, and approved inferred/compiler/runtime/output-limit outcomes require executed cases. |
| Pending | Provisional pending evidence, retain known points, no final score/rank. A still-admitted job blocks finalization. |
| Failed/quota/uncertain/legacy unverified | Infrastructure count, no academic credit. If any unsolved problem has unresolved infrastructure evidence, row is incomplete, known points retained but totalScore/percentage/rank null. A later eligible acceptance resolves that problem's incomplete classification. |
| No academically eligible submissions | No-evidence with null score and rank, subject to unresolved infrastructure being incomplete. A genuinely assessed wrong-answer-only attempt has score zero. |
| Cancelled event or attempt | Cancelled, zero awarded/known points, null total score/rank, safe historical verdict and first acceptance references remain. |
| Not-started roster member | Frozen roster retained, no AssessmentResult row (including pre-start withdrawn participants). |

Full-problem score is the sum of points of distinct solved problems, without partial credit, submission penalties or runtime tie-break. `knownPoints` records demonstrated points. `totalScore = knownPoints` for assessable evidence, otherwise null. Display percentage is rounded to two decimals from `100 × totalScore / maximumScore`. Ranking uses raw score, not rounded percentage. Attempted count includes problems with academically eligible submissions, admitted count records all official submissions, and infrastructure count is separate. Prior terminal submissions/expiry remain historical when approval is later revoked, while an active attempt cancelled on revocation is unranked. Current account/institution membership still controls new participation and leaderboard access.

Example: three problems worth 100, 150 and 200. A and C accepted (including a repeated accepted A) give 300/450 = 66.67%. If B has unresolved infrastructure failure, known points are 300 but score and rank are null. A later accepted B produces 450/450. A wrong answer on B does not resolve an earlier infrastructure failure for B.

Rankable rows sort by total score descending and individual elapsed time ascending. Elapsed time in milliseconds is the latest receipt among first counted solves minus the student's authoritative start. Zero-score assessable rows use null elapsed, and ties share competition ranks; stable student and attempt IDs determine display order only. Staff provisional rankings may change until finalized. Finalized ranks are frozen and filters/pages operate after the ranking calculation.

| Example participant | Score | Elapsed | Rank |
| --- | ---: | ---: | ---: |
| A | 300 | 20 min | 1 |
| B | 300 | 20 min | 1 |
| C | 300 | 30 min | 3 |
| D | 150 | 12 min | 4 |
| E | 0 | null | 5 |
| F | 100 known, incomplete | null | null |

The actual Newman fixture has three assessable completed attempts with scores 100, 100 and 0. The accepted pair has the same first-receipt elapsed value, giving ranks 1, 1 and 3. Each closed roster remains present.

## Transactions, result model and publication

`AssessmentResult` stores immutable institutionId, assessmentId, assessmentVersion, attemptId, studentId, rosterId, frozen displayName, gradingMode, scoringVersion, terminal attempt status/timestamps, evidence status, known/maximum/total score, percentage, bounded problem rows, counts, elapsed, rank and finalizedAt/createdAt. The unique attempt index and unique assessment/student index prevent duplicate results; the compound assessment/evidence/rank/_id index serves stable leaderboard lookup. No private source or suite is stored. Existing Assessment resultState, finalizedAt/By and releasedAt/By govern release, and the InstitutionalAudit action enumeration includes assessment-finalized and assessment-results-released. No migration or new credit collection is required.

1. Scoped staff read provisional results using a snapshot transaction, with no result mutation. The roster is bounded to 20 students and the event's official submissions to 300 (20 × 5 × 3), with projections excluding source and suite.
2. Finalize enters the existing JudgeGate transaction, then institution coordination, current staff role/assignment and version check. Only an ended published event or cancelled event is eligible.
3. Verify frozen digests, materialize effective terminals, release only unused unallocated holds, settle expired event queue/lease work through the existing credit accounting function (bounded to the event). If active jobs remain, commit only legitimate recovery and return results_pending. Terminal credit uncertainty is retained and classified as incomplete evidence where applicable.
4. Insert bounded immutable rows and persist finalized metadata and audit atomically. Replaying finalization returns the committed timestamp/count/version without recalculation or duplicate audit. Failed result/audit writes roll back. No external provider dispatch occurs for finalization.
5. Explicit release is allowed only after finalization for manual result visibility or an after-release leaderboard. After-close result visibility is derived from finalization. Release saves one server timestamp and audit, and replay returns committed metadata. Archive accepts drafts or finalized closed/cancelled events and retains source historical facts and results.

Student own result reads recheck an active authenticated account and immutable owner/attempt/roster. Own historical released results survive subsequent institutional membership revocation. A hidden or unreleased board never exposes a rank. The student leaderboard additionally requires current approval, frozen roster eligibility and completed submitted/expired attempt, so historical ownership alone grants no board access. Staff coordinator scope requires current assignment to an active institution, administrator oversight is explicitly institution-scoped. A suspended coordinator is denied; administrators retain authorized oversight. Cancelled rows are unranked. Staff may inspect scoped provisional results before finalization. Both result and leaderboard APIs omit source, hidden inputs/outputs, private judge diagnostics, ledger internals, email/contact and credentials. Board rows returned to students omit other students' identifiers.

## API inventory

All paths are under `/api/v1`. Let C be `/coordinator/institutions/:institutionId/assessments/:assessmentId` and A the corresponding `/admin` path. All new routes use existing authentication/no-store, strict Zod, scoped authorization and account-rate limits. Finalize and release take `{version}`. Result query supports `evidenceStatus`, `attemptStatus`, `page`, `limit`; board query supports `page`, `limit`. Successful responses are 200.

| Method and path | Role | Purpose |
| --- | --- | --- |
| GET C/results | Coordinator | Scoped provisional/final result list |
| GET A/results | Administrator | Scoped provisional/final result list |
| POST C/finalize | Coordinator | Finalize closed/cancelled event or replay |
| POST A/finalize | Administrator | Explicit oversight finalization or replay |
| POST C/release-results | Coordinator | Explicit result/board release or replay |
| POST A/release-results | Administrator | Explicit oversight release or replay |
| GET C/leaderboard | Coordinator | Scoped provisional/final board, including exclusion counts |
| GET A/leaderboard | Administrator | Scoped provisional/final board |
| GET /student/assessment-attempts/:attemptId/result | Student owner | Safe unavailable state or released own result |
| GET /student/assessments/:assessmentId/leaderboard | Eligible student | Released board with pagination and out-of-page self position |

Existing staff POST `/archive` now supports finalized closed/cancelled state. Public status errors include 400 for invalid fields, 401 inactive/anonymous, 403 disallowed role/hidden board/current eligibility, 404 foreign ID, 409 open finalization/unsettled work/corrupt evidence/stale version/unreleased board. No new mutation of scores or ranks is exposed.

## Verification workflow and safe cleanup

Use only a newly created disposable loopback primary. The verification runner `server/tests/manual/phase75Postman.js` checks writable single-node loopback status, seeds unique synthetic data, starts an ephemeral HTTP listener, logs in real synthetic accounts, publishes through HTTP and uses actual attempt/submit/finish API handlers with a deterministic server clock. The existing worker and injected mock provider settle the fixture. Newman executes guarded Assessment Results and Leaderboards folders in order, with the clock advanced to event end before finalization. The nine `phase75` environment entries are blank in the export. The runner validates every fixture invariant and drops only its own database and HTTP listener in finally. Manual Postman Desktop is optional and unverified.

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27975'
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentScoring.test.js tests/assessmentResultIntegration.test.js
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentScoring.test.js tests/assessmentResultIntegration.test.js tests/assessmentAttemptPolicy.test.js tests/assessmentAttemptIntegration.test.js tests/assessmentPolicy.test.js tests/assessmentIntegration.test.js tests/institutionPolicy.test.js tests/institutionIntegration.test.js tests/judge.test.js tests/judgeIntegration.test.js tests/analyticsPolicy.test.js
npm.cmd --prefix server test -- --maxWorkers=1
node server/tests/manual/phase75Postman.js
node server/tests/manual/phase74Postman.js
node server/tests/manual/phase73Postman.js
node server/tests/manual/phase72Postman.js
node server/tests/manual/phase6Postman.js
node scripts/validate-postman.mjs
git diff --check
```

For future disposable verification, check port availability before starting the cached `mongod` bound exclusively to loopback with a unique direct-child directory under `.cache` and a uniquely named replica. Verify `hello`, `getCmdLineOpts`, exact listener PID and executable, and initial/final database lists. Drop only a fixture's own database in the runner or test cleanup. Once only system databases remain, stop the verified owned MongoDB PID, wait for the process and listener to exit, validate the resolved exact owned directory and absence of reparse points, then remove only that directory. Never remove shared cache roots or connect to Atlas for synthetic tests. [Existing guarded PowerShell setup](ASSESSMENT_PARTICIPATION.md#safe-isolated-environment-setup-and-cleanup).

## Implementation verification — December 27, 2026

| Checkpoint | Delivered and verified | Status |
| --- | --- | --- |
| A | Clean 7.4 commit, approved plan/contract mapping, exact scoring/release and ten-route scope above | PASS |
| B | Pure scoring mode/weight/dedup, evidence outcomes, timestamp/context, bounds, rounding and earliest receipt tie checks. Final 18 unit tests included in full regression | PASS |
| C | Result schema/indexes, real transactions, early/pending rejection, worker expiry settlement, rollback/retry, duplicate result prevention, no starts, cancelled events | PASS |
| D | Competition ranks including exact ties and zero score, stable filtering and paging, frozen display facts, fixture ranks 1/1/3 | PASS |
| E | Staff provisional/final reads, manual and automatic release, hidden/unreleased boards, owner/history vs current eligibility, safe DTOs, all ten routes verified | PASS |
| F | Twenty isolated integration cases including concurrent finalization/release/archive/worker settlement/expiry/cancel/revoke/suspension, pending and ledger reconciliation, context isolation, both F-01 protections | PASS |
| G | Express mount, validation/audit, all ten routes in two dedicated folders, real Newman and legacy verification | PASS |

Checkpoint test totals overlap. Initial scoring-only 17/17 passed, then first combined 30/30 (17 unit and 13 integration). An expanded 18-unit/20-integration set brought the new milestone total to 38. The nine existing institutional, assessment, analytics and judge test files plus two new files passed in the focused run. After the full suite, additional NoSQL operator/foreign mutation/wrong-role and stale-JWT assertions were appended to two existing new integration tests. The two selected tests passed with unchanged production code and test count (18 other tests intentionally unselected). The full suite and Newman evidence remains valid for the same production implementation.

| Automated verification | Passed | Failed / skipped / pending |
| --- | ---: | ---: |
| New scoring unit tests (within full) | 18 | 0 |
| New isolated result integration tests (within full) | 20 | 0 |
| Expanded focused eleven-file run (includes above) | 271 / 271, 122.56s | 0 |
| Full sequential backend (includes above) | 672 / 672 across 33 files, 134.98s | 0 |
| Selected strengthened security regressions | 2 / 2, 6.71s | 0 failed, 18 intentionally unselected |
| Milestone 7.5 final Newman | 35 requests / 195 assertions / 35 test scripts / 76 pre-request scripts | 0 |
| Milestone 7.4 Newman | 44 / 229 / 44 / 70 | 0 |
| Milestone 7.3 Newman | 42 / 196 / 42 / 46 | 0 |
| Milestone 7.2 Newman | 68 / 331 / 68 / 73 | 0 |
| Phase 6 Newman | 73 / 267 / 73 / 74 | 0 |
| Postman export | 368 requests, all ten 7.5 routes and existing 12/13/23/25 milestone routes | 0 |
| Previous frontend (reused, unaffected) | 101/101, lint and production build | 0 in prior run |

The 38 new cases increased the full total from 634 to 672 across 33 files. Both F-01 sets passed fresh in the focused and full runs. The first 7.5 Newman run passed 35/195 before the final scoring guard/ranking adjustments. Repeated after the adjustments with the same counts and additional runner invariant checks. All previous Newman regressions were also freshly executed and passed. No client source/dependency or consumed frontend route change occurred. Prior frontend evidence remains applicable. Existing Newman DEP0176 and prior Monaco bundle warnings are non-blocking, and optional Desktop import/authentication verification remains unverified. The strengthened selected security tests were run with:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27975'
npm.cmd --prefix server test -- --maxWorkers=1 tests/assessmentResultIntegration.test.js -t 'keeps released historical own result|rejects unauthorized routes'
```

### Actual Newman fixtures and invariants

| Folder | Requests | Assertions |
| --- | ---: | ---: |
| Result Preview | 15 | 80 |
| Finalize Results | 5 | 31 |
| Leaderboard Before Release | 4 | 18 |
| Release Results | 6 | 39 |
| Leaderboard After Release | 5 | 27 |
| Total | 35 | 195 |

The fixture uses three approved students, one two-case problem worth 100, one allowed official submission each, no sample admissions. Each student started and finished at the controlled clock. Two simulated complete accepted submissions scored 100 and tied on zero elapsed, while the third had an observed wrong answer and score 0, null elapsed. Competition ranking yielded 1, 1, 3. Both eligible accepted jobs consumed two calls each. The wrong answer stopped after one case, returning one known unused unit which finish released. Reconciled six initial held units into five consumed and one released. No new execution was created by either finalization or release.

| Persisted invariant | Actual |
| --- | --- |
| Assessment | 1 published, finalized and explicitly released, version 4, authoritative end-clock timestamps |
| Snapshot | 1 immutable revision, matching all result problem references |
| Roster/attempt/result/execution | 3 each, unique result owner/attempt and matching immutable scope/version, terminal submitted attempts |
| Result scores and rank | 100, 100, 0 and 1, 1, 3, first accepted execution references match correct owned job |
| Result uniqueness/indexes | Unique attemptId and assessmentId/studentId, compound assessmentId/evidenceStatus/rank/_id present. Leaderboard explain returned 3 and examined 3 documents |
| Result and release lifecycle audit | 4 assessment audits (create, publish, finalize, release), exact replays, one each finalize and release |
| Frozen roster and settled jobs | Entire selected records unchanged across finalization and release, holdInitial 2 and holdRemaining 0 per roster |
| Daily shared/student ledgers | 4 ledgers, shared 0 reserved / 5 consumed / 0 uncertain, student balances 0/2/0, 0/2/0, 0/1/0 |
| Provider | 5 mock calls, 0 live JDoodle requests |

The prior runners checked their own persisted invariants again. 7.4 verified one assessment/attempt/snapshot/roster, two settled jobs and three mock calls, two zero-reserved ledgers and two institutional audits. 7.3 verified four assessments, one reused snapshot, two historical rosters, two zeroed ledgers, thirteen audits and zero executions. 7.2 verified two institutions, four approved relationships, three batches (one archived), two batch memberships, twenty-three audits and zero execution/usage. Phase 6 verified four schedules, two immutable reviews, one enrollment and one plan, unchanged execution history and zero judge usage. No live provider or Atlas operation occurred.

### Mandatory implementation criteria (24)

| Requirement from the approved brief and contracts | Evidence | Status |
| --- | --- | --- |
| Correct deterministic scoring | Full-problem weights/dedup, original frozen points, percentage and mode tests | PASS |
| Correct immutable snapshot usage | Digest validation, immutable library change and corrupt snapshot rollback | PASS |
| Correct eligible execution selection | Owner/event/version/roster/snapshot/provider/mode/receipt validation, sample/practice/cross-event exclusion | PASS |
| Correct participant result generation | One result per started attempt, no-start and cancelled event fixtures, bounded per-problem facts | PASS |
| Correct treatment of pending and terminal executions | Provisional pending, failure/incomplete, wrong/zero, mock accepted, stale/uncertain settlement | PASS |
| Correct finalization prerequisites | Closed/cancelled only, pending 409, digest integrity, existing worker expiry/hold settlement | PASS |
| Atomic result persistence | Gate-first transaction, audit fault rollback, immutable rows and event metadata | PASS |
| Duplicate finalization prevention | Unique database indexes, concurrent finalize/replay, transient retry | PASS |
| Correct ranking and tie-breaking | Score/elapsed and ID tie tests, 1/1/3, zero/null and paging | PASS |
| Correct publication lifecycle | Explicit and automatic release, duplicate/concurrent release, archive prerequisite | PASS |
| Student result visibility protection | Pending/unreleased/hidden status, owned result and current eligible board, stale JWT denial | PASS |
| Staff authorization | Coordinator/admin scoped reads and writes, wrong/anonymous roles, revoked coordinator, suspended institution | PASS |
| Institutional isolation | Foreign result and finalize denial, cross-student ID and context protection | PASS |
| Historical participant integrity | Revocation after closure, archived historical result, genuine active cancellation, frozen roster equality | PASS |
| Concurrent operation safety | Finalization versus other finalize, worker claim/settlement, cancellation, revocation, suspension, release/archive | PASS |
| Idempotent recovery | Shared expired job settlement, no duplicate charge/release, replayed finalize/release | PASS |
| Transaction rollback | Synthetic audit insertion fault and transient finalization error, corrupt evidence abort | PASS |
| Existing practice functionality preservation | Shared accounting and context exclusion, 672 full regression and Phase 6 Newman | PASS |
| Milestone 7.3 F-01 preservation | Fresh seven worker claim/future window recovery regressions | PASS |
| Milestone 7.4 F-01 preservation | Fresh historical participant tests including both staff views, post-end revoke and archived result | PASS |
| Zero live JDoodle credits | Mock and disabled paths, five simulated Newman calls | PASS |
| Zero unauthorized Atlas operations | Verified writable disposable loopback primary exclusively | PASS |
| Successful automated verification | 38 new tests, 271 focused, 672 full, five Newman runners and 368 export | PASS |
| Updated documentation | Guide, progress, API/schema/architecture/project/README, status-only plan/contract updates | PASS |

### Exact approved Phase 7 plan gates (6)

| Gate | Evidence | Status |
| --- | --- | --- |
| Deterministic full points/max and dedup | 18 unit tests, frozen weights, repeated solves/receipt ordering | PASS |
| Wrong/infra/quota/mock evidence | Academic zero, incomplete/pending, mode-specific full-suite, quota failure and existing judge outcomes | PASS |
| Tie/paging | Shared competition rank and stable order, actual Newman 1/1/3 and selfPosition outside requested page | PASS |
| Provisional and failure classification | Scoped provisional data, pending/failed/uncertain/no-evidence/cancelled rows, no fabricated score | PASS |
| Finalization/release replay/history/visibility/foreign rejection | Twenty isolated integration cases, transaction retry/rollback/races, historical released owner and current board scope | PASS |
| Assessment Results, Leaderboards folders | 35/195 final Newman, 368 export includes ten routes | PASS |

## Repository review and cleanup

The starting clean branch `feature/phase-7-contests-and-coordinator` remains at `5b0b664`. Created nine milestone files:

- `docs/ASSESSMENT_RESULTS.md`
- `server/src/models/assessmentResult.model.js`
- `server/src/services/assessments/scoring.js` and `results.js`
- `server/src/controllers/assessmentResult.controller.js` and `server/src/validators/assessmentResult.validator.js`
- `server/tests/assessmentScoring.test.js`, `assessmentResultIntegration.test.js` and `manual/phase75Postman.js`

Modified 21 tracked files:

- `README.md`, `docs/PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/API_SPEC.md`, `docs/DATABASE_SCHEMA.md`, `docs/PROGRESS.md`, `docs/PHASE_7_PLAN.md`, `docs/PHASE_7_CONTRACTS.md`. The last two have implementation-status/approval updates only and no change to normative scoring, ranking or acceptance requirements.
- `postman/CodeCampus.postman_collection.json`, `postman/CodeCampus.local.postman_environment.json`, `scripts/validate-postman.mjs` (two appended folders and nine blank fixture variables, existing folder/request/environment values unchanged).
- `server/src/constants/assessmentPolicy.js`, `institutionPolicy.js`, `controllers/assessment.controller.js`, `routes/assessment.routes.js`, `routes/studentAssessment.routes.js`, `services/assessments/authoring.js`, `holds.js`, `lifecycle.js`, `participation.js`, `services/judge/queue.js`.

No unrelated changes, new dependencies, staged files, frontend code, generated DB/build files or tracked real environments. The 30-file redacted credential scan found no populated external MongoDB URI, private key, JWT or common token patterns and all 81 credential/fixture/ID/key environment entries were blank. Git tracked whitespace check exited zero and untracked whitespace check emitted no diagnostics. The previous 333 request objects and environment variables are preserved. The new result collection's indexes are created by the existing assessment index initialization. No historical audit file was edited.

Created the verification-owned MongoDB Community 8.0.38 replica `phase75qa` when port 27975 was unused. Verified `hello.isWritablePrimary`, single loopback host, bind 127.0.0.1 and exact data path `C:\Users\aksha\CodeCampus\.cache\phase75-mongo-2c501e4dd2cd41ed91910248ce1bcf65`, PID 18984. The initial and final database lists were exclusively admin, config and local, confirming cleanup of all uniquely named test and Newman databases. Verified matching executable, listener PID, exact resolved direct-child directory and no reparse point. Stopped only 18984, confirmed process exit and closed listener, removed only that verified directory and confirmed absence. No cleanup resource remains. Zero Atlas operations and zero live JDoodle requests. No real .env modifications or automatic commit/push/merge/PR.

## Remaining scope and handoff

The approved simulated milestone is implementation-ready **PASS (24/24 mandatory criteria, 6/6 approved plan gates)**. There are no remaining mandatory implementation blockers. Independent final acceptance audit is still pending and requires explicit approval. Optional manual Postman Desktop remains unverified. Live output-based or independently verified activation remains closed pending separately authorized entitlement/capacity safeguards; no live pilot, deployment/load or multi-node network failover testing was performed. Institutional cohort analytics, frontend assessment pages/leaderboards and Phase 7 final audit are deferred to 7.6–7.8. No user acceptance or Git commit has been marked completed.

Suggested commit message after the independent final audit and explicit approval: `feat: implement assessment scoring, finalization and results (milestone 7.5)`.

## Focused remediation after independent audit — December 27, 2026

The original [independent acceptance audit](MILESTONE_7_5_AUDIT.md) found four discrepancies (three medium, one low). The user approved their focused remediation. Eleven selected red cases reproduced the original four failures before production changes. The corrections retain the approved full-problem scoring, competition rank and release contracts:

| Finding | Before | Focused correction |
| --- | --- | --- |
| 7.5-F-01 | Contradictory simulated accepted counters finalized as incomplete | Authoritative scoring validation rejects a claimed accepted verdict inconsistent with pinned-mode full evidence via 409 `invalid_transition`. Legitimate unverified, infrastructure and incomplete outcomes retain their classification. |
| 7.5-F-02 | Negative terminal job reserve accepted during finalization | A bounded accounting check of event jobs before and after existing expiry settlement requires nonnegative safe integer reservations, boolean flight state and exact zero/false for terminal records. Inconsistent evidence fails before result persistence without repair. |
| 7.5-F-03 | Released own rank redacted after post-end membership revocation | Own historical rank follows the finalized board visibility/release policy, while the separate live leaderboard request still requires current eligible membership/attempt. |
| 7.5-F-04 | Replays after archiving returned later assessment version | Replay reads the original committed version from the scoped immutable InstitutionalAudit action, alongside existing finalized/released metadata. No new fields, duplicate audits or version increments. Missing/inconsistent operation evidence fails closed. |

The original failed audit remains intact. R1–R5 passed their respective reproduction/remediation checkpoints. The new unit and integration assertions cover exact corrupted evidence, adjacent reserve boundaries, historical own rank with current access denied, and original version replays after archive. See the [remediation record](MILESTONE_7_5_AUDIT.md#focused-remediation-and-final-re-audit--december-27-2026) for actual checkpoint results and current verification status.

**Current final re-audit ? PASS (24/24 mandatory, 6/6 approved plan gates).** R1?R7 are complete; the original FAIL and four findings remain recorded in the [audit](MILESTONE_7_5_AUDIT.md). All four are resolved. Eleven new red-to-green cases and 282/282 focused tests passed; full backend ran once with exit 0 and 33 successful files (683 reconciled test inventory, raw full summary truncated). Fresh Newman 7.5 35/195, 7.4 44/229, 7.3 42/196, 7.2 68/331 and export 368 passed with database invariants. Independently reproduced both 409 corruption rejections, rank 1 before/after revocation and archive with board denied, and original replay versions 3/4 after archive version 5. Prior Phase 6 and frontend evidence reused. All disposable synthetic databases, PID 36996 and exact owned data directory were cleaned up. Zero live JDoodle or Atlas operations. Optional Desktop remains unverified. Await explicit user approval and commit; 7.6 remains unstarted.
