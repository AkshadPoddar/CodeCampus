# CodeCampus — Milestone 7.8 final Phase 7 acceptance audit

**December 28, 2026 — FAIL. Merge readiness: FAIL.** One new Medium-severity lifecycle defect, 7.8-F-01, requires focused remediation and an independent re-audit. All 15 earlier findings passed fresh regressions; all 18 approved frontend routes were rendered and checked at all five widths. No production code, approved contract, dependency, schema, real environment or existing test assertion changed during this audit.

## Baseline and authoritative criteria

Started and finished on `feature/phase-7-contests-and-coordinator`, HEAD `a6f48b4` (`feat: integrate phase 7 assessment and coordinator frontend (milestone 7.7)`). Clean worktree and index at entry. Phase 6 merge baseline `5eff71f`; cumulative diff 118 paths, 26,811 insertions, 83 deletions; `git diff --check 5eff71f..HEAD` passed. Relevant chain:

| Milestone | Commit | Acceptance |
| --- | --- | --- |
| 7.1 | `0faa2b2` | Prior accepted planning; current regression verified |
| 7.2 | `98a7102` | PASS |
| 7.3 | `566ca2c` | PASS |
| 7.4 | `5b0b664` | PASS |
| 7.5 | `05f98b3` | PASS |
| 7.6 | `989ff1c` | PASS |
| 7.7 | `a6f48b4` | Previously accepted and committed; all five original findings remain corrected |
| 7.8 | Current audit | FAIL — F-01 |

Reviewed repository instructions, project specification, architecture, database/API specifications, README, progress, Phase 7 plan/contracts, institutional, authoring, participation, result, analytics and frontend guides, earlier milestone reports and Phase 6 acceptance/reproduction commands. Approved contract history last changed in the 7.5 commit; no alteration during this audit. The planning-era introductions remain historical, with later approved milestone documentation describing actual implementation.

The approved 7.8 brief has no separate numbered mandatory-criteria list. Sections 2–18 are its 17 expressly numbered mandatory verification areas, reproduced by exact headings below; sections 19–22 govern findings, efficiency, reporting and stopping conditions. The plan has one 7.8 acceptance row containing four comma-delimited clauses. These are the denominators used here, without substituting the 7.7 criteria or inventing a different list.

| Brief section / mandatory verification area | Decision | Evidence |
| --- | --- | --- |
| 2. Authoritative repository and contract review | PASS | Clean baseline, commit history, cumulative diff, exclusions, contract review |
| 3. Phase 7 end-to-end architecture verification | FAIL | Real integrated workflows and APIs pass; F-01 published configuration lifecycle stale |
| 4. Institution, membership and authorization audit | PASS | 260 independent checks, real scope/role/revocation and delayed-response probes |
| 5. Assessment authoring and publication audit | FAIL | Transactional authoring, limits, snapshots, rosters, capacity and backend transitions pass; F-01 configuration controls stale |
| 6. Assessment participation, timer and judging audit | PASS | Controlled deadlines, Monaco, mock queue, drafts, freeze/reconnect, expiry/cancel |
| 7. Quota, reservation and concurrency audit | PASS | Real transactions, recovery, competing admissions, rollback, ledger invariants |
| 8. Scoring, finalization and result release audit | PASS | Exact 1/1/3, immutable scores, direct and browser release gates, replay |
| 9. Coordinator analytics and privacy audit | PASS | Seven real APIs, privacy/overlap/provisional/integrity and revocation |
| 10. Regression verification of all 15 previous audit findings | PASS | Separate fresh matrix below |
| 11. Phase 1–6 regression verification | PASS | Full suites, Phase 6 Newman and both legacy browsers |
| 12. Database integrity and query performance | PASS | Primary, indexes, execution stats, 200/201 cohort boundary and 600 decoys |
| 13. Complete backend and frontend verification | PASS | 704/704 backend, 111/111 client, lint/build/export, supplemental probes |
| 14. Postman and Newman verification | PASS | 397 exported requests, six Newman suites |
| 15. Complete production browser acceptance | FAIL | 18 routes and 90/90 route-width layout checks; F-01 lifecycle observation fails |
| 16. Security and release readiness review | FAIL | Backend authority/privacy pass; F-01 is a release-readiness defect, without demonstrated bypass |
| 17. Disposable environment and safety | PASS | Zero live JDoodle / Atlas, system-only final DB list, cleanup |
| 18. Documentation and final acceptance matrix | PASS | Evidence, decisions, progress and README; historical reports retained |

**13/17 PASS, 4 FAIL, 0 BLOCKED.** The four affected areas share one root cause. Exact plan clauses from section 10, 7.8 row:

| Approved plan clause | Decision | Evidence |
| --- | --- | --- |
| all backend/database/frontend/lint/build/Postman plus Newman and browser at five widths | FAIL | Automated checks and responsive matrix pass; full browser acceptance fails F-01 |
| Phase 1–6 regression including Monaco | PASS | Full suites, Phase 6 Newman, legacy browser runners |
| timer/rank/quota/isolation/security/query tests | PASS | Fresh integrated tests, auth/query probes, controlled browser timer |
| accurate documentation and final acceptance/Git handoff with zero live credits | PASS | Accurate FAIL, zero live calls, cleanup and stopping boundary |

