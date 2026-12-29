# Milestone 8.3 — Stage C optimization and implementation verification

December 29, 2026. Scope is the owner-authorized Stage C optimization of the preserved Stage A/B benchmark. Milestone 8.2 independent local acceptance is PASS (30/30) and its original prerequisite for Milestone 8.3 acceptance is satisfied. Overall independent 8.3 acceptance still depends on all approved performance and correctness gates. Production deployment and final production acceptance remain blocked by the remaining Phase 8 gates. See the [approved execution plan](MILESTONE_8_3_EXECUTION_PLAN.md), [Stage A](MILESTONE_8_3_STAGE_A.md), [Stage B](MILESTONE_8_3_STAGE_B.md), and [benchmark runbook](BACKEND_PERFORMANCE.md).

## Repository and baseline revalidation

- Entry directory `C:\Users\aksha\CodeCampus`, branch `feature/phase-8-production-readiness`, clean HEAD `b537198` (`docs: complete milestone 8.2 independent security acceptance`). Verified commits `e709a0c` (A-01), `19dff4c` (A-02) and `0703b67` (Stage A/B). The original 295 fingerprint manifest reconciles 286 exact matches and nine legitimate changes to existing files from the accepted security commits. New security helpers/tests are likewise present in the approved diff. No unapproved changes to the old application/model/worker/benchmark paths were identified at entry. Both lockfiles and six recorded measurement-source hashes, measurement configuration hash and all 66 recorded raw Stage B evidence file hashes match. Stage A/B reports, original evidence directory and benchmark utilities remain intact.
- Original dedicated MongoDB data was present and no listener/process was active on 27984. Restored that exact path `.cache/phase83-mongo-a42d1e0489d` using the same MongoDB Community 8.0.38 executable, `phase83bench`, PID 20308, single writable member `127.0.0.1:27984`. Verified `hello`, command-line options, bind, PID, database inventory and exact data path. Inventory contained exactly the 11 original synthetic fixture databases and admin/config/local. Each saved snapshot hash and actual live data/index EJSON hash matched (11/11), including document counts and index options. New restart log, ownership, hash reconciliation and verification record are in `.cache/phase83-stage-c/`. Original PID 17928 and ownership manifest remain historical evidence.
- Machine/runtime matched Stage B: Windows 11 build 26300 x64, AMD Ryzen 7 7735HS, 16 logical processors, 14,330,462,208 bytes RAM, Node 24.14.0/npm 11.9.0. Original pool and command monitoring configuration unchanged. Separate new evidence root `.cache/phase83-benchmark-aa944347ef5/` copies the metadata/snapshots with updated process ownership, retaining the original run ID and data names. All actual Express benchmark workers verified HTTP readiness 200 using test-mode synthetic configuration. No Atlas/live JDoodle or real environment values used.
- Calendar relative state was reconciled rather than requiring identical wall-clock dates. On December 29, 74/79 original normalized response hashes matched exactly. The five date-dependent responses (student and empty activity heatmap/trends, revision overview, plan today and daily goals) differed as expected. Both activity histories had identical values on all 364 shared heatmap days and 89 shared trend days. Revision overview counts remained 120 overdue/0 today/0 upcoming/2 unavailable, with the three overdue reason strings increasing from 79 to 80 days. Both planner goals responses changed only the local date and the corresponding UTC window boundaries. Assessment/coordinator reads retain the fixed Stage B reference clock; controlled planner generation retains its fixed clock; fresh assessment work is legally republished in a relative equivalent window in the owned clone. Same-session before/after comparisons use the same current-day state, with historic Stage B timings retained separately because current wall-clock latency was materially faster even before code changes.

Focused revalidation completed 720 timed requests across eight selected operation IDs (three 30-sample blocks and 15 warmups per operation), 24 cold observations, an exact one-request correctness probe for all 79 operations, full 270-request mixed read workload, all three queue concurrency levels, planner generate/refresh/replay and legal assessment queue/capacity/race scenarios. A first audit-only retry-selection JSON had a UTF-8 BOM and was rejected before starting any measurement. The corrected separate output retained the original attempt log. All paired baseline runs completed before application source edits. The historical full 7,110-sample baseline was not overwritten.

