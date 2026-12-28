# Milestone 8.3 Stage B - performance baseline

December 28, 2026. **Stage B PASS.** The authorized local baseline is complete, including corrected measurement-harness reruns, bounded concurrency, mutable-fixture verification, query plans and documented optimization candidates. Stage C implementation has not started. Overall independent 8.3 acceptance remains BLOCKED by the original 8.2 prerequisite and High findings `8.2-A-01` and `8.2-A-02`. The [execution plan](MILESTONE_8_3_EXECUTION_PLAN.md), [Stage A report](MILESTONE_8_3_STAGE_A.md) and their historical evidence remain authoritative.

## 1. Repository and environment verification

- Entry directory `C:\Users\aksha\CodeCampus`, branch `feature/phase-8-production-readiness`, HEAD `b7e97abd15b0503a12fbc885bbdd44239b32d310`. Entry changes matched Stage A handoff (progress documentation, Stage A report and benchmark utilities). Prior implementation checkpoint `4d30bda`. All 295 existing tracked source/test/package fingerprints matched Stage A at entry and final verification. Zero staged changes. No edits to existing application source, tests, queries, indexes, dependencies, lockfiles or real environment configuration.
- Windows 11 Home Single Language, build 10.0.26300, x64, AMD Ryzen 7 7735HS, 16 logical processors, 14,330,462,208 bytes RAM (~13.35 GiB). Node 24.14.0, npm 11.9.0, MongoDB Community 8.0.38, MongoDB driver 7.9.1, Mongoose 9.13.2, Express 5.3.0. Stage A installed direct dependency inventory retained; package/lock hashes unchanged.
- The original owned MongoDB PID 17928 remained running, started 2026-12-28 22:28:07 IST, executable `.cache/phase4/mongo/mongodb-win32-x86_64-windows-8.0.38/bin/mongod.exe`. `hello`, `getCmdLineOpts`, `serverStatus.pid`, `Get-Process` and `netstat` confirmed the exact writable single-member set `phase83bench` bound to `127.0.0.1:27984`, and exact data path `.cache/phase83-mongo-a42d1e0489d`. Initial and final inventory exactly 11 benchmark databases with prefix `b83_a42d1e0489d_` and admin/config/local. No existing shared database was used.
- All 11 saved snapshot SHA-256 values, every actual collection's document count and index specification, and EJSON serialization of all current fixture rows matched at entry (17:17:28 UTC) and after the last mutable run. Original fixtures remain present. Mutable planner, practice and assessment runs each used an exact temporary clone of the relevant captured snapshot with the same declared indexes; owned clones were removed on completion or failure. Existing Stage A fixture evidence was retained.
- Owned test Express processes used explicit local synthetic config, independently generated in-memory JWT keys, disabled judge/worker for reads, mock judge for queue workloads. Each app bound an OS-selected dedicated loopback port (recorded in `workers.json`, cold and retry records); persistent apps had verified HTTP readiness 200. Temporary processes closed their HTTP listeners and Mongoose connections. Pool max/min 100/0, maxConnecting 2, waitQueueTimeoutMS 0, server selection timeout 5000 ms, command monitoring enabled. No Atlas or live JDoodle access.
- Stage A reference clock 2026-12-28 16:00 UTC; existing coordinator historical clock 2026-12-27 12:00 UTC. Assessment/coordinator read clocks use the existing explicit app clock hook with the reference clock. Student analytics/planner/revision HTTP reads used real wall time, on the same IST date and equivalent date-window state throughout the serial and retry measurements. Planner service writes used the existing controlled clock with a two-minute controlled advance for refresh cooldown. The original assessment event approached expiry, so the mutable clone legally republished open and upcoming four-participant events using the same relative windows and credit holds. Final publication open start 17:47:30.990 UTC, end 19:47:30.990 UTC on December 28, upcoming December 29 at 17:52:30.990 UTC. Same provider/test limits and case count, with separate eight-credit holds. All original stored snapshots remained exact.

## 2. Measurement protocol and completeness

The read configuration and ordered workloads come from [measurement.json](../server/scripts/benchmark/measurement.json). There were 79 distinct scenario/actor/endpoint operations. Each effective operation has five warmups and 30 timed HTTP repetitions per block, three blocks (15 warmups and 90 measured calls), and three fresh process/connection cold observations. `performance.now()` measures elapsed loopback HTTP through receipt of the response body. Synthetic tokens are prepared outside timed requests. The backend performs real authentication/scope checks. Backend and loopback client share the observed Node process; CPU/RSS includes harness and command-monitoring overhead. Cold startup timings cover connection/app/readiness after Node imports; cold request timings are separate. No OS cache manipulation. p50/p95 nearest rank `sorted[ceil(p*n)-1]`. Raw timings, expected status, response bytes, correctness hashes, individual DB command counts, process CPU and observed peak RSS retained.

One timed batch at a time during serial measurement. Existing shared per-account limit groups were paced in 60-second windows (30 student reads/minute or 60 institution/assessment reads/minute as applicable). Other eligible operations ran while a group waited; fresh-process cold observations used the idle windows. Measured active throughput excludes intentionally paced waits, and per-operation wall elapsed throughput includes wait/interleaving. Mixed throughput uses batch wall time including IPC and separately records pacing. Do not infer production capacity from this local mix.

The original persistent read runner experienced access-token expiry late in the run. It recorded 210 measured and 15 warmup HTTP 401 errors. Nine entire affected blocks (270 timed and 45 warmup requests, including previously successful calls within those blocks) were repeated using freshly minted synthetic tokens before each timed batch. All nine replacements passed. Original outcomes, retry disposition and replacement raw results are preserved; `reads-effective.jsonl` is the comparison dataset. The 237 original cold observations already passed and matched their operation's normalized result. No rate limit was relaxed.

Effective results **7,110/7,110** expected timed read outcomes (7,020 HTTP 200, 90 expected HTTP 409 for the 201-member cohort), 1,185 effective warmups, 237/237 cold outcomes (234 HTTP 200 and three expected HTTP 409), zero unexpected and zero normalized result changes. Three 30-sample mixed blocks at each concurrency 1/4/8, five warmups per block, 270/270 expected timed mixed HTTP 200, 45 warmups. Every mixed level performed exactly the same fixed six-operation mix and MongoDB command totals. The rate limiter's 429 was verified deliberately in a separate correctness run.

