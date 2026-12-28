# Milestone 8.3 Stage A - benchmark environment preparation

December 28, 2026. **Stage A PASS.** Independent development preparation only, under the owner-authorized [execution plan](MILESTONE_8_3_EXECUTION_PLAN.md). The benchmark runner, timed baseline, explain plans, concurrency, correctness regressions and optimization remain subsequent-stage work. Overall independent 8.3 acceptance remains BLOCKED by the original 8.2 prerequisite and outstanding `8.2-A-01` and `8.2-A-02` findings.

## Repository and environment

- Working directory `C:\Users\aksha\CodeCampus`; branch `feature/phase-8-production-readiness`; HEAD `b7e97abd15b0503a12fbc885bbdd44239b32d310` (documentation authorization and execution plan). Prior source checkpoint `4d30bda`. Entry working tree clean with zero staged/unstaged changes. The final source/test/package/lockfile diff against HEAD is empty. Manifest contains SHA-256 for 295 existing tracked source, test and package files.
- Windows 11 Home Single Language, build `10.0.26300`, x64, AMD Ryzen 7 7735HS, 16 logical processors, 14,330,462,208 bytes RAM (~13.35 GiB). CIM OS/CPU query returned Access denied; Node `os` supplied these properties. Node 24.14.0, npm 11.9.0, MongoDB Community 8.0.38, MongoDB Node driver 7.9.1, Mongoose 9.13.2, Express 5.3.0, React 19.3.1, Vite 8.4.1. Full installed direct dependency versions in manifest. Existing server scripts and `CODECAMPUS_TEST_MONGO_PORT` test and Newman conventions reviewed. No packages added.
- Reused `.cache/phase4/mongo/mongodb-win32-x86_64-windows-8.0.38/bin/mongod.exe` and Phase 6 driver initiation pattern. Both loopback ports 27984 and 50984 were successfully exclusively bound by a temporary probe before use. Dedicated MongoDB PID `17928`, start `2026-12-28T16:58:07.1383547Z`, one member `127.0.0.1:27984`, replica set `phase83bench`, data path `C:\Users\aksha\CodeCampus\.cache\phase83-mongo-a42d1e0489d`. `hello` confirmed writable primary, exact one host, and matching set. `getCmdLineOpts` confirmed exact bind/port/dbPath/replSet. `serverStatus.pid` and `netstat` matched the owned process. Initial database inventory exactly `admin`, `config`, `local`. All fixture databases carry `b83_a42d1e0489d_` prefix. Test and Newman runners generate separate names; they have not been run for this stage.
- Real Express `createApp` was served by an owned, separate Node process for each verification at `127.0.0.1:50984`, with an explicit test configuration, fresh in-memory random synthetic JWT keys, synthetic origin `http://127.0.0.1:51984`, disabled judge and worker. Each process closed its listener and Mongoose connection. No real `.env` settings loaded. Readiness returned HTTP 200 `Database is ready` for each of eight scenario checks. Pool measured configuration max 100, min 0, maxConnecting 2, waitQueueTimeoutMS 0, serverSelectionTimeoutMS 5000, command monitoring enabled. Worker default settings recorded (20 shared/10 user daily credits, one concurrent and one user-active job, 10 pending, 1500 ms poll); mock assessment setup uses existing test timeouts 500 ms request/60000 ms job and no live execution.

## Fixture execution and verification

The deterministic seed is `phase83-fixtures-v1`, reference clock `2026-12-28T16:00:00Z`. The existing coordinator helper uses `2026-12-27T12:00:00Z`. Stable hash-derived ObjectIds are used for new direct fixture rows. Existing helper and lifecycle methods generate some IDs and timestamps; exact EJSON snapshots preserve their generated values for matching baseline and optimized measurements. Snapshot data is local synthetic material, with sample/hidden test data kept in ignored evidence. The institutional historical dataset is explicitly synthetic stored evidence for read workloads. Twenty participants at two cases each exceed the current 20-credit live/simulated publication budget; those events are never used for mutable admissions. Four-participant open and upcoming events were published using the normal service lifecycle, with eight held credits each, in separate windows. This preserves actual limits for queue work. No provider execution took place.