## Selected optimization work

| Stage B candidate | Implementation rationale |
| --- | --- |
| P1 coordinator practice/cohort | The same catalog was previously traversed per student and a problem lookup was executed for each aggregated owner/problem fact. Scope-leading execution match/hint, eligibility, first-attempt order, per-chunk bound and transaction remain unchanged. The shared request-local catalog index/counts are prepared once; topics come from the same catalog snapshot, and distinct referenced archived/missing IDs are resolved by bounded topic-only reads. No cross-request state. All existing topic, difficulty, readiness and comparative suppression calculations remain. |
| P1 queue worker | Stage B and repeated local baseline showed avoidable idle-poll delay between already queued jobs despite short simulated provider duration. After successful terminal settlement, the worker schedules an immediate claim while keeping exactly one polling loop and the idle cadence. Gate, lease, capacity, quota, idempotency, shutdown and recovery rules unchanged. The runner attributes concurrent admission abort/retries to the deliberate shared gate; changing that gate would endanger accounting and lifecycle serialization and is not justified by the observed bounded load. |
| P2 revision and planner | The overview used separate counts, upcoming and ranked candidate availability joins plus a second account marker projection. A bounded `$facet` shares one owner-scoped, indexed due-ordered availability lookup for all three. Count-only planner availability uses a minimal projection and omits sort/metadata materialization. Exact full counts retain no ranking cap, while upcoming and due ranking remain capped at 10 and 100. The same already-read account reconciliation marker supplies the status. Mutating planner context continues to be rechecked in its existing transaction. |
| P2 student analytics | Reuse the already-read published catalog topics for the eligible fact rows, with the same bounded fallback for distinct historical references and no excluded/private facts included. Shared overview preparation preserves the same current availability, lifetime completion, accuracy, topic and readiness formulas. Topic/availability resolution is per request only. |
| P3 unfiltered enrollment page | Actual clone evaluation on the 401-enrollment synthetic collection found 201 owner keys examined with a blocking sort for 25 rows, versus 25 keys/25 documents and no sort using `{ studentId: 1, enrolledAt: -1, _id: -1 }`. Exact returned IDs and order matched; new index cost 24,576 bytes. Retain both existing unique and status-filtered indexes and add the measured owner/date/ID index. Provisioning and rollback are documented in the runbook. |
| P3 deeper catalog/history offsets | Existing owner/date and published filter/index behavior reproduced by the before/after probes. Stage B deep history was already 11.49/15.48 ms p50/p95, exact offset/empty-page DTO and ordering are mandatory. No demonstrated latency benefit justifies changing the existing offset API or adding another speculative index. |

Production TLS/security changes from accepted 8.2 remain intact. No public API, UI, dependencies, query bounds, quotas, grading, privacy, scoring rules or provider changes. The new regression checks cover settlement-triggered queue progress, current tags on archived and missing historical problem references, exact owner-scoped revision count above ranking cap, and declared enrollment index/plan. Existing tests were preserved and strengthened (no weakened assertions).

## Recovery after interruption

The working tree still contained the seven backend implementation paths, four integration-test paths, benchmark probe/comparison utilities and draft report/runbook. HEAD and branch remained unchanged. The saved candidate already had 720 optimized timed reads, 120 warmups, 24 cold observations, 79 full-operation response probes and two 30-request enrollment index checks. The interrupted process had stopped before writing optimized queue, mixed, planner or assessment timings. None of the completed read measurements were repeated. The historical 66 Stage B evidence hashes were rechecked and all matched.

The original primary was no longer running. Restored its verified data path and loopback single-member replica set with PID 27052, using a new restart log and ownership record. Rechecked all 11 saved snapshot files against their hashes and all 11 actual live document/index snapshots against the same original hashes, with the original database inventory. The new measurements use the same configuration, fixture and calendar day, with the host restart gap recorded. Ownership and verification records are in `.cache/phase83-stage-c/resumed-ownership.json` and `resumed-fixture-verification.json`. The prior measurement ownership file is preserved separately. The original Stage B directory and its raw files remain unchanged.