**3/4 plan clauses PASS; overall plan gate FAIL.**

## 7.8-F-01 — Published assessment configuration retains stale lifecycle controls (Medium)

- Affected sections 3, 5, 15, 16 and plan lifecycle/browser acceptance. Coordinator `/coordinator/institutions/:institutionId/assessments/:assessmentId/edit`, published/read-only state.
- Root cause: `client/src/pages/StaffAssessments.jsx:46–56` uses `usePhase7Resource` with `{ interval: 0, reconcile: false }` for both editable drafts and published configuration. Protecting unsaved draft changes also disabled freshness of published metadata. `LifecycleActions` at lines 177–198 derives `ended`, cancel/finalize/archive/release and confirmation version from initially loaded metadata. The institution gate checks assignment but doesn't refresh event state. Participant/results route at lines 201–226 independently reconciles metadata correctly. Backend `server/src/services/assessments/lifecycle.js:88–95` enforces authoritative cancellation state/end.
- Reproduction: create/publish a simulated assessment via actual UI, start/finish a student attempt; open participant monitoring and published configuration in two coordinator contexts before closure. Advance controlled Express time exactly to `2026-12-29T11:00:00.000Z` (event end), dispatch focus, online and visibility changes in configuration, wait for a successful participant poll and a further 16 seconds. An authorized detail GET returned HTTP 200 with `serverTime` and `endAt` both `2026-12-29T11:00:00.000Z`. Configuration had zero Finalize results buttons and one Cancel assessment button. Reloading exhibited Finalize results. Open participant monitoring itself showed Finalize results without reload, confirming original 7.7-F-05 remains resolved.
- Expected: current server status/time/permissions/version govern published configuration lifecycle controls. Cancellation goes away at closure, valid finalization becomes available subject to pending-job/backend conditions. Concurrent lifecycle changes similarly invalidate stale states and dialogs.
- Actual/impact: coordinator is offered cancellation beyond the valid window and cannot see available finalization until navigation/reload. Concurrent lifecycle changes can leave stale metadata/version. Backend rejects invalid transitions; no privilege escalation or protected-data exposure was demonstrated. This is a mandatory workflow/release-readiness failure.
- Evidence: `.cache/phase78-browser-68a947281c/verification.json` trace contains buttons, exact timestamps, successful reload and participant comparison. `published-editor-after-close.png` displays the obsolete Cancel assessment. Exact source and trace in `.cache/phase78-audit-928add521d2540b795a9675171d109bd/draft-probe-source.js.txt` and `draft-browser.log`.
- Remediation: reconcile published read-only metadata through existing protected-resource behavior using authoritative server time. Preserve unsaved draft form state, keep permission/version fresh, handle conflicts and pending jobs with existing APIs, invalidate obsolete dialogs and retain bounded polling/scope enforcement. No endpoint/schema/grading change inherently required.
- Required regression: controlled-clock browser on published edit route before/after closure, focus/reconnect/visibility and cadence, absence of Cancel and correct Finalize eligibility; external cancel/finalize/release/archive, stale confirmation and pending jobs. Verify dirty draft editing unaffected and original participant monitoring fixed. Add focused automated regression, rerun affected frontend/lint/build and backend checks if modified, re-audit failed areas. Explicit remediation approval required.

Critical 0, High 0, Medium 1, Low 0. Two informational application observations remain (lazy Vite chunk warning, missing favicon). No production repair performed.

## Fresh automated verification

All commands ran on the committed baseline with Node 24.14.0, existing dependencies, PowerShell and isolated replica. Logs, exits, exact audit-only sources and checkpoint: `.cache/phase78-audit-928add521d2540b795a9675171d109bd/` (audit log directory).

| Check | Actual result | Evidence |
| --- | --- | --- |
| `npm.cmd --prefix server test -- --maxWorkers=1` | 704/704 across 35 files, 139.36 s | `backend.log`, exit 0 |
| Real DB integration within full run | 13 port-guarded integration files with real writable primary, zero skipped/failing files reported | Full suite, live primary and persisted runner invariants |
| `node --test --test-concurrency=1 tests/*.test.js` from client | 111/111, 10 suites, zero failures/skips, 12.25 s | `frontend.log` |
| `npm.cmd --prefix client run lint` | PASS | `lint.log` |
| `npm.cmd --prefix client run build` | PASS, 3,704 modules, 1.60 s | `build.log` |
| `node scripts/validate-postman.mjs` | 397 requests, scripts and 25 Phase 6 / 23,13,12,10,7 Phase 7 routes | `postman-export.log` |
| Supplemental DB/query probe | 1/1, 4.26 s, 600 foreign decoys, cohort boundary and indexes | `query.log`, `query-probe-source.js.txt` |
| Supplemental real HTTP authorization matrix | 260/260, 65 exact Phase 7 methods/routes | `auth-matrix.log`, `authorization-matrix.json`, `auth-probe-source.js.txt` |

Full backend ran once with unchanged test assertions/timeouts. Frontend testing, lint, build and browser runs followed the approved Windows sequential configuration. Starter dataset was unchanged in the cumulative Phase 7 diff, so plan-required validation for changed starter data is inapplicable; legacy browser used the real isolated seed functions.

### Data integrity and execution statistics

