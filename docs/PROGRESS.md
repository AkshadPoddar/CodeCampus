# CodeCampus progress

## Milestone 8.5 — focused startup failure remediation (December 30, 2026)

**8.5-A-01 remediation PASS; local startup failure verification PASS.** Independent acceptance pending new hosted verification and separate re-audit. Clean entry d635135. Original occupied-port behavior reproduced with mock enabled: Express 5 invokes listen callback on an error, false listening report then DB/index/worker start, forced termination 12,536.8 ms. Explicit HTTP listening event now exclusively gates initialization, fatal listener errors enter idempotent bounded cleanup. All three actual repetitions exited naturally with 1 (1,272/1,228/1,306 ms), no DB/index/worker start and occupant intact. Partial DB initialization/fatal duplicate error regression PASS. Full backend 765/765, runtime normal lifecycle/61 indexes across 23 models, recovery credits 0/1/1, actual production TLS, Postman 397, actionlint PASS. Unchanged frontend/dependency/models/worker/API permit applicable historical evidence reuse. [Focused remediation and updated matrix](MILESTONE_8_5_A01_REMEDIATION.md) records 18 PASS, 0 FAIL, 1 BLOCKED (new commit hosted CI). All 1,161 historical evidence files verified. Task-owned replicas system-only and stopped; temp resources removed. Prior independent FAIL and hosted run 52755232407 on 97d9e96 preserved. Evidence `.cache/phase85-a01-remediation/`. No staging, commits, push, deployment, live Atlas/JDoodle or 8.6. Owner review and push of new reviewed commit required, then separately approved re-acceptance.


## Milestone 8.5 — independent final acceptance audit (December 30, 2026)