## Paired read measurements

All values are local measurements from synthetic fixtures. Each selected read has 90 timed requests and 15 warmups on each side, split into three 30-request blocks. Latencies are milliseconds, throughput is successful HTTP requests per second (for the 201-member rejection, expected 409 responses per second), and response equivalence includes exact normalized body hash and expected status. Percent improvements are `(before - after) / before × 100`. All 1,440 timed responses and 240 warmups matched the expected response, with zero unexpected statuses/errors. The one-shot all-operation matrix matched 79/79 before/after responses, including empty and boundary cases. Cold observations and every block, payload, CPU and RSS sample remain in the raw evidence and `stage-c-comparison.json`.

| Operation ID and route | p50 before → after | p95 before → after | p50 / p95 improvement | Requests/s before → after | DB commands/request | Median bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 27 student topics | 69.57 → 35.93 | 91.88 → 48.87 | 48.4% / 46.8% | 13.66 → 27.37 | 5 → 6 | 30,750 |
| 39 enrollment page | 32.85 → 35.62 | 53.92 → 62.07 | -8.4% / -15.1% | 22.24 → 20.69 | 6 → 6 | 382,618 |
| 41 revision overview | 86.12 → 50.75 | 127.12 → 77.16 | 41.1% / 39.3% | 10.52 → 17.99 | 12 → 10 | 2,363 |
| 46 plan today | 28.56 → 26.61 | 41.40 → 43.63 | 6.8% / -5.4% | 32.37 → 33.59 | 8 → 8 | 606 |
| 65 small cohort readiness | 21.78 → 19.90 | 54.79 → 47.29 | 8.6% / 13.7% | 37.98 → 42.28 | 9 → 9 | 623 |
| 70 large cohort overview | 344.02 → 255.26 | 434.56 → 395.95 | 25.8% / 8.9% | 2.80 → 3.73 | 37 → 37 | 3,056 |
| 73 large cohort readiness | 330.34 → 236.93 | 449.95 → 269.09 | 28.3% / 40.2% | 2.87 → 4.17 | 25 → 25 | 631 |
| 78 overflow topics (409) | 39.51 → 41.34 | 50.35 → 55.75 | -4.6% / -10.7% | 24.41 → 22.26 | 8 → 8 | 143 |

| Operation ID | Endpoint-process summed CPU seconds before → after | Peak RSS MiB before → after |
| --- | ---: | ---: |
| 27 | 2.16 → 1.56 | 128.3 → 116.5 |
| 39 | 4.41 → 4.50 | 175.3 → 229.1 |
| 41 | 2.06 → 1.96 | 134.2 → 118.5 |
| 46 | 0.84 → 0.83 | 134.2 → 118.8 |
| 65 | 1.45 → 1.27 | 100.2 → 101.5 |
| 70 | 9.02 → 10.81 | 308.2 → 247.5 |
| 73 | 7.45 → 9.80 | 333.3 → 248.4 |
| 78 | 1.09 → 0.98 | 106.3 → 103.4 |

The local CPU cost moved toward the Express process for large cohort preparation while eliminating repeated MongoDB joins. Only endpoint-process CPU/RSS are measured here; aggregate host or production capacity cannot be inferred. The enrollment page's large DTO and per-process RSS varied. In an additional index-only check on the same optimized code, 30 requests with the index had p50/p95 30.37/70.15 ms and 30 without it had 32.83/62.48 ms with identical hashes. The three original before blocks show p95 48.94–70.64 ms, after 52.34–67.72 ms. No repeatable endpoint latency improvement is demonstrated for this index. Its deterministic query-plan improvement and small storage cost justify retention subject to the independent regression gate. The original source fixture index inventory was restored after the repeat. For the overflow path, all 90 responses correctly reject before cohort computation, with unchanged command count and p95 within the combined block range (45.35–59.53 ms before, 52.97–57.22 ms after). Plan-today p95 changed by 2.24 ms, with overlapping block p95 ranges (32.66–42.96 and 37.73–48.01 ms). The targeted larger cohort, revision and topics improvements exceed their block variation on the median.