| Scenario/database suffix | Observed rows and relationships |
| --- | --- |
| `empty`, `small` | 0 and 30 catalog rows (26 published in small), 0 and 60 test cases, four synthetic accounts each |
| `history` | 252 catalog rows (248 published), 504 test cases, 2,700 executions (1,200 owned, 1,500 foreign, 0 for empty owner), all problem foreign keys valid; mixed grades, providers, statuses, dates and duplicate title ties |
| `tracks` | 300 tracks, each 80 problems in four modules; 401 unique owner/track enrollments (201/200), each with its own immutable curriculum snapshot; 1,204 executions (602/602) |
| `planner` | 252 problems, 244 schedules with a matching originating owner/problem/completion execution, 4 archived references, 1,844 executions, 60 prior plans (30/owner) with historical item references |
| `institutions` | 3 institutions, 3 batches including archived, 24 users, 24 memberships, 42 batch relationships, active/revoked/overlapping membership; 3 populated historical events of 20 roster rows each and one draft; 60 matching attempts, 60 synthetic executions, 40 immutable result rows and one verified snapshot. Two result events each have ten rank-1 and ten rank-11 ties. Simulated and output-based stored modes; the existing coordinator helper also contains verified synthetic facts. |
| `coord_small` | 4 active students, overlapping batches 2/3 with 4 distinct members, 37 executions, 6 historical/upcoming events, 15 rosters and 10 immutable stored results; reuse existing coordinator fixture pattern including privacy and historical membership cases |
| `coord_large` | 200 active students, 1,960 additional official practice executions, 600 foreign-owner decoys, total 2,597 executions; actual HTTP readiness confirms 199 assessed and 1 unassessed |
| `coord_overflow` | Separate 201-member dataset; same 1,960 added attempts and 600 decoys; actual topics response HTTP 409 as expected |
| `queue` | 32 synthetic student owners and one admin, 30 catalog rows, two cases per problem, initially zero jobs. For a fresh 20-credit window at most ten two-case jobs, including the initial eight. Larger burst requests must respect admission limits and report expected rejections or reset between independent runs. |
| `assessment_queue` | 4 synthetic students, coordinator and admin, 2 legally published mock assessments (open/upcoming at controlled clock), 8 frozen roster rows, one snapshot, 10 usage rows, 16 reserved credits across separate windows, zero admissions/executions; fresh lifecycle state for later workload. |

Final persisted HTTP checks total 65, with 64 expected HTTP 200 and one expected 409. Verified 248 published rows, page size 50 and an empty page; 1,200 owned history, no foreign history returned in its count, empty student history, eight recent rows. All five student analytics queries and dashboard, progress summary/list, problem-specific history, planner/revision reads, track discovery/enrollments, institution roster/results/board and student released result routes returned expected status. Both small and large coordinator cohorts passed all seven read routes, with readiness counts asserted; 201 returned expected 409. Verification is a fixture/readiness smoke check. Detailed DTO, privacy, explain and query-work assertions belong to the baseline stage as required by the plan.

Actual `listIndexes` key/options and counts per scenario are in `fixtures.json`, declared Mongoose indexes for 23 collections in `declared-indexes.json`. The first large coordinator run exposed per-process lazy index initialization across databases. Recreated that owned scenario in a fresh process, ensured declared indexes on each scenario connection in the generator, reverified its seven reads and captured the corrected snapshot. The initial planner setup had reversed calendar helper arguments; the partial planner DB was dropped after isolation checks, fixed and rebuilt. Later enriched the planner with archived references and valid prior plan items, rebuilt/rechecked it. Initial assessment queue publication rejected missing instructions (409); fixed the draft fixture, rebuilt its isolated database and successfully published both events. No application code edits resulted.

## Reproducible measurement setup