**Independent acceptance FAIL — 18 PASS, 1 FAIL, 0 BLOCKED (19).** Candidate `97d9e96c3f47885e9e8a9ef8b42b61f76b57343f`, clean at entry. Original implementation FAIL and remediation BLOCKED remain historical. Dependency security and local advisory gate PASS (six fresh audits zero, registry failure exit 1). Actual [GitHub Actions run #1](https://github.com/AkshadPoddar/CodeCampus/actions/runs/52755232407) independently verified exact SHA/workflow blob, four successful jobs and steps, four owner-downloaded API-digest-matched reports and release artifacts, 149 backend files match Git and 47 hosted asset hashes match the hosted build manifest. Separate consolidated console ZIP returned 403; actual archived mandatory command reports and official metadata sufficient to close hosted requirement. No remote mutation or rerun.

Fresh 764/764 backend, 142/142 frontend, runner 3/3 plus four independent negative/positive groups, lint, secure/preview build, Postman 397, six suites 291 requests and 1,384 assertions, three standard browser workflows and 14 HTTPS groups PASS. Local 47 assets identical to prior manifests, hosted 46 identical plus one line-ending-only license. Actual TLS, transaction, healthy-path runtime recovery credits 0/1/1, isolated restore 52/17/66 and prior-version compatibility PASS. Fresh paired readiness 216.61/252.70 vs 218.70/236.02 ms p50/p95, same 631 bytes, 252 docs/255 keys and identical index. Prior 8.2–8.4 acceptance preserved. 358+412 original/remediation evidence hashes and 423 source hashes verified at entry; prior 8.4 1599 current files and intentional prior PROGRESS entry matched 5032557. Evidence `.cache/phase85-independent/`.

**8.5-A-01 Medium, mandatory startup failure:** Actual synthetic production TLS port conflict and matched wildcard Windows control reproduced occupied HTTP port failure followed by database connection/index provisioning, process alive at 12.5s and forced termination. Valid startup and normal worker/SIGTERM recovery PASS. No source change authorized or made. [Independent acceptance review](MILESTONE_8_5_AUDIT.md#independent-final-acceptance-audit--december-30-2026) preserves all 19 dispositions and reproduction/evidence. All three owned replicas verified system-only then stopped, listener and temporary resource cleanup complete. Only audit documentation and ignored evidence changed. No Atlas, live JDoodle, deployment, commit/push/merge. Await owner-authorized focused startup remediation, affected verification and independent re-audit. Milestone 8.6 remains ineligible and not started, Phase 8 remains in progress.


## Milestone 8.5 — dependency security remediation (December 30, 2026)

**Dependency remediation PASS; local dependency release gate PASS; Milestone 8.5 BLOCKED pending authorized GitHub-hosted CI.** Entry clean at owner-committed `f3e410f`; interrupted work recovered with original 358/358 evidence hashes intact. Fresh pre-remediation audit matched 22 affected packages and 78 unique registry advisory IDs across the three workspaces. Mongoose exact 9.13.5 and minimatch exact 11.0.25 (compatible transitive subtree) patched with unchanged application code, MongoDB driver, schema/index definitions, client runtime and public API. Latest Newman and supported upstream runtime/collection still had vulnerable pins and incompatible fixed major versions; replaced its active audited dependency chain with the isolated local Node/Chai collection runner. Six post-remediation full/production registry audits all exit 0 with zero affected packages. Unavailable-registry probe exit 1. No exception or audit suppression.

Full existing backend 761/761 plus three focused dependency regressions (764 total), frontend 142/142, lint, secure/preview builds, and Postman 397/397 passed. All six original fixture suites retained 291/291 requests, 1,384/1,384 assertions, 291 test scripts, 369 pre-request executions; final affected environment continuation reruns and runner 3/3 tests passed. Three browser workflows and 14 HTTPS groups passed, actual production MongoDB TLS and lifecycle/worker accounting passed. Isolated restore 52/17/66 and candidate/previous released result compatibility passed. All 47 secure release files byte-identical; actual focused 200-member readiness/1,960 history/600 decoy paired probes preserve result and indexed 252 documents/255 keys, initial tail variation investigated via separate-process control. Full historical benchmark evidence remains prior acceptance, not a new capacity claim.

[Remediation report and updated 19-requirement matrix](MILESTONE_8_5_REMEDIATION.md) record 18 PASS, zero FAIL, one BLOCKED, original failure retained in [audit](MILESTONE_8_5_AUDIT.md). Evidence `.cache/phase85-remediation/`; owned replicas system-only before shutdown, listener/ephemeral-resource cleanup verified. [CI guide](CI_CD.md) contains exact owner commit and hosted-run handoff after review. No Atlas/live JDoodle, remote action, deploy, Git staging/commit/push/merge, independent acceptance or 8.6 work.

## Milestone 8.5 — production configuration and CI/CD implementation (December 30, 2026)

**Implementation verdict FAIL — advisory gate; hosted CI BLOCKED pending owner authorization.** Entry clean on `feature/phase-8-production-readiness` at `5032557`, after independently accepted 8.2, 8.3 and 8.4. The approved local work implemented isolated production/test configuration, secure public frontend setting, writable replica-set/index readiness, bounded shutdown/restart and CI workflow with pinned Node/actions, locked synthetic tools and replica/transaction validation. The existing application functionality, API contracts, model/index definitions and application dependencies are unchanged. [Execution plan](MILESTONE_8_5_EXECUTION_PLAN.md) and [implementation audit](MILESTONE_8_5_AUDIT.md) record 19 requirement rows (17 PASS, 1 FAIL, 1 BLOCKED), checkpoints A–F, findings and evidence.

Fresh 761/761 backend with real disposable replica, 142/142 frontend, lint and secure build PASS, Postman 397/397 and six Newman suites 291 requests/1,384 assertions PASS. Three standard browser workflows and 14 HTTPS checks passed. Actual production entry using separate loopback TLS replica and ephemeral trusted CA reached readiness and committed transaction, rejected untrusted CA/cleartext auth and issued secure HttpOnly refresh cookie. Startup provisioned 61 declared indexes across 23 models, disconnect/reconnect transitioned readiness and shutdown/restart recovered queued and uncertain accounting with reserved/uncertain/consumed 0/1/1. MongoDB Database Tools restored 52 synthetic documents in 17 collections with all 66 index definitions and document hashes intact; candidate and isolated previous release read matching own released results with immutable facts preserved. Prior release frontend HTTPS smoke and candidate/previous artifact SHA checks passed. Entry both 381,249 bytes, Node gzip 121,533 vs 121,534 and identical worker SHA. Windows handler verified via IPC; hosted Linux OS signal/runner pending.

Fresh registry advisories confirmed 1 moderate server (Mongoose), 1 moderate client dev (minimatch), 0 client production, and 20 affected isolated Newman dependency-chain packages (1 critical, 12 high, 7 moderate). CI fails closed, with no exception granted or forced dependency change. Required owner security remediation/risk disposition and approved remote CI execution remain outstanding. [Configuration](PRODUCTION_CONFIGURATION.md), [CI and release](CI_CD.md), [operations](OPERATIONS_RUNBOOK.md), [backup and rollback](BACKUP_AND_RECOVERY.md) delivered. Evidence `.cache/phase85/`, including retained failed harness attempts and source/build manifests. Owned replicas verified system-only, shutdown and closed listeners, ephemeral TLS and DB resources removed. See audit for legacy fixed browser-working-directory refresh caveat. No Atlas/live JDoodle, real production resources, deployment, Git staging/commit/push/merge, independent acceptance or start of 8.6. Phase 8 remains in progress.

## Milestone 8.4 Stage F - documentation, consolidation and cleanup (December 30, 2026)

**Stage F PASS. Implementation-level Milestone 8.4 verification complete; independent final acceptance pending separate owner authorization.** Clean entry `24a4bb5` on `feature/phase-8-production-readiness`. [Consolidated report](MILESTONE_8_4_AUDIT.md), [Stage F report](MILESTONE_8_4_STAGE_F.md), [frontend guide](FRONTEND_PERFORMANCE.md) preserve Stage A–D, original E FAIL and remediation/re-verification PASS. Fresh 7190/7190 prior evidence hashes and 118 committed client fingerprints verified, 280 formal raw readings recomputed with zero discrepancies, 20 final target and 26 SPA observations preserved. Entry 420741 -> 381249 bytes (-9.39%), Node gzip 131199 -> 121534 (-7.37%). Seven material direct-route regressions resolved, chart isolation and Java/worker retained. Reused completed E 141/141, three standard browsers, 40/40 targeted checks, three clock probes, 63 resize, 1963 zero overflow, targeted accessibility, CSP, lint/build/Postman 397; full screen-reader and WCAG/hosted performance unverified. Exact 8.2/8.3 security/backend identity preserved. 56 fresh listener probes refused, owned DB directories absent. Evidence `.cache/phase84-stage-f/`. No source/dependency, API or schema/index change, no Atlas/live JDoodle, Git commit/push/merge or deployment. Milestone 8.5 not started.
## Milestone 8.4 Stage E - regression remediation and re-verification (December 30, 2026)

**Stage E re-verification PASS. Stage F awaits separate authorization.** Entry `2be4820` on `feature/phase-8-production-readiness` preserved the original E FAIL. [Remediation report](MILESTONE_8_4_REMEDIATION.md) and [Stage E history](MILESTONE_8_4_STAGE_E.md) record the confirmed 300ms React Suspense retry bottleneck, explicit deferred loading, practice Monaco correction, justified eager practice shell and frozen-clock failure/pass. 280 formal observations plus 20 final target and 26 SPA, all seven material direct regressions resolved. Monaco formal cold/warm 483/312 -> 408/313ms; dashboard 931/928 -> 240/222ms. Entry 420741 -> 381249 bytes (-9.39%), Node gzip 131199 -> 121534 (-7.37%); chart isolation and Monaco lazy loading preserved.

Fresh 141/141 client, lint, secure build, Postman 397, three browser workflows, 40/40 privacy/membership/draft, three frozen-clock probes, 63 resize assertions, 1963 responsive observations zero overflow, five widths, targeted accessibility and CSP PASS. Original 604/2784/1724 hashes verified with historical snapshots; unchanged accepted backend evidence reused. Recovery reran only incomplete Phase 6, judge distribution and draft checks. Owned replicas and junctions cleaned, 56 listener probes closed. No Atlas/live JDoodle, commit, push, merge, deployment or Stage F/independent audit/8.5 work. Evidence `.cache/phase84-remediation/`.
## Milestone 8.4 Stage E - matched comparative verification (December 30, 2026)

**Stage E FAIL. Stage F BLOCKED. Combined E + F FAIL.** Clean entry `9c530184d5fc6ea6c3b62e29f9556bd525308797` on `feature/phase-8-production-readiness`, Stage A `0dc9058`, accepted 8.2 `b537198`, 8.3 `9fb7725`. [Stage E report](MILESTONE_8_4_STAGE_E.md) contains requirement traceability, matched build and route metrics, regression, accessibility, findings and reproduction. 604/604 Stage A and 2784/2784 B-D evidence hashes verified, with original progress snapshots preserved. Application and dependency sources unchanged.

Secure matched release entry 420,741 -> 357,436 bytes (-15.05%), Node gzip 131,199 -> 114,806 (-12.49%); total JS 4,046,097 -> 4,056,575 (+0.26%), chart 435,806 -> 435,768, Monaco 2,733,116 -> 2,733,113, worker 281,032 identical. Non-chart coordinator routes avoid chart transfer. Both release builds pass with original Monaco warning.

366 successful matched observations (364 paired, two unmatched preserved) and 24 SPA observations. Material repeated direct readiness regressions on login, registration, student library, submissions, admin dashboard/problems/judge usage, e.g. library cold 186 -> 922 ms and warm 181 -> 926 ms, admin problems cold 190 -> 928 ms and warm 182 -> 936 ms. Editor cold/warm medians 493/303 -> 609/340 ms, variable ranges, six of eight pairs slower per cache. Dashboard/chart/batch readiness broadly unchanged within variation. No P95 or real-user guarantee. Material unrelated latency regression violates approved performance gate; owner-approved frontend remediation and matched rerun required. No source changes made during E.

Fresh client 141/141, ESLint, secure build, Postman 397, three standard browser workflows, 40/40 targeted privacy/membership/draft, 63/63 readiness resize assertions, route/dependency/recovery, chart/editor and CSP passed. Fresh 2,222 frame/mutation observations over 27 runs zero document overflow, five widths, stable header and favicon 200. Targeted browser accessibility 599 controls, zero unnamed, 680 measurable contrast samples zero below threshold, keyboard/focus/forms/dialogs/editor and chart text alternative passed; full screen-reader or WCAG compliance not established. Unchanged accepted backend 761/761, focused 382/382, Newman 291 requests/1384 assertions, authorization 260/260 reused with exact source identity. Exploratory build isolation, rate-limited and accessibility probe retries retained. No Atlas or live JDoodle.

Evidence `.cache/phase84-ef/` includes source fingerprints, raw matched samples/graphs, tests, screenshots, cleanup, checkpoint and manifest. Owned replica Mongo PID 27708 on 27986 stopped after system-only database check, exact database directory and owned dependency junctions removed, 56 IPv4/IPv6 checks on 28 task listener ports closed. Stage F documents and independent acceptance remain blocked. No commit, push, merge, deployment or Milestone 8.5 work.

## Milestone 8.4 Stages B + C + D - combined frontend implementation (December 30, 2026)

**PASS - Stage B, Stage C and Stage D local implementation checkpoints. Milestone 8.4 remains in progress.** Clean entry 0dc9058 on feature/phase-8-production-readiness, 8.2 acceptance b537198, 8.3 acceptance 9fb7725, 604/604 Stage A hashes verified at entry and again before progress update. [Stage B](MILESTONE_8_4_STAGE_B.md) route split, [Stage C](MILESTONE_8_4_STAGE_C.md) chart/editor and request analysis, [Stage D](MILESTONE_8_4_STAGE_D.md) responsive/accessibility and combined verification. No frontend feature removal or backend/configuration/dependency changes.

Secure release entry 420.74 -> 357.43 kB (Vite gzip 132.41 -> 115.96), total JS 4,046,097 -> 4,056,575 bytes, charts 435.80 -> 435.76 kB, Monaco 2733.11 kB and worker 281.03 kB retained. Chart dependencies no longer downloaded on non-chart coordinator routes. Corrected direct practice-route loading after observed lazy reveal latency, final C serial five-pair editor median 660/491ms versus A 627/471; exploratory D desktop three-pair 697/633ms, no causal performance claim. Stage E matched comparison still required, including direct-route heading latency. Existing warning retained. Necessary revalidation/polling and privacy unchanged.

Stage A 320px resize overflow 1163px reproduced previously. Final D corrected host sizing: 2280 browser frame/mutation observations across 27 runs, zero document overflow (six chart cold/warm initializations, 740 observations; seven chart resizes, 236 observations). Chart remains visible at all five widths. New permanent Phase 7 readiness resize assertion 63/63 measurements PASS. Header height fixed 111px through 12 desktop student restoration runs; short observed layout-shift sums decreased on student dashboard and practice; no field CLS or P95 claim. Favicon dev and preview 200, mobile keyboard/focus PASS.

Fresh final 141/141 frontend tests, ESLint, secure release build, Postman 397 requests, standard browsers 3/3, targeted privacy/membership/draft 40/40, candidate CSP zero violations for chart/editor/worker PASS. Browser failures during exploratory attempts preserved, corrected and rerun (chart collapse, port collision, judge fixture input timing and test regex). All final exercises passed. Reused unchanged prior backend evidence 761/761, focused 382/382, Newman 291 requests/1384 assertions and authorization 260/260. No live Atlas or JDoodle. Candidate CSP loopback checked; hosted verification deferred. Comprehensive assistive technology review remains for subsequent verification.

Evidence .cache/phase84-implementation/ contains B/C/D checkpoints, complete inventories/dependency graphs, raw timings/frame measurements, screenshots, scripts, source fingerprints, test logs and hashes. Owned replica phase77qa 27987 PID 38964 ended system-only and was stopped; exact temporary database directory removed, 24 ports checked closed on IPv4/IPv6. Stage A artifacts and original progress bytes preserved. No commit, push, merge or deployment. Ready for separately approved combined E/F; neither started and independent acceptance remains pending.

## Milestone 8.4 Stage A - frontend inspection and performance baseline (December 29, 2026)

**Stage A PASS for local baseline inspection; Milestone 8.4 remains in progress.** Clean entry on feature/phase-8-production-readiness at 9fb7725, accepted 8.2 b537198 and 8.3 9fb7725. [Execution plan](MILESTONE_8_4_EXECUTION_PLAN.md) maps approved requirements and stages; [Stage A evidence report](MILESTONE_8_4_STAGE_A.md) contains the route inventory, secure build, browser timing and request results, responsive/accessibility baseline, priorities and limits.

Fresh Node 24.14.0 / npm 11.9.0 / Vite 8.4.1 release build PASS, entry 420.74 kB, charts 435.80 kB, Monaco 2733.11 kB, worker 281.03 kB, total JS 4,046,097 bytes and CSS 140,346 bytes. Frontend 141/141, ESLint, Postman 397 request validation PASS. Fresh three standard browser workflows PASS, targeted privacy 24/24 PASS, zero page exceptions. Historical independently accepted backend 761/761, focused 382/382, Newman 291 requests/1384 assertions and authorization 260/260 reused with source identity; no full backend repeat. Secure same-origin release and explicit loopback preview builds retained.

Measured coordinator non-chart routes download chart bundle via CoordinatorPhase7 -> CoordinatorAnalytics. Public routes load entry only; practice editor lazy loads correctly, later SPA transitions avoid refetching editor assets. Five cold/warm repetitions on four target workloads (40 observations); exploratory samples and rate-limited harness attempts also retained. Controlled editor DOM readiness median 627/471ms, chart wrapper 1009/947ms. At 320px readiness chart resize overflow was 1163px, settling to 320px by next 25ms sample. Loading layout shifts and favicon 404 identified. No real-user metric claim, statistically meaningful P95, full assistive technology check or precise script/worker/render attribution. Stage B needs separate approval; no performance changes made.

Evidence .cache/phase84-stage-a/ includes raw timing, inventory, manifest, screenshots, scripts, fixture counts and test logs. Owned replica phase77qa 27987 PID 13964 ended system-only, stopped; all stage listener ports verified closed, removed exactly its empty temporary data directory. No Atlas, live JDoodle, deployment, source/test/dependency changes, commit, push or merge.

## Milestone 8.3 independent final acceptance (December 29, 2026)

**Independent local Milestone 8.3 acceptance PASS — all existing applicable requirements verified, zero failed/blocked local requirements.** Clean entry `ae025ec` on `feature/phase-8-production-readiness`, Stage C `66474de`, D `a08df58`, E `81d48b8`, F `ae025ec`, A/B `0703b67`, accepted 8.2 `b537198`, A-01/A-02 preserved. Fresh hash verification: 11 snapshots in three roots, Stage B 66 raw files and six scripts/config, Stage C 18 candidate/143 benchmark/103 regression, two lockfiles, Stage D 95, Stage E 56, Stage F 10. All 295 original fingerprints reconciled (275 unchanged, 20 approved changed existing paths); historical documentation hashes matched original commits. Fresh actual live 11/11 documents/index snapshots before and after benchmark. Independently recomputed all original B/D 79 operations, 7,110 timed/1,185 warmup/237 cold, three blocks, nearest-rank p50/p95, historical nine retries and exact Stage C hashes. Five calendar differences independently reconciled, including expected current streak 3→0. [Independent audit and requirement dispositions](MILESTONE_8_3_AUDIT.md#independent-final-acceptance-audit--december-29-2026).

Fresh same-day pre-change versus final candidate: 720 timed/120 warmups/24 cold + 79 exact probes per side, 242/242 fresh plans per side, 67/67 semantic and 36/36 boundary, 270 mixed, 270 planner and 72 practice/24 assessment jobs per side. Student topics p50/p95 84.68/118.66 → 40.07/55.15 ms, large readiness 307.43/404.96 → 234.59/252.63, revision overview 85.48/114.36 → 51.68/80.87; mixed throughput 11.32/14.56/22.71 → 16.76/20.93/29.22 req/s; practice completion throughput 0.721/0.721/0.719 → 6.452/5.267/8.245 jobs/s, same accounting/capacity/lease recovery. Assessment p95 and throughput near baseline, corrected idle deadline preserved. Independent actual model index creation, rollback and duplicate rejection confirmed 201→25 keys, same first/second/status-filtered page, SORT eliminated, 24 KiB. Enrollment/overflow adverse observations investigated by focused repeats; no reproduced material regression beyond observed variability. 7 improved/1 unchanged/0 regressed/71 inconclusive causal attribution classification unchanged. All fresh evidence and historical results preserved, no complete matrix unnecessarily rerun.

Fresh 382/382 focused tests across 19 files, full backend 761/761 across 38 files, frontend 141/141, zero failed/skipped; ESLint, secure same-origin production build, Postman export 397/397, six Newman 291 requests/1,384 assertions, 260/260 independent authorization/no-store checks, standard 3/3 browser and extra privacy/membership/draft-retry 3/3 (40/40 assertions) PASS. Actual replica concurrency, rejection/rollback, immutable facts and scope/privacy verified. A-01/A-02/F-01–F-04 and all 16 prior Phase 7 finding regressions covered; 8.2 independent 30/30 historical release-specific verification retained, security source unchanged. Existing Monaco warning and chart transient 320px settled by 25ms remain assigned to 8.4; no new confirmed 8.3 defect. Runbook restoration, model index provision/rollback, worker recovery/accounting and operational guidance independently reviewed.

Audit primary `phase83bench` at 27984 PID 24508 stopped after exact original 11 fixture/index verification; original data retained, temporary audit index and extracted pre-change source removed. Regression `phase77qa` 27989 PID 20856 system-only final inventory, stopped, exact disposable data and seven generated build directories removed. No owned listeners left. Evidence `.cache/phase83-benchmark-a341d78021d/`, `.cache/phase83-independent/` and `.cache/phase77-browser-0f31837309/`; historical Stage A–F evidence and reports retained. Only independent audit/progress documentation modified; Git whitespace checks PASS, no source/test/dependency changes or staging/commit/push/merge/deploy, Atlas/live JDoodle. Milestone 8.4 is eligible for separate owner authorization; no 8.4 started. Production deployment/final production acceptance remain blocked by later Phase 8 mandatory gates. Await explicit owner approval before commit or next milestone.

## Milestone 8.3 Stage F - documentation, operational readiness and cleanup (December 29, 2026)

**Stage F PASS — local implementation evidence and documentation ready for independent review.** Clean entry `81d48b8` on `feature/phase-8-production-readiness`, Stage C `66474de`, D `a08df58`, E `81d48b8`, 8.2 acceptance `b537198`, A/B `0703b67`. Fresh hash reconciliation: 11 saved snapshots across three roots (33 checks), Stage B 66 raw files and six scripts/configuration, Stage C 18 candidate/143 benchmark/103 regression files, both lockfiles, Stage D 95 files and Stage E 56 files. Approved historical documentation differences matched original committed bytes. Actual Stage D 79/7,110/1,185/237 reads/warmups/cold, 347 plans, 67 semantic, 36 boundary, 72 practice/24 assessment and 7 improved/1 unchanged/0 regressed/71 inconclusive classifications preserved. Stage E backend 761/761, focused 289/289, frontend 141/141, Postman 397/397, Newman 291/1,384, three browsers, lint and production build PASS evidence reconciled. No runtime rerun needed.

[Consolidated 8.3 implementation report](MILESTONE_8_3_AUDIT.md) includes all 79-operation and controlled workload comparisons, database work, original requirement traceability, regression/security evidence and deferred limitations. [Stage F report](MILESTONE_8_3_STAGE_F.md) and [runbook](BACKEND_PERFORMANCE.md) document precise restoration, worker recovery, enrollment index deployment/verification/rollback and production boundaries. Architecture, schema and README updated. No running benchmark/regression process or owned listener found; original benchmark data and all evidence retained, prior disposable artifacts absent. Fresh evidence `.cache/phase83-stage-f/`. No application/test/dependency/index changes, live Atlas/JDoodle, deployment or Git staging/commit/push/merge. Independent final acceptance awaits separate owner approval; production deployment remains blocked by remaining Phase 8 gates.

## Milestone 8.3 Stage E - complete regression verification (December 29, 2026)

**Stage E PASS — complete local regression verification.** Clean entry at `a08df58` on `feature/phase-8-production-readiness`; Stage C `66474de`, accepted 8.2 `b537198`, A-01 `e709a0c`, A-02 `19dff4c`, Stage A/B `0703b67` verified. Source, tests and dependency paths match Stage C. Reverified 66 Stage B evidence hashes, six measurement scripts, 143 Stage C benchmark and 103 regression hashes, 95 Stage D manifest hashes, all 11 snapshots in the three roots, and the actual 79-operation/7,110 timed/1,185 warmup/237 cold/67 semantic/36 boundary/347 explain/72 practice/24 assessment evidence. Performance classifications retained, no timing rerun. [Stage E report](MILESTONE_8_3_STAGE_E.md).

Fresh 289/289 focused checks across 15 files and complete backend 761/761 across 38 files, no skipped or failed tests. Actual maximum 200-student cohort and expected 201 rejection, owner/institution/privacy and complementary suppression, historical facts, revision and planner correctness, enrollment index/uniqueness, deterministic worker idle deadline, transactional concurrency/recovery/rollback, A-01/A-02 and F-01–F-04 permanent regressions PASS. Frontend 141/141, ESLint, secure same-origin production build and Postman export 397/397 PASS, six Newman workflows 291 requests/1,384 assertions PASS with database invariants. All three Edge workflows PASS (three mock calls in Phase 7, injected synthetic judge, zero live calls/Atlas/page errors). Existing Monaco and historical transient responsive observation remain assigned to 8.4. No new confirmed regression. Stage D timing and prior independent 8.2 acceptance evidence reused after verification.

Owned regression replica `phase77qa` on 127.0.0.1:27989 PID 2964 started and ended system-only, stopped, verified listener closed and exact disposable data and four generated build paths removed. Original benchmark process was stopped at entry and its data/evidence retained. Evidence `.cache/phase83-stage-e/` and `.cache/phase77-browser-bf670dd0a4/`. No source/test/dependency changes, staging, commit, push, merge, deployment, Atlas or live JDoodle. Stage F awaits separate owner approval. Independent Milestone 8.3 acceptance and production deployment remain pending.

## Milestone 8.3 Stage D - comprehensive comparative benchmarking (December 29, 2026)

**Stage D PASS — comprehensive local comparative benchmark verification.** Clean entry on `feature/phase-8-production-readiness`, HEAD `66474de` (Stage C); verified 8.2 acceptance `b537198`, A-01 `e709a0c`, A-02 `19dff4c`, Stage A/B `0703b67`. All 11 fixture snapshots and original evidence hashes verified, including the Stage C candidate, 143 benchmark and 103 regression evidence files. Fresh 79-operation matrix completed 7,110 timed reads, 1,185 warmups, 237 cold observations, zero unexpected results, 79/79 exact Stage C response hashes. Semantic 67/67, boundary 36/36 PASS; 347/347 execution plans captured. All historical p50/p95 values improved; paired and deterministic evidence supports the targeted bottlenecks, unpaired causal attribution remains inconclusive. [Stage D report](MILESTONE_8_3_STAGE_D.md).

Fresh mixed active throughput 27.13/36.58/45.00 req/s at 1/4/8 clients, all 270 measured reads successful. Planner 270 measured operations, all successful. Practice queue completion p50 382/461/703 ms and throughput 9.782/9.712/7.647 jobs/s, 72 measured jobs; assessment 24 measured jobs with expected capacity rejects/replays, correct accounting, no recurring polling regression. Independent enrollment index 201 → 25 keys, same 25 ordered results, blocking sort eliminated, 24 KiB. A slower initial overflow median was investigated through fresh paired 90-request pre-change and optimized controls (48.20/69.60 → 46.96/51.71 ms p50/p95) with identical expected 409 responses; no reproduced regression. Existing full Stage C automated/browser evidence reused on verified identical source/test paths.

Evidence `.cache/phase83-benchmark-a9995813924/` and `.cache/phase83-stage-d/`; original Stage A/B/C evidence retained. Temporary approved benchmark index and isolated extracted control source removed, original 11 live fixture/index hashes verified, primary 27052 on 127.0.0.1:27984 retained. No source, test, package, Atlas, live JDoodle, deployment, staging, commit, push or merge changes. Stage E awaits explicit owner approval. Overall independent 8.3 acceptance and production deployment remain pending.

## Milestone 8.3 Stage C - local optimization verification (December 29, 2026)

**Stage C PASS — local implementation and focused performance/correctness verification.** Resumed the interrupted Stage C at accepted 8.2 HEAD `b537198` on `feature/phase-8-production-readiness`. Reconciled the approved A-01/A-02 changes against `0703b67`, reverified all 11 live/saved fixture snapshots, 66 recorded Stage B evidence hashes, six measurement source hashes and configuration. Preserved all historical evidence. The separate current-day paired baseline and optimized read timing contain 720 timed requests per side, 120 warmups per side, 24 cold observations per side and 79/79 exact response hashes with the expected statuses. No completed read measurement was repeated after recovery. [Stage C report](MILESTONE_8_3_STAGE_C.md) · [Benchmark runbook](BACKEND_PERFORMANCE.md).

Retained request-local catalog fact/topic preparation, one owner-scoped availability join for revision overview, lightweight planner count, corrected settlement-triggered judge worker wake and an owner/date/ID enrollment index. Large readiness p50/p95 330.34/449.95 → 236.93/269.09 ms, student topics 69.57/91.88 → 35.93/48.87 ms, revision overview 86.12/127.12 → 50.75/77.16 ms. Enrollment scan 201 → 25 keys, 25 returned, blocking sort removed, 24 KiB measured index storage; endpoint timing remains variable. Practice queue at 1/4/8 clients improved completion p50 5,038/5,011/5,147 → 467/563/620 ms with unchanged ledger and capacity outcomes. A serial assessment regression was reproduced, corrected with the original idle-poll deadline, and remeasured. Assessment completion and throughput returned close to baseline. A supplemental full mixed read repetition and fresh pre-change control at the resumed host verified c8 workload variation and sustained p95/throughput improvement, all six exact response hashes and zero unexpected outcomes. All initial and repeat raw measurements preserved.

Fresh verification after recovery: 137/137 focused tests, then 38/38 worker tests after the scheduling correction, final full backend 761/761 across 38 files; frontend 141/141, ESLint and secure same-origin production build PASS (existing Monaco size warning), Postman export 397/397, six Newman workflows 291 requests/1,384 assertions PASS, Phase 6 and Phase 7 browser workflows PASS including a fresh final worker-driven judge rerun. No live provider or Atlas calls. Original A-01/A-02 remediation and independent acceptance preserved. Regression replica `phase77qa` on 27989 verified system-only after tests, stopped and disposable data removed. Original benchmark member `phase83bench` at 127.0.0.1:27984 PID 27052 remains isolated and verified with all 11 original fixtures, no clones. Raw evidence `.cache/phase83-benchmark-aa944347ef5/` and `.cache/phase83-stage-c/`; Stage B `.cache/phase83-benchmark-a42d1e0489d/` unchanged. Git whitespace passed, no package/lock changes, staging, commit, push, merge or deploy.

Stage C is ready for the separately approved Stage D independent verification. Overall 8.3 independent acceptance is pending its full mandatory performance and correctness gates, including complete optimized timing coverage. Production deployment remains blocked by later Phase 8 requirements. No Stage D or later milestone work started.

## Milestone 8.2 A-02 focused remediation (December 29, 2026)

**A-02 local remediation verification PASS; original F-01 transport requirements PASS. Independent Milestone 8.2 acceptance remains BLOCKED/PENDING.** Clean entry on `feature/phase-8-production-readiness`, HEAD `e709a0c` (committed A-01 remediation). Standard Vite release builds now require an explicit canonical HTTPS API URL or `/api/v1` same-origin path. Both Axios clients enforce the approved configured destination and HTTPS page transport, and refuse redirects in release builds. Explicit loopback `build:preview` preserves disposable HTTP workflows. Errors are sanitized. Existing session and cookie behavior passed fresh verification. See [A-02 remediation evidence](MILESTONE_8_2_AUDIT.md#focused-a-02-remediation--december-29-2026).

Fresh automated checks: 30 new regressions and seven existing authentication tests (37/37 targeted PASS), full frontend 141/141, ESLint and secure release builds PASS, backend 758/758 across 37 files with no skips including A-01/F-02 and F-01, Postman 397-request export PASS, six Newman suites 291 requests/1,384 assertions PASS. Actual Edge HTTPS same-origin and cross-origin login, cookie rotation, logout, untrusted-origin rejection and Monaco/CSP passed. Actual insecure/blank/credential-bearing release builds rejected. Mis-hosted HTTP release, HTTPS preview with HTTP API and HTTPS-to-HTTP redirect yielded zero cleartext credential requests. Explicit loopback HTTP preview login was observed with synthetic inputs only. Evidence `.cache/phase82-a02-remediation/`.

Fresh existing Phase 7 local browser workflow passed on unchanged rerun using its required separately owned `phase77qa` replica. Initial set-name guard rejection and historical transient 320px overview overflow retained in logs. Final verification included eight five-width groups, account and scope transitions, assessment/analytics workflows and three mock calls with zero page errors. Both owned replica sets had system-only final database inventories and were shut down. TLS test key/cert removed. The other legacy browser runners' broader workflow evidence is reused.

Stage A/B artifacts and benchmark environment preserved. The backend-only timed workload does not consume frontend build configuration or Axios, so the original local Stage B baseline remains comparable. No Stage C work, deployment, Atlas, live JDoodle or Git staging/commit/push/merge. Real hosted security gates and independent acceptance remain pending separate approval.

## Milestone 8.2 A-01 focused remediation (December 28, 2026)

**A-01 local remediation verification PASS. Independent Milestone 8.2 acceptance remains BLOCKED/PENDING.** At clean entry on `feature/phase-8-production-readiness`, HEAD `0703b67`, the independent audit's process-wide TLS verification bypass was addressed in environment validation and the production MongoDB connection boundary. Production rejects `NODE_TLS_REJECT_UNAUTHORIZED=0` before startup, rejects unsafe TLS URI options before connecting, and explicitly supplies certificate and standard hostname verification to the driver. F-02 was reverified with conflicting/encoded/case-variant options, actual loopback TLS rejection, a trusted matching-hostname positive control and sanitized errors. Local development/test connections remain available.

Automated checks: 104/104 targeted tests (28 A-01/F-02 cases and 76 existing cases), full backend 758/758 across 37 files with no skips, client lint and JavaScript syntax checks PASS. Runtime evidence used synthetic inputs, ephemeral certificate/listener and separately owned `phase82a01` replica set on 127.0.0.1:27985. Final database inventory was system-only and the instance was shut down. Zero Atlas operations or live JDoodle requests. Actual hosted TLS and independent re-acceptance remain pending. See [focused remediation evidence](MILESTONE_8_2_AUDIT.md#focused-a-01-remediation--december-28-2026).

Stage A/B scripts, fixtures, baseline reports, snapshots and raw evidence were left intact. The benchmark uses `NODE_ENV=test` with direct local Mongoose connections, so the production TLS controls do not change the measured workload or connection settings. Historical baseline comparability is retained for the same local configuration. Source fingerprints differ for the authorized remediation and no new performance measurement was made. A-02, subsequent benchmark implementation and production acceptance await separate approval.

## Phase status
- [x] Phase 1: Project Foundation — finalized December 8, 2026; all acceptance criteria satisfied with automated, live, and user-confirmed manual evidence below.
- [ ] Phase 2: Authentication and role-based authorization — implemented and verified against an isolated real MongoDB and Edge browser. Local Atlas and Postman Desktop sign-off is pending.
- [ ] Phase 3: Problem library and test-case management. Implementation and isolated verification complete. Development Atlas seeding and Postman Desktop sign-off are pending.
- [ ] Phase 4: Monaco Java workspace, persistent judging queue, submissions, student progress, and administrator usage. The approved JDoodle practice policy passed isolated verification. A fresh live submission under the new policy remains a manual check.
- [x] Phase 5: Student dashboard, practice analytics, DSA weakness analysis, readiness evidence, and problem recommendations. Final acceptance audit passed with isolated MongoDB and production browser checks. Merged into local `main` at `1dae869`.
- [x] Phase 6: Spaced revision, placement tracks, daily goals, and a unified study planner. Milestones 6.1–6.8 passed the isolated final acceptance audit on December 22, 2026. Phase 7 branch starts at Phase 6 merge 5eff71f.
- [ ] Phase 7: Private college contests, timed assessments and coordinator dashboard. Milestones 7.1–7.7 implemented, independently accepted and committed (7.7 commit a6f48b4). Milestone 7.8 final independent audit initially FAIL (13/17 areas, 3/4 plan clauses), followed by approved focused remediation and final re-audit PASS (17/17 areas, 4/4 clauses, 18/18 routes, 15/15 prior findings verified, 8/8 milestones accepted). Phase 7 implementation acceptance complete; Git commit, push and merge approval pending.
- [ ] Phase 8: Security testing, optimization, deployment, resume documentation. Milestone 8.1 planning PASS and committed. Milestone 8.2: **Independent local final acceptance PASS (30/30)**, December 29, 2026. Historical independent FAIL and focused remediation evidence preserved. Milestone 8.3 Stages A–F complete, **independent local final acceptance PASS**, all existing applicable local requirements verified (December 29, 2026). Milestone 8.4 awaits separate owner approval. Production deployment and final production acceptance remain pending.

## Milestone 8.3 Stage B - performance baseline (December 28, 2026)

**Stage B PASS - local baseline and independent optimization candidates recorded.** Checkpoint branch `feature/phase-8-production-readiness`, HEAD `b7e97abd15b0503a12fbc885bbdd44239b32d310`; all 295 original source/package fingerprints match. Verified owned writable MongoDB 8.0.38 replica `phase83bench`, PID 17928, exact original 11 fixture snapshots and indexes unchanged; temporary cloned write databases removed. Effective 79 operations x 90 timed reads = 7,110 expected outcomes (7,020 HTTP 200 and 90 expected 409), 237 cold, 270 successful mixed reads (1/4/8 clients), 67/67 semantic checks and 36/36 boundary checks, 439 actual successful execution-plan captures. Nine read blocks repeated after synthetic token expiry, initial evidence retained; all effective responses stable and expected. Mixed active throughput 7.95/10.23/14.20 successful req/s at 1/4/8 clients. Planner 270 measured service operations and HTTP generation/replay/refresh, 72 measured practice jobs, 24 measured assessment jobs, eight paired assessment clients and concurrent finalization verified. Existing account/credit/capacity constraints respected and recovery attempts recorded. No performance optimizations, source/test/index/package/lockfile modifications, Atlas, live provider or release activity.

Measured high-cost operations include large coordinator overview/readiness/batches, queue polling/contended admission, and revision/planner computation. Prioritized proposals, per-operation measurements, CPU/RSS, execution stats and scope/correctness results in [Stage B report](MILESTONE_8_3_STAGE_B.md). Raw evidence retained under ignored `.cache/phase83-benchmark-a42d1e0489d/stage-b/` and `stage-b-retry/`; owned primary deliberately retained. Stage C ready for separate authorized implementation against reproducible baseline. Overall independent 8.3 acceptance remains BLOCKED by the original 8.2 prerequisite, A-01/A-02 and outstanding later verification gates. Production deployment/final acceptance remain BLOCKED.

## Milestone 8.3 Stage A - benchmark environment preparation (December 28, 2026)

**Stage A PASS - isolated benchmark environment and fixture preparation complete.** Entry branch `feature/phase-8-production-readiness`, HEAD `b7e97abd15b0503a12fbc885bbdd44239b32d310`, clean tree. MongoDB 8.0.38 dedicated writable `phase83bench` at `127.0.0.1:27984`, PID 17928, verified exact data directory and initial system-only inventory. Eleven isolated fixture databases, matching frozen snapshots and index inventory retained under ignored `.cache/phase83-benchmark-a42d1e0489d/`. Actual loopback HTTP 65 expected outcomes (64 HTTP 200, one 409 for the 201-member cohort). Final checks verified all 11 snapshot hashes, 295 pre-existing source/package fingerprints, and actual collection counts and indexes. Verified core catalog/history, track/planner, institutional roster/result, cohort/decoy and legal mock publication counts and relationships. No application source, test, package, lockfile or real environment changes.

The benchmark configuration, preparation scripts, commands, exact evidence, clock/credit limitations and cleanup instructions are recorded in the [Stage A report](MILESTONE_8_3_STAGE_A.md). Stage B baseline measurement, workload correctness, query plans and subsequent optimization/performance regression gates remain pending. Overall independent 8.3 acceptance remains BLOCKED by the outstanding 8.2 prerequisite, including A-01/A-02; production deployment and final production acceptance remain BLOCKED.

## Phase 8 development sequence amendment (December 28, 2026)

**Documentation amendment complete; independent 8.3 development eligible.** The project owner expressly authorizes technically independent backend/database development while 8.2 remediation and acceptance remain pending. Original 8.3 dependency on 8.2 and a disposable replica set is retained for acceptance. See [amended roadmap](PHASE_8_PLAN.md), [contracts](PHASE_8_CONTRACTS.md) and [8.3 execution plan](MILESTONE_8_3_EXECUTION_PLAN.md).

Repository entry verified read-only: `feature/phase-8-production-readiness`, HEAD `4d30bda` (`wip: preserve milestone 8.2 implementation pending remediation and acceptance`), clean tree, zero staged and unstaged changes. The checkpoint preserves the 8.2 implementation and audit history.

8.2 implementation acceptance 30/30 PASS and historical independent 25/30 PASS (overall FAIL) are unchanged. High findings `8.2-A-01` and `8.2-A-02` remain outstanding; independent acceptance is BLOCKED/PENDING. Separate approval is required for their remediation and re-evaluation. Overall 8.3 acceptance requires successful 8.2 acceptance and evidence for all existing applicable gates. Production deployment and final production acceptance remain BLOCKED. See [8.2 audit](MILESTONE_8_2_AUDIT.md).

Independent scope includes disposable fixtures and repeatable HTTP/service/worker benchmarks, query and index analysis, evidence-backed backend changes, concurrent correctness tests, affected API/frontend verification and performance documentation. Release-specific transport/TLS remediation and validation, production testing and later milestones remain deferred. This entry records documentation work only. No benchmark, test, database operation or application implementation occurred; 8.3 measurements and implementation remain unstarted. Earlier transition and audit entries below retain their historical decisions.

## Milestone 8.2 → 8.3 transition readiness (December 28, 2026; before sequence amendment)

**Implementation PASS — Independent Acceptance Audit BLOCKED/PENDING.** The implementation audit records 30/30 criteria, four local corrections, backend 730/730 and frontend 111/111. Both retained backend logs corroborate the recorded count. The user reports that independent acceptance could not be completed because of an automated Codex cybersecurity restriction, reported to OpenAI Support as a suspected false positive. This is a reported workflow blocker; resolution by Support and a successful independent acceptance remain pending.

The earlier independent audit recorded FAIL (25/30, two High findings A-01/A-02). Its evidence, mandatory criteria and remediation/re-verification requirements remain in force. There is no later verified independent PASS or evidence of subsequent corrections to those findings in the current tree. Source/test and lockfile hashes match the retained independent audit snapshot. [Full audit and transition disposition](MILESTONE_8_2_AUDIT.md).

**8.3 dependency status: BLOCKED.** The Phase 8 plan lists 8.2 and a disposable replica set as prerequisites and requires stopping on unresolved release-blocking findings. The contracts require evidence for every applicable mandatory gate. The checked-in plan and contracts still label subsequent implementation as requiring approval. Complete outstanding 8.2 acceptance requirements and obtain explicit 8.3 authorization before implementation. [Plan](PHASE_8_PLAN.md#83-backend-and-database) · [Contracts](PHASE_8_CONTRACTS.md#performance-and-correctness).

8.3 scope: reproducible before/after backend and database benchmarks, explain plans, index/resource and concurrency review, benchmark fixtures/runbook/report, and correctness regression using an isolated writable replica set. Acceptance requires repeated measurements, scope-leading access and unchanged privacy/scoring/accounting behavior, full backend and affected API/client/browser verification, with migrations and rollback documented if applicable. See the plan and contracts for measurement thresholds and fixture sizes.

Repository review: `feature/phase-8-production-readiness`, HEAD `1a5349119b12c30881eb12ca4e6a6e58e39ad1c9`, existing 12 candidate paths, zero staged. This documentation-only handoff retains historical evidence and makes no claim of new runtime verification. Production deployment and final production acceptance remain BLOCKED until all mandatory security, operational, hosting and subsequent acceptance gates are satisfied. No 8.3 implementation started.

## Milestone 8.2 — Independent final acceptance audit (December 28, 2026)

**FAIL — 25/30 mandatory local criteria, 3/5 Phase 8 plan acceptance elements, 2/4 original findings fully verified; 16/16 prior Phase 7 findings PASS. Two High blockers. Production release BLOCKED.** `8.2-A-01`: production config accepts global Node TLS verification disable; actual isolated driver sent 3,230 protocol bytes over 10 TLS handshakes to untrusted self-signed local listener, versus zero with default verification. `8.2-A-02`: actual HTTPS Vite build with HTTP loopback API accepted and sent synthetic login email/password over cleartext to audit-only listener, despite backend transport gate. No real data/credentials or external connectivity. See [independent final audit](MILESTONE_8_2_AUDIT.md#independent-final-acceptance-audit--december-28-2026) for reproduction, prioritized remediation, evidence and acceptance matrix.

Fresh targeted 134/134 including all 26 new tests, full actual replica regression 730/730 (36 files, zero skipped), frontend 111/111, lint/build/export 397 PASS, 260/260 authorization, Newman 291 requests/1,384 assertions zero failures. Independent 67/68 boundary expectations, actual proxy rate-limit tests and valid HTTPS cookie/CSP/browser 6/6 PASS; unsafe frontend transport confirmed separately. Privacy/membership/draft probes 40/40 named checks on successful runs, Phase 7 published/participant closure and five widths reverified. Original 320px overflow investigated: immediate chart wrapper width 1163, 25ms later document width 320, stable subsequent samples; transient Recharts resize deferred as informational 8.4 observation. Phase 7 general browser initial timer hydration and subsequent metric timing failures preserved, failure screenshots show expected settled state, targeted affected probes passed and unchanged implementation complete workflow evidence applies. Four fresh npm audit reports zero known advisories after approved registry retry.

Branch unchanged `feature/phase-8-production-readiness`, HEAD `1a5349119b12c30881eb12ca4e6a6e58e39ad1c9`. Starting 12 candidate files still present, only audit/progress appended, zero staged, source/test/lock hashes equal. Owned replica `phase82independent` 127.0.0.1:27983 PID 19596 confirmed system-only admin/config/local then stopped, all audit listeners closed, exact MongoDB data and eight browser build directories, synthetic TLS key/cert removed. Evidence `.cache/phase82-independent/`; previous implementation evidence preserved. Zero live JDoodle, zero Atlas operations, zero production source/test/dependency changes and no commit. Await explicit approval of focused A-01/A-02 remediation and re-audit; no 8.3 implementation.

### Standard regression review (scope clarification)

The user limited the remaining review to existing regression tests, source/config review and documentation verification. Standard regression checks PASS (26 new tests within fresh 134 targeted and 730 full backend, 111 frontend, lint/build/397 export, 291/1,384 Newman, 260/260 authorization and 16/16 historical regressions), four original findings and 14 readiness gaps reviewed. The immediately preceding independent audit remains authoritative for acceptance on this identical source: **FAIL 25/30**, A-01/A-02 require focused remediation before commit, further specialized verification pending after authorization. No additional vulnerability reproduction after clarification; no code or dependency changes. [Regression review](MILESTONE_8_2_AUDIT.md#standard-regression-and-acceptance-review--december-28-2026). Production release BLOCKED; 8.3 unstarted.

## Milestone 8.2 — Security hardening implementation (December 28, 2026)

**Implementation PASS — 30/30 applicable criteria, zero mandatory local blockers, 16/16 prior Phase 7 findings preserved. Production release BLOCKED.** Starting HEAD `1a5349119b12c30881eb12ca4e6a6e58e39ad1c9`, Phase 8 branch clean at entry. Four local corrections: fail-closed HTTPS origin/transport, production validated DB TLS, explicit single-hop proxy IP trust with spoofed forwarding ignored, versioned API no-store before errors. Existing grading, scoring, privacy, authentication and frontend contracts preserved. [Security model](SECURITY.md), [threat model](THREAT_MODEL.md), [implementation evidence and findings](MILESTONE_8_2_AUDIT.md).

Fresh 730/730 backend across 36 files with actual isolated replica set (zero skipped), 26 new tests plus expanded production cookie checks, 110/110 focused suite (26/26 repeated after added cache assertions), frontend 111/111, lint/build PASS, Postman 397, independent authorization 260/260, six Newman suites 291 requests/1,384 assertions zero failures. Current all/prod npm audit both packages zero known advisories; server registry errors resolved through authorized retry. Actual HTTPS browser cookie/login/refresh/logout and untrusted origin denial, escaped markup, Monaco worker and candidate CSP PASS. Phase 6/7 and injected legacy judging production-browser workflows passed; targeted prior-finding probes 44/44 on successful reruns; 140 responsive checks across repeated group/width combinations. Initial 320px readiness overflow measurement passed unchanged rerun. Existing Vite warning/favicon retained. Actual host CSP, ingress and deployed DB TLS remain release gates.

Owned `phase82security` replica 127.0.0.1:27982 PID 23484 ended with admin/config/local only. Verified exact server options/PID/executable/listener and stopped; owned ports closed, exact data and nine build directories plus test TLS key/cert removed after path checks. Evidence retained under `.cache/phase82-security/`. Zero live JDoodle requests, zero Atlas operations, no real data, secrets, deployment or Git staging/commit. No new dependencies. Await separate explicit approval for independent 8.2 final acceptance audit; no 8.3–8.8 work. Suggested eventual commit `feat: harden application security and production safeguards (milestone 8.2)`.

## Milestone 8.1 — Phase 8 planning and baseline (December 28, 2026)

**Planning PASS — 20/20 criteria upon consolidated handoff; production release remains BLOCKED pending later approved milestones.** Phase 7 final acceptance tree `1ea62df` merged into `main` at `2065005eb91ae5d903da5f57055d437e281da823`, current Phase 8 branch at same HEAD. Complete tree comparison empty; local main and available origin/main ref 0/0, no fresh remote fetch. Clean initial tree, zero staged, whitespace and limited credential exclusion checks passed. This supersedes the historical Phase 7 Git handoff pending status below; earlier acceptance records preserved.

Fresh targeted backend 87/87 across configuration, health, errors and auth; frontend 111/111, lint/build PASS, export 397 requests PASS. Reuse identical accepted Phase 7 backend 704/704, real replica set, authorization 260/260, Newman 291 requests/1,384 assertions, five-width browser matrix and lifecycle/edge evidence. Monaco lazy chunk 2,733.11 kB (700.07 kB gzip), existing 500 kB warning; entry 419.48 kB, charts 435.80 kB. Fresh production load, dependency security, actual hosting and deployment checks deferred. No live JDoodle calls or Atlas operations, no disposable databases/listeners created, standard ignored build retained, no application source or dependency changes or Git staging/commit/deployment.

Deliverables: [Phase 8 plan](PHASE_8_PLAN.md), [proposed contracts](PHASE_8_CONTRACTS.md), [baseline and prioritized gaps](MILESTONE_8_1_BASELINE.md). Preferred provisional architecture static frontend, continuously running Express/worker backend and separate Atlas database; judge disabled for initial public demo, live entitlement and activation separate approval. Remaining next action: review/approve plan and contracts and explicitly authorize 8.2 security hardening. No 8.2–8.8 implementation started. Suggested manual commit `docs: establish phase 8 production readiness plan and baseline (milestone 8.1)`.

## Milestone 7.8 — Final Phase 7 acceptance audit (December 28, 2026)

**FAIL — 13/17 mandatory audit areas, 3/4 approved plan clauses, 18/18 routes and 15/15 previously resolved findings verified.** Seven prior milestones accepted and committed, HEAD `a6f48b4`; clean entry, Phase 6 baseline `5eff71f`. One new Medium-severity finding **7.8-F-01**: published coordinator assessment configuration `/edit` disables event metadata revalidation and retains Cancel assessment while withholding Finalize results after authoritative closure, focus/reconnect/visibility and more than 15 seconds. Reload restores current controls. Participant monitoring independently updates at closure (original 7.7-F-05 still PASS), and backend transition enforcement remains effective. No production change made. [Full independent acceptance matrix, reproduction and remediation requirements](MILESTONE_7_8_AUDIT.md).

Fresh full backend 704/704 (35 files, 139.36s), client 111/111, lint/build/export 397 PASS. Six Newman runners 291 requests/1,384 assertions/291 response scripts/369 pre-request scripts, zero failed/pending. Independent query probe 1/1, max 200 cohort and 201 rejected; 1,960 populated attempts, 407ms readiness; 600 foreign decoys, 252 scoped docs/255 keys/27ms. 260/260 independent real HTTP authorization checks across 65 methods/routes. Full five-width matrix 90/90 for 18 routes, 130 page-width checks including extra tabs/board plus five dialog checks. Six successful Phase 7 browser runs 56/56 named positive checks; three original partial runs preserved and justified retries completed. Separate published editor failure remains. Freeze/reconnect across deadline, lazy expiry and release, late response after denial, pending logout, scope switching and all 15 prior finding regressions passed. Both fresh Phase 6 production browser runners passed, including practice Monaco with injected adapter and revision/track/planner. Zero uncaught page errors; existing favicon and chunk-size observations informational.

Disposable `phase78audit` on 127.0.0.1:27978 PID 31484 writable, final admin/config/local only. Owned data and eleven build directories removed after listener/executable/path and reparse checks; ports 27978/5098/5198 closed. Exact 13 probe sources archived and removed; retained logs at `.cache/phase78-audit-928add521d2540b795a9675171d109bd/`, screenshots/JSON under `.cache/phase78-browser-*` and legacy screenshots. Zero live JDoodle and Atlas operations. 118 cumulative paths inspected with zero credential/artifact matches and clean whitespace. Only audit documentation changed, zero staged, unchanged HEAD. Awaiting explicit F-01 remediation approval; no commit, push, merge, PR or Phase 8.

### Focused 7.8-F-01 remediation and final acceptance re-audit — December 28, 2026

**PASS — 17/17 mandatory areas, 4/4 approved plan clauses, 8/8 milestones accepted, 18/18 routes verified, 15/15 previous findings PASS; zero mandatory blockers.** Prior FAIL evidence remains above. Corrected published configuration reconciliation in `StaffAssessments.jsx` using existing protected resource hooks and backend time, with draft form preservation and bounded pending-submission check. Before-fix browser reproduced cancel=1, finalize=0, stale dialog=1 at authoritative deadline. Fresh stable probe 9/9 after fix, cancel=0, enabled finalize=1, dialog=0, no reload, external cancellation/finalization/release/archive and pending settlement, scope revocation, five widths. Permanent `phase7Browser.js` regression added. Final workflow and lint completed during usage interruption, exits 0 verified after resumption; prior selector and rate-limit failures preserved, successful retry confirmed dirty draft/capacity, current participant controls, versioned lifecycle, all seven analytics and cross-account scope. Edge 8/8 including actual version conflict, out-of-order request, network Retry and 429. Full sequential 111/111, lint/build PASS, export 397. Unchanged server/contract/DB/dependency evidence reused from fresh 7.8 audit (704/704 backend, 260/260 authorization, query/DB, six Newman suites 291 requests/1384 assertions zero failures, full responsive and earlier 15 findings). See [final re-audit](MILESTONE_7_8_AUDIT.md#focused-78-f-01-remediation-and-final-re-audit-december-28-2026).

Final remediation owned replica `phase78fix`, loopback 27979 PID 9040, system-only admin/config/local. Exact process, executable, listener and path verified; stopped, ports 27979/5099/5199 closed, exact data and seven temporary build directories removed after path and reparse checks. Probe sources/logs/screenshot/JSON retained in `.cache/phase78-fix-179a3ffa1df846faa016e95ac8efff68` and `.cache/phase78-fix-browser-*`. Zero live JDoodle and Atlas operations. HEAD `a6f48b4` unchanged, zero staged. **Phase 7 final acceptance PASS, ready for Git commit and merge approval.** No commit, push, merge, PR or Phase 8 implementation.

## Milestone 7.7 — Complete frontend integration

December 27, 2026. Started from clean branch `feature/phase-7-contests-and-coordinator` at `989ff1c`. The student, coordinator and administrator Phase 7 applications cover the 18 approved protected frontend routes, using existing Axios authentication, Monaco, React Router, dark green design system, native dialogs and server-calculated analytics. Student attempts use a server-time/monotonic countdown, snapshot- and account-scoped local Java drafts, idempotent assessment execution and controlled polling. Coordinators manage institutions, students, batches, drafts, publication, participants, results and seven analytics integrations. Administrators manage institutions, assignments, membership decisions and permitted assessment oversight. Draft authoring required one additive coordinator-only problem ID field on the existing published catalog endpoint. No new backend route, package, schema, index or live grading activation.

**Fresh verification:** focused catalog integration 13/13, full backend 704/704 across 35 files using `--maxWorkers=1` after the initial parallel run's setup/test timeouts (661 passed, 3 failed, 40 skipped). The final sequential frontend suite passed 110/110 across 12 files including nine new tests, lint passed without warnings and production build passed with the existing large lazy Monaco chunk warning. Postman export validation passed all 397 requests. Prior 7.2–7.6 and Phase 6 Newman evidence remains relevant to unchanged API behavior; the catalog reference is covered by fresh real integration and browser authoring.

**Production browser:** all three roles, institutional membership and assignment, batch creation/assignment, draft and simulated publication, student Monaco/sample/submission, refresh/draft restoration, server clock/late-start/deadline, finish and release gates, coordinator finalization and release, seven analytics views, administrator cancellation/oversight, institution/account switching, revocation, historical own result and prior practice/revision/track/planner views passed. Seven representative layouts passed at 320, 375, 768, 1024 and 1440 pixels (35 checks). Final evidence `.cache/phase77-browser-c7a1f2637f/verification.json` plus screenshots. Three mock provider case calls, zero live JDoodle requests, zero Atlas operations, zero page errors and zero failed browser requests. Console recorded expected auth/authorization HTTP errors and one unmatched resource 404, documented in the audit. Early browser locator errors and a null-job rendering defect were corrected; the final run covers the strengthened draft and execution-state cleanup.

**Cleanup:** both owned `phase77qa` replicas on loopback 27977 (PIDs 16640 and 7752) listed only admin/config/local before shutdown. All generated verification databases were removed, exact processes/executables/paths verified, owned listeners 27977/5097/5197 closed and both owned data directories and all temporary browser-build subdirectories removed. Ignored screenshot/JSON evidence retained. Real environment files and credentials untouched. HEAD remains `989ff1c`.

**Implementation verification PASS — 27/27 mandatory criteria, 11/11 approved plan gates, zero mandatory blockers.** [Frontend integration guide](PHASE_7_FRONTEND.md) and [implementation verification](MILESTONE_7_7_AUDIT.md) record actual workflows, individual evidence, limitations and safe reproduction. Separate independent acceptance and user approval remain pending. No automatic commit, push, merge, PR, Milestone 7.8 or Phase 8 implementation.

### Milestone 7.7 — Independent final acceptance audit (December 27–28, 2026)

The user authorized the independent audit of the existing 26 implementation paths at unchanged HEAD `989ff1c`. The original implementation verification is preserved above. Fresh audit probes recorded five confirmed root-cause findings: 7.7-F-01 (Medium, rejected/revoked student reapproval missing in admin UI although API reapproval returns 200); 7.7-F-02 (High, open revoked student's leaderboard retains peer results and coordinator individual analytics retains a now-unauthorized target's data despite fresh 403/404); 7.7-F-03 (Medium, a transient auth-refresh network failure deletes saved active assessment draft); 7.7-F-04 (Medium, confirmed terminal state on detail retains persisted draft); 7.7-F-05 (Medium, participant monitoring leaves lifecycle controls stale at assessment closure). The resumed audit separately confirmed that revoking the coordinator's own institution assignment correctly removes the open view, while the F-02 individual-report failure concerns revocation of the selected student's membership. No production fixes were made.

Independent fresh verification passed 172/172 focused backend tests across eight files (including catalog correction 13/13 and all ten prior Phase 7 backend finding regressions); the unchanged 704/704 full backend regression was reused. Fresh sequential 110-test client suite, lint, build and 397-request Postman validator exited 0. Fresh production browser probes recorded 40 successful and seven failed targeted checks (five distinct findings), all 18 routes verified, 35 distinct representative page-width checks plus five tied-board and five dialog checks, zero page errors, and 11 mock case calls. The unmatched console 404 was identified as the pre-existing missing browser favicon; the lazy Monaco chunk warning is informational. See [independent acceptance audit](MILESTONE_7_7_AUDIT.md#independent-final-acceptance-audit--december-27-2026) for detailed criteria, source lines, reproduction, screenshots, regression requirements and browser evidence.

The usage-limit interruption was resumed from saved evidence. The original isolated audit MongoDB PID 14880 and listeners had exited. The exact audit-owned data directory was reopened under verified PID 10228, with only admin/config/local before and after the final probe. All generated synthetic databases were removed; owned process, ports 27977/5097/5197, exact data directory and five temporary browser build subdirectories were safely cleaned up. Temporary audit scripts were removed after archiving exact source snapshots with ignored evidence. Zero live JDoodle requests, zero Atlas operations, no real environment or credential changes.

**Independent final acceptance FAIL — 19/27 mandatory criteria, 6/11 plan gates PASS; 18/18 frontend routes verified; five mandatory findings (one High and four Medium).** Independent approval for focused remediation and subsequent re-audit is required before milestone acceptance or Git commit. No production implementation changes, automatic commit, push, merge, PR, Milestone 7.8 or Phase 8 work.

### Focused 7.7 remediation and final re-audit — December 28, 2026

**PASS — 27/27 mandatory criteria, 11/11 approved plan gates, 18/18 frontend routes and 5/5 findings resolved; zero mandatory blockers.** User approved correction of rejected/revoked membership reapproval, open protected view revocation, transient refresh draft preservation, terminal detail draft cleanup and participant lifecycle synchronization. Fresh production browser reruns passed 47/47 targeted checks with zero uncaught page errors; both membership transitions persisted, open leaderboard and individual analytics cleared on server denial, historical own results remained authorized, same-account draft recovery and terminal detail cleanup passed, open participant monitoring exposed finalization at controlled closure. Full sequential client 111/111, lint/build PASS, export validator 397 requests PASS. Fresh affected backend 96/96 across three files; prior 704/704 full and 172/172 focused evidence reused with affected tests refreshed. See [final re-audit](MILESTONE_7_7_AUDIT.md#focused-remediation-and-final-re-audit--december-28-2026) for original findings, correction, individual gates, route evidence and limitations.

All disposable browser and test databases removed. `phase77fix` writable loopback replica on 27977 PID 29568 ended with admin/config/local only. Verified owned executable/PID/path and stopped it, ports 27977/5097/5197 closed, exact owned data and temporary build directories removed, exact probe sources and screenshot/JSON evidence retained under ignored `.cache/phase77-remediation-*`. Zero live JDoodle requests (11 mock cases), zero Atlas operations. 28 Git candidates, no staging, recognizable credential/generated artifact checks and whitespace PASS; HEAD `989ff1c` unchanged. Existing Vite lazy chunk warning and browser favicon observation remain informational. No Git commit, push, merge, PR, 7.8 or Phase 8 work; awaiting approval.

## Milestone 7.6 — Coordinator analytics

Started at clean commit `05f98b3` on `feature/phase-7-contests-and-coordinator` after the accepted 7.5 remediation. The user approved the backend analytics milestone. Approved contract §7 includes seven GET routes, including batch comparisons in addition to six listed in the brief. Implemented scoped read-only current student/batch selection, Phase 5 grouped practice/readiness methodology, explicit grading-mode and evidence classifications, historical frozen roster/snapshot/results analytics, individual authorized summaries, UTC date boundaries, strict validation, deterministic pagination and sparse-cohort privacy suppression. Existing schemas and indexes retained; owner/type/date practice index selected based on real query evidence. No frontend or later milestone code.

Focused 34/34 across four files; stable full backend **698/698 across 35 files**, duration 183.68s, including 15 new cases (4 policy unit, 11 isolated integration) and all six prior audit regression fixes. Final 7.6 Newman 28 requests/152 assertions/28 response scripts/29 pre-request scripts, zero failed/pending. Fresh prior Newman: 7.5 35/195, 7.4 44/229, 7.3 42/196, 7.2 68/331, Phase 6 73/267, all PASS and database invariants verified. Export 396 requests including all seven approved routes, Git whitespace/credential checks PASS. Prior frontend 101/101, lint/build evidence reused because frontend, dependencies and shared response contracts are unchanged. Optional Desktop unverified.

Populated maximum cohort 200 with 1,960 additional synthetic submissions, 199 assessed and one unassessed; HTTP readiness observed 534 ms, 201 active accounts rejected. The actual owner/type/date index examined 252 documents and 254 keys for 252 cursor rows (40 ms), compared with 1,994 documents on the automatic plan. Event, roster and membership explains examined/returned 6/6, 15/15 and 202/202 respectively. Frozen batch denominator, historical rank and score, mode buckets, pooled 17/32 practice accuracy, sparse suppression and current account authorization verified. All protected records unchanged by analytics; 36 preseeded synthetic execution rows and zero usage before/after. All unique synthetic DBs removed, final database list admin/config/local only. Stopped only owned PID 6456 on 27976, verified closed listener, exact directory ownership and absence of reparse points, removed only `.cache/phase76-mongo-ca48b9c945d9440790240014118c83e3`; directory absent. Zero live JDoodle calls, zero Atlas operations, no real .env changes.

**Implementation verification PASS — 18/18 explicit mandatory criteria, 8/8 approved plan gates, zero blockers.** Actual results, individual criteria, query plans and safe cleanup are recorded in [implementation verification](MILESTONE_7_6_AUDIT.md) and [analytics guide](COORDINATOR_ANALYTICS.md). Separate independent acceptance audit and user approval remain pending. No automatic commit, push, merge, PR or 7.7 implementation.

### Independent final acceptance audit — December 27, 2026

**FAIL — 15/18 mandatory criteria, 5/8 approved plan gates.** Original implementation verification above remains historical evidence. Fresh audit independently exercised the seven routes, new synthetic unequal practice rates, real simulated provisional and finalized event APIs, historical revocation and batch overlap, suppression combinations, controlled corrupted data and query plans. The [independent final audit](MILESTONE_7_6_AUDIT.md#independent-final-acceptance-audit--december-27-2026) contains the source references, exact before/observed evidence, scope and required regression tests for each medium finding. Zero critical/high/low findings.

| Finding | Actual independent reproduction |
| --- | --- |
| 7.6-F-01 | Suppressed two-assessed batch topic and difficulty responses still expose success/attempt counts 13/26 and 9/18, respectively reconstructing withheld 50% ratios. |
| 7.6-F-02 | Singleton former member's final score suppressed, direct current student lookup 404, but broader/narrower assessment mode results 5 × 45 − 4 × 50 = 25; batch comparison 4 × 37.5 − 3 × 41.67 = 24.99 and bin difference identify same withheld score/band. |
| 7.6-F-03 | Real closed provisional event staff classifications incomplete/no-evidence/pending (one pending job); analytics shows pending 3, incomplete 0, noEvidence 0. Distinct approved evidence classifications lost before finalization. |
| 7.6-F-04 | Deliberate synthetic frozen result corruption duplicates a 25-point assessable row. Analytics 200 reports arrays 225/425 rather than normal 200/400, even with stored score 100 unchanged. Requires private persisted-record corruption; no public mutation demonstrated. |

Fresh 172/172 targeted backend tests across ten files (43.51s), all six previously resolved audit findings PASS, 7.6 Newman 28 requests/152 assertions/28 response scripts/29 pre-request scripts zero failed/pending, export 396 PASS. Reused full 698/35, previous milestone runners and frontend 101/101 lint/build unchanged. Independently verified 18/36 pooled practice accuracy = 50%, topic/readiness scores 89/77.2, 10/18.3 and 72.5/64.8, current 4 students, batches 2 and 3, frozen historical participation 4/5, real finalized mean 66.67%, bins 1/0/0/2, topic 200/300; current scope and historical roster unchanged. Seven-route 42-check authorization matrix and additional stale token/scope/injection checks PASS. 200 populated current cohort returned in 243ms, 201 rejected, practice owner index 252 documents/254 keys/252 cursor rows/19ms; independent 600 foreign decoys still examined only 36 scoped docs/37 keys/36 returned/5ms. Existing bounds and valid calculations pass; evidence and privacy findings supersede acceptance. All normal analytics before/after database facts unchanged, zero live JDoodle requests, zero Atlas operations, Git whitespace/redacted credential checks PASS.

Fresh audit-owned `phase76audit` at 127.0.0.1:27976 PID 23240 used `.cache/phase76-audit-mongo-f65e72a9523e4bc5bdde1166ca156db0`. Verified writable loopback primary and admin/config/local only before and after all test/Newman/probe DBs. Three temporary audit scripts removed. Verified exact mapped executable/listener PID, resolved direct-child path and no reparse points; stopped only owned PID and confirmed listener closed, removed only exact data directory, verified absent. No outstanding resource. HEAD `05f98b3` unchanged, 22 milestone paths, zero staged; only audit/progress documentation modified during audit. Explicit remediation approval and re-audit required before commit. No production fix, commit, push, merge, PR or Milestone 7.7 work.

### Focused 7.6 remediation and final re-audit — December 27, 2026

**PASS — 18/18 mandatory criteria, 8/8 approved plan gates, all four findings resolved, zero remaining blockers.** User approved F-01–F-04 remediation. Four fresh red cases reproduced all earlier failures. F-01 now withholds numerator and denominator with suppressed practice accuracy for nonempty small evidence. F-02 uses deterministic per-event complementary suppression for frozen batch cells and small former-member complements, suppresses mode totals containing a withheld event, and withholds revealing sibling topic sums. No change to allowed filters, threshold, exact counts or scoring formulas. F-03 reuses existing authoritative `scoreAttempt` classification on bounded projected provisional jobs; finalized scores remain immutable. F-04 validates exclusive frozen result snapshot/problem/revision/point identity and score/evidence consistency, rejects corrupted persisted rows 409 `invalid_transition`, without repair. Full [remediation and final audit](MILESTONE_7_6_AUDIT.md#focused-remediation-and-final-re-audit--december-27-2026) and [privacy methodology/limitations](COORDINATOR_ANALYTICS.md#complementary-disclosure-control-focused-remediation) preserve historical implementation/FAIL evidence.

| Finding | Fresh after-fix independent evidence |
| --- | --- |
| 7.6-F-01 | Original 13/26 and 9/18 suppression inputs now all null; valid 18/36 pooled 50%. |
| 7.6-F-02 | Institution broad/narrow rankable counts 5/4, batch 4/3, means/bins withheld, overview and batch overview consistent. Valid independent overlapping groups 9/50%, 6/41.67% and 6/66.67%; protected topic sibling point sums withheld, legitimate overall mean 50%. |
| 7.6-F-03 | Real provisional staff evidence incomplete/no-evidence/pending, all affected aggregate APIs 1 pending/1 incomplete/1 no-evidence, individual cases exact, finalized 0 pending/2 incomplete/1 no-evidence after expiry; read-only facts unchanged. |
| 7.6-F-04 | Actual duplicate 225/425 reproduction now rejects 409; nine corrupt variants rejected without data repair; legitimate 200/400 and real 200/300 topic calculations retained. |

Six new tests (five integration, one unit), final focused **178/178 across ten files** (50.11s), stable full **704/704 across 35 files** (98.98s). Fresh Newman 7.6 **29 requests/166 assertions/29 response scripts/30 pre-request scripts**, zero failures/pending; 7.5 35/195, 7.4 44/229, 7.3 42/196, 7.2 68/331 all passed. Strengthened 7.6 export now 397 requests. All six earlier finding regressions PASS. Phase 6 73/267 and frontend 101/101 lint/build reused (no affected shared student/planner or frontend behavior, full backend freshly passed). Maximum populated 200-member readiness 235ms, 201 denied; scoped practice 252 docs/255 keys/20ms; independent 600 foreign decoys 36 docs/38 keys/3ms, provisional official-job index one doc/key/0ms. All seven routes PASS. Database invariants unchanged by analytics, 37 preseeded synthetic executions and zero JudgeUsage. No claim of universal inference resistance beyond the documented fixed-snapshot threshold/complement policy; authorized individual/assessment-specific detail, explicit counts and other temporal/external knowledge remain separate limitations.

All disposable synthetic DBs removed. Remediation set `phase76qa` verified writable only at 127.0.0.1:27976; final admin/config/local only. Verified exact PID 33688, listener/executable and `.cache/phase76-remediation-mongo-fd88423c42f9418d90dcf32bd9e1de66`, no reparse points; stopped only owned process, port closed, exact directory absent. All temporary probes/logs removed. Zero live JDoodle, no Atlas, no real .env changes. Git whitespace and redacted credential checks PASS, 25 milestone paths (13 tracked modified, 12 existing untracked), HEAD `05f98b3`, zero staged, no unrelated files, commit, push, merge, PR or Milestone 7.7. Optional Desktop unverified. User approval and Git commit pending.

## Milestone 7.5 — Assessment scoring, finalization and results

December 27, 2026. Started from a clean `feature/phase-7-contests-and-coordinator` worktree at `5b0b664`, committed Milestone 7.4. Reviewed the approved plan and contracts and recorded the A–G implementation map in [ASSESSMENT_RESULTS.md](ASSESSMENT_RESULTS.md). Implemented full-problem-v1 scoring against authoritative immutable snapshot and submitted execution evidence, competition rank by score and individual elapsed time, immutable AssessmentResult records and indexes, shared JudgeGate-first finalization and release, ten scoped API routes, closed-finalized archive prerequisites, and dedicated Newman folders. Finalization materializes terminal attempts, settles expired job credit ownership through the existing queue and releases only unused holds. Pending jobs block finalization. Closed results persist without recalculation, duplicate audit events or rejudging. Student own historical release and current leaderboard eligibility are distinguished, preserving both prior F-01 fixes. No live mode, analytics, frontend or unrelated feature work.

| Final implementation verification | Actual result |
| --- | --- |
| Checkpoints A–G | PASS |
| New scoring unit and isolated integration cases | 18/18 unit + 20/20 integration (38 total) |
| Eleven-file focused backend | 271/271, 122.56 seconds |
| Full backend `--maxWorkers=1` | 672/672 across 33 files, 134.98 seconds |
| Selected strengthened security assertions after full run | 2/2 tests, 18 intentionally unselected, 6.71 seconds |
| Milestone 7.5 Newman | 35 requests, 195 assertions, 35 response scripts, 76 pre-request scripts, zero failed or pending |
| Milestone 7.4 Newman | 44 requests, 229 assertions, 44 response scripts, 70 pre-request scripts, zero failed or pending |
| Milestone 7.3 Newman | 42 requests, 196 assertions, 42 response scripts, 46 pre-request scripts, zero failed or pending |
| Milestone 7.2 Newman | 68 requests, 331 assertions, 68 response scripts, 73 pre-request scripts, zero failed or pending |
| Phase 6 Newman | 73 requests, 267 assertions, 73 response scripts, 74 pre-request scripts, zero failed or pending |
| Postman export validation | 368 requests, all ten Milestone 7.5 and prior routes/scripts |
| Prior frontend evidence reused | 101/101 tests, lint and production build passed, unaffected by backend-only changes |
| Git whitespace, credentials, scope | PASS |

Full count increased by 38 from 634. Initial 17 scoring and 13 result integration tests passed, expanded focused/full verification also passed, and the two existing new tests gained stronger NoSQL injection, foreign/anonymous role and stale-JWT checks after the full run. The selected tests passed with unchanged production behavior and test count. The final 7.5 Newman fixture verified one finalized/released assessment (version 4), one immutable snapshot, three frozen rosters/attempts/results/jobs with unique ownership and correct snapshot refs, scores 100/100/0, ranks 1/1/3, four assessment audits and result indexes. Six credits held at publication reconciled to five mock calls consumed plus one unused released. Four daily ledger records had zero reserved/uncertain; shared consumed 5 and student consumed 2/2/1. Roster and execution history remained unchanged by finalization/release. The leaderboard explain returned three rows and examined three. All earlier Newman fixture invariants passed again, and both 7.3 F-01 worker recovery and 7.4 F-01 historical participant classification cases passed freshly. Optional Desktop remains unverified, existing Newman DEP0176 warning remains non-blocking.

The verification-owned writable primary `phase75qa` (127.0.0.1:27975, PID 18984) used `.cache/phase75-mongo-2c501e4dd2cd41ed91910248ce1bcf65`. Initial and final database lists contained only admin, config and local, confirming all unique synthetic fixture databases removed. Verified the exact server-reported dbpath and direct-child path, listener PID and executable, stopped only the owned process, confirmed listener closed and removed only that directory. No real .env changes, zero live JDoodle credits and Atlas operations. The [implementation guide](ASSESSMENT_RESULTS.md) includes full criterion-by-criterion mapping, verification commands, security/evidence rules and file/cleanup details. No automatic commit, push, merge or PR.

**Implementation-ready PASS — 24/24 mandatory requirements, 6/6 approved Phase 7 plan gates, zero mandatory blockers.** Independent final acceptance audit and explicit user approval remain pending. Milestone 7.6 has not started.

### Independent final acceptance audit — December 27, 2026

**FAIL — 18/24 mandatory criteria, 5/6 approved Phase 7 plan gates.** Three medium and one low finding, zero critical/high. The implementation-ready result above remains historical evidence. Reviewed the approved rules, complete diff, existing verification and fresh isolated probes. The [independent Milestone 7.5 audit](MILESTONE_7_5_AUDIT.md) records the exact criterion decisions, reproduction and proposed focused remediation for each finding. No production code or test assertion changes during the audit.

| Finding | Actual independent reproduction | Severity |
| --- | --- | --- |
| 7.5-F-01, contradictory terminal evidence | In a disposable synthetic accepted two-case job, changed matchedCases from 2 to 1 while passedCases/comparedCases stayed 2 and verdict stayed accepted. Finalization returned 200 and persisted incomplete evidence with permittedVerdict accepted, rather than 409 for corrupt evidence. | Medium |
| 7.5-F-02, negative terminal reserve | In a separate genuinely settled synthetic job, injected private reserved -1 in place of 0. Finalization returned 200 and persisted 100 score despite the corrupt reservation. Shared and user ledgers stayed 0/2/0. | Medium |
| 7.5-F-03, historical own rank | After release, post-end revocation changed own returned rank from 1 to null although the explicit board release policy remained satisfied. Score 100 remained visible. Board access was correctly 403 and persisted/staff rank, historical participant classification, roster and ledgers were preserved. | Medium |
| 7.5-F-04, replay metadata | Finalize initially returned version 3 and release version 4. After archive version 5, identical replays both returned version 5 instead of their original committed transition versions, with original timestamps, count and single audit actions preserved. | Low |

The first two probes intentionally corrupted only synthetic persisted records to test the required fail-closed behavior. No client mechanism producing either corruption was demonstrated. Legitimate execution evidence, score/rank computation, scoped authorization, normal credit accounting, and atomic transaction behavior passed their reviewed scenarios.

| Fresh audit verification | Actual result |
| --- | --- |
| Targeted backend, six files | 119/119 (18 scoring unit, 20 result integration, 4 attempt unit, 45 attempt integration, 26 authoring integration, 6 analytics policy), 50.27s |
| Milestone 7.5 Newman | 35 requests / 195 assertions / 35 response scripts / 76 pre-request scripts, zero failed or pending |
| Export validator | 368 requests, all ten approved 7.5 routes and prior scripts |
| Independent multi-problem mixed outcomes | Known 100 incomplete before later acceptance, final 250/250, elapsed 300001 ms, no credit for sample, both ledgers 0 reserved/6 consumed/1 uncertain |
| Independent repeated accepted receipts and actual later-start ranking | Earliest accepted retained, one solved problem across 3 admissions, valid ranks 1 and 2 by 60s vs 120s, one-millisecond pure tie-group check and stable ID order |
| Authorization matrix | 10 anonymous 401s, 10 wrong-role 403s, 10 out-of-scope 404s, NoSQL operator body/query 400 |
| Finalization versus unsettled worker and duplicate terminal replay | Initial pending 409, concurrent settlement and finalization 200, duplicate terminal false, one result and each ledger 0/2/0 |
| Transaction retry after result insertion | Two audit insertion attempts with transient driver label, one committed audit and two valid unique results, no duplicate debit |
| 7.3 F-01 / 7.4 F-01 | Both PASS, independently tested actual worker future-window recovery (inactive hold 0, valid hold 2), post-end staff classification (not-started 2, withdrawn 0) and frozen roster unchanged |

The earlier 672/33 full backend tests, 271 focused tests, previous 7.4/7.3/7.2/Phase 6 Newman runs and prior frontend tests/lint/build remain valid for their exercised scenarios and were reused without unnecessary repetition. Manual Postman Desktop remains optional and unverified. No live activation or JDoodle calls, no Atlas operations, no real .env changes. Git whitespace and credential review passed on all 30 implementation files, previous Postman folders/environment entries unchanged, all 81 matching credential/fixture/ID/key variables blank, no unrelated paths or staged files.

The audit-owned `phase75audit` loopback replica at 127.0.0.1:27975 was verified writable, with only admin/config/local before and after all unique fixture and probe DBs were dropped. Verified the exact owner PID 21320 and path `.cache/phase75-audit-mongo-d1539d9b26234b4d9e474aaa40059926`, stopped only that process, confirmed listener closed and removed only the verified owned directory. Both temporary probe scripts were removed. No outstanding resource. Explicit focused remediation approval and re-audit are required before user acceptance or commit. No push, merge, PR or Milestone 7.6 implementation.

### Focused 7.5 remediation checkpoints — December 27, 2026

The user approved R1–R7 remediation of findings 7.5-F-01 through F-04, prioritizing R1–R6. The original failed audit is preserved. R1 red run reproduced all four failures before production changes (11 selected failures, 38 intentionally unselected). R2 corrected contradictory accepted evidence and passed 26 selected tests. R3 enforced exact terminal reservation/flight integrity before and after event settlement (eight invalid boundaries rejected, one focused real test passed). R4 separated own historical rank visibility from current board access (five focused cases passed). R5 recovered original committed operation versions from immutable scoped audit evidence (five focused cases passed). Production edits are limited to `scoring.js` and `results.js`. New/strengthened tests are in the existing two 7.5 suites. R6 combined focused suite passed 282/282 across 11 files in 47.33 seconds, including 25 scoring unit and 24 result integration cases and both prior F-01 fixes. R7 full verification and independent re-audit are complete. See [resumable remediation record](MILESTONE_7_5_AUDIT.md#focused-remediation-and-final-re-audit--december-27-2026) for exact evidence and safe ownership information.

Final independent HTTP probes returned 409 invalid_transition for contradictory accepted counters and negative terminal reservation, with zero results, pending state and unchanged accounting. Historical own rank remained 1 through revocation and archive while current leaderboard returned 403 and foreign owner 404. Finalize/release returned original versions 3/4 after archive 5, with unchanged result/roster/ledger and one audit per operation. Both earlier F-01 regressions passed.

## Milestone 7.4 — Assessment attempts, submissions and judging

December 26, 2026. Started on the clean `feature/phase-7-contests-and-coordinator` branch at `566ca2c` (committed, audited 7.3 with F-01 resolved). The user approved Milestone 7.4. Implemented the AssessmentAttempt collection and explicit indexes, immutable assessmentContext on existing Execution, all twelve approved discovery/attempt/workspace/execution/finish/participant routes, half-open server timing, frozen roster/current approval generation checks, role and owner scope, single globally active attempt, exact immutable snapshot digest verification and the existing mock judge. Publication, institutional changes, attempt and execution mutations retain JudgeGate-first transaction discipline. The worker transfers exact held credits to jobs, settles consumed/uncertain/unused units, returns unused credits only to still-active eligible attempts, and releases unallocated balances on closure. The F-01 rotating window sweep is preserved and bounded attempt expiry/inactivity recovery also covers fully allocated holds. All ordinary practice, revision/track/planner and analytics evidence excludes assessmentContext. No live activation, results, scoring, rankings, analytics or frontend implementation.

The [Milestone 7.4 implementation and verification guide](ASSESSMENT_PARTICIPATION.md) records the exact endpoint inventory, permissions, models/indexes, transaction ordering, accounting, checkpoint verification, all 20 mandatory and 9 approved plan acceptance gates, complete file inventory and safe cleanup.

### Actual automated verification

Created a new verification-owned MongoDB Community 8.0.38 single-node writable primary `phase74qa` on 127.0.0.1:27974 after verifying the port was unused. All backend and Newman database fixtures used unique disposable databases on this primary. Initial focused 23-test suite passed; expanded 212-test suite passed. The first full run was 618/619 because the existing analytics policy test expected the old exact match; strengthened its assertion to include the required assessmentContext-null guard. Subsequent full runs passed 620/620. Aligned internal controlled-clock test injection across admission and worker settlement, then added final distinct-key, revocation/suspension contention and inactive fully allocated recovery cases. The final full suite and final 7.4 Newman passed:

| Verification | Passed | Failed / skipped / pending |
| --- | ---: | ---: |
| Milestone 7.4 tests within full run | 39 (4 unit, 35 real isolated integration) | 0 |
| Expanded earlier focused eight-file assessment/institution/judge run | 212 | 0 |
| Full sequential backend, `--maxWorkers=1` | 624 across 31 files | 0 |
| Milestone 7.4 Newman | 44 requests, 229 assertions, 44 tests, 70 pre-request scripts | 0 |
| Milestone 7.3 Newman regression | 42 requests, 196 assertions, 42 tests, 46 pre-request scripts | 0 |
| Milestone 7.2 Newman regression | 68 requests, 331 assertions, 68 tests, 73 pre-request scripts | 0 |
| Phase 6 Newman regression | 73 requests, 267 assertions, 73 tests, 74 pre-request scripts | 0 |
| Postman export validation | 333 requests, all 12/13/23/25 corresponding routes | 0 |
| Prior frontend evidence reused | 101 frontend tests, lint and production build passed | 0 |
| Git whitespace, credential, artifact review | Passed | 0 |

Final full backend run took 102.32 seconds. The new tests are included in the full total alongside the prior 585; the focused run is a subset. No client or dependency changes, so the earlier verified frontend tests/lint/build were not rerun. The previously observed Monaco chunk-size and Newman DEP0176 warnings remain. Automated Newman uses actual HTTP authentication and a server-only synthetic clock with mock provider calls, no production test route. First runner attempt encountered MongoExpiredSessionError during initialization/cleanup; its known orphan contained only an empty batches collection and was removed on the verified disposable instance. Sequential index initialization recovered the runner.

The fresh 7.4 runner verified one assessment, one owned expired attempt with exact start/deadline/finish, one snapshot and one frozen roster; two distinct settled simulated jobs (one sample/one submission), receipt/admission/claim/completion ordering; initial hold 5, remaining 0; two ledgers each reserved 0, consumed 3, uncertain 0; two rate buckets, two assessment audits, no negative balances or duplicate jobs and three simulated calls. Actual explain used the unique assessment/student index, context attempt index and existing ordinary practice history index (one document examined for each; zero ordinary records returned). The prior 7.3/7.2/Phase 6 runner invariants passed again. F-01, hidden case protections, deadline, institutional races, provider failure and rollback tests passed. Manual Postman Desktop remains optional and unverified; no cause for the earlier import/auth issues is asserted.

All test and runner databases were removed. Before cleanup the verified replica set had only admin, config and local; exact verification-owned process PID 7688 and directory `.cache/phase74-mongo-542b3e520acf437d887280ee88b9b6f3` were checked, stopped and removed; port 27974 no longer listened. No unrelated data or Atlas operations, zero live JDoodle requests, no real .env or dependency changes, no commit/push/merge/PR.

**Implementation-ready PASS: 20/20 mandatory requirements and 9/9 exact approved Phase 7 plan gates.** No mandatory implementation blocker. Independent final acceptance audit and explicit user approval remain pending; Milestone 7.5 has not started.

### Independent final acceptance audit — December 26, 2026

**FAIL — 19/20 mandatory criteria, 9/9 approved Phase 7 plan criteria.** One medium-severity finding, no critical, high or low findings. The implementation-ready assessment above is historical evidence. The [independent Milestone 7.4 audit](MILESTONE_7_4_AUDIT.md) records the criterion-by-criterion decision, full repository review, independent probes and remediation proposal.

7.4-F-01 affects both authorized staff participant endpoints. In a synthetic published event with one unstarted frozen roster member, after the event ended and the worker released its hold, an admin revoked the member's institutional approval. The coordinator's not-started count changed from 1 to 0 and both coordinator/admin withdrawn filters returned 1. The stored withdrawal time and reason remained null, the returned status was withdrawn with null withdrawnAt, and the actual roster count and hold remained 1 and 0 respectively. `listParticipants` uses current ineligibility rather than the historic withdrawal fact for closed events. This violates the historical participant classification contract. No authorization or accounting bypass was demonstrated. The valid lifecycle transitions criterion fails. Focused remediation requires explicit user approval.

| Fresh independent audit verification | Actual result |
| --- | --- |
| Targeted backend, four files | 71/71 (4 attempt unit, 35 attempt integration, 26 authoring integration, 6 analytics policy), 24.79s |
| Milestone 7.4 Newman | 44 requests, 229 assertions, 44 response scripts, 70 pre-request scripts, zero failed or pending |
| Postman validator | 333 requests and all twelve approved 7.4 endpoints |
| Direct endpoint security matrix | 12 anonymous 401s, 12 wrong-role 403s, 10 foreign scope/ID 404s. NoSQL injection and mass assignment returned 400. |
| Transient transaction retry at exact deadline | `attempt_expired` after one insertion attempt and three clock reads. Zero jobs/counter writes, hold 5, both ledgers reserved 5. |
| Terminal settlement vs cancellation, duplicate callback | Cancellation 200, settlement true, duplicate false. Both ledgers 0 reserved / 1 consumed / 0 uncertain. |
| Concurrent deactivation and admission; worker claim vs cancellation | Deactivation won, admission and stale JWT 401, worker cancelled attempt and both ledgers zero. Previously admitted job claimed concurrently with cancellation settled with 2 consumed, 0 reserved/uncertain in both ledgers. |
| Historical participant classification | FAIL, 7.4-F-01 as described above |
| Milestone 7.3 F-01 worker recovery regression | PASS (seven fresh current/future/expired/rotation/concurrent/rollback cases within targeted run) |

The previously verified full backend 624/624, earlier 7.3/7.2/Phase 6 Newman, and prior frontend 101/101/lint/build results remain valid for their tested scenarios. No full regression was repeated. The prior analytics assertion change was confirmed to strengthen the exact official practice predicate with assessmentContext null. The earlier Newman MongoExpiredSessionError was addressed by sequential fixture index initialization and the fresh runner passed. Exact origin of the earlier session error and Desktop import/authentication issues remains unconfirmed. Optional Postman Desktop remains unverified. Production load and network-level unknown commit acknowledgement faults were not exercised.

The audit-owned writable replica `phase74audit` was verified on 127.0.0.1:27974, with unique test and probe databases all removed before shutdown. Only admin, config and local remained. Verified the exact audit-owned PID 33480 and directory `.cache/phase74-audit-mongo-f489e8203ef647cb9c9e945a51e1fdc2`, stopped the matching process, confirmed the listener closed and removed only that directory. Git review found no real .env, credential, frontend, dependency, or generated-artifact changes. No live JDoodle calls, Atlas operations, production code changes, commit, push, merge or PR. User acceptance and commit remain pending remediation and re-audit. Milestone 7.5 has not started.

### Focused 7.4-F-01 remediation and final re-audit — December 27, 2026

The user approved the focused historical classification fix. Before production changes, an independent isolated API reproduction showed both staff views changed from eligible/not-started 1/withdrawn 0 to withdrawn/not-started 0/withdrawn 1 after the event ended and membership was revoked. Stored withdrawal time/reason were null, frozen roster remained identical and both ledgers were zero after the worker released the five-credit hold. Two new exact/post-end regression cases failed as expected on the original implementation.

Changed only the participant reporting projection in `server/src/services/assessments/participation.js` to use the existing applicable `withdrawal` or persisted `withdrawnAt`. Current student authorization still uses live eligibility checks. Added ten isolated regression cases in `server/tests/assessmentAttemptIntegration.test.js` for historical boundaries, submitted and expired attempt/execution history, real upcoming and active withdrawal, repeat revocation/reapproval, deactivation, suspension, mixed-roster pagination, concurrent historical reads and worker recovery. The corrected independent API probe confirmed both staff views remain eligible with not-started 1 and withdrawn 0, historical roster/withdrawal/ledger records unchanged, and real active withdrawal continues to cancel the attempt and reject a new submission. No schema, route, ledger or provider logic changes were necessary.

| Verification after remediation | Actual result |
| --- | --- |
| New selected integration regressions | 10/10 PASS (35 intentionally unselected) |
| Nine-file focused backend suite | 233/233 PASS, 59.45 seconds |
| Full backend regression with `--maxWorkers=1` | 634/634 across 31 files, 107.99 seconds |
| Milestone 7.4 Newman | 44 requests, 229 assertions, 44 response scripts, 70 pre-request scripts, zero failed or pending |
| Milestone 7.3 Newman | 42 requests, 196 assertions, 42 response scripts, 46 pre-request scripts, zero failed or pending |
| Milestone 7.2 Newman | 68 requests, 331 assertions, 68 response scripts, 73 pre-request scripts, zero failed or pending |
| Postman export validation | 333 requests, all approved milestone routes and scripts |
| 7.3 F-01 actual worker recovery regression | PASS, all seven worker claim cases within focused and full suites |
| Independent original reproduction after fix and active withdrawal probe | PASS |

The backend count increased by ten from 624, and the three Newman runner invariants passed again. Postman exports and frontend source/dependencies were unchanged. Prior Phase 6 Newman 73/267 and frontend 101 tests/lint/build remain valid as unaffected verification evidence. The initial mixed-roster regression setup was corrected to specify the existing two-person participation limit, after which all ten new tests passed. Existing Newman DEP0176 and prior optional unverified Desktop follow-up remain. The [full final re-audit](MILESTONE_7_4_AUDIT.md#focused-remediation-and-final-re-audit--december-27-2026) records the original failure, before/after facts, each of the 20 mandatory and 9 plan gates, commands and cleanup.

The remediation-owned `phase74qa` loopback replica on port 27974 was verified writable, with only admin, config and local remaining after the unique synthetic fixture databases were dropped. Verified exact owned PID 24308 and path `.cache/phase74-remediation-mongo-fe8e7523105d4cdba4447bc4b2f19e8a`, waited for process exit, confirmed the listener closed and removed only the exact owned directory. Temporary probe script removed. Git whitespace and redacted credential review passed over 42 milestone files, with no staged, unexpected artifact, frontend, dependency or real .env paths and all 72 sensitive/fixture environment entries blank. Zero Atlas operations and zero live JDoodle credits. No commit, push, merge, PR or Milestone 7.5 work.

**Final re-audit PASS — 20/20 mandatory criteria, 9/9 approved plan criteria, 7.4-F-01 resolved. Zero remaining findings or mandatory blockers.** Ready for explicit user approval and commit. No user acceptance or Git commit has been marked completed.

## Milestone 7.3 — Assessment authoring and management

December 25, 2026. Started on a clean `feature/phase-7-contests-and-coordinator` worktree at `98a7102` (committed Milestone 7.2). The user approved Milestone 7.3. Checkpoint A reviewed the approved contracts and planned the models, routes, DTOs, institutional and problem coordination, shared credit ledger and lifecycle. Checkpoints B/C passed 22 focused tests; D/E passed 24 focused tests; F passed 73 combined assessment and institutional tests; G completed the final assessment suite, exported collection, isolated Newman and full regression.

Implemented Assessment, AssessmentProblemSnapshot and AssessmentRoster, their unique and scoped indexes, and assessment actions in the existing InstitutionalAudit. Coordinators create/update their own currently assigned active institution's drafts, preview capacity, publish, cancel and archive drafts. Administrators provide scoped oversight, cancellation and draft archival. Publication locks the judge gate, institution, eligible users and problem parents, reserves global/per-student capacity in JudgeUsage, captures the immutable revision and roster generations, advances the version, and writes the audit in one transaction. The institution revocation, suspension and batch removal/archive paths preserve frozen history and release unused holds where eligibility is lost. Expired holds are recovered in bounded transactions through existing mock admission/claim coordination.

All 13 approved routes (12 active and the conditional live capacity confirmation gate) are covered by the Assessment Management collection. Only nonproduction simulated publication is enabled. Verified and live output-based publication fail closed; live pilot confirmation remains separately approval-gated. Published/cancelled archival requires later finalization; draft archive is supported now. No student attempts, assessment execution, result/scoring/ranking, analytics, frontend source or dependency changes. [Implementation guide and verification report](ASSESSMENT_MANAGEMENT.md) includes API inventory, models, indexes, checkpoint and acceptance criteria, exact 42-request Postman sequence and guarded cleanup instructions.

### Actual automated and isolated verification

| Check | Passed | Failed / skipped / pending |
| --- | ---: | ---: |
| Final assessment unit tests | 19 | 0 |
| Final assessment isolated integration tests | 19 | 0 |
| Existing institutional tests | 38 | 0 |
| Full backend regression (includes all above) | 578 across 29 files, 167 integration | 0 |
| Milestone 7.3 Newman | 42 requests, 196 assertions, 42 test scripts, 46 pre-request scripts | 0 |
| Milestone 7.2 Newman | 68 requests, 331 assertions, 68 test scripts, 73 pre-request scripts | 0 |
| Phase 6 Newman | 73 requests, 267 assertions, 73 test scripts, 74 pre-request scripts | 0 |
| Postman export validation | 289 requests, all 13 Milestone 7.3, 23 Milestone 7.2 and 25 Phase 6 routes | 0 |
| Sequential frontend tests | 101 across 9 suites | 0 |
| Frontend lint and production build | Both passed | 0 |

Full backend regression used `npm.cmd --prefix server test -- --maxWorkers=1` with a disposable real writable MongoDB Community 8.0.38 replica-set primary (phase73qa) on loopback port 27973; elapsed 83.05 seconds. The sequential frontend command `node --test --test-concurrency=1 tests/*.test.js` ran from client and passed in 11.44 seconds. The prior 7.2 Windows Vite cache EPERM issue informed this test sequence. Newman DEP0176 and the existing 2,733.11 kB Monaco chunk-size warning remain.

The 7.3 runner verified four assessments (two archived drafts and two cancelled events), one reused immutable problem snapshot, two retained roster rows (six initial credits each, zero remaining), two zeroed credit ledgers, 13 audit events (11 assessment and two coordinator actions), zero executions and zero live provider requests. 7.2 Newman verified its prior institutional invariants; Phase 6 Newman retained four schedules, two immutable reviews, one enrollment, one plan, unchanged execution history and zero usage. All fixture databases were dropped. The verification-owned replica set had only admin, config and local remaining; its exact process was stopped, directory removed and port confirmed closed. The earlier 7.2 manual environment was outside this cleanup.

All mandatory implementation criteria and exact approved 7.3 plan gates passed, including atomic publication against concurrent problem edits, immutable private cases, deduplicated generation-bound rosters, current institutional authority, cross-parent denial, simultaneous capacity reservations, cancellation replay, uncertainty accounting, and audit-failure rollback. Automated HTTP synthetic authentication passed, and earlier 7.2 Postman Desktop authentication failures remain unconfirmed. Optional Desktop verification and the interactive fixture mode remain unverified. There was no live JDoodle or Atlas use, and no Git commit, push, merge or PR was created.

**Status: implementation-ready PASS, final acceptance audit and user approval pending.** Milestone 7.4 requires explicit approval.

### Final automated Postman verification — December 25, 2026

The user reported that an attempted Postman Desktop import did not show the Phase 7.3 variables. The exact cause remains unconfirmed. Checked the repository exports and confirmed 13 blank Phase 7.3 variables and the 42-request Assessment Management folder. Manual Desktop verification remains an optional, unverified follow-up.

Verified the existing disposable phase73qa single-node writable primary on 127.0.0.1:27973. No manual fixture API listener was observed and only admin, config and local databases remained before verification. With CODECAMPUS_TEST_MONGO_PORT set to 27973, reran `node server/tests/manual/phase73Postman.js`: 42/42 requests, 196/196 assertions, 42/42 test scripts and 46/46 pre-request scripts passed, with zero failures or pending results. The runner confirmed 4 assessments (2 archived drafts, 2 cancelled events), 1 immutable snapshot, 2 historical roster records each with holdInitial = 6 and holdRemaining = 0, 2 zeroed JudgeUsage ledgers, 13 institutional audits and zero executions. No live JDoodle requests. `node scripts/validate-postman.mjs` passed all 289 requests, including all 13 Milestone 7.3 routes. Both commands exited with code 0; Newman emitted its existing DEP0176 warning.

Post-run inspection of the same replica set confirmed only admin, config and local remained, demonstrating successful fixture cleanup. The user-owned disposable MongoDB instance is still running; the exact verified directory and guarded cleanup procedure are in the [final automated Postman report](ASSESSMENT_MANAGEMENT.md#final-automated-postman-verification--december-25-2026). No real .env changes, Atlas operations, frontend changes or full regression rerun were made.

**Final automated Postman verification: PASS.** Final acceptance audit and explicit approval remain pending.

### Independent final acceptance audit — December 25, 2026

Reviewed the approved contracts, all tracked/untracked milestone files, scoped HTTP permissions, frozen snapshots and rosters, JudgeGate and ledger integration, lifecycle transactions, database indexes, audit consistency, the prior automated results and Postman exports. The prior full backend 578/578, frontend 101/101, final Newman 42/42 requests and 196/196 assertions, all 11 fixture invariants, Phase 6 and 7.2 Newman regressions, lint/build and 289-request export validation remain valid for their exercised scenarios. No full suite rerun was needed. Fresh targeted probes on uniquely named disposable databases confirmed administrator publication denial (404 on admin path, 403 on coordinator path) and an archive/publication race (200 publish, 409 archive, one committed lifecycle audit, correct roster/snapshot and zeroed balances after cancellation).

The audit found one medium-severity material defect F-01 in `server/src/services/assessments/holds.js`: normal mock worker recovery selects current/older budget windows but omits future-window inactive-account holds. An isolated HTTP-published event two days ahead retained two credits and no withdrawal after a worker tick with its sole student inactive. Explicit recovery of the exact future window released both credits and recorded inactive-account withdrawal. The existing direct helper test therefore does not cover the worker recovery path. This falls short of the approved bounded current/future/expired hold recovery and ineligibility release contracts. No implementation changes were made.

**Final acceptance audit: FAIL.** 18/21 mandatory criteria passed; criteria 1, 6 and 7 fail due to the same finding. All 7 exact Phase 7 plan gates passed; the broader hold-recovery contract remains incomplete. The [full Milestone 7.3 audit](MILESTONE_7_3_AUDIT.md) records individual criteria, findings, proposed remediation, verification, file inventory and guarded cleanup. No critical, high or low severity findings were identified. The earlier implementation-ready summary remains historical evidence, superseded by this final acceptance recommendation.

The audit inspected 36 milestone files, found no matching credential patterns, unrelated modifications, frontend/dependency changes or generated artifacts; all exported credential/fixture values are blank. Both probes dropped their own databases. The verified user-owned phase73qa instance remains running on port 27973 with only admin, config and local, and its exact dbpath is documented in the audit. Manual Postman Desktop stays optional and unverified, with its import issue and earlier authentication cause unconfirmed. No live JDoodle, Atlas operation, real .env modification, commit, push, merge or PR occurred. Focused remediation and re-audit require authorization; Milestone 7.4 remains unstarted.

### F-01 focused remediation and final re-audit — December 25, 2026

The user approved focused remediation of the original medium-severity finding. Reproduced it before changing production code: the two-day future inactive student retained two credits and null withdrawal reason after the normal worker claim, while explicit future-window recovery correctly passed. The filtered red run had one failing worker-path test, one passing helper test and 24 intentionally unselected tests.

Modified only `server/src/services/assessments/holds.js`, `server/src/services/judge/queue.js` and `server/tests/assessmentIntegration.test.js` plus the three requested documentation files. The recovery probe checks the current mock window and one rotating noncurrent window (expired or future), using the existing partial positive-hold index. It advances through valid windows, wraps, and revalidates bounded releasable candidate IDs inside JudgeGate, keeping gate-free idle checks and exact conditional global/per-student ledger debits. No additional collections, indexes, scheduler or execution capabilities were introduced.

Seven added integration cases cover inactive and valid future holds, current and expired claims, bounded rotation across four future windows, concurrent cancellation/recovery and rollback on an inconsistent per-student ledger. They verify withdrawal reason, frozen identity, idempotence, nonnegative shared/user balances, preservation of consumed/uncertain credits and no needless gate writes. The independent re-audit published a new two-day future mock event and used the normal worker claim path with the student inactive. It released the two credits from each ledger, recorded inactive-account withdrawal, retained frozen identity and did not re-reserve after reactivation or repeated recovery. The noncurrent selector used the intended partial index (one key, zero documents examined, one result in the synthetic fixture).

| Verification after remediation | Passed | Failed / skipped / pending |
| --- | ---: | ---: |
| Assessment tests | 45 (19 unit, 26 integration) | 0 |
| Existing institutional tests | 38 | 0 |
| Judge unit and integration tests | 95 | 0 |
| Focused six-file regression (includes above) | 178 | 0 |
| Full backend regression, maxWorkers=1 (includes above) | 585 across 29 files | 0 |
| Fresh 7.3 Newman | 42 requests, 196 assertions, 42 tests, 46 pre-request scripts | 0 |
| Fresh 7.2 Newman | 68 requests, 331 assertions, 68 tests, 73 pre-request scripts | 0 |
| Fresh Phase 6 Newman | 73 requests, 267 assertions, 73 tests, 74 pre-request scripts | 0 |
| Postman export validation | 289 requests, all 13/23/25 corresponding routes | 0 |
| Independent audit probe and query plan | Passed | 0 |
| Git whitespace, credential and scope checks | Passed | 0 |

The focused run took 60.07 seconds; full backend took 144.63 seconds. All original 11 Milestone 7.3 Newman fixture invariants matched, including 4 assessments (2 archived drafts, 2 cancelled events), 1 snapshot, 2 historical rosters (holdInitial 6, holdRemaining 0), 2 zeroed ledgers, 13 audits, zero executions and zero live provider requests. All 7.2 and Phase 6 runner invariants passed again. Client source and dependencies are unchanged, so the prior 101/101 sequential frontend tests, lint and production build evidence was reused without rerunning those checks. The existing Newman DEP0176 and Monaco chunk-size warnings remain. Manual Desktop sign-off remains optional and unverified.

Verified all 37 working-tree files (19 modified, 18 untracked including audit); no credential patterns, real tracked environments, generated or unrelated paths, frontend/dependency changes or nonblank credential/fixture exports. The same verified user-owned phase73qa instance at port 27973 retains only admin, config and local, with all red, focused, regression, Newman and independent-probe fixture databases removed. The [audit report](MILESTONE_7_3_AUDIT.md#focused-remediation-and-final-re-audit--december-25-2026) documents both original failure and re-audit, plus exact safe cleanup instructions.

**Final re-audit PASS. F-01 resolved, 21/21 mandatory criteria and 7/7 approved plan criteria passed; no remaining audit findings or mandatory blockers.** Ready for user approval and commit. Zero live JDoodle requests and Atlas operations; no real .env changes, commit, push, merge, PR or Milestone 7.4 implementation.

## Milestone 7.2 — Institution, batch and student management

December 23, 2026. Started on `feature/phase-7-contests-and-coordinator` at `0faa2b2` (Milestone 7.1 planning commit). An existing working-tree modification to `server/tests/manual/phase6Postman.js` was preserved. The user approved 7.2. Verified the approved contracts and reused the existing Express, Mongoose, JWT, Zod, error handling, per-account throttling and MongoDB transaction patterns.

Implemented the five institutional collections (Institution, InstitutionMembership, Batch, BatchMembership, InstitutionalAudit) and optional private User coordination counter. Admin verifies institutions, decides approvals, assigns/revokes coordinator relationships and reads scoped audit/activity. Coordinators manage only their currently assigned active institution's batches and approved students. Students request membership and read their own membership/batches. Institutional approval generation and batch membership generation prevent stale batch access after revocation/reapproval. Institution coordination writes, user-level cap coordination, unique indexes, version filters and transactional audits protect consistency. The registration college name is unchanged profile text and ordinary practice continues independently.

All 23 approved 7.2 routes are mounted and documented. They include institution create/list/detail/update/suspend, assignments and revocation, membership requests and decisions, batch create/list/detail/update/archive, approved roster and membership create/remove/rejoin, own membership and batches, and audit/activity reads. No assessment models, timed attempts, grading changes, coordinator assessment analytics or frontend source changes were introduced. [Implementation guide, collection names, examples and exact 68-request Postman sequence](INSTITUTION_MANAGEMENT.md) · [Schema and permission matrix](PHASE_7_CONTRACTS.md).

### Automated and isolated regression verification

Used Node 24.14.0 and cached MongoDB Community 8.0.38. Started a disposable writable single-node replica set (phase72qa) at loopback port 27972. All integration suites checked writable replica-set primary and used their own synthetic databases. Provider traffic was disabled or injected, including existing judge regression fixtures.

| Check | Passed | Failed | Skipped / cancelled |
| --- | ---: | ---: | ---: |
| Initial focused institution policy/integration run | 33 | 0 | 0 |
| Full `npm.cmd --prefix server test -- --maxWorkers=1`, isolated port | 540 | 0 | 0 |
| Database integration subset of full run | 148 | 0 | 0 |
| New Milestone 7.2 tests included in full run | 38 (20 unit, 18 isolated) | 0 | 0 |
| `npm.cmd --prefix client test` | 101 | 0 | 0 |
| `npm.cmd --prefix client run lint` | 1 command | 0 | 0 |
| `npm.cmd --prefix client run build` | 1 command | 0 | 0 |
| `node scripts/validate-postman.mjs` | 247 requests, all 25 Phase 6 and 23 Milestone 7.2 routes | 0 | 0 |
| Milestone 7.2 Newman requests / assertions | 68 / 331 | 0 | 0 |
| Phase 6 Newman regression requests / assertions | 73 / 267 | 0 | 0 |

Full backend run completed in 74.62 seconds across 27 files. All prior 502 tests ran, including all prior 130 isolated integration cases. Client build retained the existing 2,733.11 kB Monaco chunk warning. Newman retained the existing DEP0176 deprecation warning. Frontend source was unchanged; the previous Phase 6 production browser verification remains available in [PHASE_6_AUDIT.md](PHASE_6_AUDIT.md).

### Security, transactions, and runtime evidence

Real database and HTTP tests covered role/authentication denial, profile-college independence, strict field and ObjectId validation, malicious query operators, no-store, pagination and rate bounds, reference/AISHE/name uniqueness, concurrent request/assignment replay, stale updates, caps across institutions, simultaneous approval near the 200-student limit, active batch and per-student batch limits, concurrent revocation versus assignment, inactive accounts and role changes, archived batches, reapproval generation, cross-institution list/detail/assignment/removal denial and sanitized projections. An injected audit-write failure rolled back batch creation. Indexed coordinator membership, institution batch and batch-student lookups each returned one fixture record with one document examined using the intended compound index; direct duplicate insertion failed the unique database constraint. The fixture proves indexed lookup shape and correctness, with future production scale measurements still needed.

Ran `node server/tests/manual/phase72Postman.js` against the real isolated API with synthetic logins. Health and readiness returned HTTP 200. All 68 requests, 331 assertions, 68 response scripts and 73 pre-request scripts passed with zero failed/pending results. Persisted facts: 2 institutions, 4 approved relationships after revocation/reapproval, 3 batches (1 archived), 2 retained batch memberships, 23 committed audit events, zero executions and zero judge usage rows. The Phase 6 Newman replay also passed 73 requests and 267 assertions with unchanged execution history, 4 schedules, 2 immutable reviews, 1 enrollment, 1 plan and zero usage entries. All disposable runner/test databases were dropped, leaving only admin, config and local. Stopped the verification-owned mongod and removed its generated data directory.

The implementation uses existing infrastructure only. No live JDoodle credits, development Atlas writes or index synchronization, data backfill, deployments, Git commits, pushes or merges were performed. Manual Postman Desktop verification on isolated synthetic data can follow the [exact sequence](INSTITUTION_MANAGEMENT.md#manual-postman-verification-sequence). Actual institutional affiliation verification remains administrator-controlled. Per-process HTTP throttles, retained audit/history growth and actual Atlas/hosting performance remain deployment considerations. No seed or migration is required for existing users. Explicit index creation occurs before approved institutional mutations following the existing project convention.

**Acceptance:** Milestone 7.2 passed the required isolated and regression verification, API/export checks, and documentation handoff. Milestone 7.3 is pending explicit user approval.

### Final acceptance audit — December 24, 2026

Reviewed the approved requirements/contracts, implementation and test coverage, worktree including untracked files, Postman runner/exports, database constraints, institutional isolation, authorization and transaction safety. The user confirmed 38/38 institutional tests, 540/540 backend tests across 27 files, 68/68 automated Postman requests, 331/331 assertions, 68/68 test scripts, 73/73 pre-request scripts, 247 validated export requests (all 23 milestone routes), 101/101 frontend tests, passed lint/build and the previously recorded database invariants. The audit reused this successful verification. Fresh checks were source, diff, credential-pattern/export and local artifact/process review, without rerunning tests or connecting to a database.

Earlier Postman Desktop authentication failures are user-reported; the exact cause and detailed response diagnostics remain unconfirmed. The automated isolated Newman runner passed actual HTTP synthetic logins and all assertions. Manual Desktop sign-off remains open. The reported Windows Vite cache EPERM error was followed by successful cache clearance and a sequential frontend run using `--test-concurrency=1` (101/101). This later user-confirmed result is separate from the previously recorded frontend run. No frontend functionality or test assertions changed.

All 20 mandatory implementation acceptance criteria passed, with zero failed criteria. The audit identified a separate manual environment still running (loopback MongoDB listener 27972, Node backend listener 5099) and an ignored generated Phase 7.2 data directory. The prior automated fixture cleanup remains recorded above. Process metadata did not establish the manual database's exact ownership/dbpath; the audit retained the live manual environment and provided guarded cleanup instructions. The pre-existing Phase 6 runner line-ending-only status was preserved. The 32 milestone file scan found no matching literal credential patterns, all exported secret and phase72 fixture values were blank, and no client/package/lockfile changes or tracked generated artifacts were identified.

**Final acceptance PASS.** The complete [Milestone 7.2 final audit](MILESTONE_7_2_AUDIT.md) records criterion-by-criterion status, actual verification counts, pending manual Desktop verification and safe cleanup instructions. Manual environment cleanup remains outstanding. Milestone 7.3 requires explicit approval.

## Milestone 7.1 — Phase 7 planning and baseline

December 23, 2026. Inspected the actual repository on `feature/phase-7-contests-and-coordinator` at starting HEAD `5eff71f` (clean worktree, Phase 6 merge). Reviewed existing architecture, schemas, API specs, roadmap, college directory and registration, current role checks, judge adapter/queue/ledger, practice analytics, Phase 6 evidence consumers and Windows-compatible tests and manual runners. The registration college field is a self-reported string and coordinator access is currently global-role dashboard access only. JDoodle ordinary execution supplies mixed output with unavailable success verification. The existing configured 20 shared and 10 per-student credit defaults are local bounds; actual provider entitlement and capacity require confirmation before any live pilot.

Created [PHASE_7_PLAN.md](PHASE_7_PLAN.md) and [PHASE_7_CONTRACTS.md](PHASE_7_CONTRACTS.md). They propose verified institutional relationships, scoped batches and a shared assessment domain, frozen eligibility and immutable problem revision snapshots, atomic attempt/deadline/submission rules, shared credit reservations and fail-closed execution mode gating, independent grading evidence, full-problem scoring/shared ranks, result release, coordinator analytics and protected UI routes. They include proposed field definitions, indexes, exact API routes/DTOs, permission matrix, transaction ordering, threat analysis and acceptance gates for 7.2–7.8. Approval decisions are listed in the plan. No Phase 7 production models, routes, pages, Postman requests or package changes were made.

### Fresh automated verification

Node 24.14.0, npm 11.9.0 and cached MongoDB Community 8.0.38. Built a disposable single-node writable replica set on loopback port 27971 (phase71qa). The suites used synthetic local databases and injected/mock/disabled provider responses. No test referenced development Atlas or actual provider credentials.

| Command | Passed | Failed | Skipped / cancelled | Outcome |
| --- | ---: | ---: | ---: | --- |
| `npm.cmd --prefix server test` with isolated port, first run | 495 | 7 | 0 | Six default 5-second test timeouts and one case-count assertion failure following a timeout; six files failed, 19 passed |
| `npm.cmd --prefix server test -- --maxWorkers=1` with fresh isolated port | 502 | 0 | 0 | All 25 files passed, including all 130 database integration tests, with unchanged assertions/timeouts |
| `npm.cmd --prefix client test` | 101 | 0 | 0 | All client tests passed |
| `npm.cmd --prefix client run lint` | 1 command | 0 | 0 | Passed |
| `npm.cmd --prefix client run build` | 1 command | 0 | 0 | Passed, existing Monaco 2,733.11 kB minified chunk warning |
| `node scripts/validate-postman.mjs` | 179 requests | 0 | 0 | Existing export, event scripts and all 25 Phase 6 routes validated |

The initial backend run exercised full parallel suites while other baseline commands were running. Reduced Vitest worker count on the fresh replica set resolved the observed failures without changing application/test code, test timeouts or assertions. All 502 tests executed in the passing run (100.64 seconds). The first run's seven failures remain recorded above.

Planning document checks passed for 14 local links/anchors, two JSON examples, 28 Markdown tables and whitespace. The final Git status contains exactly the two new planning documents and this progress update.

### Fresh isolated runtime verification

Ran `node server/tests/manual/phase6Postman.js` with a new disposable writable primary on port 27971. The real Express listener returned readiness HTTP 200. Phase 6 Newman finished 73 requests, 267 assertions, 73 response scripts and 74 pre-request scripts, all with zero failed or pending. The runner confirmed four revision schedules, two immutable review events, one enrollment, one plan, unchanged execution history and zero JudgeUsage records. The existing Newman DEP0176 file-system deprecation warning reappeared. Each verification-owned database process was stopped and its generated data directory removed after checking that only admin, config and local databases remained.

Phase 6 production browser and simulated-judge browser evidence from December 22 remains documented in [PHASE_6_AUDIT.md](PHASE_6_AUDIT.md); these browser scenarios were not rerun for the documentation-only planning milestone. Reproduce the isolated setup, Newman and browser runners using its instructions, substituting a free local port. The starter dataset was unchanged. No live JDoodle credits consumed, development Atlas mutations, deployments or Git commit/push/merge. Existing credential-dependent/manual checks remain tracked below.

**Milestone 7.1 status:** baseline and planning acceptance gates satisfied with fresh regression and isolated runtime evidence. Phase 7.2 requires explicit user approval of the proposed architecture and contracts. Phase 7 targets a small, bounded demonstration using the existing mock adapter. Independently verified college-scale live competition remains unsupported. Live output-based pilot activation must be separately approved and meet the proposed capacity policy.

## Milestone 6.8 — Final Phase 6 acceptance

Audited the approved contracts and each milestone on `feature/phase-6-smart-revision` at starting HEAD `eb70d89`, preserving the Milestone 6.7 working tree. The final acceptance gates passed. The roadmap now lists Focused preparation as available, and the Phase 6 collection covers all 25 routes with synthetic fixtures. Added backend cross-feature evidence and route authorization tests, a roadmap regression test, and reproducible Newman and simulated judge browser runners. No changes to production backend algorithms, schemas, indexes or dependencies were needed. [Complete audit, exact commands, feature acceptance, security, query measurements and capacity considerations](PHASE_6_AUDIT.md)

| Check | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Default backend test run | 372 | 0 | 130 |
| Isolated backend test run | 502 | 0 | 0 |
| Database integration tests included in isolated run | 130 | 0 | 0 |
| Client tests | 101 | 0 | 0 |
| Postman validation (all requests) | 179 | 0 | 0 |
| Phase 6 Newman requests | 73 | 0 | 0 |
| Phase 6 Newman assertions | 267 | 0 | 0 |
| Production Phase 6 browser groups | 18 | 0 | 0 |

Client lint and production build passed. The Monaco warning remains at 2,733.11 kB minified. The starter validator passed 30 problems, 210 sample/hidden outputs and 1,000 randomized comparisons. Both npm dependency advisory audits completed with zero vulnerabilities. The Newman fixture enforced the actual persisted 60-second cooldown and retained four schedules, two reviews, one enrollment and one plan with unchanged execution history and zero judge usage. Browser verification covered five viewport widths (320–1440 px), seven surfaces, zero browser exceptions, plus a separate simulated judge and Monaco regression. The focused integration performance run passed 66 tests and printed real query plans, with two additional audit integration tests covered by the final full run.

The disposable MongoDB Community 8.0.38 replica set used loopback port 27968. All fixture databases were dropped, the server retained only its three internal databases, and the audit-owned process and data directory were removed. All execution responses were synthetic or the judge was disabled. Live JDoodle credits consumed were zero. Development Atlas, live provider reliability and Postman Desktop import remain separate environment-dependent checks. No commit or push was made. Phase 7 and later require approval.

## Milestone 6.7 — React frontend integration

Implemented the four protected lazy student/admin routes, the shared Phase 6 components and authenticated API adapters, and the student dashboard/navigation additions using the established CodeCampus theme. No backend source, schemas, authentication behavior, grading/analytics algorithms or Postman exports changed. Work began on the clean `feature/phase-6-smart-revision` branch at `eb70d89`. [Frontend workflows, exact endpoint inventory, file map and testing](PHASE_6_FRONTEND.md)

### Sequential checkpoints

| Checkpoint | Implementation | Focused tests passed | Cumulative frontend passes | Status |
| --- | --- | ---: | ---: | --- |
| A | Shared adapters, protected routing, UI controls, cancellation and error normalization | 6 | 64 | Passed |
| B | Revision overview, queues, review dialog, history and reconciliation | 8 | 72 | Passed |
| C | Discovery, recommendations, enrollment actions and snapshot progress | 7 | 79 | Passed |
| D | Planner, preferences, timezone notices, refresh, suggestions and saved history | 8 | 87 | Passed |
| E | Admin track management, draft editor, problem picker, lifecycle preview and version conflicts | 9 | 96 | Passed |
| F | Dashboard summaries, localized retries and role-specific responsive navigation | 4 | 100 | Passed |
| G | Full automated regression, production Edge/Playwright real-API and responsive/accessibility audit | 42 new focused tests re-exercised | 100 | Passed |

All checkpoints report zero final failed or skipped frontend tests. Checkpoint B's initial lint run found a ref-parameter mutation naming issue and an impure render-time clock. The ref was named explicitly and deadline handling moved to a timer-backed hook; focused tests, lint and regression then passed. An initial Fast Refresh lint warning in Checkpoint E was eliminated by moving the unsaved-warning hook into its own file. The final frontend lint is clean.

### Automated regression

| Command | Verified current baseline | Final result |
| --- | --- | --- |
| `npm.cmd --prefix client test` | 58 passed | 100 passed, 0 failed/skipped |
| `npm.cmd --prefix client run lint` | Passed | Passed, no warnings |
| `npm.cmd --prefix client run build` | Passed | Passed, existing Monaco chunk-size warning |
| `npm.cmd --prefix server test`, integration port unset | 372 passed, 128 skipped | 372 passed, 128 skipped, 0 failed |
| `npm.cmd --prefix server test`, configured replica set | 500 passed, 0 skipped/failed | 500 passed in 25 files, 0 skipped/failed (128 database integration tests) |
| `node scripts/validate-postman.mjs` | 106 requests validated | 106 requests and scripts validated |

The isolated MongoDB Community 8.0.38 process bound to loopback port 27967 verified a writable primary. Every backend integration suite and the real-API production browser runner used their own disposable database. After cleanup the replica set contained only `admin`, `config`, `local`. The verification-owned process shut down normally and its disposable data directory was removed.

### Production browser and accessibility evidence

The tracked manual runner `client/tests/manual/phase6Browser.js` used the existing Playwright installation and headless Microsoft Edge against a production Vite preview, real Express app and the disposable primary, with disabled judge execution. The final expanded run passed all 18 reported groups with zero browser page exceptions or judge usage records. It exercised:

- Student login, the read-only dashboard with no planner generation, a conceptual review with duplicate-click suppression and an intentionally lost response followed by same-key successful replay, a real eligible official-practice review from synthetic recorded evidence, queue/history and manual reconciliation.
- Published discovery, enrollment/repeated enrollment, selecting and changing primary track, pause/resume/leave, target date changes, progress and archived curriculum retention.
- One plan issuance under the React application, explicit suggestion consent, a real stale-preference conflict, pending timezone change, an authoritative synthetic first completion, refresh after the persisted cooldown retaining that completion, saved-plan primary snapshot retention and history/goal rendering.
- Admin create, existing problem search/reference selection and duplicate prevention, stale-edit conflict preserving unsaved inputs, saved preview, publish, student discovery, revise/republish/archive and terminal lifecycle, with real authenticated HTTP.
- An injected daily-goal 503 left the existing Phase 5 analytics and other summaries usable, and localized retry recovered. Direct student navigation to the admin page was rejected. A held previous-account response was cancelled during logout and account switch; the fresh student showed no previous history/enrollment. Browser storage and page markup contained no token or private execution fixture strings.
- No horizontal page overflow at 320, 375, 768, 1024 and 1440 pixels on revisions, student tracks, study planner, admin track list, student dashboard, revision dialog and admin editor (35 surface/width checks). The dialogs fit the viewport, maintain keyboard focus and have visible focus outlines; Escape restored focus to the triggering control. Keyboard operation of the mobile navigation and labelled progress elements passed. Desktop/mobile screenshots are in the ignored `.cache/phase67-browser-evidence` directory. Existing reduced-motion styling remains in use. No axe-core installation was available, so the browser/manual semantic and keyboard checks provide the accessibility evidence.

### Performance, scope and remaining checks

The production build emitted separate JS bundles for revisions (12.85 kB), student tracks (7.06 kB), study plan (15.71 kB) and admin tracks (18.98 kB), plus shared Phase 6 assets. The existing Monaco warning (2,733.11 kB) remains. No package dependencies were added and no new planner requests run on unrelated pages. Requests are bounded and use existing resource cancellation; actual browser review and generation duplicate handling passed.

The review DTO has a problem ID but no title, so historical entries use known public queue labels where available and the identifier otherwise. The bounded primary overview lists the primary enrollment when it is present in the returned active page and links to enrollment management otherwise. The admin editor uses modal close/cancel confirmation and native before-unload warnings following existing conventions; SPA browser-history traversal still follows the existing router behavior. These are documented in the [frontend guide](PHASE_6_FRONTEND.md). Local browser checks cover representative workflows and viewport sizes. Atlas and manual Postman Desktop checks remain environment-specific. At the 6.7 checkpoint, approval for the final audit was still pending. The subsequent Milestone 6.8 results are recorded above.

The expected branch remained at `eb70d89`; all changes are available in the working tree without automatic commits, pushes, merges or pull requests. No production database changes or live JDoodle credits were consumed.

## Milestone 6.6 — Personalized daily study planner

Implemented optional private User practice preferences and calendar state, the DailyStudyPlan model, seven student preference/planner/goal routes, deterministic bounded allocation, explicit refresh and advisory adaptation. Current and historical goal calculations use canonical first-success terminal timestamps and explicit review events in saved UTC windows. Timezone updates preserve the current window and use a bridge for a repeated/backward date. Subsequent review ratings use the effective zone. [Implementation, methodology, setup and testing](STUDY_PLANNER.md)

### Sequential checkpoints and combined acceptance

| Checkpoint | Initial independently verified result | Final milestone tests (unit / integration) | Status |
| --- | --- | --- | --- |
| A (6.4) administrator tracks | 25 passed, full configured regression 461 passed | 26 (18 / 8) | Passed |
| B (6.5) enrollment/progress | 13 passed, full configured regression 474 passed | 14 (4 / 10) | Passed |
| C (6.6) planner | 22 initially passed; combined focused regression expanded to 64 passes | 24 (14 / 10) | Passed |

Final configured suite on disposable MongoDB Community 8.0.38 at loopback port 27965: 500 tests in 25 files, zero failed/skipped, including all 128 database integration checks. The 28 new integration tests passed together after the final audit additions. The 64 combined milestone tests include model bounds, exact route behavior, privacy, lifecycle/version conflicts, seed from the actual starter catalog, immutable snapshot protection, required/optional completion, missing references, recommendation bounds, timezone cutovers, daily evidence, refresh/displacement and advisory adaptation. All A and B tests passed again with the C regression. The frontend remains at its existing Phase 5 implementation.

| Command | Actual result |
| --- | --- |
| Baseline backend, port unset | 336 passed, 100 skipped, zero failed |
| Baseline backend, configured loopback | 436 passed, zero skipped/failed |
| `npm.cmd --prefix server test`, port unset | 372 passed, 128 skipped, zero failed |
| `npm.cmd --prefix server test`, configured loopback | 500 passed, zero skipped/failed |
| `npm.cmd --prefix client test` | 58 passed, zero skipped/failed |
| `npm.cmd --prefix client run lint` | Passed |
| `npm.cmd --prefix client run build` | Passed with existing Monaco large-chunk warning |
| `node scripts/validate-postman.mjs` | 106 existing requests and all scripts validated |
| `npm.cmd --prefix server run validate:problems` | 30 problems, 60 samples, 150 hidden outputs and 1,000 randomized reference comparisons verified |

### Runtime and security evidence

- A real loopback Express listener returned readiness HTTP 200, published track detail 200, enrollment 201, preferences 200, generation 201, goals 200 and history 200. The isolated judge usage collection stayed empty. Authentication reloads active accounts, strict student/admin role boundaries reject wrong roles, enrollment and plan reads use the authenticated owner's ID, and private responses carry no-store. Tests excluded hidden cases, solution/source material, coordination fields and private profile settings.
- Concurrent publication had one successful publication per version. An archive winning before the ordered problem lock produced two transaction abort commands (a write-conflict retry followed by publication validation rejection). The lifecycle transaction rolled back the track version/state. Duplicate enrollment converged with 201/200, one abort and two commit commands across 23 monitored commands. Concurrent primary selection retained one active pointer. Concurrent refresh had one successful compare-and-set and one stale 409, with three abort commands and one commit among 40 commands. These observed counts describe one run; retry counts may vary with interleaving.
- Preference changes use their own version and leave issued windows and refresh counters intact. Generation converged on one owner/local-date record. Verified pending replacement/cancellation, Kolkata midnight, leap/month/year boundaries, DST short/long days, large offset bridge and nonoverlapping windows. A solve at the bridge boundary appears once in history. Refresh preserved completed items, carried displaced evidence committed during refresh, kept the captured primary ID and enforced cooldown/cap. Paused primary selection and unpublished problem availability were checked again before selecting. No paid AI, additional dependencies or infrastructure, provider execution, or live Atlas write was involved.

### Performance evidence

The final focused integration run used representative synthetic local fixtures: 300 tracks and an 80-problem publication, 401 enrollments across two owners and 1,204 executions for track progress, 252 catalog problems, 244 revision schedules, 1,844 executions and 60 prior plans across two owners for planner checks. Timings are single local measurements, including network round trips over loopback.

| Operation | Observed index / keys / documents | Time or monitored commands |
| --- | --- | --- |
| Published/status-filtered list 20 | `status_1_title_1__id_1` / 20 / 20 | 0 ms query |
| Unfiltered admin list 20 | Collection scan + sort / 0 / 300 | 0 ms query |
| Publication references (80) | Existing problem ID lookup / 80 / 80 | 0 ms query; 37.15 ms HTTP, 6 commands including one ordered update batch and commit |
| New enrollment | Owner/track and catalog ID lookups | 28.46 ms HTTP, 11 commands including commit and progress read |
| Active enrollment list 20 | `studentId_1_status_1_enrolledAt_-1__id_-1` / 20 / 20 | 0 ms query |
| Canonical first-success for enrollment fixture | `userId_1_type_1_createdAt_-1__id_-1` / 604 / 604 | 13 ms query; 28.06 ms batched list/progress HTTP, 6 commands |
| Planner daily window resolution | In-process IANA calendar arithmetic | 0.65 ms, 0 database commands |
| Planner due candidate query | `studentId_1_nextReviewAt_1__id_1` / 124 / 124 | 20 ms; candidate output capped at 100 |
| Planner first-completion aggregation | `userId_1_type_1_createdAt_-1__id_-1` / 964 / 964 | 17 ms |
| Phase 5 assessment and candidate ranking | Existing analytics queries | 43.30 ms, 4 assessment commands; 0.52 ms ranking, 0 extra commands |
| Primary curriculum lookup | Enrollment ID and owner | 2.10 ms, 1 command |
| Plan history 20 | `studentId_1_localDate_1` / 20 / 20 | 0 ms query |
| Daily plan generation | Combined queries and transaction | 189.78 ms, 26 commands including cursor getMore and commit |
| Daily plan and goal progress | Batched events and bounded references | 41.81 ms, 9 commands including getMore |
| Daily plan refresh | Combined queries and transaction | 174.59 ms, 26 commands including cursor getMore and commit |

The unfiltered admin sort and owner lifetime completion aggregations scan matching records; exact due counts may inspect more schedules than the ranked candidate cap. No extra browse or execution indexes were added without evidence. Local query timings do not establish Atlas Free throughput or large-scale capacity. The deployed environment still needs its own load measurement and manual verification. The approved placement seed remains an explicit user-run command against the intended development database. Existing Postman exports were validated; the new Phase 6 Postman folder and React pages belong to 6.7–6.8. The disposable server reported only `admin`, `config`, and `local` databases after the suite cleanup, then shut down and its verification-owned data directory was removed. The branch stayed `feature/phase-6-smart-revision` at `9b412ba`, with worktree changes uncommitted and no tracked frontend changes, new commits, push, merge or pull request.

### Acceptance status

| Scope | Status |
| --- | --- |
| Track schema/indexes, admin lifecycle, transactional publication, seed dry-run/idempotency, RBAC | Passed |
| Enrollment schema/indexes, discovery, immutable snapshot, primary pointer, pause/resume/leave, analytics, recommendations | Passed |
| Preferences/versions, timezone transition, daily plan/embedded targets, idempotent generation, bounded refresh/displaced evidence, adaptive suggestions | Passed |
| Regression, isolated database, frontend tests, lint, build, Postman validation and starter reference checks | Passed |
| Atlas-specific load, live Atlas seeding, manual Postman Desktop | Not verified; environment-specific |
| Milestone 6.7 frontend screens and Milestone 6.8 final Phase 6 audit | Pending approval |

## Milestone 6.5 — Student placement enrollment and progress

Implemented discovery, immutable curriculum snapshots, idempotent enrollment, pause/resume/leave and private primary selection. Progress uses the Milestone 6.2 first-success aggregation and preserves archived credit, with required and optional counts computed separately. Ranking uses one Phase 5 assessment, available unfinished curriculum problems, explicit interests, time and primary workload. [Implementation details](PLACEMENT_TRACKS.md)

Focused run: 13 passed (4 recommendation tests and 9 isolated enrollment integration tests), zero failed/skipped. The initial immutability check found Mongoose allowed a nested dot-path update despite the immutable parent. Added a model guard and verified the update is rejected. Full configured regression: 474 passed in 23 files, zero failed or skipped, including all 6.4 tests and Phase 5 analytics tests. Concurrent enrollments converged on one snapshot; an injected archive winning before the track lock prevented enrollment. Parallel primary selections left one pointer, and pause/leave cleared it. The active enrollment query used `studentId_1_status_1_enrolledAt_-1__id_-1` (1 key/document, 0 ms); enrollment HTTP took 19.84 ms with 11 monitored MongoDB commands including authentication, commit and progress reads. This is a small local fixture. Atlas-specific measurements remain pending. Checkpoint B passed.

## Milestone 6.4 — Administrator placement tracks

Implemented the bounded PlacementTrack model, draft editing, publish/revise/archive transitions, admin list/preview, and explicit DSA Foundations seed. Publication uses a snapshot/majority transaction and conditional problem writes in deterministic ID order. The internal coordination counter does not change the judge revision. The track has unique slug and status/title/ID indexes. See [implementation and setup](PLACEMENT_TRACKS.md).

Baseline on the expected feature branch (HEAD `9b412ba`): 336 backend tests passed and 100 skipped without an integration port; all 436 passed with disposable loopback primary port 27965. Checkpoint A focused run: 25 passed (18 schema/validation and 7 isolated integration), zero failed or skipped. Full configured backend regression: 461 passed in 21 files, zero failed or skipped. The first focused run exposed the expected 10-mutation limiter in a lifecycle test; the corrected test explicitly checks 429 and exercises the remaining transition with an independent app instance. The isolated 300-track fixture used `status_1_title_1__id_1` for a 20-row published query (20 keys and documents examined, 0 ms reported). This is a local measurement. Concurrent publication and injected archival-before-lock tests passed. Dry-run preserved both track and problem records, repeated seeding preserved admin edits, and response checks excluded private problem data. No Atlas or provider calls were made. Checkpoint A passed.

## Milestone 6.3 — Revision reviews and smart queues

Implemented on `feature/phase-6-smart-revision`, preserving the existing planning and Milestone 6.2 worktree changes. Added the immutable RevisionReview model, four approved indexes, explicit rating transition, snapshot/majority review transaction, owner-key fingerprint and replay, eligible official evidence checks, paginated schedule and history APIs, overview, and deterministic priority ranking using the approved Phase 5 topic assessment. The reconciliation route and worker initialization retain their established behavior. The review/list/overview/history screens remain future client work. [Implementation details, file map, API examples and testing](REVISION_REVIEWS.md)

### Automated verification

| Command | Actual result |
| --- | --- |
| `npm.cmd --prefix server test`, integration port unset | 336 passed, 100 skipped, zero failed. |
| `npm.cmd --prefix server test -- tests/revisionReview.test.js tests/revisionReviewIntegration.test.js --disableConsoleIntercept` with disposable replica-set port 27964 | 69 passed, zero failed/skipped (46 new unit and 23 integration tests). |
| `npm.cmd --prefix server test` with `CODECAMPUS_TEST_MONGO_PORT=27964` | 436 passed in 19 files, zero failed or skipped, including all 100 database checks. |
| `npm.cmd --prefix client test` | 58 passed, zero failed or skipped. |
| `npm.cmd --prefix client run lint` and `npm.cmd --prefix client run build` | Passed, with the existing Monaco chunk-size warning. |
| `node scripts/validate-postman.mjs` | Validated all 106 existing requests and scripts. |

The default skips are the prior 77 database checks and the 23 new review integration tests. The configured suites verified a new writable primary on a disposable loopback replica-set process, used isolated generated databases and cleaned them up. All prior Phase 1–5 and Milestone 6.2 regression checks passed. Frontend, dependency manifests/lockfiles, Postman exports and the judge worker were unchanged during this milestone.

### Runtime, security and transaction evidence

- A real Express listener returned readiness 200. Authenticated review returned 201 and the overview, list and history reads returned 200 with the judge disabled. The accepted submission initializer retained the reviewed schedule's updated state and produced no extra review. JudgeUsage remained empty.
- The isolated transaction tests observed exactly one saved event and version increment for repeated keys, one winner for different keys sharing a version, and one winner for a reused key across schedules. They verified archive-safe idempotency replay, same-key payload conflicts, immutable model operations, and the actual three unique constraints.
- Fault injection before and after the event insert and schedule update rolled back both writes. Injected commit failure left neither write. A simulated lost response after actual commit persisted both writes; the caller's retry returned 200 with the original event. A synthetic UnknownTransactionCommitResult label triggered driver commit retry and kept a single event and version advance.
- Official-practice tests used eligible verified and output-based successes and qualifying unsuccessful evidence with Again. Foreign and mismatched submissions returned 404; temporary/custom, mock, incomplete, infrastructure, cancelled and quota failures returned 400. Old-cycle and old-problem-revision evidence returned 409. Reused evidence was rejected and the partial unique index prevented repeat funding.
- Queue tests checked available/overdue/today/upcoming/unavailable classifications, due-now reviewability, stable ID ties, page boundaries, ten-item upcoming preview, distinct daily review counts with official precedence and Again overlap, archived history visibility and no sensitive fields. Recommendation tests used one Phase 5 assessment, fallback without fabricated weakness, and the remaining default three-review cap.
- JWT student-role, active account, two-student isolation, strict query/params/body validation and key handling, private caching, sanitized failure logging, independent read/review/reconciliation limits, and private DTO fields passed. No provider requests or live JDoodle credits were used.

### Performance evidence

The disposable fixture contained 2,400 schedules and 2,400 reviews split equally among two students. The candidate query used the student/due/ID index and examined 224 keys/documents for the bounded candidate set (34 ms). The exact-count due list used that index and examined 1,200 keys/documents (381 ms). The actual exact-count history and problem-filtered history aggregations both used the student/review-time/ID index and examined 1,200 keys/documents (8 ms and 6 ms). The overview made nine database commands and completed in 420 ms. Five concurrent HTTP reviews across two schedules completed in 178 ms with two persisted events; the monitored commands included 36 finds, five insert attempts, two schedule updates, four commit commands and four abort commands. These are local fixture measurements, with exact counts requiring owner-scoped scans and catalog joins. The existing history index was adequate on this fixture; additional owner/problem/time indexing and larger-scale workload measurement remain reviewable when justified.

### Acceptance checklist

| Criterion | Status and evidence |
| --- | --- |
| RevisionReview model and required indexes | Passed — field validation and actual collection/index inspection. |
| Immutable history | Passed — model update/delete guarded; no history edit/delete HTTP routes. |
| Transactional schedule/history changes | Passed — failure injection at each write, commit failure and uncertain commit retry. |
| No duplicate review events | Passed — owner/key, schedule/version and partial linked submission uniqueness and races. |
| Again/Hard/Good/Easy, review and lapse counters | Passed — deterministic unit and isolated rating tests. |
| Calendar-day due dates | Passed — Kolkata, month/year/leap and DST tests; actual review clock used. |
| Future/unavailable review prevention | Passed — 409 and preserved state. |
| Repeated Accepted stays insert-only | Passed — isolated review then initialization plus full Milestone 6.2 worker regression. |
| Overview, list, history and review endpoints | Passed — isolated HTTP and live loopback listener. |
| Reconciliation contract and approved response shapes | Passed — existing suite and explicit DTO/pagination/privacy tests. |
| Authentication, student RBAC and ownership | Passed — anonymous, inactive and wrong roles rejected; foreign schedule, submission and history inaccessible. |
| Strict Zod and rate limiting | Passed — invalid bodies/queries/IDs/duplicate scalar/header and independent per-student limiter checks. |
| Idempotency and version conflicts | Passed — exact 200 replay, changed 409 request, parallel winner, stale version and committed lost response. |
| Official linked evidence validated | Passed — success/failure distinction, eligibility, owner/problem/current revision/cycle and reuse tests. |
| Sensitive data excluded | Passed — response allowlists and sanitized error checks. |
| Unit, rollback, concurrency, idempotency, evidence, queue and history privacy tests | Passed — all 69 new checks. |
| Existing Phase 1–5 and Milestone 6.2 regressions | Passed — 436 full backend passes. |
| Frontend tests, lint, build and Postman validation | Passed — results above. |
| Zero live JDoodle credits | Passed — provider disabled and synthetic official records in review tests. |
| Milestone boundaries | Passed — no track/enrollment, daily plan/goal/preferences implementation, new client pages, or unrelated judge changes. |
| Git safety | Passed — working branch preserved, no automatic commit or push. |

### Remaining environment-specific checks

Atlas and manual Postman Desktop checks remain separate from the isolated runtime evidence. The overview uses the default three-review recommendation cap and returns null reviewGoal until preferences exist. An unswept account's marker status is derived read-only from its eligible history. The available due-date query is bounded, while exact counts and filtered history may inspect more of the owner's records. Transaction retries use the driver's bounded commit-recovery behavior, so ambiguous responses can take longer than a normal review. Retry using the original key. No real user data, live judge calls or external services were used in the audit. Milestone 6.4 awaits approval for PlacementTrack and admin management. Enrollment/progress, goals/planner, frontend integration and the final audit remain later milestones.

## Milestone 6.2 — Spaced repetition engine

Implemented on `feature/phase-6-smart-revision` whose HEAD remains the local Phase 5 merge `1dae869`. Preserved the preceding planning documentation. The revision policy and calendar helper support the seven approved calendar-day intervals and future pure rating transitions. The schedule model has the two approved indexes and immutable origin fields. The initializer reads Phase 5 eligible official successes and selects the earliest terminal completion, after the worker has committed verdicts and credits. A unique owner/problem upsert initializes new schedules while preserving all preexisting fields. Historical recovery uses owner-scoped, 100-candidate pages, canonical first-success aggregation, batched catalog checks and a private versioned User checkpoint. The sole implemented Phase 6 route is `POST /api/v1/student/revisions/reconcile`. [Engine, file map, commands and manual instructions](REVISION_ENGINE.md)

### Automated verification

| Command | Actual result |
| --- | --- |
| `npm.cmd --prefix server test`, integration port unset | 290 passed, 77 skipped, 0 failed (52 new policy/schema/query tests). |
| `npm.cmd --prefix server test -- tests/revisionPolicy.test.js tests/revisionIntegration.test.js --disableConsoleIntercept` with disposable replica-set port 27963 | 67 passed, 0 skipped or failed (52 unit and 15 integration tests). |
| `npm.cmd --prefix server test` with `CODECAMPUS_TEST_MONGO_PORT=27963` | 367 passed across 17 files, 0 skipped or failed; all 77 integration checks exercised. |
| `npm.cmd --prefix client test` | 58 passed, 0 skipped or failed. |
| `npm.cmd --prefix client run lint` | Passed. |
| `npm.cmd --prefix client run build` | Passed, existing Monaco chunk-size warning remains. |
| `node scripts/validate-postman.mjs` | All 106 existing requests and scripts validated. |

The 77 default skips are the prior 62 database checks and the 15 new tests in `revisionIntegration.test.js`. The focused and full suites used a disposable MongoDB Community 8.0.38 replica set bound to loopback, checked a real writable primary and created independent databases. The verification-owned process was stopped. Existing frontend and Postman export files remain unchanged.

### Runtime, security and performance evidence

- A real Express HTTP listener returned readiness 200 and a successful authenticated reconciliation response with the judge disabled. Execution count and judge usage records did not change during that HTTP verification. Supertest also rejected anonymous, disabled-account, coordinator and administrator access, unknown body/query fields and rate-limit overflow, and checked two students' ownership boundaries and private response/profile fields.
- Isolated worker tests exercised post-commit revision initialization with simulated provider responses. An injected bulk-write failure observed the already completed output-based verdict and settled credit counters. The worker returned success, sanitized its warning, and reconciliation restored the missing schedule while preserving accounting. Repeat successful submissions preserved all schedule fields. Mock acceptance and a simulated unsuccessful JDoodle-profile submission did not create schedules.
- Actual indexes enforced uniqueness and the model protected immutable origin fields. The 101-item history required a second call even with tied creation timestamps. Parallel calls converged without skipping, and a partially successful batch recovered by replaying its old cursor. Reconciliation retained already initialized schedules and recovered late and republished records on a later sweep. Unavailable, missing, and non-Java problem references did not create new schedules. A backdated completion logged only a schedule ID and preserved its origin.
- Local measurement with 2,000 owned and 3,000 unrelated executions used `userId_1_type_1_createdAt_-1__id_-1` for the candidate query (100 keys, 100 documents, 62 ms), and `userId_1_countsForProgress_1_problemId_1` for canonical grouping (1,822 keys, 1,820 documents, 57 ms). A 100-candidate reconciliation batch made eight database commands and took 238 ms in the focused test with command monitoring. The canonical aggregation examines matching repeated completions, and sparse histories may require more index scanning. These are local fixture measurements. No new execution index or infrastructure dependency was introduced.

### Acceptance checklist

| Criterion | Status and evidence |
| --- | --- |
| Revision policy and calendar helpers | Passed. Interval, boundary, calendar, DST gap/fold and legacy Kolkata tests. |
| RevisionSchedule model and required indexes | Passed. Schema validation, actual two indexes, unique constraint and immutable origin checked. |
| Eligible first completion selection | Passed. Verified and output-based successes, excluded verdicts, timestamps and stable ties. |
| First success initializes one schedule | Passed. Isolated schedule creation and real worker flow. |
| Repeated success cannot reset/duplicate | Passed. Concurrent initialization, repeated worker success and preserved advanced state. |
| Post-commit hook | Passed. Initialization observes terminal result and settled credits. |
| Scheduling failure preserves verdict/credits | Passed. Failure injection and subsequent recovery. |
| Historical reconciliation and batch cap | Passed. First completion backfill, bounded 101-candidate fixture, late-result and availability recovery. |
| Interrupted reconciliation resumes | Passed. Partial batch write failure retained the checkpoint and retried remaining insert. |
| Existing schedules preserved | Passed. Advanced state, archived problem, earlier historical completion and repeats. |
| Authentication, role and ownership | Passed. JWT, active user, wrong roles, owner-scoped two-student data. |
| Strict validation and rate limiting | Passed. Empty JSON/query contract and per-student 429 tests. |
| Bounded database operations and concurrency | Passed. Bounded projections, deadline, unique constraint, parallel HTTP and measured queries. |
| Sensitive data excluded | Passed. Response field allowlist, private marker, sanitized failure and discrepancy logs. |
| Scheduling and eligibility unit tests | Passed. 52 new unit tests plus actual exclusion integration scenario. |
| MongoDB, worker and reconciliation integration tests | Passed. All 77 database checks, including 15 new integration tests. |
| Backend regression, frontend tests, lint, build, Postman validation | Passed. Counts and commands above. |
| Zero live JDoodle credits | Passed. Isolated synthetic records, injected provider responses and disabled-provider live HTTP test. |
| Progress, architecture, schema, API, tests and limitations documented | Passed. Documentation validation checked 29 Phase 6 links/anchors and new-file whitespace. [Implementation guide](REVISION_ENGINE.md) and linked specification updates. |
| Milestone 6.3 untouched | Passed. Review history collection and review/list/overview routes remain future scope; no new frontend feature. |

### Remaining environment-specific checks

The development Atlas database, live JDoodle reliability, and Postman Desktop manual run remain separate from this isolated verification. The user controls any reconciliation invocation against their existing accounts. Initial scheduling uses the Kolkata default, and new sweeps are delayed five minutes after caught-up status. The model initializes its indexes before writes and availability is checked on initialization; Milestone 6.3 will recheck availability when reading due tasks and explicitly changing schedules. Current rating rules are pure calculations only. Milestone 6.3 requires approval to add review/history storage, due queue/ranking and the explicit review transaction and API. No commit or push was performed.

## Milestone 6.1 — Phase 6 planning and baseline

Verified that `feature/phase-6-smart-revision` started clean, matched local `main` at `1dae869`, and contained Phase 5 commit `6d68fd2`. Reviewed documentation, auth and role boundaries, problem and execution schemas, completion derivation, analytics and recommendations, dashboard routes, test fixtures, and Postman exports. No Phase 6 application code was present or added. [Proposal, milestones, and repeatable checks](PHASE_6_PLAN.md)

### Automated checks

| Command | Actual result |
| --- | --- |
| `npm.cmd --prefix server test`, integration port unset | 238 passed, 0 failed, 62 skipped. |
| `npm.cmd --prefix server test` with `CODECAMPUS_TEST_MONGO_PORT=27961` | 300 passed, 0 failed, 0 skipped, including all 62 integration tests. |
| `npm.cmd --prefix client test` | 58 passed, 0 failed, 0 skipped. |
| `npm.cmd --prefix client run lint` | Passed. |
| `npm.cmd --prefix client run build` | Passed. The existing Monaco chunk-size warning remains. |
| `node scripts/validate-postman.mjs` | Validated 106 requests and all pre-request and response scripts. |

### Runtime evidence

The database run confirmed a writable MongoDB Community 8.0.38 replica-set primary on `127.0.0.1:27961` and exercised HTTP handlers through the existing isolated integration suites.

A second disposable replica set on `127.0.0.1:27962` backed a real Express HTTP listener. Health and readiness both returned HTTP 200. The **Phase 5 • Student Analytics** Newman folder passed all 21 requests and 75 assertions using synthetic student and coordinator sign-ins. The cached Newman runner emitted a Node `DEP0176` warning. Judge usage and execution document counts stayed the same with the judge disabled. Both verification-owned MongoDB processes were stopped. The Phase 5 final audit below records the prior production browser evidence, which was not repeated for this documentation milestone.

### Credential-dependent checks

Development Atlas, live JDoodle, and Postman Desktop checks remain separate from this baseline. Review the scheduling, curriculum versioning, calendar window, and refresh choices in the proposal before approving Milestone 6.2.

### Milestone 6.1 architecture detail follow-up — December 18, 2026

Extended the design with typed fields, required/default values, indexes, lifecycle, ownership and retention for all five requested record types (including the daily goal embedded in the daily plan). Added proposed endpoint payloads, responses, validation, permissions and error examples, clarified successful/failed/skipped reviews, and documented deterministic plan selection and implementation prerequisites. [Architecture and acceptance checklist](PHASE_6_PLAN.md#milestone-61-acceptance) · [Detailed contracts](PHASE_6_CONTRACTS.md)

**Automated rechecks** from the existing branch with the isolated port unset produced 238 backend passes, 62 skips and zero failures, plus 58 frontend passes and zero failures. Client lint and production build passed (existing Monaco chunk-size warning). The Postman validator passed all 106 requests and scripts. Documentation checks passed for 16 Phase 6 links/anchors, four JSON example payloads, the Kolkata scheduling example, and whitespace. The preceding isolated baseline retains its independently recorded 300 passing tests, 21 Newman requests and 75 assertions.

**Scope and runtime checks** — only documentation is changed relative to the Phase 5 merge. Application sources, tests, package manifests/lockfiles, and Postman export files match HEAD. No database connection, migration, seed, provider execution, or credential-dependent check was performed during this follow-up. No new dependency, commit or push. Milestone 6.2 remains pending approval.

## Phase 5 final audit — Milestone 5.8

The student dashboard, difficulty progress, topic analytics, weakness analysis, recommendations, activity calendar, streaks, trends, verdicts, readiness, and recent submissions passed the final audit. Milestones 5.4–5.7 also had user-reported manual verification. The final pass evaluated the existing implementation on `feature/phase-5-student-analytics` before merge.

### Findings fixed

- A readiness score just below a band could round into the next band on screen. The overview card and the readiness detail now use the same band-safe display value. The raw weighted score still determines the band.
- The Phase 4 rate-limit regression test depended on two requests landing in the same real minute. It now pins the application clock for that test and restores it without changing the judge or rate limiter. [Vitest system time API](https://vitest.dev/api/vi.html#vi-setsystemtime)

### Automated verification

| Command or check | Actual result |
| --- | --- |
| Baseline `npm.cmd --prefix server test` | 237 passed, 62 skipped, 0 failed |
| Final server test without the integration port | 238 passed, 62 skipped, 0 failed |
| Final server test with `CODECAMPUS_TEST_MONGO_PORT=27960` | 300 passed, 0 skipped, 0 failed on a disposable MongoDB 8.0 replica set |
| `npm.cmd --prefix client test` | 58 passed, 0 skipped, 0 failed |
| `npm.cmd --prefix client run lint` and `npm.cmd --prefix client run build` | Passed. Vite retained the existing Monaco size warning. |
| `node scripts/validate-postman.mjs` | 106 requests and scripts passed the export checks. |
| `npm audit` on the server and client lockfiles | Zero known advisories reported in either tree at audit time. |

The 62 default skips are 13 problem, 36 judge, and 13 analytics integration tests. The suite guards require a supplied loopback replica-set primary and create separate disposable databases. [Exact PowerShell steps](ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites)

### Runtime and security verification

- Express readiness returned HTTP 200 on the actual disposable replica set. Live HTTP checks exercised registration, login, refresh rotation, logout, and rejection of the revoked refresh cookie. The suites passed admin problem and test-case management, role changes, library and submission history, concurrent claims and reservations, duplicate requests, and credit accounting.
- Production Edge checked 320–1440 px layouts, the activity calendar and keyboard controls, trend windows, topic feedback, recommendation and submission links, first-completion updates, and loading, empty and partial-failure states. It also passed a delayed response during sign-out and switching accounts, a coordinator route restriction, and session restoration after reload. Newman passed all 21 Phase 5 requests and 75 assertions.
- A separate Edge run exercised Monaco, sample and custom runs, inferred diagnostics, seven-case output-based acceptance and mismatch, protected submission details, the library practice badge, and quota enforcement with an injected JDoodle transport. The dashboard kept practice completions and verified execution separate. Test traffic generated zero live JDoodle credits.
- Analytics routes checked the JWT signature, issuer, audience, expiry, current role and account state before reading owner-filtered data. Strict query schemas and per-student rate limits bounded the reads. Projections and response allowlists excluded submitted source, hidden cases, provider credentials, and raw provider responses. Regression fixtures verified that infrastructure, mock, temporary, and incomplete executions did not affect the practice metrics. A local credential scan checked Git candidates and production assets in memory. Real environment files were excluded, and no configured credential match was found. [REST security checks](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html)

### Performance verification

- The production dashboard made two analytics GETs on initial load. The trend controls and the observed idle window produced no further analytics requests. Refresh, route entry, and tab visibility are the explicit reload triggers. Each service uses a fixed number of owner-scoped or catalog operations, with a single indexed topic join instead of per-problem API calls. The dashboard has no analytics polling or persistent analytics cache.
- MongoDB selected the owner/type/time/ID execution index and the published catalog index. On 1,200 owned records plus 1,500 other records, the grouped facts examined 1,200 documents. Dedicated recent activity examined eight for eight results. Six warmed request pairs measured 27–47 ms for overview and 22–46 ms for activity over local HTTP, including JSON parsing. These are local fixture timings.
- Analytics introduce no provider calls, paid service, new database index, or required infrastructure. Activity responses have fixed bounds for heatmap days, trend windows, and recent activity. The problem history and published catalog still need in-memory aggregation work at query time. Measure again for substantially larger data or concurrency.

### Remaining environment checks and limitations

- Development Atlas, live JDoodle execution, and Postman Desktop were outside this audit. The user had previously manually verified Milestones 5.4–5.7. The final audit used real local MongoDB, Newman, and simulated judge responses. The existing `server/.env` and development Atlas data were left intact.
- Historical topic evidence uses current problem tags. Output-based acceptance awards practice credit and keeps independent execution verification separate. Weakness and readiness are rule-based practice indicators. Logout revokes the refresh session and clears browser state, while the established stateless access JWT remains valid until its short expiry. [Session contract](API_SPEC.md#refresh-and-log-out)

## Milestone 5.3 weakness analyzer verification — December 17, 2026

Reused the existing topic facts, scoring weights, and dashboard. The topic endpoints now return component values, effective weights, evidence minimums, bounded reasons, suggestions, and assessment counts. The raw score sets the band. Display rounding stays within that band. High confidence uses the recorded distinct-problem and eligible-submission minimums, with current catalog limitations reported separately. An initial fixture run exposed floating-point drift for identical perfect inputs with a missing component. The corrected weighted calculation returns exactly 100 for that case. [Scoring and interpretation](ANALYTICS_METHODOLOGY.md#topic-evidence-and-weakness-analysis)

### Automated checks

| Check | Actual result |
| --- | --- |
| Baseline `npm.cmd --prefix server test` | 227 passed, 61 skipped, 0 failed |
| Final backend with the integration port unset | 237 passed, 62 skipped, 0 failed |
| Final backend with `CODECAMPUS_TEST_MONGO_PORT=27959` | 299 passed, 0 skipped or failed on a disposable MongoDB 8.0 replica set |
| `npm.cmd --prefix client test` | 57 passed, 0 skipped or failed |
| `npm.cmd --prefix client run lint` and `npm.cmd --prefix client run build` | Passed. The existing Monaco chunk-size warning remains. |
| `node scripts/validate-postman.mjs` | 106 requests and scripts passed export validation. |

The default skips are 13 problem, 36 judge, and 13 analytics integration tests. The suites use the existing loopback-port and replica-set guards. [Exact skip conditions](ANALYTICS_METHODOLOGY.md#manual-verification)

### Runtime checks

- The production dashboard passed the Edge smoke flow against real local Express and MongoDB, including the topic's expanded confidence and improvement suggestion. The Phase 5 Newman folder passed all 21 requests and 75 assertions.
- Newman ran the documented login and topic requests for five synthetic accounts on the dedicated fixture API. It confirmed Not Started, Insufficient Data, Weak with 0, Strong with 100, and Strong with 100 and no recent evidence. The anonymous request returned 401. Database integration also verified that adding provider failures, quota, mock, custom, and legacy records left the weak assessment unchanged.
- The isolated environment made no judge requests and used zero JDoodle execution credits. [Repeatable Postman scenarios](ANALYTICS_METHODOLOGY.md#verify-weakness-assessment-scenarios-in-postman)

### Credential-dependent checks

- Manual Postman Desktop and development Atlas were outside this milestone's verification. The fixture API used a disposable loopback database and synthetic accounts.

## Milestone 5.2 backend verification — December 17, 2026

Reused the existing overview, lifetime progress, and catalog calculations. Added dedicated difficulty, topic, and recent-activity GETs with the existing student-only protections. The overview now reports `excludedInfrastructureSubmissions` independently of practice accuracy. No schema, index, or grading-policy change was needed. [API examples and Postman steps](API_SPEC.md#implemented-in-phase-5) · [Pipeline walkthrough](ANALYTICS_METHODOLOGY.md#mongodb-pipelines-step-by-step)

### Automated checks

| Check | Actual result |
| --- | --- |
| Baseline `npm.cmd --prefix server test` | 225 passed, 58 skipped, 0 failed |
| Final backend with the integration port unset | 227 passed, 61 skipped, 0 failed |
| Focused analytics unit and integration suites | 37 passed, 0 skipped or failed |
| Final backend with `CODECAMPUS_TEST_MONGO_PORT=27958` | 288 passed, 0 skipped or failed on a disposable MongoDB 8.0 replica set |
| `npm.cmd --prefix client test` | 56 passed, 0 skipped or failed at baseline and final verification |
| `npm.cmd --prefix client run lint` and `npm.cmd --prefix client run build` | Passed. The existing Monaco chunk-size warning remains. |
| `node scripts/validate-postman.mjs` | 104 requests and scripts passed export validation. |

The 61 default skips are 13 problem, 36 judge, and 12 analytics integration tests. The first implementation run caught an overview catalog handoff error. The corrected full run verified recommendations alongside the dedicated responses. [Exact skip conditions](ANALYTICS_METHODOLOGY.md#manual-verification)

### Runtime checks

- The production dashboard passed the existing Edge smoke flow against the isolated Express and MongoDB setup. Newman passed 19 Phase 5 requests and 63 assertions, including the dedicated endpoints, empty states, and invalid queries.
- With 1,200 owned executions and 1,500 executions for a different owner, MongoDB `explain('executionStats')` confirmed that the recent-activity query used `userId_1_type_1_createdAt_-1__id_-1` and examined eight documents for eight results. The overview fact query used the same index and examined the 1,200 owned documents. The published catalog query used `status_1_problemNumber_1`.
- The test environment generated no judge requests and consumed zero JDoodle credits.

### Credential-dependent checks

- Runtime verification used synthetic submissions on the local replica set. Development Atlas, live JDoodle, and Postman Desktop were outside this milestone's verification.

## Milestone 5.1 audit — December 17, 2026

Verified the existing execution model, progress calculations, eligibility rules, and metadata. Moved the official-submission filter, recommendation scoring and progression thresholds, and default trend period into the shared analytics policy. Added five unit tests for the query policy and a real-MongoDB regression test that compares the overview totals with the verdict distribution. Grading behavior and historical records were preserved. [Eligibility and repository findings](ANALYTICS_METHODOLOGY.md#eligibility-and-practice-accuracy)

### Automated checks

| Command | Actual result |
| --- | --- |
| Baseline `npm.cmd --prefix server test` | 220 passed, 57 skipped, 0 failed. The skips were 13 problem, 36 judge, and 8 analytics integration tests. |
| `npm.cmd --prefix client test` | 56 passed, 0 failed or skipped. |
| `npm.cmd --prefix client run build` | Passed with the existing lazy Monaco chunk-size warning. |
| Final backend run with the integration port unset | 225 passed, 58 skipped, 0 failed. The extra skip is the new analytics integration case. |
| Final backend run with `CODECAMPUS_TEST_MONGO_PORT=27957` | 283 passed, 0 failed or skipped on a disposable MongoDB 8.0 replica set. |
| `npm.cmd --prefix client run lint` and `node scripts/validate-postman.mjs` | Passed. All 100 Postman requests and scripts validated. |

The first isolated run returned 202 where one existing Phase 4 test expected 429. That run crossed a wall-clock minute boundary, consistent with the limiter opening a new minute bucket. Its full rerun away from rollover passed. The eligibility regression passed in both runs. [Exact skip conditions](ANALYTICS_METHODOLOGY.md#manual-verification)

### Runtime checks

- The production dashboard passed the existing Edge smoke flow against the isolated Express and MongoDB setup. Newman passed all 15 Phase 5 requests and 50 assertions. The test environment generated no judge requests and consumed zero JDoodle credits.

### Credential-dependent checks

- Development Atlas and live JDoodle credentials were outside the milestone verification. The isolated tests used synthetic submissions and local database records.

## Phase 5 verification — December 16, 2026

Implemented on `feature/phase-5-student-analytics`. The student dashboard reads two private analytics endpoints, derives evidence from existing official submissions, and displays the current Java catalog, topic and weakness analysis, recommendations, activity, trends, verdicts, and readiness. The implementation reuses existing indexes and does not require a migration. [Methodology, file map, and manual checks](ANALYTICS_METHODOLOGY.md)

### Automated checks

| Check | Actual result |
| --- | --- |
| Initial `npm.cmd --prefix server test` | 202 passed, 49 skipped, 0 failed |
| Initial `npm.cmd --prefix client test` and `npm.cmd --prefix client run build` | 50 passed with 0 skips or failures. Build passed with the existing Monaco size warning. |
| Final `npm.cmd --prefix server test` without the integration port | 220 passed, 57 skipped, 0 failed |
| Final server test run with `CODECAMPUS_TEST_MONGO_PORT=27955` | 277 passed, 0 skipped, 0 failed. All eight Phase 5 integration tests passed alongside Phases 3 and 4. |
| Final `npm.cmd --prefix client test` | 56 passed, 0 skipped, 0 failed. |
| Final `npm.cmd --prefix client run lint` and `npm.cmd --prefix client run build` | Passed. Recharts is lazy-loaded. Vite still reports the existing Monaco chunk size warning. |
| `node scripts/validate-postman.mjs` | 100 requests and their scripts passed export validation. |

The Phase 3, 4, and 5 integration suites skip if `CODECAMPUS_TEST_MONGO_PORT` is absent. When set, they require a valid numeric port for a writable MongoDB replica-set primary on loopback. Each suite generates its own disposable database and drops only that database.

### Runtime checks

- Headless Edge ran the production bundle against real Express HTTP endpoints and a disposable local MongoDB 8.0 replica set. Verified new- and returning-student data, responsive widths from 320 to 1440 px, keyboard navigation, 7/30/90-day controls, filtered library and workspace links, submission details, updates after an eligible terminal fixture, independent retry during a forced activity failure, a delayed response during sign-out and account switch, direct navigation, and coordinator access restrictions.
- Newman passed 15 Phase 5 requests and 50 assertions using the same isolated HTTP app. The full collection export was validated separately. Opening and refreshing the dashboard and running the Phase 5 collection made zero execution requests and spent zero live JDoodle credits.
- A local fixture with 1,200 eligible executions for one student and 1,500 executions for a different owner showed the overview's execution lookup using `userId_1_type_1_createdAt_-1__id_-1` and examining 1,200 documents. Six warmed concurrent overview/activity request pairs took 53–83 ms for the overview and 48–69 ms for activity, including local HTTP transfer and JSON parsing. This measures the isolated fixture, with no Atlas load-test result.

### Local credential-dependent checks

- The Phase 5 browser and API runs used synthetic accounts and persisted synthetic execution records. Development Atlas and Postman Desktop were outside this verification. Use the existing environment and published catalog for a local account check. Dashboard reads work with execution disabled.

## Phase 4 verification

Implementation resumed from [the Phase 4 handoff](../PHASE4_PROGRESS.md). The Java workspace, API models, worker, and privacy boundaries run with an isolated mock adapter. Tests inject a verified outcome to exercise genuine-eligible progress without claiming a live provider result. [Judge setup and operating guide](JUDGE_SETUP.md)

### JDoodle Java diagnostics — December 16, 2026

- JDoodle placed the reported arithmetic exception in its ordinary run output. The previous comparison treated any such text that differed from the expected output as an output mismatch.
- The judge now recognizes JVM stack traces for common main-thread exceptions and javac source diagnostics. These produce separate inferred verdicts with unavailable verification. Matching expected output takes precedence. Public runs show the provider's diagnostic text. Submission results retain aggregate verdicts and release unused reservations when evaluation ends early. [Diagnostic policy](JUDGE_SETUP.md#execution-and-grading)
- The isolated backend suite passed 251 tests and the frontend suite passed 50. Lint, the frontend production build, and the 85-request Postman export validation passed. The Monaco chunk size warning remains. A production Edge check using mocked JDoodle responses passed both inferred verdicts, ordinary output results, output-based practice acceptance, and quota enforcement. Verification spent zero live execution credits.

### JDoodle credit balances — December 16, 2026

- The rejected request hit `user_daily_credits`. The student cap was 10 and the student's ledger showed 10 consumed, zero reserved, and zero uncertain. The shared ledger and JDoodle's free lookup both showed 10 consumed against the 20-credit allowance. There were zero active jobs and no outstanding reservations. The next reset was 17 December at 05:25 IST, equivalent to 16 December at 23:55 UTC.
- The local development configuration now specifies `JUDGE_USER_DAILY_CREDIT_LIMIT=20`. The shared project example keeps the default of 10. The workspace shows provider-reported, application, and student balances and the cost of each action. Admission reports provider exhaustion, the shared cap, the student cap, or a full submission's credit shortfall.
- The worker uses a quiet free lookup to correct a stale external-use estimate while preserving the underlying consumed, reserved, and uncertain counts. Overlapping observations update the observed usage floor. Existing lease recovery releases unused credits, and the transaction gate still serializes admissions.
- The isolated MongoDB suite passed 237 tests, and the client passed 48. Lint, production build, and Postman export validation passed. The build still reports the Monaco chunk size warning. The production Edge test passed using simulated JDoodle responses, including the student's quota error and visible credit costs. Newman passed 100 assertions across the 31 Phase 4 requests. The live diagnosis used read-only ledger queries and the free provider lookup, spending zero execution credits.

### JDoodle output-based practice grading

- The user confirmed a live submission evaluated seven cases and matched every output under the earlier verdict policy. After explicit approval, new full matches earn **Accepted (Output-based)** and complete mismatches earn **Wrong Answer (Output-based)**. Grading method and execution verification are reported separately. Historical verdicts remain as recorded and receive no practice backfill.
- Practice progress counts unique problems with qualifying new JDoodle acceptances. Private history, submission details, dashboard totals, and the problem library expose the new policy. JDoodle's REST reference leaves CPU time and memory units unspecified, so the UI continues to show the raw observations. [JDoodle REST reference](https://www.jdoodle.com/docs/api/rest)
- `npm.cmd --prefix server test` passed 232 tests with zero failures or skips using a disposable loopback replica set. `npm.cmd --prefix client test` passed 47 tests with zero failures or skips. Frontend lint and production build passed. Vite still reports the lazy-loaded Monaco chunk size warning. The Postman export check passed all 85 requests, and Newman ran the 31 Phase 4 requests in mock or disabled mode with 100 successful assertions.
- Edge verified the production client, Express worker, and isolated MongoDB using mocked JDoodle HTTPS responses for a seven-case acceptance and mismatch. The browser check covered grading method, execution verification, history filters, hidden-case privacy, the library badge, both dashboard totals, duplicate clicks, sample and custom runs, and quota. This change spent zero live JDoodle credits. [Manual live checks](JUDGE_SETUP.md#manual-live-checks-and-budget)

### JDoodle execution repair — December 14, 2026

- **Diagnosis.** The real development API readiness endpoint and frontend both returned HTTP 200. Effective file configuration enabled JDoodle and its worker, used Java index 4, and contained the required credentials. A real read-only Atlas connection found the latest sample and seven-case submission had each finished after one provider call with `execution_error`. The queue contained no active or stale jobs. The current ledger recorded two consumed credits, zero reservations, zero uncertain credits, and 18 locally available. The free JDoodle `credit-spent` endpoint returned HTTP 200 and reported two used credits. That endpoint verifies usage and credential access. The Free plan's 20-credit allowance is the published limit. [JDoodle credits and daily reset](https://www.jdoodle.com/docs/api/credits)
- **Root cause and repair.** `caseVerdict()` returned `execution_error` before comparing valid JDoodle output. `judgeExecution()` stopped an official job after that first case and omitted raw CPU and memory values from storage. The worker now records output comparisons independently of verified passes, completes output-only assessments across the required suite, and saves aggregate observations. `serializeExecution()` and the workspace display those fields while keeping hidden data private. Status polling has an eleven-minute deadline that covers maximum configured queue and job windows and aborts a stalled status request.
- **Progress policy.** Output-only results remain in private history. Verified student totals use genuine verified verdicts and count unique problems. The progress query excludes legacy generic execution errors and local output-limit outcomes without changing the historical records themselves. The repair introduces no practice completion credit.
- **Automated checks.** `npm.cmd --prefix server test` passed 222 tests with zero failures and zero skips using `CODECAMPUS_TEST_MONGO_PORT=27184` and a disposable loopback replica set. With the variable unset, 190 passed and 32 MongoDB integration tests skipped. `npm.cmd --prefix client test` passed 44 tests with zero failures or skips. Frontend lint and production build passed. Vite still reports the lazy-loaded Monaco chunk size warning. `node scripts/validate-postman.mjs` validated 85 requests and all event scripts. The smoke CLI without `--live` printed the opt-in instructions and exited.
- **Isolated runtime checks.** The production Edge client used a real Express API, worker, and temporary MongoDB database with mocked JDoodle HTTPS responses. The check covered sample match and mismatch, duplicate click suppression, custom stdin, Monaco source preservation, infrastructure errors, private aggregate submission history, verified totals, metrics, and quota. Newman ran all 31 Phase 4 requests in mock or disabled mode with 100 successful assertions. Postman Desktop import remains a manual check.
- **Credential-dependent check.** The repaired `execute` request has not been sent to live JDoodle. This repair used the free usage lookup and spent zero live execution credits. Run the opt-in smoke and manual checks after reviewing the credit budget. [Live smoke and manual checks](JUDGE_SETUP.md#manual-live-checks-and-budget)

### Initial Phase 4 automated checks

| Command or check | Result |
| --- | --- |
| `npm.cmd --prefix server test` | 179 passed, 29 loopback integration tests skipped, zero failed. Includes the regression for JDoodle's nullable error field. |
| Same command with `CODECAMPUS_TEST_MONGO_PORT=27183` | 207 passed, zero skipped or failed, before the nullable error regression was added. Used a real MongoDB Community 8.0.38 local replica set and injected provider responses. |
| `npm.cmd --prefix client test` | 37 passed, zero failed or skipped. |
| `npm.cmd --prefix client run lint` and `npm.cmd --prefix client run build` | Passed. Vite reports a chunk-size warning for Monaco, which is lazy-loaded. |
| `node scripts/validate-postman.mjs` | 85 requests and all event scripts validated. |
| `npm.cmd --prefix server run smoke:judge` | Exited with instructions for explicit live opt-in. No external requests or credits used. |

### Runtime checks

- Newman ran all 31 new Postman requests against the actual Express API, worker, and loopback MongoDB with simulated executions. The run reported 99 successful assertions including the role logins and status refresh. It covered the disabled switch, ownership, sample-only selection, idempotency, and quota failure. Postman Desktop import is a separate manual check.
- Headless Edge ran the production build against Express and the loopback replica set. Verified Monaco Java highlighting, folding and worker startup, draft refresh and account isolation, sample and custom runs, polling, submission history and details, quota feedback, and the administrator usage view. Checked horizontal overflow at 320, 375, 768, 840, and 1024 pixels. Captured desktop and mobile screenshots. No page exceptions were observed.
- A separate TTL check on the same loopback server removed the expired run and rate bucket while retaining a queued run, an official submission, and an unsettled credit ledger.

### Credential-dependent and manual checks

- The user approved one live JDoodle smoke execution. JDoodle returned HTTP 200 and the expected synthetic output `12`, with a null `error` field. The original parser rejected that field and reported Judge Error. The adapter now accepts null and has a regression test for that response shape. No second live execution was sent to verify the patched adapter. The live response also contained an undocumented boolean. Official grading still leaves JDoodle execution unverified pending a reliable success contract. [Provider contract and smoke steps](JUDGE_SETUP.md#configure-jdoodle)
- Local Postman Desktop import remains a manual check. The original automated and browser suites used an isolated local database. The explicitly approved smoke run used the configured Atlas connection for budget accounting.

### Queue acknowledgement follow-up — December 13, 2026

- The local API returned HTTP 200 for liveness and readiness. The browser preflight from `http://localhost:5173` allowed the execution request headers. A read-only Atlas check found a completed JDoodle run for the affected problem with one evaluated case. The browser's original transport error was unavailable.
- Run Code and Submit Code now wait up to 15 seconds for queue confirmation. On a timeout or connection error, the workspace tells the student to retry the same action with unchanged code and input. That retry reuses the original idempotency key while the workspace stays open.
- The 37 frontend tests, lint, and production build passed. Edge against the isolated mock API accepted a queue acknowledgement after 6.2 seconds and recovered a dropped acknowledgement using the same execution ID. The local development server served the updated client. No live execution credits were used for these checks.

## Phase 3 verification — December 10, 2026

The Phase 3 branch was fast-forwarded to the existing Phase 2 commit `1d82356`. Before Phase 3 edits, 115 backend tests, 9 frontend tests, and the 18-request Postman export check passed. The implementation adds authenticated problem browsing and administrator authoring. It preserves the existing account and college-directory flows.

### Automated evidence

| Check | Result |
| --- | --- |
| `npm.cmd --prefix server test` | 143 passed, zero failed. The 13 loopback replica-set checks are skipped by default. |
| `npm.cmd --prefix server test` with `CODECAMPUS_TEST_MONGO_PORT=27183` | 156 passed across nine test files, zero failed or skipped. Used an isolated MongoDB Community 8.0.38 replica set. |
| `npm.cmd --prefix client test` | 22 passed, zero failed or skipped. Tests include URL filters, forms, rendering, and administrator route protection. |
| `npm.cmd --prefix client run lint` and `npm.cmd --prefix client run build` | Passed. |
| `npm.cmd --prefix server run validate:problems -- --check-java` | Verified 30 problems, 60 samples, 150 hidden outputs, and 1,000 randomized comparisons. All 30 repository Java starters compiled with `javac --release 17`. |
| `npm.cmd --prefix server run seed:problems -- --dry-run` | Passed in database-free validation mode. |
| `node scripts/validate-postman.mjs` | Validated 54 exported requests and all script syntax. |

### Runtime evidence

- The real Express entry point and MongoDB returned readiness HTTP 200 against the isolated replica set. Supertest verified database indexes, concurrent numbering, lifecycle transitions, sample-only public fields, role enforcement, case ownership, and publication racing with a hidden-case deletion. An injected partial seed write rolled back both records.
- The explicit seed CLI inserted all 30 problems into an isolated browser test database. The second run skipped all 30. Separate integration tests preserved a manually edited seed, reported a slug conflict, and resumed an interrupted run.
- Headless Edge used live Vite, the API, and synthetic accounts to test student and coordinator browsing, empty state, loading, retry after an injected 503, search, filters, pagination, sample details, copy feedback, and access denial. The administrator created and edited a draft, added and reordered cases, deleted a case, previewed, published, unpublished, archived, and restored. Signing out removed admin test-case content. No page exceptions were observed.
- Checked the library for horizontal overflow at 320, 375, 768, 1024, and 1366 pixels. Inspected mobile library and desktop detail/editor screenshots. Test databases used generated names and were removed after the runs.

### Credential-dependent and manual checks

- The user's development Atlas database was outside the verification run. Review the starter data and run the seed explicitly when ready. Confirm the problem list and one administrator lifecycle against that database.
- Import the updated collection and environment into Postman Desktop and run the documented sequence with local role credentials. [Setup and verification steps](../README.md#phase-3-checklist)
- Phase 4 requires explicit approval. Execution limits are stored as metadata for the future isolated judge.

## Phase 2 verification — December 8, 2026

Phase 2 implements student registration, login, bcrypt password storage, JWT access and refresh, session rotation and revocation, server-enforced roles, an interactive privileged-account CLI, React route guards, and real protected dashboard profile screens.

### Automated checks

| Check | Result |
| --- | --- |
| `npm.cmd --prefix server test` | 115 passed across 7 files, zero failed or skipped. Includes all 56 Phase 1 tests. Supertest uses mocked auth persistence and real bcrypt/JWT primitives. |
| `npm.cmd --prefix client test` | 7 passed, zero failed or skipped. Covers password validation, public and protected Axios requests, single-flight refresh, retry limits, and session changes. |
| `npm.cmd --prefix client run lint` | Passed. |
| `npm.cmd --prefix client run build` | Passed. |
| `node scripts/validate-postman.mjs` | Passed structure and pre-request/response-script syntax for 18 requests. |
| `npm audit` for both packages | Zero known vulnerabilities reported on December 8, 2026. |

### Runtime checks

- Started the actual Express entry point, Vite, and a separate loopback MongoDB Community 8.0.38 server. HTTP liveness and actual database readiness both returned `200`.
- Confirmed real unique-index enforcement under concurrent registration (`201` and `409`), bcrypt and refresh hashes in storage, the refresh TTL index, `401` when signed out, `403` for the wrong role, and a database role change taking effect with the original access token.
- Confirmed concurrent use of one refresh token yields one success and one `401`, invalidates the rotated cookie for that family, and leaves the user's other session usable. Confirmed logout rejects reuse of the logged-out refresh cookie.
- Used headless Edge with the real API and database for password confirmation and visibility, invalid login, all three dashboard routes, an access-denied redirect, restoration after a reload, two-tab restoration, automatic refresh after access expiration, and logout. `API online` was visible. Registration had no horizontal overflow from 320px through 1440px at the tested widths. The 375px registration screen was visually inspected.
- Fixed an issue found in the real database run. Mongoose attempted auto-creation before the connection was ready with query buffering disabled. Auth indexes now initialize explicitly once persistence is available. The full integration flow passed after the fix.
- The privileged CLI rejected a public role and non-interactive input. The browser role checks used synthetic accounts created with the CLI's shared creation service in the isolated database.

### Local credential-dependent checks

- Add independent JWT signing secrets to the existing `server/.env` and restart the backend. Both entries were absent during handoff. The recorded Phase 1 Atlas check below predates this auth work. Phase 2 database and browser checks used an isolated MongoDB with synthetic accounts.
- Run the interactive CLI in a local terminal when privileged Atlas accounts are needed. Confirm the prompts and role logins, then import the updated collection and environment in Postman Desktop and execute the authentication requests.

Follow the [setup and manual verification steps](../README.md#manual-browser-verification). The [API specification](API_SPEC.md) and [architecture](ARCHITECTURE.md) describe token lifetime, concurrency, and production limitations.

### Registration college picker — December 9, 2026

- Added suggestions from a bundled AISHE snapshot covering 71,465 institutions across 36 states and union territories. Suggestions show district and state when available. The college field accepts manual entry and remains optional.
- Client tests passed (9), server tests passed (115), and client lint, production build, and Postman validation passed.
- Tested the production preview in Edge with stubs for the auth API. Verified keyboard and touch selection, a single directory download on first search, the no-results and unavailable states, and the selected name in the registration request.

## Phase 1 implementation checklist
- [x] Inspect empty directory and installed tools.
- [x] Preserve requirements and architecture in repository documentation.
- [x] Separate Express configuration from startup.
- [x] Implement validated environment, reusable Mongoose connection, and readiness state.
- [x] Implement error/response utilities and request protections.
- [x] Implement health and readiness routes.
- [x] Create React/Vite/Tailwind shell with real health requests.
- [x] Install compatible stable dependencies; include both package lockfiles. No Git commit was created.
- [x] Run backend automated tests: 56 passed across six files at finalization.
- [x] Run frontend lint and production build: both passed.
- [x] Verify live API and browser communication, including offline/retry recovery.
- [x] Validate Postman export structure and response-script syntax.
- [x] Postman collection/environment import and API request testing — user-confirmed December 8, 2026.
- [x] Verify Git exclusions for environment files, dependencies, builds, and QA artifacts; user credentials remain confined to ignored local configuration.
- [x] Verify an actual MongoDB Atlas connection — actual server startup with development `DNS_SERVERS` succeeded and readiness returned HTTP 200.

## Evidence and limitations
Foundation checks were first run December 6 and rerun for finalization December 8, 2026, with Node 24.14.0 and npm 11.9.0. The initial directory contained only `.git`. MongoDB server/shell are not on PATH; Atlas does not require them. Use `npm.cmd` in PowerShell.

| Check | Actual result |
| --- | --- |
| `npm.cmd --prefix server test` | 56/56 passed across six files at finalization; sanitized diagnostics, environment validation, HTTP behavior, and development-only DNS gating |
| `npm.cmd --prefix client run lint` | Passed |
| `npm.cmd --prefix client run build` | Passed; production assets generated under ignored `client/dist/` |
| Live HTTP health | 200, exact required body |
| Live HTTP readiness with no URI | 503, correct unavailable body |
| Headless Edge browser | Real HTTP request from client to backend; API online state verified |
| Backend stopped/restarted | Unavailable state and manual retry recovery verified |
| Responsive layout | Desktop and 375px/320px mobile widths; no horizontal page overflow |
| Routing | Roadmap navigation, route reload, mobile menu close, and unknown-page screen passed |
| Browser exceptions | None in tested flows |
| Visual inspection | Desktop and mobile screenshots inspected; temporary artifacts stay in ignored cache |
| `node scripts/validate-postman.mjs` | Passed export structure and script syntax; desktop import and successful API requests separately confirmed by the user December 8 |
| Fresh npm audits | December 8: server 0 known vulnerabilities; client 0 known vulnerabilities, including development dependencies |
| Real Atlas connection | VERIFIED: fresh actual server process with unchanged existing `.env` connected successfully and returned readiness 200; existing port 5000 also returned health/readiness 200 |

Temporary Playwright tooling and QA/audit artifacts exist only under ignored `.cache/`; they are not application dependencies or commit candidates. Verification-owned server processes were stopped; the user's running backend/frontend were left intact. No accounts, subscriptions, deployment, Git staging, or commits were created by the agent.

## Phase 1 acceptance review — December 8, 2026

| Acceptance criterion | Evidence and result |
| --- | --- |
| Frontend builds and runs | Production build/lint passed now; localhost:5173 served HTTP 200; user confirmed React startup |
| Express starts with valid configuration | Existing backend running on port 5000; separate fresh actual entry-point process also started successfully |
| Health endpoint returns 200 | Live port 5000 returned the exact required success/message body; automated test passed |
| Frontend communicates with the backend | User confirmed visible `API online`; prior real-browser verification is preserved above |
| MongoDB works with valid credentials | User confirmed Atlas connection; fresh unchanged-config process independently connected; live readiness returned 200 |
| Postman collection can be imported | User confirmed both collection/environment imports and successful requests; export validation rerun passed |
| Automated health tests pass | All 56 server tests passed, including health/readiness and security boundaries |
| Project documentation is available | AGENTS, README, and all six project documents reviewed; current/future scope stays explicit |
| No sensitive credentials in Git candidates | Real `.env` ignored; no tracked files/commits; 54 candidates and browser build scanned with no private credential or recognizable secret-pattern findings |
| DNS override optional/development-only | Empty setting makes no change; production/test ignored; validated IP list applied before MongoDB; tests passed |

All Phase 1 acceptance criteria are complete. No unresolved implementation blocker was identified. Postman/browser UI confirmations above are user-provided evidence; they are not claimed as new agent desktop tests.

## Review findings, limitations, and commit preparation
- Fixed one concrete configuration bug: malformed `CORS_ORIGIN` could throw a raw URL parser exception inside validation. It now becomes the intended sanitized configuration-field error; added a regression case, bringing the suite from 55 to 56 tests.
- Inspected all Phase 1 backend/frontend implementation, tests, Postman files, and project documentation. No additional blocking source-code security finding was identified. Header protections, bounded JSON bodies, generic production responses/logs, restricted browser origin, and sanitized development diagnostics remain in place. No source execution or protected feature was introduced.
- Fresh npm audits reported no known vulnerabilities in either dependency tree. This and the focused source/secret review are not an exhaustive penetration test or a production-readiness claim.
- One live readiness probe shortly after the configuration edit returned 503 during restart/reconnection. Subsequent port-5000 health/readiness checks both returned 200, and a fresh process independently connected. The transient state is consistent with the documented startup lifecycle; no settings or credentials were changed to obtain the success.
- Native Node/c-ares DNS discovery remains an environment limitation; the explicitly configured development workaround works. Production deployment is outside Phase 1 and must have functioning DNS without relying on the development-only override.
- Checked real local `.env` credentials only in memory during the candidate/browser-bundle scan; no values were printed, written to documentation, or changed. Git ignores `.env` variants, dependencies, builds, logs, private keys, credential files, and QA/audit caches; `.env.example` and both lockfiles are eligible.
- First-commit preparation is complete: 54 eligible project files, no staged/tracked files, and no commits. README contains explicit manual staging, staged-diff review, and first-commit commands. No automatic staging or commit occurred.
- No additional manual Phase 1 acceptance work remained at finalization. The Phase 2 approval and current status are recorded above.

Phase 1 connectivity was independently verified through startup and HTTP readiness during the DNS follow-up below. The historical Phase 1 checks here describe the foundation at its finalization.

## Database diagnostics follow-up — December 6, 2026
- Inspected dotenv loading and effective configuration without printing values. The server-relative `.env` path is correct, the URI is present and passes current validation, and no shell `MONGODB_URI` overrides it. No obvious template placeholders or insecure TLS URI options were found.
- Preserved `serverSelectionTimeoutMS: 5000`, disabled query buffering, normal TLS validation, HTTP behavior, and initial-failure handling. No credentials or network/system settings were changed.
- Development failures now log sanitized `name`, `message`, and optional `code`, including selected nested driver causes. Both the initial rejection and connection-error events use the same sanitizer. Production/test modes remain generic; no stacks or raw error/topology objects are logged.
- A real connection attempt reported `querySrv ECONNREFUSED _mongodb._tcp.[REDACTED]`, code `ECONNREFUSED`. It failed before Atlas authentication.
- An isolated DNS test found one configured loopback resolver; the SRV lookup through it failed with `ECONNREFUSED`. A separate in-process resolver directed at `1.1.1.1` successfully returned three SRV records. This did not change Windows or application DNS settings and did not establish a database connection.
- Diagnosis at that point: DNS failed before authentication. The subsequent investigation below distinguishes Windows DNS settings from Node/c-ares discovery and verifies the real connection with an optional override.
- Verification: 41/41 backend tests passed, including malformed/encoded credential redaction, query values containing email addresses, nested errors, and production log gating. Phase 2 remains untouched.

## Optional development DNS override — December 6, 2026
- A clean Node process reported `127.0.0.1` before loading application code, with no `NODE_OPTIONS` or DNS-related environment hooks. Application source had no resolver override. Windows adapter DNS settings and inspected registry entries did not select that loopback address.
- Node uses c-ares 1.34.6 for `dns.resolve*()`. Its Windows discovery differs from OS-backed resolution and its default initialization can fall back to loopback if no usable resolver is discovered. Evidence is consistent with that fallback; the exact failing native discovery step was not established. The earlier assumption that Windows itself was configured to use loopback was not supported by the adapter inspection.
- Added optional `DNS_SERVERS`: blank/absent leaves defaults untouched, a development list calls `node:dns.setServers()` before the HTTP listener/Mongoose connection, and production/test ignore a supplied list. No resolver IP is hardcoded in application source. Invalid lists fail validation without printing their values.
- Only comma-separated IP literals are accepted. Documented the variable and examples in `.env.example` and README. The real `.env`, Windows DNS settings, database URI, TLS verification, authentication, and Atlas allowlist were not changed.
- Real verification: launched actual `server/src/index.js` on a temporary local HTTP port with `NODE_ENV=development` and `DNS_SERVERS=8.8.8.8,8.8.4.4` supplied only through the child process environment. Its logs confirmed override application before successful Mongoose connection. `/api/v1/health/ready` returned HTTP 200 with `Database is ready`; `/api/v1/health` returned the exact required HTTP 200 body. The verification process was stopped afterwards.
- All existing tests and checks passed: 55/55 backend tests, frontend lint, production build, and Postman export/script validation. New tests cover blank/default behavior, IPv4/IPv6 parsing, invalid entries, native resolver failure sanitization, and production/test isolation.
- Phase 1 database acceptance is now verified for the documented development configuration. Phase 2 was not started.


## Milestone 8.2 — Independent final re-acceptance (December 29, 2026)

**PASS — 30/30 mandatory local criteria, 5/5 approved plan elements, 16/16 prior Phase 7 findings.** Clean entry on `feature/phase-8-production-readiness`, HEAD `19dff4c` (committed A-02), A-01 commit `e709a0c`, preserved Stage A/B checkpoint `0703b67`. The independent final audit reverified both High findings and F-01–F-04. All five previously failed criteria (5, 21, 23, 24, 28) now pass on fresh evidence. The earlier 25/30 independent FAIL and A-01/A-02 remediation reports remain intact. See the [complete independent 30-criterion matrix and evidence](MILESTONE_8_2_AUDIT.md#independent-final-re-acceptance-audit--december-29-2026).

Fresh automated results: 758/758 backend across 37 files, 162/162 focused backend, 141/141 frontend, 37/37 focused client, all 58 new permanent regressions, ESLint and actual secure Vite builds PASS. Postman export 397/397, six Newman suites 291 requests/1,384 assertions, 260/260 authorization/no-store and 71/71 independent boundary checks PASS. Four fresh npm advisory reports after an authorized registry retry returned zero advisories. Actual Edge HTTPS release and explicit local-preview verification 11/11 groups, secure cookie rotation/logout and zero cleartext credential requests in negative checks. Phase 7 workflow, 40/40 targeted historical browser assertions, Phase 6 18-group workflow and injected practice judge browser all PASS, zero unhandled page errors. The historical transient 320px chart observation recurred and settled by 25 ms, remaining assigned to 8.4. Existing Monaco warning retained.

Owned isolated primary `phase77qa` at `127.0.0.1:27988`, PID 12064, verified initial/final system-only inventory and exact shutdown. Removed only owned temporary DB, TLS key/cert, cache and build outputs. Evidence `.cache/phase82-final-acceptance/` and `.cache/phase77-browser-4accedf03b/verification.json`. No live Atlas or JDoodle, no real credentials/production writes/deployment, no source/test/dependency or benchmark changes, no staging/commit/push/merge.

Stage A/B tracked artifacts match `0703b67`, all 11 snapshot hashes match, 70 raw Stage B evidence files retained with 7,110 timed and 1,185 warmup read samples verified. Baseline comparability preserved. The original 8.2 prerequisite for independent 8.3 acceptance is met; further 8.3 correctness/performance gates and Stage C approval remain pending. Production deployment and final production acceptance remain blocked until the later hosted, operational and release gates are verified. Stop and await owner approval before commit or Stage C.

## Milestone 8.4 — independent final acceptance (December 30, 2026)

**PASS — independently accepted locally, 21/21 requirement traceability rows, zero FAIL or BLOCKED.** Owner-authorized audit entry clean on feature/phase-8-production-readiness at aa141b4 (Stage F), exact tested 24a4bb5 client. Stage A 0dc9058, B–D 9c53018 and original E FAIL 2be4820 remain intact. Independent source verification 108/116/118 archive blobs and 118/118 working client SHA/Git fingerprints. Historical manifests 604 + 2784 + 1724 + 2078 + 13 = 7203/7203 verified; original E 366 observations and final historical 280 formal, 20 targeted, 26 SPA independently reconciled. Server, contracts/schema/indexes, dependencies and auth/API hooks match accepted 8.3; unchanged accepted backend 761/761, focused 382/382, 291 Newman/1384 assertions and 260/260 authorization evidence reused with fresh affected browser/HTTP verification. 8.2 security acceptance retained.

Fresh secure release and loopback preview builds passed across three source revisions; exact A→final entry 420741→381249 bytes (−9.39%), Node gzip 131199→121534 (−7.37%), unchanged worker SHA, large lazy Monaco warning retained. Fresh 288 matched direct observations (228 primary + 60 repeat) and 32 SPA observations with no duplicate JS URLs, page exceptions or failed requests. All seven prior material fallback delays resolved. Dashboard cold/warm 922/938→199/199 ms, Monaco 505/346→387/226 ms; coordinator batch cold transfer 266270→134647 B. Targeted repeats identified modest related library/submissions direct latency costs (pooled +26/+14 and +20/+21 ms), explicitly recorded as low finding 8.4-A-01 with paired ranges/network/DOM evidence. Targeted improvement and no unrelated material regression demonstrated under approved contract. No new threshold or application remediation. Historical smaller SPA import trade-offs also quantified.

Fresh 141/141 frontend tests, lint, secure builds, Postman 397/397, three standard browser workflows, three tracked frozen-clock probes (plus B–D expected failure/final login pass), privacy/membership/draft 40/40, 63/63 resize, 1998 sensitive responsive observations zero document overflow, 11 accessibility pages/599 controls/680 contrast samples zero failures, route/held import/recovery, editor/chart/worker, favicon 200, CSP and local HTTPS 11/11 PASS. Full screen-reader and complete WCAG compliance remain unverified, as do hosted production gates and real-user field performance. No P95 extrapolation.

Independent report, complete requirement mapping, finding and reproduction [audit](MILESTONE_8_4_AUDIT.md#independent-final-acceptance-audit--december-30-2026), raw logs/screenshots and verified manifest in .cache/phase84-independent/. Two audit-owned local replicas dropped synthetic data, system-only verified, PIDs stopped, exact DB directories and dependency junctions removed, 56/56 fixed listener probes refused. Ephemeral local TLS materials removed. No live Atlas/JDoodle, no deployment, application/test/dependency/API/schema changes, staged files or Git commit. Only audit/progress documentation appended. Milestone 8.4 independently accepted. Await project owner approval for any Git operation or separately authorized 8.5. Phase 8 remains in progress.