## Database execution statistics

Actual before/after command explanations are retained in `stage-c-before-probe/explain-*.json` and `stage-c-after-probe/explain-*.json`, 242 distinct query shapes on each side with no explain errors. Representative measured changes:

| Query | Before | After |
| --- | --- | --- |
| Large cohort, each representative scoped chunk | 250 execution documents at the owner-leading cursor; 125 fact-level lookup keys and documents | 250 execution documents using the same hint and scope; zero per-fact lookup keys/documents. Ten representative fact plans per side, shared published catalog; zero historical fallbacks for this fixture. |
| Student history | 960 scoped execution documents; 252 fact-level lookup keys and documents | 960 scoped execution documents; zero per-fact lookups; one distinct historical fallback query, 4 documents/8 keys, projecting only topics. |
| Revision overview | 122 count lookup documents plus 100 candidate lookups and zero upcoming | 122 lookup documents shared by counts, upcoming and candidates; exact counts, bounded 10/100 outputs, due-ordered owner index. |
| Planner due count | 122 scoped documents, full projection/sort via ranked availability query | 122 scoped documents, minimal ID projection and no sort; exact availability count. |
| Owner enrollment page, 401 rows in fixture | 25 returned, 25 documents, 201 keys, blocking SORT | 25 returned, 25 documents, 25 keys, no blocking SORT; same ordered IDs. |

The added enrollment index cost 24,576 bytes (24 KiB) on this fixture. The unique owner/track and owner/status/date index are retained. Existing uniqueness, eligibility, scope-leading hints and bounded result contracts are preserved. No schema backfill or deployment migration ran. The index's provisioning/rollback procedures are in the runbook; additional production write/storage cost must be measured at the relevant release gate.

## Mixed read and planner measurements completed after recovery

Each mixed level uses 90 timed reads in three 30-request blocks, six fixed read routes, the original concurrency and pacing. All 270 requests per side were stable and error-free. The unchanged catalog, submission history and participant routes act as controls. There was variability at the resumed host interval: at concurrency eight, catalog median 26.86 → 29.98 ms and submission median 19.64 → 24.08 ms. Plan-today at that level had 41.53 → 45.05 ms median and 50.14 → 89.59 ms p95, while the first optimized block had generally higher median (52.86 ms versus 38.50 and 43.74 for the next two). The independently measured singleton plan-today path has a lower median and overlapping p95 block ranges. Treat mixed-workload individual tail observations as noisy within this finite workload; repeat at final acceptance if needed. No historical timing was replaced.

| Concurrent clients | p50 before → after (ms) | p95 before → after (ms) | Successful requests/s before → after |
| ---: | ---: | ---: | ---: |
| 1 | 39.28 → 30.94 | 365.80 → 186.32 | 11.63 → 18.79 |
| 4 | 39.52 → 34.59 | 401.04 → 247.89 | 14.11 → 23.11 |
| 8 | 41.53 → 44.97 | 325.03 → 281.16 | 23.35 → 30.14 |

Planner generation, refresh and stored replay each have 90 timed operations per side and all succeeded. The controlled clock/fixture, transactional replay and simultaneous generation checks remain identical. HTTP generation/replay/refresh use the same legal rate-limit window.

| Planner operation | p50 before → after (ms) | p95 before → after (ms) |
| --- | ---: | ---: |
| Generate | 181.70 → 156.82 | 202.71 → 167.74 |
| Refresh | 179.32 → 153.78 | 196.20 → 161.94 |
| Replay | 37.92 → 32.61 | 44.57 → 39.89 |

Across the three mixed levels, commands per 90-request set increased from 870 to 885 owing to the historical-topic fallback in the student analytics read. Median payload is 3,969 bytes on both revisions. CPU seconds at concurrency 1/4/8 are 2.89/3.13/2.30 before and 2.90/2.70/2.49 after; peak RSS MiB are 237.83/247.95/219.04 and 232.41/263.11/238.81. Planner generate/refresh each use 2,070 → 2,160 commands per 90 operations, replay 810 → 810. Measured planner-process CPU seconds are 2.98/2.47/0.51 → 2.80/2.61/0.55 and peak RSS MiB 224.55/236.29/247.50 → 231.99/248.93/250.48. The historical reference query adds one command with very small projected result in the relevant workflows, while reducing the repeated per-fact join work.