Planner generation, refresh and replay used the existing service clock and full restored mutable facts to avoid measuring setup or crossing cooldown boundaries. Each has 90 measured and 15 warmup service calls; separate real HTTP generation/replay/refresh verified 201/200/200. Practice queue used five warmup jobs and eight measured jobs per block (three blocks at each client level 1/4/8), on the approved single-worker 20-credit limit. Those are bounded burst observations, separate from the 30-request interactive read blocks. The 32-request exercise was a service-level bounded rejection case with concurrency eight. Assessment queue uses four legally held participants (four warmup and four measured jobs per block at independent client levels 1 and 4), plus an eight-client paired idempotency/finish/finalization service exercise. The safety calculation permits one outstanding queued assessment job in these conditions; after initial expected 409 responses, the remaining owners were retried only after previous completion. All application constraints remained in force. Worker status read latency, admission latency, jobs, mock execution delays, queue wait, completion, transaction counts, resource observations and ledger settlement are retained. The first assessment attempt observed 202/409/409/409, revealing the conservative capacity guard. The second attempt observed a 429 on start when pacing was anchored before the actual request window. Both attempts were preserved, and the full legal run was repeated with lifecycle pacing anchored to the latest first start and Retry-After honored.

Correctness verifier initially applied successful-data assertions to two expected rejection bodies (actual HTTP 429 and 404 matched). The check was corrected to apply success-only count assertions to successful responses; rerun 67/67 semantic and 36/36 boundary checks passed. Initial aggregate explain command omitted the required cursor option; raw FailedToParse errors preserved, and the identical captured query shape was successfully explained using cursor {}. No application behavior, query or index changed.

## 3. Baseline performance comparison

All times are measured milliseconds. Active req/s measures completed successful operations per total active batch seconds; expected rejected requests are separate. Detailed results for every operation are in the appendix and `summary.json`, including min/max, p50/p95, per-block variation, command types, CPU, RSS, response size, cold request and startup observations.

| Representative operation | Scenario | p50 ms | p95 ms | Commands/request | Response bytes p50 |
| --- | --- | ---: | ---: | ---: | ---: |

| Catalog first page | empty | 5.32 | 7.59 | 3.00 | 176 |
| Catalog first page | small | 8.03 | 11.85 | 4.00 | 3738 |
| Catalog first page | history | 13.04 | 17.34 | 4.00 | 6700 |
| Literal title search and sort | history | 13.53 | 17.64 | 4.00 | 6739 |
| Submission history page 20 | history | 11.49 | 15.48 | 3.00 | 38788 |
| Submission history empty page | history | 9.26 | 12.68 | 3.00 | 181 |
| Dashboard role read | history | 2.73 | 3.99 | 1.00 | 182 |
| Analytics overview | history | 11.74 | 25.42 | 5.00 | 35125 |
| Analytics overview | history | 96.80 | 128.99 | 6.00 | 32705 |
| Recent activity (eight) | history | 5.84 | 9.23 | 2.00 | 2983 |
| Activity heatmap/trends | history | 27.17 | 38.43 | 4.00 | 45314 |
| Track enrollment list | tracks | 49.05 | 81.71 | 6.00 | 382618 |
| Revision overview | planner | 140.35 | 198.77 | 12.00 | 2363 |
| Study plan today | planner | 51.88 | 63.32 | 8.00 | 606 |
| Institution students | institutions | 80.66 | 96.34 | 6.00 | 4614 |
| Released staff leaderboard | institutions | 30.90 | 79.93 | 8.00 | 5637 |
| Coordinator readiness | coord_small | 57.47 | 86.21 | 9.00 | 623 |
| Coordinator readiness | coord_large | 523.79 | 623.32 | 25.00 | 631 |
| Coordinator overview | coord_large | 552.56 | 683.03 | 37.00 | 3056 |
| Coordinator topics | coord_large | 519.70 | 636.70 | 25.00 | 10957 |
| Coordinator difficulty | coord_large | 520.80 | 632.32 | 25.00 | 978 |
| Coordinator batches | coord_large | 542.52 | 687.07 | 38.00 | 6434 |
| Coordinator assessment analytics | coord_large | 118.61 | 143.89 | 19.00 | 3565 |
| Coordinator batch-scoped readiness | coord_large | 63.11 | 86.27 | 10.00 | 659 |
| Coordinator cap rejection (HTTP 409) | coord_overflow | 67.52 | 90.16 | 8.00 | 143 |

### Mutable planner (service-level)

| Operation | Measured | Min ms | p50 ms | p95 ms | Max ms | DB commands/request |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| generate | 90 | 209.26 | 246.11 | 291.80 | 357.93 | 23.00 |
| refresh | 90 | 189.71 | 237.77 | 270.25 | 333.62 | 23.00 |
| replay | 90 | 40.15 | 50.53 | 60.72 | 87.11 | 9.00 |

### Read mix at bounded concurrency

| Concurrent requests | Successful / failed | Min ms | p50 ms | p95 ms | Max ms | Active req/s | Block throughput range req/s | CPU seconds summed | Peak RSS MiB (maximum worker) |
| ---: | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: |
| 1 | 90/0 | 5.98 | 52.61 | 489.98 | 658.82 | 7.95 | 7.44?8.38 | 4.15 | 252.20 |
| 4 | 90/0 | 10.48 | 59.52 | 620.24 | 691.09 | 10.23 | 8.88?12.03 | 3.73 | 255.32 |
| 8 | 90/0 | 19.73 | 74.89 | 550.90 | 579.00 | 14.20 | 13.45?14.92 | 3.32 | 219.58 |

Each level observed exactly 420 find, 255 aggregate, 165 getMore and 30 commitTransaction commands over 90 successful measured mixed requests. Differences in latency/throughput reflect concurrent execution of the same work, with no added clients beyond the approved bounds. Eight-client throughput was about 1.79 times serial under this fixed local mix.

### Queue processing and concurrency