Actual unique institution reference/optional AISHE, institution-user-role, batch-student, roster/attempt assessment-student, result attempt and assessment-student, execution user-operation-idempotency indexes were present. Scope/date, roster/hold, attempt owner/deadline, rank, execution owner and assessment-context indexes were present. Real tests exercised schema/unique constraints, atomic snapshot/roster/hold publication, concurrent changes and rollback on audit insertion failure, competing admissions, immutable result, fenced settlement, historical preservation, idempotency and recovery. Newman persisted invariants verified no orphan holds and practice isolation. Query probe added 600 foreign executions to the maximum-cohort fixture.

| Query | Actual measurement |
| --- | --- |
| Max populated readiness | 200 students, 1,960 synthetic attempts, 199 assessed / 1 unassessed, 407 ms wall time |
| Cohort 201 | HTTP 409 explicit bound |
| Scoped practice with 600 foreign decoys | `userId_1_type_1_createdAt_-1__id_-1`, 252 returned/examined, 255 keys, 27 ms |
| Assessment institution/date | `institutionId_1_status_1_startAt_1__id_1`, 6 returned/examined/keys, 1 ms |
| Roster | `institutionId_1_studentId_1_assessmentId_1`, 15 returned/examined/keys, 0 ms |
| Approved membership | `institutionId_1_membershipRole_1_status_1_userId_1`, 202 returned/examined/keys, 1 ms (includes overflow fixture) |
| Attempt uniqueness (7.4 Newman) | unique assessment/student index, 1 returned/examined |
| Official job lookup (7.4 Newman) | assessmentContext attempt/type/snapshot/receipt index, 1 returned/examined |
| Ordinary practice history (7.4 Newman) | owner/type/date index, 0 returned, 1 examined; assessment job excluded |
| Result board (7.5 Newman) | 3 returned/examined |

Earlier local readiness measurement was around 235 ms with a different workload. Current 407 ms is actual local fixture timing, not a production SLA. Approved bounds and indexed scoped examination held with foreign decoys; no production load claim.

## Fresh Newman verification

Each exact runner under `server/tests/manual/` used the disposable port. All runner-generated databases removed. Postman export has 105 environment fields, including 86 credential/token/ID/fixture-named variables, all blank. Synthetic tokens/passwords populated only in memory. Node Newman DEP0176 warning informational.

| Runner | Requests | Assertions | Response scripts | Pre-request scripts | Failed/pending |
| --- | ---: | ---: | ---: | ---: | ---: |
| `phase72Postman.js` | 68 | 331 | 68 | 73 | 0/0 |
| `phase73Postman.js` | 42 | 196 | 42 | 46 | 0/0 |
| `phase74Postman.js` | 44 | 229 | 44 | 70 | 0/0 |
| `phase75Postman.js` | 35 | 195 | 35 | 76 | 0/0 |
| `phase76Postman.js` | 29 | 166 | 29 | 30 | 0/0 |
| `phase6Postman.js` | 73 | 267 | 73 | 74 | 0/0 |
| **Total** | **291** | **1,384** | **291** | **369** | **0/0** |

- 7.2: 2 institutions, 4 approved relationships, 3 batches (1 archived), 2 batch memberships, 23 audits, zero executions/usage.
- 7.3: 4 assessments (2 archived drafts/2 cancelled), 1 reused immutable snapshot, 2 retained roster records, 2 zeroed ledgers, 13 audits, zero executions.
- 7.4: 1 assessment/attempt/snapshot/roster, 2 admitted and settled mock jobs, 3 mock cases, 2 zero-reserved ledgers, 2 rate buckets and 2 audits; ordinary practice exclusion.
- 7.5: 1 finalized/released event, 3 frozen rosters/attempts/results/jobs, 1 snapshot, ranks 1/1/3, 100/100/0 points, 6 held = 5 consumed + 1 released, 4 zero-reserved ledgers and 4 audits.
- 7.6: immutable facts across 6 assessments, 15 rosters, 13 attempts, 10 results, 4 snapshots and 37 preseeded execution records, zero JudgeUsage; enrollment, membership, revision, review, plan and track facts unchanged.
- Phase 6: 4 schedules, 2 immutable reviews, 1 enrollment, 1 plan, unchanged execution history and zero judge usage.

Six repository Newman runners comprise the applicable automated suite inventory. Phase 1–5 API behavior covered by full automated tests and legacy browser workflows. Earlier Desktop import/auth issues remain optional/unconfirmed; no claim of Desktop verification.

## Security, correctness and previous findings

Independent matrix derived its 65 exact method/path pairs from the approved export validator. Real Express middleware, signed synthetic subjects and MongoDB current-account lookup. For each route: anonymous request, both wrong global roles, and a formerly active correct-role account with token issued before suspension. All 260 actual requests passed (401 anonymous/inactive, 403 wrong role, no-store, no success data and no persisted changes beyond fixture accounts). Current user role and active status are authoritative. Correct-role, institution/batch/attempt/foreign scope, lifecycle, generation race, strict input, pagination, rate/hold bounds and historical access also verified through fresh full tests and Newman. Browser checked actual target membership and coordinator assignment revocation, focus/reconnect/visibility, 403/404, delayed old successful response after later scope denial, out-of-order filter, institution switch, logout during protected pending read, cross-role account switches and stopped polling. No role/ownership claim is trusted from the browser.