## Queue and assessment regression investigation and final measurement

The first resumed optimized queue run showed a large backlog improvement, but the serial capacity-limited assessment pattern exposed a scheduling regression. Assessment c1/c4 completion p95 rose from 1,523/1,514 to 1,615/1,619 ms, and throughput fell from approximately 0.81 to 0.77 jobs/s. Investigation of the actual runner and worker showed that a settlement-triggered claim against an empty queue postponed the next regular idle poll. Later admissions after capacity becomes available then waited for the shifted deadline. A new deterministic fake-clock test reproduced the missing regular claim at 1,500 ms. The corrected worker retains the original regular poll deadline across immediate wakes, preserving one pending timer, the single claim loop, shutdown and all existing settlement/lease rules. The same test passes after the correction. Only queue/assessment timing runs were repeated for this change, since the read and planner benchmark processes have no running worker. Both original resumed and corrected raw runs are preserved.

The final practice queue repetition completed all 72 measured jobs (24 per concurrency level, three blocks of eight). Each burst had all eight jobs terminal completed, 16 consumed mock calls, zero reserved and zero uncertain. In the assessment pattern, all 24 measured jobs completed with 18 expected capacity rejections, each retried legally, eight consumed mock calls per four-job batch and zero reserved or uncertain. No unexpected admission or terminal outcome occurred. Latencies are milliseconds; completion throughput counts settled jobs per measured busy interval and excludes legal inter-block cooldowns.

| Scenario / concurrent clients | Admission p50 before → after | Admission p95 before → after | Wait p50 before → after | Completion p50 before → after | Completion p95 before → after | Jobs/s before → after |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Practice 1 | 35.37 → 24.66 | 87.77 → 31.88 | 4,918 → 399 | 5,038 → 467 | 11,031 → 737 | 0.716 → 9.651 |
| Practice 4 | 92.12 → 61.55 | 198.03 → 163.70 | 4,908 → 489 | 5,011 → 563 | 11,043 → 764 | 0.720 → 9.666 |
| Practice 8 | 214.42 → 128.97 | 423.90 → 329.21 | 5,014 → 546 | 5,147 → 620 | 11,129 → 839 | 0.713 → 8.858 |
| Assessment 1 | 82.79 → 62.63 | 112.96 → 84.89 | 1,338 → 1,327 | 1,461 → 1,425 | 1,523 → 1,539 | 0.806 → 0.802 |
| Assessment 4 | 67.30 → 57.91 | 93.31 → 82.94 | 1,268 → 1,330 | 1,395 → 1,426 | 1,514 → 1,501 | 0.808 → 0.804 |

The practice completion median improved 87.9–90.7% and p95 92.5–93.3%. The assessment completion times and throughput returned close to the baseline with the corrected regular cadence. The remaining c1 p95 difference is 16 ms (1.05%) and c4 median difference 31 ms (2.22%) across three small four-job blocks, with overlapping observed completion times. Extra empty wake probes remain a measured cost for serial admissions (33 → 45 poll probes per level); no idle-loop probe growth was observed (three probes in the 3.2-second idle check both before and after). The capacity-one assessment scenario intentionally cannot benefit from draining a practice-style backlog.

| Practice clients | Total commands before → after | Aborted transactions before → after | Committed transactions | CPU seconds before → after | Peak RSS MiB before → after |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1,579 → 1,446 | 0 → 0 | 144 → 144 | 2.61 → 1.44 | 152.8 → 154.9 |
| 4 | 1,712 → 1,576 | 67 → 65 | 144 → 144 | 2.25 → 1.17 | 118.2 → 158.4 |
| 8 | 1,788 → 1,673 | 105 → 113 | 144 → 144 | 2.45 → 1.30 | 134.0 → 160.0 |