| Workload | Admission clients | Completed measured jobs | Expected capacity 409 | Admission p50/p95 ms | Wait p50/p95 ms | Completion p50/p95 ms | Provider case p50/p95 ms | Batch jobs/s | Aborted DB transactions |
| --- | ---: | ---: | ---: | --- | --- | --- | --- | ---: | ---: |
| queue | 1 | 24 | 0 | 43.72/85.58 | 5003.00/10946.00 | 5124.00/11079.00 | 17.79/23.96 | 0.69 | 0 |
| queue | 4 | 24 | 0 | 71.38/138.57 | 4805.00/10888.00 | 4927.00/11005.00 | 18.23/23.30 | 0.70 | 63 |
| queue | 8 | 24 | 0 | 169.88/368.52 | 5025.00/10926.00 | 5145.00/11035.00 | 18.04/23.93 | 0.69 | 113 |
| assessment_queue | 1 | 12 | 9 | 87.51/97.89 | 1183.00/1355.00 | 1366.00/1545.00 | 11.86/25.27 | 0.72 | 9 |
| assessment_queue | 4 | 12 | 9 | 81.80/94.85 | 1147.00/1401.00 | 1309.00/1547.00 | 12.93/22.64 | 0.72 | 43 |

The practice worker completed 72 measured jobs and 45 warmup jobs; all nine measured bursts had eight accepted two-case jobs, 16 consumed credits, zero reserved/uncertain remaining and eight queue claims. Idle observation recorded three poll probes in 3.21 seconds, zero claims; the configured poll interval is 1,500 ms. Mock cases used deterministic synthetic echo and a nominal 10 ms async delay; the table gives the observed delay distribution. Practice completion throughput includes the burst admission, actual worker cadence, direct terminal-state polling in the harness, and status reads. Admission and status latencies are captured individually. The 32-request service-level capacity exercise admitted 10 and returned 22 expected queue-full HTTP-status 429 errors, consumed 20 credits, no remaining reserve. Duplicate concurrent request returned one execution ID, and the expired lease failed the job with zero remaining reservation. Interrupted mock provider plus restart produced one failed/one completed job, reserved 0, consumed 2 and uncertain 1. Assessment queue measured 24 successful jobs, with 18 expected capacity 409 responses before legal retries; 24 warmup jobs also completed. Four participants per event fit the current shared credits. Eight paired clients produced four unique admissions, four idempotent replays, six initial expected capacity rejections, four completed executions, eight finish calls, eight consumed credits and zero reserved. Concurrent finalization returned 4/4 result rows to both callers with exactly four immutable rows stored. There is no live provider use.

## 4. MongoDB execution statistics and index inventory

439 actual successful `explain('executionStats')` captures (346 original distinct captured shapes plus 93 retry shapes), zero unresolved explain errors. Raw explain files preserve winning/rejected plans, command shapes, stage statistics, lookup statistics and index names. Actual schema and collection index definitions from Stage A and actual per-collection index sizes from Stage B are in `declared-indexes.json`, `fixtures.json` and `stage-b/index-sizes.json`. No indexes changed on the retained original datasets; normal declared lazy creation in a temporary write clone is covered by the existing runtime lifecycle.

No captured COLLSCAN stage or lookup collection scan. Nine plans contained physical SORT and 123 contained an aggregation $sort stage (a plan can contain both). No disk use/spill was reported among 503 captured stage disk-work observations. Index usage and docs/keys must be interpreted by operation and fixture cardinality; grouped/faceted cursor output differs from the returned endpoint rows.

| Representative query | Docs examined | Keys examined | Cursor or final rows | Winning index and observation |
| --- | ---: | ---: | --- | --- |
| Large catalog first page | 50 | 50 | 50 | status_1_problemNumber_1 |
| Large catalog page four | 50 | 200 | 50 | status_1_problemNumber_1 with SKIP |
| Large catalog empty page | 0 | 248 | 0 | status_1_problemNumber_1 |
| Literal title search/sort | 248 | 248 | 50 | status_1_problemNumber_1 plus SORT |
| No-match catalog search | 248 | 248 | 0 | status_1_problemNumber_1 |
| Difficulty/topic filtered publication sort | 83 | 83 | 41 | status_1_difficulty_1_problemNumber_1 plus SORT |
| Deep owned submission page 20 | 1,000 | 1,000 | 50 | userId_1_type_1_createdAt_-1__id_-1 |
| Empty owned submission page 100 | 1,200 | 1,200 | 0 | same owner/type/date index |
| Recent official activity, limit eight | 8 | 8 | 8 cursor rows, 1 facet result | userId_1_type_1_createdAt_-1__id_-1, historical eight-row anchor reproduced |
| Large student submission activity facts | 1,200 | 1,200 | 960 official rows, 1 facet result | same owner/type/date index |
| Large coordinator 25-member practice chunk | 250 | 251 | 125 grouped facts | existing hinted owner/type/date index, indexed problem lookup 125 docs/125 keys |
| Another large coordinator chunk | 244 | 247 | 120 grouped facts | existing owner/type/date index, indexed problem lookup 120/120 |
| Track owner enrollment count | 0 | 201 | 1 count result | studentId_1_trackId_1, COUNT_SCAN |
| Unfiltered enrollment page | 25 | 201 | 25 | studentId_1_status_1_enrolledAt_-1__id_-1 with SORT |
| Planner revision overview | 122 | 122 | 1 aggregate result | studentId_1_problemId_1, indexed problem lookup 122 docs/122 keys |
| Revision ranked candidate selection | 122 | 122 | 100 | studentId_1_nextReviewAt_1__id_1; 100 indexed problem lookups |

The 200-member coordinator path retained its owner/type/date hint and no foreign-owner scan was observed; representative current chunk stats were 250/251 and 244/247 (rather than the historical single-run 252/255 anchor, as these are the Stage A synthetic fixtures). Readiness p50 is 523.79 ms and p95 623.32 ms under the current workload. The historical 407 ms observation remains an anchor rather than a same-machine repeated baseline. Batch-scoped readiness returns a small-cohort cost. The 201-member scenario returned the promised HTTP 409. Existing scoped indexes limit reads and preserved owned IDs. The eight-recent activity anchor reproduced at eight docs/eight keys. See `explain-table.md` and `summary.json` for all actual query shapes, per-shape docs/keys/returned, query-plan stages and reported times; lookup statistics are separate from the cursor counters. Raw plan evidence includes failed parse attempts and successfully repeated shapes, so no missing statistics are substituted.

## 5. Prioritized measured optimization opportunities

These are evidence-based Stage C candidates. All proposed benefits require a fresh before/after measurement on the same fixtures, settings and clock-equivalent windows. No code or index optimization was performed in Stage B.