Authoring contract limits reviewed and fresh validation/capacity/concurrency fixtures passed: availability up to 12h, duration 5–180 minutes within window, 1–5 distinct published Java problems, 1–1000 points each/max 5000, eligibility union of 1–10 batches or 1–20 approved students, 20-participant cap, one active attempt and one attempt per event, 1–3 submissions, 0–2 selected sample runs with no custom assessment runs, 1.5 MiB immutable snapshot bound, five approved institutions per account, 200 approved students and 20 active batches per institution, 10 active batch memberships per student/institution and ten future/open published assessments, page 1–1000 / limit 1–25 / <=90-day analytics window. Published problem identifier is available to the authorized coordinator catalog. Frozen points, participant generations, private snapshot cases and immutable revision are server-derived; no hidden suite/raw diagnostics/source exposed to staff or students through the tested DTO paths. Capacity and publication remain gated to approved test/simulated behavior. The new defect concerns stale lifecycle presentation; persisted authority remains intact.

Timer and workspace: exact start and half-open expiry, clipped late starts, IST/UTC conversion, browser wall-clock +/-24h, refresh/restore and server-time monotonic anchor. Actual Chrome DevTools Protocol freeze, offline interruption, reconnect and authoritative exact deadline verified on a synthetic attempt, no additional time/new admissions. Effective expired DTO is derived on read; finish materializes expired status and releases hold. Per-account/attempt/problem/revision draft key, separate practice namespace, successful same-account recovery after interrupted refresh, terminal detail cleanup and account switch verified. Sample/submission endpoints, queued/running/terminal, duplicate prevention, mock outcomes, uncertain/infra/lease expiry, concurrent finish/withdrawal/admission, rate/capacity enforcement covered by fresh backend and browser. Mock assessment jobs excluded from practice progress and assessment job status/source/hidden visibility remains bounded.

Scoring and results: immutable frozen full-problem points, accepted evidence qualification, no duplicate solved points, incomplete/pending/no-evidence/cancelled/unrankable cases, correct elapsed and competition rank. Actual 7.5 runner demonstrated 1,1,3 ranks, 100/100/0 points and release/ownership gate. Browser tied ranks and historical own result retained following membership revocation; new and open boards denied/cleared. Full tests verify contradictory evidence, pending jobs, immutable result facts, original committed versions through replay. Frontend displays server score/rank and permitted visibility. Analytics: all seven APIs, current institution/batch/student scope, date and paging, overlapping membership dedup, frozen denominators, mode separation, pooled accuracy, readiness, provisional evidence, null/zero, privacy and complementary suppression, rejecting duplicate/corrupted persisted evidence. Browser charts and tabular alternatives reflect server metrics; suppressed data stayed suppressed after scope loss. Documented fixed-snapshot complementary suppression applies to specified reconstruction paths; authorized detail and temporal/external knowledge remain separate limitations.

### All 15 previous findings — fresh decisions

| Finding | Fresh regression evidence | Decision |
| --- | --- | --- |
| 7.3-F-01 | `assessmentIntegration.test.js:346,370,396,432,448` inactive future hold recovery, valid hold, rotation, race, rollback | PASS |
| 7.4-F-01 | `assessmentAttemptIntegration.test.js:153,180,203,222,241,252,271` historical participant classification retained; true active withdrawal preserved | PASS |
| 7.5-F-01 | `assessmentResultIntegration.test.js:411`, `assessmentScoring.test.js:65` contradictory accepted evidence denied | PASS |
| 7.5-F-02 | `assessmentResultIntegration.test.js:438` corrupt reservations/flight flags rejected without repair | PASS |
| 7.5-F-03 | `assessmentResultIntegration.test.js:464`, browser `c9b95aca7b` own historical rank/result and denied board | PASS |
| 7.5-F-04 | `assessmentResultIntegration.test.js:496` committed replay versions through archive | PASS |
| 7.6-F-01 | `coordinatorAnalyticsIntegration.test.js:220` reconstructable accuracy inputs suppressed | PASS |
| 7.6-F-02 | `coordinatorAnalyticsIntegration.test.js:247,309` singleton and safe overlapping complementary cells | PASS |
| 7.6-F-03 | `assessmentResultIntegration.test.js:107` actual provisional classification across summaries | PASS |
| 7.6-F-04 | `coordinatorAnalyticsIntegration.test.js:387` corrupt duplicate/missing/foreign/contradictory result evidence rejected | PASS |
| 7.7-F-01 | `02e23de97d`, `c9b95aca7b` both reapproval transitions through actual administrator UI with persisted state | PASS |
| 7.7-F-02 | `c9b95aca7b`, `02e23de97d`, `0f015461c6` both original scope-loss cases, reconnect, assignment revocation, historical own access, delayed restoration and logout | PASS |
| 7.7-F-03 | `8d5ea2f9e4` interrupted refresh and same-account source recovery, frontend draft tests | PASS |
| 7.7-F-04 | `8d5ea2f9e4`, `a2ea8318d2` terminal detail and freeze/resume cleanup | PASS |
| 7.7-F-05 | `8d5ea2f9e4`, `68a947281c` participant monitoring gains Finalize results at closure without navigation; new F-01 on configuration is distinct | PASS |

**15/15 PASS.** Backend references are the fresh 704-test run. Browser suffixes resolve under `.cache/phase78-browser-<suffix>/verification.json`.