The admission gate remains deliberately serialized. Retry counts vary under contention. The 32-request bounded burst accepted exactly 10 and rejected 22 with 429 `execution_queue_full` before and after, consumed exactly 20 synthetic calls, and took 15,471.93 → 1,631.51 ms. Duplicate lease/restart returned the same execution ID and one terminal failed record with no reserved/uncertain credits. Interrupted-provider restart retained one failed and one completed job, reserved 0, consumed 2, uncertain 1. Eight assessment clients yielded four accepted plus four idempotent replays, six initial expected capacity rejections, four completed jobs, eight finish calls and eight consumed with zero reserved. Concurrent finalization returned four results for both callers while persisting exactly four. These invariants were asserted by the unchanged benchmark harness.

Assessment command totals per 12-job level are 1,381 → 1,539 at c1 and 1,468 → 1,627 at c4. Endpoint CPU seconds are 1.91 → 1.49 and 1.81 → 1.49; peak RSS MiB 155.01 → 155.08 and 118.46 → 119.29. The measured extra empty-wake queries are the retained worker's tradeoff for immediately draining an existing queue. No change to assessment capacity or account limits was made.

## Permanent regression and local verification

The prior execution's 137 focused checks were verified against its saved log, then re-executed after recovery with the final revision availability pipeline assertions. Fresh first-pass focused tests passed 137/137 across eight test files; full backend passed 760/760 across 37 files (no skips). A separate task-owned `phase77qa` single writable member at `127.0.0.1:27989`, PID 23720, was verified against the exact data path, bind and system-only starting database inventory. All real Mongoose integration, Newman and browser fixtures used separate disposable database names on this member. Benchmark measurements did not run concurrently with regression traffic.

Permanent coverage added or strengthened:

- `coordinatorAnalyticsIntegration.test.js`: current catalog tags and fallback for distinct archived and missing references, actual cohort aggregation contains no per-fact lookup, previous eligibility/institution/privacy assertions preserved.
- `revisionReviewIntegration.test.js`: 1,200 due schedules retain exact counts above the 100 candidate cap, one shared lookup, upcoming/candidate limits, count pipeline projection and sort omission. Existing review/queue/reconciliation cases remain.
- `enrollmentIntegration.test.js`: declared owner/date/ID index, existing immutable snapshot and status/pagination/ownership behavior.
- `judgeIntegration.test.js`: two queued real database jobs complete before the 60-second configured idle interval through settlement-triggered wake, accounting checked.
- `judgeWorkerScheduling.test.js`: deterministic fake-clock reproduction of the late-admission idle deadline regression. Initial reproduction failed as expected; fixed test passes. No timing CI threshold is used for the deadline calculation.

After the cadence correction, freshly reran the two worker test files, 38/38 PASS across 2 files (including 37 judge integration checks and the new fake-clock check). Also reran the worker-driven Phase 6 judge Edge browser workflow on the final code with the injected synthetic provider; PASS. The other two browser suites and Newman tests exercise unchanged code paths after the final worker cadence-only correction (`judgeExecution` itself is unchanged by the cadence edit). The affected integration checks, complete test suite and worker browser provide the final scheduling verification.

Final full backend `npm.cmd --prefix server test -- --maxWorkers=1` passed **761/761 across 38 files**, zero failed or skipped (171.33 s). The separate test replica then had exactly admin/config/local. Its recorded PID, executable, bind, listener and data path were verified and the process stopped; after confirming its listener closed, only `.cache/phase83-stage-c/regression-mongo` was removed with exact resolved-path and reparse-point checks. Final ownership and inventory evidence is `regression-final-verification.json`. The benchmark primary is separate and remains intact.