| Priority and confirmed cost | Evidence/source | Proposed independent change and trade-offs | Required regression checks |
| --- | --- | --- | --- |
| P1 coordinator whole-cohort computation | 200 vs 4 readiness p50 523.79 vs 57.47 ms; 25 vs 9 commands. Large overview 552.56/683.03 ms p50/p95 and 37 commands, batch 542.52/687.07 ms and 38 commands. Chunk cursor 250 docs/251 keys and 125 problem lookups. `server/src/services/analytics/coordinator.js`, `coordinatorPractice.js`, `coordinatorScope.js`, `queries.js`, `coordinatorAssessments.js`. | Review per-kind required practice/assessment facts and reuse results within the existing scoped read; reduce redundant profile computations and lookups while retaining owner/type/date hint and caps. Potential lower DB/CPU work, with correctness risk from shared calculation shortcuts. No cross-request cache or new store. | All seven coordinator reads; 4/200/201 counts, deduplication, batch/date/mode scopes, foreign decoys, privacy suppression, exact denominators/DTOs, all historical roster/member invariants. |
| P1 queue processing cadence and contention | Measured practice completion p50 roughly 4.9–5.15 s, p95 roughly 11 s while mock provider case p50 roughly 18 ms. Throughput about 0.69 jobs/s at 1/4/8 client load. Configured 1500 ms poll and one concurrent worker; eight-client admission p95 368.52 ms versus 85.58 ms serial, with 113 abortTransaction commands in 24-job measured eight-client runs and 144 commits. `server/src/workers/judge.worker.js`, `server/src/services/judge/queue.js`, `budget.js`. | Evaluate immediately claiming additional queued work after a job settles under the existing concurrency/credit bounds and preserving idle polling. Attribute contention-related retries and review duplicated in-transaction reads; preserve the gate/atomicity, provider and lease semantics. Potential reduction in avoidable queue wait and repeat work, with CPU/poll and retry trade-offs. | Practice and assessment limits, expected 409/429, duplicate admission, uncertain credit and lease fencing, expiry/interruption/restart, concurrent finish/finalize, real transactional ledger invariants, graceful shutdown and no live calls. |
| P2 planner/revision repeated availability reads | Revision overview 140.35/198.77 ms and 12 commands; overview query 122 matched schedules plus 122 indexed problem lookups, ranking path 122/100. Planner generate/refresh service medians 246.11/237.77 ms and 23 commands each. `server/src/services/revisions/queue.js`, `revisions/ranking.js`, `server/src/services/planning/plans.js`, `planning/suggestions.js`, `planning/allocation.js`, `planning/views.js`. | Explore sharing scoped availability and fact projections within a request, avoiding redundant calendar/candidate queries. Keep time windows, cooldowns, ranking and authoritative snapshots. Potential fewer lookups and lower latency; risk of stale availability across the transaction. | Overdue/today/unavailable/future, archived references, daily goals, expected version, generation replay and concurrent generation, refresh cooldown, displaced completions, ownership and methodology. |
| P2 student analytics aggregation cost | 1,200-owned history overview 96.80/128.99 ms versus empty 11.74/25.42 ms, six/five commands; topics 103.30/141.09 ms. Activity facet cursor 1,200 docs/keys, 960 official records, versus recent activity capped at eight. `server/src/services/analytics/queries.js`, `overview.js`, `activity.js`, `recommendations.js`. | Measure narrowing projections and avoiding unnecessary per-kind aggregation/output composition for difficulty/topics/activity. Maintain authoritative eligibility, all analytics formulas, and efficient recent-activity limit. No cache. | Verified/output-based eligibility, unique solves, heatmap, streak, weak-topic scoring, comparisons, recommendation reasons/order, empty accounts, revision and planning integration. |
| P3 unfiltered track enrollment page | 201 owner enrollments: count scan 201 keys, page scans 201 keys and fetches 25 docs with blocking SORT; HTTP p50 49.05 ms/p95 81.71 ms, six commands, 382,618-byte typical DTO. `server/src/services/tracks/enrollments.js`, `server/src/models/studentTrackEnrollment.model.js`. | Evaluate an owner/enrolledAt/_id order index for unfiltered listing only if measured benefit outweighs index storage/write overhead. Inspect DTO serialization overhead while preserving full immutable curricula and response contract. | Version snapshots, enrollment ownership, status filter, tie-order/pagination, primary track and completion math, existing uniqueness and enrollment concurrency. |
| P3 catalog/history offset work | Catalog page 4 scans 200 keys/50 docs, empty page 248/0, literal title search scans 248/248 with SORT; deeper history scans 1,000/1,000 for 50 and empty history 1,200/1,200 for zero. History page 20 measured only 11.49/15.48 ms under current fixture. `server/src/services/problem.service.js`, `server/src/services/judge/read.js`, `server/src/models/problem.model.js`, `execution.model.js`. | Review skip placement and projection/selectivity under existing offset API; assess index costs with representative cardinality. Scan amplification is confirmed, but a latency benefit from changing the current working scopes/indexes is speculative and lower priority. | Exact literal search, filters, availability/status, sort ties, deep/empty pages, response DTO and owner history/no hidden output. Existing unique/TTL/index contracts. |

Required constraints and prior gate checks remain open for Stage C and later approved stages. Preserve current query and transaction semantics unless fresh before/after evidence and correctness justify a change.

## 6. Verification, evidence and reproduction

Executed from the repository root using the retained isolated set and no external sources:

- `Get-Location`, `git branch --show-current`, `git rev-parse HEAD`, `git status --short`, `Get-Process -Id 17928`, `netstat -ano -p tcp`, `node --version`, `npm.cmd --version`, Node OS metadata and read-only driver fingerprint, options, data and snapshot assertions.
- `node --check` for all six new Stage B JavaScript utilities.
- `node server/scripts/benchmark/baseline-read.js .cache/phase83-benchmark-a42d1e0489d stage-b`
- `node server/scripts/benchmark/baseline-mixed.js .cache/phase83-benchmark-a42d1e0489d stage-b`
- `node server/scripts/benchmark/baseline-writes.js .cache/phase83-benchmark-a42d1e0489d planner stage-b`
- `node server/scripts/benchmark/baseline-writes.js .cache/phase83-benchmark-a42d1e0489d queue stage-b`
- `node server/scripts/benchmark/baseline-writes.js .cache/phase83-benchmark-a42d1e0489d assessment_queue stage-b` (two isolated recoverable failed harness attempts, then complete final legal run).
- `node server/scripts/benchmark/verify-baseline.js .cache/phase83-benchmark-a42d1e0489d stage-b` (two executions; final all checks passed).
- `node server/scripts/benchmark/baseline-read.js .cache/phase83-benchmark-a42d1e0489d stage-b-retry .cache/phase83-benchmark-a42d1e0489d/stage-b/failed-blocks.json`
- `node server/scripts/benchmark/summarize-baseline.js .cache/phase83-benchmark-a42d1e0489d stage-b` (original, after read retry, then final successful summary).
- PowerShell `Get-Process -Id 17928` with 250 ms sleep sampling, retaining timestamps, CPU seconds, working set and private bytes. Monitoring began 17:20:16.886 UTC after initial read startup and includes gaps between follow-on runs. 7,294 recorded samples through 17:54:59.220 UTC, MongoDB accumulated CPU delta 589.21875 seconds, peak observed working set 228,675,584 bytes (~218.08 MiB), private bytes 392,978,432 (~374.77 MiB). This is cumulative observed process consumption, including benchmark setup and explain work during the observation span. Individual short-request MongoDB CPU cannot be attributed from these samples. Per-operation Node CPU deltas/peak RSS and per-block variability are in the raw and summary evidence, with 250 ms sampling and end-of-batch observations.
- Final `git diff --exit-code -- server/src server/tests server/package.json server/package-lock.json client/src client/tests client/package.json client/package-lock.json`, `git diff --check`, `git diff --cached --check`, `git status --short`, exact source hashes, original fixture data/index hashes and new-file whitespace checks. No application regression suite results are claimed for Stage B; full backend, affected API/client/browser and other release/acceptance regression gates remain required at their approved implementation stages.

New ESM benchmark scripts under `server/scripts/benchmark/` are `read-worker.js`, `baseline-read.js`, `baseline-mixed.js`, `baseline-writes.js`, `verify-baseline.js`, `summarize-baseline.js`. Existing Stage A utilities/configuration preserved. Reproduce with a new ignored output directory passed as the output argument, dedicated isolated primary, verified exact snapshot hashes, and the same relative date windows. Run the serial baseline before mixed and write runs, then correctness and summary; keep traffic isolated. For an equivalent before/after comparison, match three cold observations, five warmups/30 measured per block, three blocks, per-account pacing, mock injection, queue burst sizes and concurrency. Use the same timing and resource methods. Record any revised replica/fixture ownership in a separate run manifest and check the Stage A cleanup instructions.

Evidence root `.cache/phase83-benchmark-a42d1e0489d/`. Original Stage A snapshot/index/manifest artifacts remain intact. Stage B `stage-b-readiness.json` and `stage-b/` contain `operations.json`, worker config/port records, original `reads.jsonl`, `reads-effective.jsonl`, `cold.jsonl`, `mixed.jsonl`, `mixed-order.json`, `planner.jsonl`, `queue.jsonl`, `assessment_queue.jsonl`, both failed assessment attempt logs, `semantic-correctness.json` and original check evidence, `deviations.json`, `failed-blocks.json`, `retry-disposition.json`, raw `explain-*.json` and `explain-supplemental-*.json`, `query-shapes-by-operation.json`, `index-sizes.json`, `mongo-process.csv`, `resources.json`, `summary.json`, interim summaries, `read-table.md`, `explain-table.md`, scenario completion manifests, and final `stage-b-manifest.json` with SHA-256 for benchmark scripts and evidence files, original source fingerprints, fixture hashes and exact final database inventory. `stage-b-retry/` retains all nine repeated measurement blocks plus their plan/worker/response evidence. All are ignored and local synthetic material. Avoid exposing hidden fixtures or internal raw query data to students.

**Stage C readiness:** ready for independent evidence-backed development on the verified preserved checkpoint, using these measured candidates and the same protocol. Recheck primary identity and fresh equivalent clock windows before the next stage. No Stage B blocker remains. Overall 8.3 acceptance, release and production deployment remain blocked by the unchanged 8.2 prerequisite and subsequent verification requirements. Dedicated PID 17928 and eleven original fixture databases preserved; all temporary benchmark API/worker processes, monitoring loops and write clones closed. Follow Stage A cleanup only after all authorized stages complete. No commit, staging, push, merge, deployment, Atlas, live JDoodle, or Stage C implementation.

## Appendix - full per-operation effective HTTP baseline

The per-operation table includes the two fixture cardinalities, empty scopes, first/deeper/empty pages, filtered reads and the expected overflow rejection. All entries use 90 timed samples; the response body bytes are p50, the block range is max minus min block p50, CPU is summed observed Node process CPU over timed batches, and RSS is the observed maximum for that process. Per-block p95, min/max, cold startup and command-type details are included in the machine-readable summary. The expected-overflow row has zero successful operations/sec because all 90 requests correctly rejected.