## Production browser and complete responsive verification

Real Vite production build at 127.0.0.1:5198, isolated Express at 127.0.0.1:5098, synthetic DB fixtures and injected mock judge. Fresh adaptations of archived probes expand to all routes and widths. All nine Phase 7 run logs, exact sources, exit codes and JSON/screenshots are retained. Deliberately injected network errors, synthetic clocks and mock provider responses are identified in each probe. The initial expanded draft run reproduced F-01 and later reached a genuine 429 read cap while running two coordinator contexts. Single-coordinator retry preserved assertions, limits and first-run evidence, capturing only previously incomplete responsive entries. Timer harness retries described below.

| Role | Exact approved route | 320/375/768/1024/1440 px | Fresh suffix / screenshot prefix |
| --- | --- | --- | --- |
| Student | `/student/institutions` | PASS | `68a947281c` student-institutions |
| Student | `/student/assessments` | PASS | `68a947281c` student-assessments |
| Student | `/student/assessments/:assessmentId` | PASS | `68a947281c` student-assessment-detail |
| Student | `/student/assessment-attempts/:attemptId` | PASS | `68a947281c` student-workspace |
| Student | `/student/assessment-attempts/:attemptId/result` | PASS | `8d5ea2f9e4` student-attempt-result |
| Student | `/student/assessments/:assessmentId/leaderboard` | PASS | `c9b95aca7b` tied-leaderboard; `8d5ea2f9e4` |
| Coordinator | `/coordinator/dashboard` | PASS | `68a947281c` coordinator-overview; six analytics tabs `c9b95aca7b` |
| Coordinator | `/coordinator/institutions/:institutionId/batches` | PASS | `68a947281c` coordinator-batches |
| Coordinator | `/coordinator/institutions/:institutionId/batches/:batchId` | PASS | `68a947281c` coordinator-batch |
| Coordinator | `/coordinator/institutions/:institutionId/students` | PASS | `68a947281c` coordinator-students |
| Coordinator | `/coordinator/institutions/:institutionId/students/:studentId` | PASS | `c9b95aca7b` student-analytics |
| Coordinator | `/coordinator/institutions/:institutionId/assessments` | PASS | `68a947281c` coordinator-assessments |
| Coordinator | `/coordinator/institutions/:institutionId/assessments/new` | PASS | `68a947281c` assessment-authoring |
| Coordinator | `/coordinator/institutions/:institutionId/assessments/:assessmentId/edit` | PASS layout; FAIL lifecycle | `68a947281c` coordinator-assessment-edit and published-editor-after-close |
| Coordinator | `/coordinator/institutions/:institutionId/assessments/:assessmentId/results` | PASS | `68a947281c` coordinator-assessment-results; `c9b95aca7b` staff leaderboard |
| Admin | `/admin/institutions` | PASS | `68a947281c` admin-institutions |
| Admin | `/admin/institutions/:institutionId` | PASS | `68a947281c` admin-institution |
| Admin | `/admin/institutions/:institutionId/assessments/:assessmentId/results` | PASS | `8d5ea2f9e4` admin-assessment-results |

90/90 primary route-width document overflow checks. 26 five-width page groups (130 total including extra analytics tabs, staff board and duplicate board/overview views), plus five modal-width checks. Every one of the 26 page groups captured screenshots at all five widths; 152 PNGs including proof and failure captures across nine evidence directories. Representative 320px workspace/leaderboard, 375px readiness chart and desktop published configuration visually inspected. Mobile nav, keyboard and Escape/focus, modal bounds, labeled controls/status, accessible table/chart alternatives, timer, Monaco, loading/error/retry also verified. Wide tables have contained scrolling. No formal assistive-technology certification claimed.

| Browser evidence suffix | Outcome | Workflow |
| --- | --- | --- |
| `68a947281c` | 9/9 named positive checks, F-01 independently observed; 14 width groups; later 429/locator timeout, exit 1 | Admin creation, assignment, membership, coordinator batch/edit/draft/publish, student workspace and participant monitoring |
| `c9b95aca7b` | 24/24, nine width groups, 8 mock calls, exit 0 | Two tied participants, seven analytics, suppression and scope revocation, reconnect, revoked reapproval, history, cancellation, expiry |
| `02e23de97d` | 5/5, exit 0 | Rejected reapproval and coordinator assignment revocation; cross-role switching |
| `55e1157811` | 8/8, exit 0 | Actual 409, injected 429, interrupted read/Retry, delayed search, dialogs/mobile, legacy practice routes and invalid datetime |
| `8d5ea2f9e4` | 11/11, three remaining width groups, 3 mock calls, exit 0 | Full student/coordinator/admin workflow, finish, release, terminal cleanup, participant closure |
| `0f015461c6` | 4/4, exit 0 | Visibility, late successful old response after subsequent denial, institution switch, logout while request pending |
| `e8b4ce5c1a` | 1 positive check, effective expiry/cleanup reached, exit 1 | Audit assertion wrongly required immediate persisted expiry on read |
| `e78300f2c5` | 3 positive checks, finish materialized expiry, exit 1 | Audit assertion failed to explicitly select private `holdRemaining` |
| `a2ea8318d2` | 4/4, exit 0 | Late start, frozen offline tab exact expiry, API 409/no job, guarded finish materialized expiry and holdRemaining=0 |