| Verification | Actual result |
| --- | --- |
| `npm.cmd --prefix client test` | 141/141, zero fail/skip |
| `npm.cmd --prefix client run lint` | PASS |
| `VITE_API_BASE_URL=/api/v1`, `npm.cmd --prefix client run build -- --outDir ../.cache/phase83-stage-c/client-release` | PASS; existing large Monaco bundle warning |
| `node scripts/validate-postman.mjs` | PASS, 397 request exports and script/route coverage |
| Phase 6 Newman | 73 requests, 267 assertions, all PASS |
| Milestone 7.2 Newman | 68 requests, 331 assertions, all PASS |
| Milestone 7.3 Newman | 42 requests, 196 assertions, all PASS |
| Milestone 7.4 Newman | 44 requests, 229 assertions, all PASS |
| Milestone 7.5 Newman | 35 requests, 195 assertions, all PASS |
| Milestone 7.6 Newman | 29 requests, 166 assertions, all PASS |
| `phase6Browser.js` | PASS, dashboard/revisions/tracks/planner and account transitions, responsive widths, no page exceptions or judge usage |
| `phase6JudgeRegression.js` | PASS on initial and final revision, real browser and injected synthetic provider, seven-case practice outcomes, history, diagnostics, quota and idempotency |
| `phase7Browser.js` | PASS, assessment, analytics, authorization, scope change and responsive workflows; 3 mock calls, no live requests, Atlas operations or page errors |

Newman total 291 requests and 1,384 assertions, no failed or pending requests/assertions. Tests ran with the explicit disposable port as in the execution plan. The two legacy Phase 6 browser runners were copied into the ignored evidence directory with import paths and output directories adjusted so the original runner and historical evidence could remain intact. Raw logs are under `.cache/phase83-stage-c/`, Phase 6 browser evidence under `phase6-browser-evidence/` and Phase 7 browser evidence `.cache/phase77-browser-50c32abea7/`. All 8.2 A-01/A-02 source and test files are unchanged from accepted HEAD. The complete backend and frontend suites include their original regressions; independent local acceptance evidence is preserved. No live provider, Atlas, deployment or real credentials were used.

## Candidate disposition

Retain the shared request-local catalog and bounded historical topic resolution, optimized revision availability and count-only planner queries, corrected settlement-triggered worker wake and measured enrollment index. The index's storage and deterministic scan improvement are documented together with inconclusive endpoint timing. Retain the underlying scope-leading hints, unique and status indexes, shared judge admission gate and exact offset pagination. Reject the original wake implementation that shifted the regular idle deadline; preserve its regression and measurements. Reject speculative additional indexes, arbitrary reduced ranking/cohort bounds, omitted availability/authorization checks, altered accounting or gate relaxation. Defer cache infrastructure, cross-request caching, cursor/API redesign, production pool or judge concurrency tuning and scale extrapolation. These would require separate evidence and approval under later gates.

## Mixed workload control recheck

A supplementary optimized run reproduced the increased c8 mixed median while retaining better throughput and p95. To distinguish host variation from a code-related regression, repeated the identical mixed workload against an isolated source archive of accepted pre-optimization HEAD `b537198` after the regression replica and all other test traffic had stopped. The checked-in benchmark script, configuration, existing Node dependencies, benchmark database, fixtures, day, per-account pacing and workload order were unchanged. The isolated archive was extracted under the ignored server dependency cache for module resolution; the working tree was never reverted or overwritten. The archive remains in `.cache/phase83-stage-c/prechange-b537198.tar`; extracted files were removed after the measurement. No source edits or worker mode changes occurred during the timing comparison.

| Concurrent clients | Initial baseline p50/p95 (ms) | Initial optimized p50/p95 | Optimized repeat p50/p95 | Fresh pre-change control p50/p95 | Initial / repeat optimized / fresh control req/s |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 39.28/365.80 | 30.94/186.32 | 35.17/228.81 | 34.86/336.49 | 18.79 / 16.27 / 12.42 |
| 4 | 39.52/401.04 | 34.59/247.89 | 38.72/233.11 | 36.51/401.48 | 23.11 / 22.46 / 15.27 |
| 8 | 41.53/325.03 | 44.97/281.16 | 48.66/262.87 | 48.94/378.16 | 30.14 / 29.83 / 20.88 |