| Scenario | Actor | Operation | n | Min ms | p50 ms | p95 ms | Max ms | Success / expected reject / errors | Active req/s | Commands/req | Response B p50 | Block p50 range ms | Cold p50 ms | CPU ms | RSS MiB |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| empty | student | `/problems?page=1&limit=50` | 90 | 3.38 | 5.32 | 7.59 | 9.17 | 90/0/0 | 180.44 | 3.00 | 176 | 1.95 | 51.74 | 439.00 | 104.41 |
| empty | student | `/problems?page=4&limit=50` | 90 | 3.28 | 5.25 | 7.83 | 13.35 | 90/0/0 | 180.85 | 3.00 | 175 | 2.44 | 47.99 | 501.00 | 104.47 |
| empty | student | `/problems?page=100&limit=50` | 90 | 3.29 | 4.78 | 6.63 | 8.02 | 90/0/0 | 198.73 | 3.00 | 177 | 2.21 | 51.70 | 484.00 | 105.96 |
| empty | student | `/problems?search=%5Bmatch%5D&sort=title&order=asc&page=1&limit=50` | 90 | 3.55 | 5.31 | 6.90 | 7.51 | 90/0/0 | 183.07 | 3.00 | 176 | 1.87 | 43.01 | 454.00 | 107.95 |
| empty | student | `/problems?search=absent&limit=50` | 90 | 3.33 | 5.07 | 7.09 | 10.09 | 90/0/0 | 187.36 | 3.00 | 176 | 1.49 | 49.56 | 486.00 | 110.34 |
| empty | student | `/problems?difficulty=easy&topic=arrays&sort=publishedAt&order=desc&limit=50` | 90 | 3.59 | 4.92 | 6.91 | 12.84 | 90/0/0 | 187.54 | 3.00 | 176 | 0.54 | 47.22 | 576.00 | 110.42 |
| small | student | `/problems?page=1&limit=50` | 90 | 5.83 | 8.03 | 11.85 | 14.14 | 90/0/0 | 115.69 | 4.00 | 3738 | 1.73 | 51.39 | 576.00 | 105.07 |
| small | student | `/problems?page=4&limit=50` | 90 | 3.52 | 5.00 | 7.23 | 10.75 | 90/0/0 | 190.20 | 3.00 | 176 | 1.30 | 51.61 | 471.00 | 105.09 |
| small | student | `/problems?page=100&limit=50` | 90 | 3.32 | 5.16 | 7.09 | 9.82 | 90/0/0 | 188.35 | 3.00 | 178 | 1.48 | 64.42 | 545.00 | 107.46 |
| small | student | `/problems?search=%5Bmatch%5D&sort=title&order=asc&page=1&limit=50` | 90 | 5.75 | 7.90 | 11.75 | 13.09 | 90/0/0 | 118.48 | 4.00 | 994 | 1.66 | 62.60 | 611.00 | 110.75 |
| small | student | `/problems?search=absent&limit=50` | 90 | 3.49 | 5.03 | 6.85 | 8.55 | 90/0/0 | 190.01 | 3.00 | 176 | 1.09 | 51.45 | 467.00 | 110.79 |
| small | student | `/problems?difficulty=easy&topic=arrays&sort=publishedAt&order=desc&limit=50` | 90 | 5.67 | 7.78 | 11.09 | 19.62 | 90/0/0 | 119.53 | 4.00 | 719 | 1.62 | 53.50 | 736.00 | 110.79 |
| history | student | `/problems?page=1&limit=50` | 90 | 10.77 | 13.04 | 17.34 | 21.12 | 90/0/0 | 71.95 | 4.00 | 6700 | 0.90 | 65.49 | 859.00 | 127.36 |
| history | student | `/problems?page=4&limit=50` | 90 | 9.60 | 12.71 | 19.75 | 21.07 | 90/0/0 | 71.71 | 4.00 | 6882 | 1.83 | 57.80 | 684.00 | 127.59 |
| history | student | `/problems?page=100&limit=50` | 90 | 3.13 | 4.78 | 7.41 | 9.31 | 90/0/0 | 193.61 | 3.00 | 179 | 1.38 | 43.61 | 298.00 | 127.64 |
| history | student | `/problems?search=%5Bmatch%5D&sort=title&order=asc&page=1&limit=50` | 90 | 9.85 | 13.53 | 17.64 | 20.46 | 90/0/0 | 70.07 | 4.00 | 6739 | 0.76 | 69.05 | 640.00 | 127.73 |
| history | student | `/problems?search=absent&limit=50` | 90 | 4.06 | 5.79 | 7.50 | 8.73 | 90/0/0 | 168.39 | 3.00 | 176 | 1.05 | 53.40 | 268.00 | 127.73 |
| history | student | `/problems?difficulty=easy&topic=arrays&sort=publishedAt&order=desc&limit=50` | 90 | 9.60 | 12.15 | 15.43 | 28.24 | 90/0/0 | 77.76 | 4.00 | 5574 | 1.30 | 64.17 | 719.00 | 127.64 |
| history | student | `/problems/bench-1/submissions?page=1&limit=50` | 90 | 3.82 | 5.43 | 6.86 | 8.04 | 90/0/0 | 174.49 | 3.00 | 3969 | 0.84 | 48.63 | 486.00 | 127.71 |
| history | student | `/submissions?page=1&limit=50` | 90 | 6.24 | 10.01 | 14.09 | 22.12 | 90/0/0 | 85.53 | 3.00 | 38343 | 0.68 | 58.47 | 860.00 | 128.91 |
| history | student | `/submissions?page=20&limit=50` | 90 | 8.94 | 11.49 | 15.48 | 16.54 | 90/0/0 | 77.54 | 3.00 | 38788 | 2.58 | 59.88 | 872.00 | 128.91 |
| history | student | `/submissions?page=100&limit=50` | 90 | 6.82 | 9.26 | 12.68 | 16.94 | 90/0/0 | 102.81 | 3.00 | 181 | 1.75 | 49.52 | 531.00 | 129.11 |
| history | student | `/student/progress/summary` | 90 | 20.05 | 26.06 | 32.69 | 38.00 | 90/0/0 | 37.67 | 2.00 | 236 | 3.93 | 53.99 | 296.00 | 129.11 |
| history | student | `/student/progress/problems?page=1&limit=50` | 90 | 22.09 | 29.34 | 40.71 | 41.93 | 90/0/0 | 32.46 | 2.00 | 23316 | 3.39 | 75.46 | 719.00 | 129.46 |
| history | student | `/student/dashboard` | 90 | 1.41 | 2.73 | 3.99 | 4.90 | 90/0/0 | 344.57 | 1.00 | 182 | 0.94 | 37.15 | 235.00 | 129.52 |
| history | student | `/student/analytics/overview` | 90 | 84.84 | 96.80 | 128.99 | 160.88 | 90/0/0 | 9.84 | 6.00 | 32705 | 5.88 | 167.81 | 2341.00 | 149.46 |
| history | student | `/student/analytics/difficulty` | 90 | 79.51 | 96.75 | 122.79 | 126.92 | 90/0/0 | 10.15 | 5.00 | 882 | 10.73 | 162.17 | 1359.00 | 149.72 |
| history | student | `/student/analytics/topics` | 90 | 80.52 | 103.30 | 141.09 | 257.19 | 90/0/0 | 9.24 | 5.00 | 30750 | 8.54 | 147.69 | 1688.00 | 150.42 |
| history | student | `/student/analytics/recent-activity?limit=8` | 90 | 4.12 | 5.84 | 9.23 | 14.62 | 90/0/0 | 151.37 | 2.00 | 2983 | 0.76 | 42.88 | 425.00 | 150.42 |
| history | student | `/student/analytics/activity?period=90` | 90 | 14.93 | 27.17 | 38.43 | 43.34 | 90/0/0 | 35.48 | 4.00 | 45314 | 7.09 | 81.44 | 953.00 | 143.71 |
| history | empty | `/student/dashboard` | 90 | 1.60 | 2.75 | 4.22 | 4.65 | 90/0/0 | 335.37 | 1.00 | 178 | 1.11 | 32.84 | 219.00 | 130.43 |
| history | empty | `/student/analytics/overview` | 90 | 9.23 | 11.74 | 25.42 | 31.37 | 90/0/0 | 69.66 | 5.00 | 35125 | 0.79 | 74.64 | 1141.00 | 149.85 |
| history | empty | `/student/analytics/difficulty` | 90 | 7.88 | 10.34 | 21.93 | 31.33 | 90/0/0 | 83.10 | 4.00 | 819 | 1.06 | 68.19 | 1079.00 | 150.15 |
| history | empty | `/student/analytics/topics` | 90 | 7.82 | 10.24 | 15.25 | 22.32 | 90/0/0 | 85.13 | 4.00 | 30467 | 2.00 | 66.73 | 1078.00 | 150.24 |
| history | empty | `/student/analytics/recent-activity?limit=8` | 90 | 3.24 | 5.37 | 9.13 | 10.73 | 90/0/0 | 173.40 | 2.00 | 147 | 1.47 | 48.50 | 343.00 | 150.25 |
| history | empty | `/student/analytics/activity?period=90` | 90 | 6.68 | 9.22 | 16.82 | 29.62 | 90/0/0 | 82.52 | 4.00 | 41956 | 0.50 | 57.81 | 907.00 | 148.21 |
| tracks | student | `/placement-tracks?page=1&limit=25` | 90 | 7.32 | 9.94 | 16.60 | 43.19 | 90/0/0 | 89.51 | 3.00 | 9886 | 1.55 | 63.32 | 967.00 | 160.41 |
| tracks | student | `/placement-tracks?page=10&limit=25` | 90 | 7.01 | 10.12 | 13.81 | 23.25 | 90/0/0 | 91.82 | 3.00 | 9846 | 0.74 | 66.83 | 1201.00 | 160.08 |
| tracks | student | `/placement-tracks/track-0` | 90 | 7.06 | 9.21 | 11.79 | 12.89 | 90/0/0 | 98.86 | 3.00 | 19620 | 0.96 | 56.64 | 968.00 | 161.40 |
| tracks | student | `/student/placement-tracks?page=1&limit=25` | 90 | 30.80 | 49.05 | 81.71 | 106.02 | 90/0/0 | 16.01 | 6.00 | 382618 | 19.96 | 141.58 | 6050.00 | 175.23 |
| tracks | student | `/student/placement-tracks/381acff520bedf5d1bc97a93/progress` | 90 | 11.75 | 16.59 | 22.68 | 29.23 | 90/0/0 | 56.84 | 5.00 | 15344 | 0.54 | 81.91 | 922.00 | 175.25 |
| planner | student | `/student/revisions/overview` | 90 | 120.09 | 140.35 | 198.77 | 339.62 | 90/0/0 | 6.63 | 12.00 | 2363 | 4.62 | 230.50 | 3468.00 | 116.54 |
| planner | student | `/student/revisions?category=overdue&page=1&limit=25` | 90 | 35.79 | 43.54 | 74.45 | 134.88 | 90/0/0 | 19.85 | 3.00 | 13370 | 15.56 | 95.85 | 893.00 | 117.13 |
| planner | student | `/student/revisions?category=unavailable&page=1&limit=25` | 90 | 34.86 | 42.17 | 55.28 | 76.02 | 90/0/0 | 22.97 | 3.00 | 959 | 3.73 | 79.59 | 516.00 | 117.31 |
| planner | student | `/student/revisions/history?page=1&limit=25` | 90 | 3.13 | 5.44 | 8.11 | 12.15 | 90/0/0 | 176.90 | 2.00 | 174 | 1.97 | 43.14 | 421.00 | 112.16 |
| planner | student | `/student/practice-preferences` | 90 | 3.42 | 5.80 | 8.20 | 10.93 | 90/0/0 | 169.17 | 2.00 | 289 | 0.87 | 44.51 | 562.00 | 115.55 |
| planner | student | `/student/study-plan/today` | 90 | 35.71 | 51.88 | 63.32 | 82.44 | 90/0/0 | 19.18 | 8.00 | 606 | 4.10 | 107.60 | 1265.00 | 115.69 |
| planner | student | `/student/study-plan/history?page=1&limit=25` | 90 | 25.03 | 32.11 | 45.44 | 52.92 | 90/0/0 | 28.50 | 6.00 | 32296 | 2.23 | 100.78 | 1142.00 | 115.65 |
| planner | student | `/student/daily-goals` | 90 | 35.67 | 45.92 | 86.84 | 123.26 | 90/0/0 | 20.07 | 6.00 | 488 | 5.23 | 96.78 | 766.00 | 117.11 |
| institutions | coordinator | `/coordinator/institutions` | 90 | 7.78 | 16.79 | 55.31 | 76.15 | 90/0/0 | 44.31 | 4.00 | 432 | 1.64 | 80.18 | 563.00 | 105.29 |
| institutions | coordinator | `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/batches` | 90 | 38.55 | 80.71 | 90.39 | 96.24 | 90/0/0 | 12.71 | 7.00 | 869 | 2.88 | 125.18 | 843.00 | 105.55 |
| institutions | coordinator | `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/students` | 90 | 35.25 | 80.66 | 96.34 | 112.96 | 90/0/0 | 12.71 | 6.00 | 4614 | 3.02 | 121.56 | 841.00 | 105.64 |
| institutions | coordinator | `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/batches/523961b3172d045319740c40/students` | 90 | 19.87 | 50.23 | 83.69 | 87.54 | 90/0/0 | 19.42 | 7.00 | 3093 | 18.55 | 106.78 | 906.00 | 105.59 |
| institutions | coordinator | `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments?page=1&limit=25` | 90 | 10.68 | 16.43 | 60.93 | 83.40 | 90/0/0 | 42.60 | 6.00 | 4756 | 2.64 | 103.59 | 1143.00 | 106.04 |
| institutions | coordinator | `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments/2d8b251e84a0de459a62b6dd/participants?page=1&limit=25` | 90 | 16.99 | 32.33 | 83.53 | 87.91 | 90/0/0 | 21.77 | 12.00 | 4051 | 8.02 | 107.59 | 1294.00 | 106.95 |
| institutions | coordinator | `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments/2d8b251e84a0de459a62b6dd/results?page=1&limit=25` | 90 | 13.64 | 34.16 | 80.12 | 81.41 | 90/0/0 | 21.70 | 8.00 | 23140 | 32.66 | 114.87 | 1253.00 | 98.52 |
| institutions | coordinator | `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments/2d8b251e84a0de459a62b6dd/leaderboard?page=1&limit=25` | 90 | 14.24 | 30.90 | 79.93 | 85.36 | 90/0/0 | 24.32 | 8.00 | 5637 | 41.45 | 105.63 | 935.00 | 99.01 |
| institutions | member-0 | `/student/assessments?page=1&limit=25` | 90 | 18.66 | 31.86 | 82.22 | 90.45 | 90/0/0 | 24.26 | 9.00 | 2112 | 9.91 | 113.40 | 1128.00 | 106.98 |
| institutions | member-0 | `/student/assessments/2d8b251e84a0de459a62b6dd` | 90 | 13.28 | 30.61 | 82.47 | 85.06 | 90/0/0 | 26.17 | 10.00 | 892 | 9.12 | 96.73 | 1234.00 | 107.21 |
| institutions | member-0 | `/student/assessment-attempts/4f03dc30f2f56cbf7435f68b` | 90 | 13.51 | 30.16 | 82.83 | 92.64 | 90/0/0 | 25.03 | 11.00 | 494 | 41.63 | 99.83 | 1313.00 | 107.22 |
| institutions | member-0 | `/student/assessment-attempts/4f03dc30f2f56cbf7435f68b/result` | 90 | 10.00 | 16.63 | 52.74 | 81.58 | 90/0/0 | 45.34 | 7.00 | 1272 | 7.96 | 91.12 | 889.00 | 106.99 |
| institutions | member-0 | `/student/assessments/2d8b251e84a0de459a62b6dd/leaderboard?page=1&limit=25` | 90 | 18.08 | 41.79 | 84.33 | 94.32 | 90/0/0 | 20.45 | 12.00 | 5412 | 11.53 | 117.56 | 1626.00 | 107.31 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/dashboard/overview` | 90 | 38.22 | 89.43 | 111.63 | 138.24 | 90/0/0 | 11.23 | 21.00 | 3046 | 11.64 | 176.44 | 3154.00 | 113.29 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/topics` | 90 | 25.05 | 61.35 | 87.51 | 91.91 | 90/0/0 | 17.04 | 9.00 | 10823 | 5.28 | 128.02 | 1064.00 | 113.29 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/difficulty` | 90 | 20.94 | 56.69 | 85.00 | 89.84 | 90/0/0 | 19.28 | 9.00 | 941 | 33.78 | 124.13 | 1403.00 | 113.24 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/readiness` | 90 | 21.05 | 57.47 | 86.21 | 96.08 | 90/0/0 | 19.04 | 9.00 | 623 | 31.63 | 126.40 | 1130.00 | 112.71 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/assessments?page=1&limit=25&gradingMode=simulated` | 90 | 24.60 | 64.12 | 86.98 | 97.74 | 90/0/0 | 16.66 | 18.00 | 3563 | 32.53 | 132.86 | 2078.00 | 112.99 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/students/6b3295c99f617a79c6cefa0f/analytics` | 90 | 40.96 | 84.82 | 106.60 | 114.67 | 90/0/0 | 12.03 | 24.00 | 33607 | 6.02 | 162.76 | 3485.00 | 114.68 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/batches?page=1&limit=25` | 90 | 48.19 | 88.34 | 107.11 | 128.35 | 90/0/0 | 11.39 | 22.00 | 6432 | 3.85 | 215.35 | 2937.00 | 104.23 |
| coord_small | coordinator | `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/readiness?batchId=6b3295c99f617a79c6cefa24` | 90 | 24.02 | 60.00 | 84.17 | 96.12 | 90/0/0 | 18.08 | 10.00 | 659 | 10.35 | 121.71 | 1219.00 | 104.87 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/dashboard/overview` | 90 | 436.79 | 552.56 | 683.03 | 763.90 | 90/0/0 | 1.80 | 37.00 | 3056 | 28.25 | 699.86 | 12717.00 | 331.82 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/topics` | 90 | 410.39 | 519.70 | 636.70 | 759.05 | 90/0/0 | 1.90 | 25.00 | 10957 | 45.78 | 648.78 | 8891.00 | 332.33 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/difficulty` | 90 | 438.34 | 520.80 | 632.32 | 695.15 | 90/0/0 | 1.90 | 25.00 | 978 | 45.48 | 644.53 | 9610.00 | 332.33 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/readiness` | 90 | 426.14 | 523.79 | 623.32 | 785.55 | 90/0/0 | 1.88 | 25.00 | 631 | 48.18 | 718.99 | 10076.00 | 332.47 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/assessments?page=1&limit=25&gradingMode=simulated` | 90 | 89.66 | 118.61 | 143.89 | 152.25 | 90/0/0 | 8.40 | 19.00 | 3565 | 4.68 | 216.13 | 2081.00 | 332.32 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/students/6b3297cfa70b32e882fe6461/analytics` | 90 | 52.54 | 85.78 | 109.77 | 120.67 | 90/0/0 | 11.56 | 24.00 | 33607 | 8.74 | 331.99 | 2452.00 | 332.40 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/batches?page=1&limit=25` | 90 | 433.75 | 542.52 | 687.07 | 1104.54 | 90/0/0 | 1.78 | 38.00 | 6434 | 23.15 | 799.20 | 11421.00 | 333.49 |
| coord_large | coordinator | `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/readiness?batchId=6b3297cfa70b32e882fe6476` | 90 | 23.73 | 63.11 | 86.27 | 94.74 | 90/0/0 | 16.80 | 10.00 | 659 | 6.60 | 124.91 | 1141.00 | 332.88 |
| coord_overflow | coordinator | `/coordinator/institutions/6b32969dc52f3cfde72d5805/analytics/topics` | 90 | 53.06 | 67.52 | 90.16 | 129.07 | 0/90/0 | 0.00 | 8.00 | 143 | 11.43 | 141.40 | 1765.00 | 98.28 |