56/56 named positive checks in six successful Phase 7 runs; 69/69 recorded positives including three partial runs. F-01 is a separate independently reproduced negative observation and failed acceptance criterion, not counted as a pass. Failed runs and retries retained. Initial draft run reached the documented read cap during extra-tab testing, then passed a single-coordinator retry with no weakened assertion or timeout. Timer first retry corrected the audit-only assumption about lazy materialization (`PHASE_7_CONTRACTS.md:127,163`); second explicitly selected the private schema field (`assessmentRoster.model.js:22`). Final run proved effective then persisted expiry and released credit, with unchanged production logic. All nine runs recorded zero uncaught page errors, 66 warning/error console entries (65 resource errors and one native invalid datetime warning), 53 HTTP error responses (39 401, 2 403, 4 404, 6 409, 2 429), and 13 failed requests (10 aborted obsolete requests, 3 deliberate internet disconnections). Counts include expected auth/conflict/rate responses, injected faults and the initial actual read cap. CDP identifies existing favicon request. Total 14 injected mock case calls across all Phase 7 browser attempts; no live requests.

### Phase 1–6 browser regression

Fresh Phase 6 Newman and full backend/frontend plus two existing Phase 6 production-browser runners, audit-only copies with unique output/DB prefixes and ports. `legacy-browser.log`, `legacy-judge-browser.log`, `.cache/phase78-legacy-browser` screenshot evidence. Both exited 0. Legacy browser: seven five-width groups (revision dialog, revisions, tracks, planner, admin editor, admin tracks, student dashboard), real first/repeated enrollment and primary selection, pause/resume, immutable official review, stale edits, publish/revise/archive and retained progress, saved plan issue/refresh/cooldown/history, earned completion retention, preferences/timezone, localized dashboard retry, token/private-source storage check, old-account late response, keyboard navigation. Zero browser exceptions and judge usage. Legacy judge browser: real practice Monaco, sample/custom, duplicate prevention, seven-case output-based accept/mismatch, inferred compilation/runtime errors, history/details, practice vs verified totals, catalog progress, tested quota, seven execution rows, one revision schedule. Its JDoodle-compatible adapter received entirely synthetic in-memory fetch responses for 19 requests (existing runner), no live network provider call. Health/readiness, registration/auth/refresh/logout, library filters/paging, admin cases/catalog, student dashboard/topic/difficulty/weakness/readiness/recommendations/heatmap/streak and legacy no-context records covered by fresh automated suite and legacy flows. Assessment data excludes practice-only progress, revision/tracks/planner calculations.

## Repository, cleanup and merge readiness

Redacted recognizable credential/URI/key pattern scan of all 118 cumulative Git candidates returned zero matches and zero real environment/generated/cache/build/database paths. Exported 86 credential/fixture fields blank. No credentials printed. Starting/current branch and HEAD identical, zero staged files, production remains committed baseline; only this audit, progress and README updated. Ordinary ignored `client/dist` is successful build output.

Fresh owned `phase78audit` replica `127.0.0.1:27978`, PID 31484, cached executable `.cache/phase4/mongo/mongodb-win32-x86_64-windows-8.0.38/bin/mongod.exe`, data `.cache/phase78-audit-928add521d2540b795a9675171d109bd/mongo`. Initial and final database inventory admin/config/local only. All test/Newman/auth/query/browser synthetic databases removed by their runners. Verified writable hello, server PID, bind, port, reported path, executable and netstat listener. Stopped only owned PID, confirmed 27978/5098/5198 closed, exact data and 11 temporary build dirs removed after resolved paths and parent/root/descendant reparse checks. Thirteen temporary source files hash-compared to archived text and removed. Process-scoped port variables gone. `cleanup.log` records result; screenshot/JSON/log/source evidence retained. No unrelated DB/process/cache removed. Zero live JDoodle and zero Atlas operations.

Known limitations: existing lazy Monaco Vite warning (~2,733 kB minified/700 kB gzip) and browser favicon 404 informational; no approved numeric chunk threshold. Live contest/provider entitlement and attestation, Atlas, production deployment/load, formal penetration and assistive technology acceptance outside approved simulated scope. Privacy conclusions limited to documented reconstruction threat model. Optional Postman Desktop remains unverified.

**Phase 7 — FINAL ACCEPTANCE FAIL.** 7 of 8 milestones previously accepted, 13/17 mandatory areas and 3/4 plan clauses pass, 18/18 routes verified, 15/15 previous findings pass. One mandatory blocker 7.8-F-01 remains. Focused remediation and independent re-audit require explicit approval before commit/merge. No Git staging, commit, push, merge, PR or Phase 8 work performed. Prepare final audit commit and manual release sequence after PASS and approval.

## Focused 7.8-F-01 remediation and final re-audit (December 28, 2026)

The user authorized focused remediation. Starting HEAD remains `a6f48b4`. Before-fix production browser build, fresh synthetic replica and explicit controlled deadline reproduced the defect: authorized metadata reported `serverTime=endAt=2026-12-29T10:10:00.000Z`, Cancel count 1, Finalize count 0 and stale confirmation dialog count 1 after focus/online/visibility and 16 seconds. Expected-failure probe exited 1. Evidence `.cache/phase78-fix-browser-17637c9490/verification.json`, `configuration-at-close.png`, exact probe source and `before.log` under `.cache/phase78-fix-179a3ffa1df846faa016e95ac8efff68/`.