`server/scripts/benchmark/measurement.json` captures workload order, exact query parameters/path templates, roles, synthetic clock, pool and judge configuration, rate-limit pacing, metrics and concurrency. Five warmups then 30 timed repetitions per block, three independent blocks (90 measured/15 warmups), three fresh-process cold observations per operation, serial then 4 and 8 concurrent clients. Percentile method is nearest rank, `ceil(p*n)` on sorted one-based samples. Monotonic `performance.now()` timing, command monitoring, 250 ms process resource sampling, response bytes, expected rejections, explain stats, CPU/RSS and queue/settlement metrics. Rate-limited calls are paced across windows including warmup and active latency reported separately from intentional pacing. Use fresh equivalent fixtures and actual rate/credit limits. The Stage B runner must implement and verify these settings before timing, expand IDs from the manifest/snapshots, restore write fixtures between repetitions, and align clocks for real-wall-time routes. Do not compare stale TTL/hold windows on different days; rebuild legal mutable scenarios with equivalent relative timestamps. No baseline variability, p50/p95, throughput, production capacity or performance improvement has been measured in Stage A.

## Executed commands and retained evidence

Run from repository root. Commands below summarize the actual PowerShell and Node invocations; the run ID and PID were generated by the startup command. The existing plan, progress, project specification, architecture, audit/setup instructions, model definitions, validators, routes, config and fixture helpers were read using `Get-Content` and `rg`.

```powershell
Get-Location
git branch --show-current
git rev-parse HEAD
git log -2 --oneline
git status --short
git status --porcelain=v1
git check-ignore .cache/phase83-benchmark-test
node --version
npm.cmd --version
npm.cmd --prefix server ls --depth=0 --json
npm.cmd --prefix client ls --depth=0 --json
Get-ChildItem .cache -Recurse -Filter mongod.exe
Get-CimInstance Win32_OperatingSystem
Get-CimInstance Win32_Processor
```

The CIM calls were denied. The fallback `node -e` with `os.version()`, `os.release()`, `os.cpus()` and `os.totalmem()` succeeded. Loopback availability checked with `Net.Sockets.TcpListener` on 27984/50984. Ran cached `mongod.exe --version`, created the exact isolated evidence/data directories, and launched via `Start-Process -WindowStyle Hidden -PassThru` with `--bind_ip 127.0.0.1 --port 27984 --replSet phase83bench --dbpath <owned data> --logpath <owned evidence>/mongod.log`. Driver initialization via `node --input-type=module` stdin used `replSetInitiate`, `hello`, `getCmdLineOpts`, `listDatabases`, `serverStatus` and assertions; no external connection. Process verification `Get-Process -Id 17928` and `netstat -ano -p tcp`.

```powershell
$evidence = '.cache/phase83-benchmark-a42d1e0489d'
node server/scripts/benchmark/prepare.js $evidence
# First run failed after tracks; isolated partial planner DB dropped using driver and verified PID, options and exact name.
node server/scripts/benchmark/prepare.js $evidence planner coord_small coord_large queue
node server/scripts/benchmark/prepare.js $evidence institutions
node server/scripts/benchmark/prepare.js $evidence assessment_queue
# First assessment queue run returned missing instructions; isolated partial DB dropped and retried.
node server/scripts/benchmark/prepare.js $evidence assessment_queue
node server/scripts/benchmark/prepare.js $evidence coord_overflow
node server/scripts/benchmark/verify-http.js $evidence history
node server/scripts/benchmark/verify-http.js $evidence coord_small
node server/scripts/benchmark/verify-http.js $evidence coord_large
node server/scripts/benchmark/verify-http.js $evidence coord_overflow
node server/scripts/benchmark/verify-http.js $evidence planner
node server/scripts/benchmark/verify-http.js $evidence tracks
node server/scripts/benchmark/verify-http.js $evidence institutions
node server/scripts/benchmark/verify-http.js $evidence assessment_queue
node server/scripts/benchmark/snapshot.js $evidence capture
node server/scripts/benchmark/snapshot.js $evidence cleanup empty
node server/scripts/benchmark/snapshot.js $evidence restore empty
node server/scripts/benchmark/snapshot.js $evidence capture empty
node server/scripts/benchmark/snapshot.js $evidence cleanup planner
node server/scripts/benchmark/prepare.js $evidence planner
node server/scripts/benchmark/verify-http.js $evidence planner
node server/scripts/benchmark/snapshot.js $evidence capture planner
node server/scripts/benchmark/verify-http.js $evidence history
node server/scripts/benchmark/snapshot.js $evidence cleanup coord_large
node server/scripts/benchmark/prepare.js $evidence coord_large
node server/scripts/benchmark/verify-http.js $evidence coord_large
node server/scripts/benchmark/snapshot.js $evidence capture coord_large
node --check server/scripts/benchmark/prepare.js
node --check server/scripts/benchmark/verify-http.js
node --check server/scripts/benchmark/snapshot.js
git diff --exit-code -- server/src server/tests server/package.json server/package-lock.json client/src client/tests client/package.json client/package-lock.json
git diff --check
git diff --cached --check
git status --short
```