The fresh control's c8 p50 48.94 ms is 17.8% above the original pre-change p50, while its three block medians were 61.96/43.34/43.62 ms. Both optimized c8 medians fall inside the measured baseline variability. The plan-today c8 tail was 50.14 ms originally, 89.59 initially optimized, 62.13 on optimized repeat and 67.33 on the fresh pre-change control. The original elevated p95 did not reproduce, and the unchanged participant route's c8 median varied from 35.52 to 64.14 ms between the two baseline runs. The later pre-change large-readiness median was 363.10 ms versus 229.05 and 248.16 ms optimized, and the student overview was 94.38 ms versus 57.55 and 61.90 ms. These controls substantiate host/run variation and the targeted improvement. All four mixed runs, including their 180 total warmups, returned identical six route/actor response hashes with zero unexpected status or stability failures. Retain every run, including the earlier observed adverse tail/median results. No timing threshold or contract was changed.

## Evidence, handoff and Stage C verdict

**PASS — Stage C local implementation and focused performance/correctness verification.** The completed measurements support the targeted improvements and preserve correctness, accounting, privacy and bounded behavior. Observed performance variation and resource tradeoffs are recorded above. Independent overall Milestone 8.3 performance acceptance remains pending Stage D, including the complete repeated 79-operation optimized timing matrix and all mandatory independent acceptance gates. Production deployment and final production acceptance remain blocked by the remaining Phase 8 requirements. No Stage D work was started.

The original Stage A/B benchmark evidence remains under `.cache/phase83-benchmark-a42d1e0489d/`. Fresh paired and resumed raw evidence is under `.cache/phase83-benchmark-aa944347ef5/`:

- `stage-b-revalidation-retry/` and `stage-b-revalidation-coordinator/`: before-source paired measurements and all baseline write/mixed outcomes.
- `stage-c-before-probe/`, `stage-c-after-probe/`: exact all-operation response and actual query-plan evidence, selected cold reads.
- `stage-b-stage-c-optimized/`: original optimized read timing and resumed mixed/planner/queue/assessment runs, retained including the first cadence tradeoff.
- `stage-b-stage-c-index-check/` and `stage-b-stage-c-no-index-check/`: additional enrollment index timing check; clone evaluation in `.cache/phase83-stage-c/track-index-evaluation.json`.
- `stage-b-stage-c-worker-cadence/`: final repeated queue and assessment timing/correctness evidence.
- `stage-b-stage-c-mixed-repeat/` and `stage-b-stage-c-control-recheck/`: supplementary paired control observations, raw requests, hashes and resources.
- `stage-c-comparison.json` and `stage-c-comparison-final.json`: initial and final machine-readable summaries, containing the complete paired read, mixed, planner, queue and assessment statistics, per-block variation, commands, CPU/RSS, response bytes, expected rejections and errors. `stage-c-mixed-control-comparison.json` records the four mixed runs and per-route controls. `stage-c-evidence-manifest.json` records candidate and raw-evidence SHA-256 hashes.

Final `handoff-fixture-verification.json` confirms 11/11 live documents/index snapshots, 11/11 original and copied snapshot SHA-256 values, 66/66 historical Stage B evidence hashes, 6/6 recorded measurement scripts and the unchanged measurement configuration. Verified the benchmark process PID 27052 listening exclusively on 127.0.0.1:27984, single-member writable `phase83bench`, exact original fixture and system-only-plus-11 inventory; no temporary clone remains. The original process data and all 11 fixtures are deliberately retained for the next separately approved benchmark stage. The separate regression primary was stopped and its verified disposable data removed. All reports, logs, raw samples, query plans and historical failed/retry records remain in the ignored evidence directories. The [benchmark runbook](BACKEND_PERFORMANCE.md) records reproduction and index rollback.

Branch `feature/phase-8-production-readiness`, HEAD `b5371981608da00b59b21e39ab75817042e5f244` unchanged. Seven backend implementation paths, four strengthened integration-test paths, one new scheduling test, two new benchmark utilities, the Stage C report, runbook, schema and progress documentation comprise the candidate. No package or lockfile changes, no A-01/A-02 source changes, no original Stage A/B tracked artifact edits, no staged changes or commit, push, merge, Atlas, deployment or live JDoodle calls. Git whitespace verification includes tracked and untracked candidate files. Await explicit owner approval before Stage D.