`client/src/pages/StaffAssessments.jsx` now mounts a separately reconciled read-only published configuration using the existing protected resource hook. The original draft editor continues to load its saved version without periodic form replacement; published metadata uses existing visible 15-second reconciliation, focus/reconnect/visibility, abort and definitive denial handling. The extra bounded `results?limit=1` read is needed only for a closed/cancelled unfinalized published event, and the Finalize action is disabled until the server reports zero pending submissions. Current status/version invalidates stale confirmations; the shared finalize permission gate, the backend transition checks and existing conflict reload remain authoritative. The pending read's denial hides protected configuration, and reload refreshes relevant metadata. No shared resource hook, API, server, schema, dependency or contract changed.

The permanent production regression runner `client/tests/manual/phase7Browser.js` now asserts unsaved draft input survives a focus/capacity refresh and prevents publishing until saved, open published configuration and participant monitoring both reconcile exact closure, and outdated Cancel control/dialog disappears, with enabled Finalize results and five-width layout. The existing full workflow assertions are retained. Initial runner attempt stopped at an exact-text textarea label locator after saving; the corrected regular-expression locator matches the populated field. Next attempt passed draft and lifecycle checks and stopped on the real per-minute coordinator rate limit during unrelated rapid analytics navigation. The runner now leaves protected polling before waiting one existing read-budget window, with unchanged rate limit and workflow assertions. Original run logs and retry sources preserved per the usage interruption checkpoint.

Fresh after-fix targeted probe (`f39a75e970`, final stable rerun `8f2ec4fedb`): 9/9 explicitly recorded scenario checks, zero uncaught page errors, 2 injected mock case calls each. At the same exact authoritative closure Cancel count 0, Finalize count 1 and enabled, stale dialog count 0 without reload. Browser clock advanced one day did not authorize premature finalization. External finalize/release/archive/cancel reconciled, pending admitted submission blocked finalize and settlement enabled it, revocation cleared the protected configuration. Affected published detail checked at 320, 375, 768, 1024, 1440 px. Edge probe `4e340f860e`: 8/8, real stale version 409 reload, injected 429, network Retry, out-of-order response rejection, keyboard/mobile/dialog widths and legacy route smoke. Fresh full sequential frontend 111/111, lint/build PASS, export 397 PASS. No affected backend production change, so completed fresh baseline 704/704 backend, 260/260 authorization, DB query, six Newman suites (291 requests/1384 assertions), Phase 1–6 runtime and unaffected 18-route/90-width and 15-finding evidence remain applicable. The previous shared polling/request cancellation/account-isolation implementation is unchanged. Final workflow retry and environment cleanup are recorded below on completion.

### Resumed final verification

The usage interruption occurred while the final permanent workflow was running. On resumption, its recorded `workflow-final.exit` and `lint-final.exit` were both 0. No successful tests were repeated. The final workflow evidence `.cache/phase78-fix-browser-0f296314d2/verification.json` confirms the complete production-browser run including institution creation and assignment, student approval, batches, draft input retained during capacity revalidation, publication after saving, timed workspace, finish, simultaneous published configuration and participant closure, finalization/release, late start/expiry/cancellation, all seven analytics, multiple assigned institutions, assignment revocation, historical own result, cross-account and wrong-role denial, and legacy practice/revision/track/planner routes. All assertions in the permanent runner passed. Eight page groups at five prescribed widths passed (40 checks, including affected closed published configuration); the separate targeted probe additionally checked that view at each of the same widths. Three mock case calls, zero uncaught page errors. This completed the previously interrupted workflow and confirmed the original 7.7-F-05 participant monitoring regression and dirty-draft protection.

| Fresh verification | Result | Evidence |
| --- | --- | --- |
| Before-fix controlled closure | Expected reproduction, exit 1 | `17637c9490`; `before.log` |
| Final targeted lifecycle | 9/9 PASS, five widths | `8f2ec4fedb`; `Fix-final.log` |
| Final permanent browser workflow | PASS, all assertions, eight five-width groups | `0f296314d2`; `workflow-final.log`, exit 0 |
| Edge/stale version/retry | 8/8 PASS | `4e340f860e`; `Edges-final.log` |
| Sequential full frontend | 111/111, 10 suites, 11.63 seconds | `frontend.log`, exit 0 |
| ESLint after final regression source adjustment | PASS | `lint-final.log`, exit 0 |
| Production build | PASS, 3,704 modules, 1.57 seconds | `build.log`, exit 0 |
| Postman export | 397 requests, all scripts and route groups, PASS | `export.log`, exit 0 |

The intermediate workflow failures remain preserved (`08d3131074`, `ebed6d3efa`), first an exact label selector issue and then actual rate limiting of rapid analytics navigation. The final runner allows the actual 60-second read budget to reset while off protected scope; no change to product limits or assertions. All seven remediation browser runs had zero uncaught page errors. Across them, 10 injected mock case calls, zero actual JDoodle requests, zero Atlas operations. The successful final targeted and permanent workflow accounted for five mock calls. Existing Vite large lazy Monaco chunk and favicon observations remain informational. No new mandatory finding identified.