Additional stdin Node invocations captured repository SHA-256 files and installed dependencies, validated snapshot cross-references, generated the local manifest, collected declared indexes and refreshed evidence after the final corrected coordinator run. Snapshot reset/restore was actually exercised for the empty-catalog scenario (four actors plus indexes). Application regression suites and Postman/browser checks are deferred until the approved measurement/implementation gates. No application behavior changed, so there is no new application regression result in Stage A.

Evidence directory `.cache/phase83-benchmark-a42d1e0489d/` contains `ownership.json`, `replica.json`, `mongod.log`, `fixtures.json`, `relationships.json`, `declared-indexes.json`, `manifest.json`, `http-*.json`, `snapshot-*.ejson`, `snapshot-hashes.json`, and `final-verification.json`. Final independent driver verification at 2026-12-28T17:12:19.937Z confirmed all 11 snapshot hashes, all 295 original source/package fingerprints, every recorded collection count and index specification, the exact 14-database inventory (11 synthetic plus three system), and the matched writable MongoDB listener. The fixture snapshots are exact reusable records, including synthetic hidden case content, and remain ignored. Keep them private within the local benchmark workflow. The 11 databases and MongoDB process are deliberately preserved for Stage B. HTTP listeners were closed after each verification.

## Reproduction and cleanup after subsequent stages

First recheck the ownership manifest against current process executable, start time, listener PID and exact replica options. If the process no longer exists, use a new unused loopback port and fresh task-owned path/run ID under `.cache`, launch the cached executable, initialize and verify as above, and record the new ownership. Current utilities use port 27984/set phase83bench; update their explicit configuration together if a new dedicated port/set is needed. Never use an existing shared server. For an identical dataset use saved EJSON fixtures with verified hashes, rather than rerunning nondeterministic legacy helper-generated IDs. Capture initial data before measuring and preserve the original evidence directory. The restore utility is fail-closed on an existing collection and only accepts the exact recorded scenario names and server. To restore a selected scenario on the currently owned set, close consumers, execute `snapshot.js $evidence cleanup <scenario>` followed by `snapshot.js $evidence restore <scenario>`. For a newly created run, copy the manifest/snapshots into its owned evidence directory and explicitly remap each recorded `dbName` to the new run prefix; keep the earlier evidence and ensure snapshot hashes still match. Fresh legal publication is required for elapsed TTL/hold windows. The benchmark runner and exact clock-equivalent reset logic remain Stage B work.

After all stages complete, first close owned API and worker processes gracefully, finish the regression/Newman tasks and ensure they removed their own databases. `node server/scripts/benchmark/snapshot.js $evidence cleanup` verifies primary, member, exact port, dbPath, PID, and inventory; drops only the manifest's 11 synthetic benchmark DBs. Confirm final inventory is exactly `admin`, `config`, `local` using `listDatabases`. Recheck the exact process identity, including listener PID, executable and recorded process start time. Stop only that matched owned process and confirm the listener closed. Resolve the MongoDB data directory and verify it is the exact direct child `phase83-mongo-a42d1e0489d` of the resolved repository `.cache`. Inspect it and descendants for reparse points before any recursive removal. Run `Remove-Item -LiteralPath <verified exact data path> -Recurse` only after these checks, then confirm it is absent. Retain the evidence directory and synthetic snapshots for audit. Do not delete shared `.cache` or touch any existing project `.env`.

Stage B is eligible to proceed against this prepared isolated instance after rechecking readiness and clock-equivalence. Timing, full workload correctness, explain and resource evidence remain open. Original 8.2 acceptance, production and release gates remain blocked. No Atlas, live JDoodle, commit, staging, push, merge, deployment or later-stage work.