### Final acceptance reconciliation

| Mandatory verification area (approved brief section) | Decision | Basis |
| --- | --- | --- |
| 2. Authoritative repository and contract review | PASS | Baseline evidence, final Git checks, unchanged contracts |
| 3. Phase 7 end-to-end architecture verification | PASS | F-01 closed; real permanent workflow succeeds |
| 4. Institution, membership and authorization audit | PASS | 260 baseline checks reused, fresh scoped revocation and cross-account checks |
| 5. Assessment authoring and publication audit | PASS | F-01 closed, fresh dirty draft/version, publish and lifecycle; unchanged backend transactional evidence |
| 6. Assessment participation, timer and judging audit | PASS | Fresh workspace/late start/expiry/mock workflow, baseline freeze and race evidence |
| 7. Quota, reservation and concurrency audit | PASS | Unchanged backend/Newman evidence, fresh pending settlement |
| 8. Scoring, finalization and result release audit | PASS | Fresh finalized/released workflow and external state changes, baseline exact scores/ranks |
| 9. Coordinator analytics and privacy audit | PASS | Fresh seven-endpoint workflow, baseline suppression and exact methodology evidence |
| 10. Regression verification of all 15 previous audit findings | PASS | All previous baseline passed, fresh affected lifecycle, draft, role and authorization regression |
| 11. Phase 1–6 regression verification | PASS | Fresh full client/legacy smoke; unchanged backend/legacy Newman/browser evidence |
| 12. Database integrity and query performance | PASS | Unchanged schema/query/integration evidence and clean local fixture disposal |
| 13. Complete backend and frontend verification | PASS | Fresh 111/111, lint/build/export; backend 704/704 reused |
| 14. Postman and Newman verification | PASS | Fresh 397 export, unchanged six Newman suites reused |
| 15. Complete production browser acceptance | PASS | F-01 corrected; 18/18 prior routes and 90/90 layouts, fresh affected five widths/workflows |
| 16. Security and release readiness review | PASS | F-01 corrected, pending authority, scoped revocation, stale response and conflict reload verified |
| 17. Disposable environment and safety | PASS | Local-only, zero live credits/Atlas, cleanup verified |
| 18. Documentation and final acceptance matrix | PASS | Original FAIL and retry history retained, current outcome and handoff |

| Exact approved plan clause | Decision |
| --- | --- |
| all backend/database/frontend/lint/build/Postman plus Newman and browser at five widths | PASS |
| Phase 1–6 regression including Monaco | PASS |
| timer/rank/quota/isolation/security/query tests | PASS |
| accurate documentation and final acceptance/Git handoff with zero live credits | PASS |

The previous 15-finding matrix remains valid. The ten backend findings (7.3-F-01, 7.4-F-01, 7.5-F-01–04, 7.6-F-01–04) reuse the fresh 7.8 baseline regression because none of their services, contracts, schemas or tests changed. 7.7-F-01–04 reuse their exact fresh baseline targeted checks, with related fresh membership approval, historical result/foreign denial, assignment revocation, draft/terminal workspace and account-switch checks in the workflow. The shared authorization/draft mechanisms are unchanged. 7.7-F-05 reverified on the open participant route at authoritative closure in the final successful workflow. 15/15 remain PASS, 18/18 routes remain verified. Original 7.8-F-01 status RESOLVED. No repeat of the unaffected backend, Newman, query or complete route matrix was necessary.

### Cleanup and repository handoff

On resumption, the only remaining audit listener was the owned writable `phase78fix` replica at `127.0.0.1:27979`, PID 9040, with data directory `.cache/phase78-fix-179a3ffa1df846faa016e95ac8efff68/mongo`. Final live hello and server-reported PID, bind/port/path confirmed the recorded process and exact cached executable. Database inventory admin/config/local only, all generated synthetic databases removed. Stopped only PID 9040, confirmed ports 27979/5099/5199 closed, resolved and checked ownership and parent/root/descendant reparse points, removed exact owned data and seven browser build directories. Temporary probe sources already removed, exact archived copies, verification JSON/screenshots/logs and checkpoint preserved. No real credentials, databases or unrelated cache touched. `cleanup.log` confirms completion.

**Phase 7 — FINAL ACCEPTANCE PASS. Ready for Git commit and merge approval.** 17/17 mandatory verification areas, 4/4 plan clauses, 8/8 milestones accepted, 18/18 frontend routes and 15/15 previous findings verified; 7.8-F-01 resolved, zero mandatory blockers. Branch `feature/phase-7-contests-and-coordinator`, HEAD `a6f48b4` unchanged. No staged files, no commit/push/merge/PR or Phase 8 work. Recommended commit `fix: synchronize assessment lifecycle and complete phase 7 acceptance`. Manual workflow after approval: review and selectively stage the changed paths, commit, push feature branch, review the branch against current main, then merge only after explicit merge approval. Historical independent FAIL above is preserved.

Final Git review after documentation updates: six candidate paths (five tracked modified and one new audit document), zero staged; tracked diff whitespace and new-file trailing-whitespace checks passed. Recognizable credential/URI/private-key pattern scan and generated artifact path check returned zero matches. Standard Git line-ending conversion warnings are informational. No production source outside `client/src/pages/StaffAssessments.jsx` changed.
