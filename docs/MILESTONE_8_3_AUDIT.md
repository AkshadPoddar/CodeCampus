# Milestone 8.3 — consolidated implementation and verification report

December 29, 2026. Owner-authorized Stages A–F. **Local implementation readiness verified; independent final acceptance pending separate owner approval.** This report consolidates the actual implementation and verification evidence required by [the execution plan, section 7](MILESTONE_8_3_EXECUTION_PLAN.md#7-regression-verification-and-delivery) and [Phase 8 performance and correctness contracts](PHASE_8_CONTRACTS.md#performance-and-correctness). The independent acceptance decision belongs to the subsequent audit. Production deployment remains blocked by the remaining Phase 8 requirements.

## Evidence and implementation history

| Stage | Checkpoint and evidence |
| --- | --- |
| A — fixture and environment | [Stage A](MILESTONE_8_3_STAGE_A.md): synthetic fixed datasets, actual isolated writable single-member MongoDB, 11 saved EJSON snapshots, expected relationships, readiness and reproducible measurement configuration. |
| B — baseline | [Stage B](MILESTONE_8_3_STAGE_B.md): 79 operations, 7,110 effective timed reads, 237 cold observations, 270 mixed reads, planner and queue workloads, explain plans. Original token-expiry failed blocks and successful replacements preserved. A/B checkpoint `0703b67`. |
| 8.2 dependency | [Independent security acceptance](MILESTONE_8_2_AUDIT.md): historical failed audit preserved; A-01 `e709a0c`, A-02 `19dff4c`, final local acceptance 30/30 `b537198`. |
| C — optimization | [Stage C](MILESTONE_8_3_STAGE_C.md), `66474de`: eight selected paired read operations, 720 timed each side, full semantic probes, mixed/controlled write workloads, query/index optimization, corrected worker scheduling and permanent regressions. |
| D — complete comparison | [Stage D](MILESTONE_8_3_STAGE_D.md), `a08df58`: complete optimized matrix and controlled repeats, 79/79 stable hashes against C, 67 semantic and 36 boundary checks, 347 explains, 72 practice and 24 assessment jobs. |
| E — complete regression | [Stage E](MILESTONE_8_3_STAGE_E.md), `81d48b8`: 761 backend, 289 focused, 141 frontend, 291 Newman requests/1,384 assertions, Postman 397, three browser workflows, real isolated transactions, security and integrity. |
| F — operational documentation | [Stage F](MILESTONE_8_3_STAGE_F.md): fresh manifest/hash and result reconciliation; no benchmark or regression rerun, no application changes. |

### Retained implementation

- Shared request-local published catalog and bounded historical topic fallback replace redundant analytics fact lookups. Owner/institution scope, archived/missing references, scoring, suppression and denominators are preserved. No cross-request cache.
- Revision overview shares one owner-scoped availability lookup across exact counts and bounded ranking/preview. Planner due count uses minimal projection, with unchanged immutable issued plans, transactional refresh and calendar rules.
- The additional owner/date/ID enrollment index complements the unique owner/track and status-filtered page indexes, preserving deterministic offset pagination.
- Settlement triggers immediate worker claim when capacity permits, preserving the regular idle-poll deadline, single claim loop, leases, gate, capacity, credit reservation and shutdown. The initial deadline-shifting candidate was rejected, corrected and remeasured.

## Consolidated performance

The paired pre-change values are from Stage C. The Stage D values are fresh measurements on the final candidate with the same synthetic fixture/clock policy and measurement configuration. Historical Stage B has separate timing distributions and a materially different host timing interval. The strongest causal evidence is the Stage C same-session paired measurements, the targeted deterministic database work, and Stage D's focused controls. Stage D reproduces the observed benefits. Full historical and paired comparisons, block statistics, payload, process CPU/RSS, errors and cold observations are in the raw evidence and the per-operation appendix below. Rates are measured active responses/s or jobs/s, excluding intentional rate-limit pacing. No production throughput extrapolation.

| Read | C pre-change p50/p95 ms | C optimized p50/p95 ms | D p50/p95 ms | C pre → D responses/s | Commands/request |
| --- | ---: | ---: | ---: | ---: | ---: |
| Student topics | 69.57/91.88 | 35.93/48.87 | 28.27/37.03 | 13.66 → 32.11 | 5 → 6 |
| Large coordinator overview | 344.02/434.56 | 255.26/395.95 | 228.79/277.38 | 2.80 → 4.42 | 37 → 37 |
| Large coordinator readiness | 330.34/449.95 | 236.93/269.09 | 226.29/242.44 | 2.87 → 4.42 | 25 → 25 |
| Small readiness | 21.78/54.79 | 19.90/47.29 | 15.00/19.02 | 37.98 → 63.53 | 9 → 9 |
| Revision overview | 86.12/127.12 | 50.75/77.16 | 52.34/71.73 | 10.52 → 17.50 | 12 → 10 |
| Plan today | 28.56/41.40 | 26.61/43.63 | 26.03/37.09 | 32.37 → 35.60 | 8 → 8 |
| Enrollment page | 32.85/53.92 | 35.62/62.07 | 28.08/48.58 | 22.24 → 26.46 | 6 → 6 |
| Overflow (expected 409) | 39.51/50.35 | 41.34/55.75 | 45.07/57.47 | 24.41 → 22.02 | 8 → 8 |

The fresh same-day overflow control was 48.20/69.60 ms and optimized repeat 46.96/51.71 ms, 90 measured samples per side, identical expected 409 hash. The initial slower median was not reproduced as an implementation regression. The enrollment index has deterministic query-work improvement; isolated endpoint latency remained variable in Stage C. Stage D classification remains seven demonstrably improved (including enrollment database work), one unchanged within measured variation, zero regressed and 71 inconclusive for causal attribution. All 79 historical median and p95 values were lower on Stage D; the 71 unpaired operations lack same-session causal evidence. The observed host variation is part of the evidence, including mixed workload control reruns. No new threshold or exception was introduced.

| Planner operation (90 each) | C pre-change p50/p95 ms | D p50/p95 ms | C pre → D ops/s | Total DB commands |
| --- | ---: | ---: | ---: | ---: |
| Generate | 181.70/202.71 | 77.89/84.89 | 5.50 → 12.74 | 2,070 → 2,160 |
| Refresh | 179.32/196.20 | 77.51/81.53 | 5.61 → 12.81 | 2,070 → 2,160 |
| Replay | 37.92/44.57 | 20.56/26.35 | 25.83 → 47.04 | 810 → 810 |

| Workload / clients | C pre-change p50/p95 ms | D p50/p95 ms | C pre → D jobs/s | Total DB commands |
| --- | ---: | ---: | ---: | ---: |
| Practice 1 (completion) | 5,038/11,031 | 382/617 | 0.716 → 9.782 | 1,579 → 1,446 |
| Practice 4 | 5,011/11,043 | 461/830 | 0.720 → 9.712 | 1,712 → 1,572 |
| Practice 8 | 5,147/11,129 | 703/987 | 0.713 → 7.647 | 1,788 → 1,691 |
| Assessment 1 | 1,461/1,523 | 1,407/1,490 | 0.806 → 0.819 | 1,381 → 1,525 |
| Assessment 4 | 1,395/1,514 | 1,407/1,487 | 0.808 → 0.814 | 1,468 → 1,595 |

Practice queue completion improved significantly with preserved idle cadence (three probes in the idle check), job capacity, accounting and recovery. The extra empty wake queries in serial assessment admission are a measured tradeoff; completion p95 and throughput remain near the baseline and the corrected deadline regression did not recur. The c8 practice admission p95 varied with intentional gate serialization; Stage D 440.71 ms lies within the pre-change block maximum range 414.18–472.39 ms. All measured accounting and expected capacity rejections passed. No extrapolation to live JDoodle or production throughput.

| Mixed clients (90 each) | C pre-change p50/p95 ms | D p50/p95 ms | Historical B / paired C / D req/s | Total DB commands C pre → D |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 39.28/365.80 | 19.56/133.27 | 7.95 / 11.63 / 27.13 | 870 → 885 |
| 4 | 39.52/401.04 | 23.89/143.37 | 10.23 / 14.11 / 36.58 | 870 → 885 |
| 8 | 41.53/325.03 | 35.03/176.23 | 14.20 / 23.35 / 45.00 | 870 → 885 |

Stage C pre-change controls established substantial run variation (c8 p50 41.53 and 48.94 ms); both optimized c8 repeats remained within that observed variability, while active throughput and p95 improved. The extra bounded historical-topic fallback accounts for the added commands. Different mixes, machines, data sizes and production latency require new measurements.

### Database work and resource review

| Representative plan | Before | After |
| --- | --- | --- |
| Large scoped coordinator chunk | 250 docs, 250–251 keys, 125 returned facts; 125 per-fact lookup docs/keys | Same scoped `userId_1_type_1_createdAt_-1__id_-1` cursor, zero per-fact lookup docs/keys |
| Student history topics | 960 docs/keys, 252 facts, 252 lookup docs/keys | Same scoped `status_1_userId_1`, 252 facts, zero per-fact lookups; bounded fallback in Stage C examined 4 documents/8 keys |
| Revision | 122 count + 100 ranking lookup docs, zero upcoming | 122 shared lookup docs, exact counts and bounded results; owner/date index |
| Enrollment | 25 docs, 201 keys, 25 returned, blocking SORT | 25 docs/keys/results, no blocking SORT; measured added index 24,576 bytes |

347 successful Stage D explains versus 439 historical, zero winning collection scans and observed spills. The historical eight-result recent activity anchor, 600 foreign decoys, 200/201 cohort and 1,960-attempt benchmark fixture remain represented in the Stage A/B evidence and complete D matrix. Stage C explains also establish deterministic index improvement and exact ordered IDs. Raw `resources.json`, `mongo-process.csv`, `summary.json`, per-operation CPU/RSS and query-plan JSON preserve resource measurements. D Mongo sampling began after initial reads, so its 219.95 CPU seconds and 240,951,296-byte peak RSS describe the sampled interval. Enrollment index provisioning is lazy on enrollment; see [operational migration and rollback](BACKEND_PERFORMANCE.md#enrollment-page-index-migration-and-rollback).

## Regression and security evidence

Stage E fresh 761/761 backend across 38 files and 289/289 focused across 15 files, 141/141 frontend, ESLint and release build PASS, Postman export 397/397, six Newman workflows 291/291 requests and 1,384/1,384 assertions, three Edge workflows PASS. Zero failed/skipped automated tests. Fresh real isolated database tests cover concurrent admission and replay, lease fencing and recovery, failed transaction rollback, quota/capacity, immutable evidence and finalization, enrollment uniqueness and concurrent plan generation, correct ownership, scope, privacy and historical access, and original F-01–F-04 and A-01/A-02 permanent security coverage. Stage E final system-only inventory and shutdown verified. The independent 8.2 local acceptance and its release-specific HTTPS browser evidence are reused. No regression, source or dependency changes after the Stage C candidate.

## Approved requirements traceability

This mapping follows the existing [execution plan section 8](MILESTONE_8_3_EXECUTION_PLAN.md#8-existing-acceptance-requirements-and-evidence-traceability), with the [roadmap 8.3](PHASE_8_PLAN.md#83-backend-and-database) and [contracts](PHASE_8_CONTRACTS.md#performance-and-correctness) retaining precedence. Readiness describes implementation evidence available for independent review. No new acceptance matrix or threshold is created.

| Existing requirement | Implementation and verification evidence | Readiness / limitations |
| --- | --- | --- |
| Original 8.2 dependency and disposable replica set | `b537198` independent 30/30, A/B verified local replica, C/D exact restored fixtures, E separate writable test primary | Evidence ready. Benchmark stopped and retained for authorized restoration. |
| Before/after reproducible benchmark | A fixed fixtures/config, B 79 full baseline, C 8 paired reads and controlled writes, D full 79 matrix, 237 cold, raw timings/bytes/CPU/RSS/commands | Evidence ready. Host/run variation and partial Mongo sampling interval documented. |
| Replay actual HTTP and historical shapes | A/B fixture manifest and historical anchors, D 79 operations, 67 semantic/36 boundary, E populated 200 and 201 rejection | Evidence ready. Production datasets/throughput remain later verification. |
| Explain plans and index/resource review | B 439 and D 347 explanations; C/D scoped lookup reduction and enrollment 201→25; runbook exact provisioning/rollback; queue resource/capacity evidence | Evidence ready. Synthetic index size only, future deployment build and rollback rehearsal pending. |
| Measured improvement and regression tolerance | C paired controls, D full/read and focused overflow repeats, 7/1/0/71 classification, corrected assessment cadence | Evidence ready for independent judgment. Unpaired causal attribution and endpoint/index latency variability are recorded; no threshold relaxed. |
| Correctness and concurrency | C permanent tests, D semantic/boundary and mutable workload assertions, E full real-replica integration/Newman/browser state invariants | Evidence ready. Hosted operations outside local scope. |
| Regression gates | E fresh full backend/client/lint/build/export, six Newman and three browser workflows, permanent security coverage; A-01/A-02 unchanged | Evidence ready. Starter dataset unchanged; historical production transport acceptance retained. |
| Benchmark delivery | A/B/C/D/E/F reports, checked-in fixture/harness utilities, this report, runbook, progress and manifests | Evidence ready. Ignored raw evidence must remain available for independent review. |
| Architecture and safety limits | Source delta confined to C measured changes; no live provider, Atlas, cache infrastructure, package or API changes; original indexes/constraints preserved | Evidence ready. No deployment authorization. |
| Acceptance decisions | E complete regressions, F fresh evidence reconciliation, this mapping | Independent final acceptance pending explicit separate approval. Production decision remains blocked by later mandatory gates. |

## Limitations and remaining production work

Host variation limits causal attribution; enrollment response latency remains variable despite reduced query work. Further speculative indexes, cross-request caching, pagination redesign and production concurrency/pool tuning were deferred. The Monaco bundle-size warning and transient responsive issue remain assigned to 8.4, together with its accessibility/optimization gates. Production configuration and CI, deployment-specific TLS/network/origin/cookie/readiness/worker checks, backup/restore and release rollback rehearsal, least-privilege credentials, hosted resource/capacity measurements, budget/entitlement and live-provider authorization, portfolio documentation and final production audit remain governed by 8.5–8.8 and earlier contracts. No production SLA, capacity, index storage estimate or release claim is made from local data.

## Evidence locations

- `.cache/phase83-benchmark-a42d1e0489d/`: Stage A/B original snapshots, manifests, `stage-b/reads-effective.jsonl`, raw retries, summaries and query plans.
- `.cache/phase83-benchmark-aa944347ef5/`: Stage C paired observations, all 79 response/plan probes, queue cadence and index repeats, `stage-c-comparison-final.json`, mixed control comparison, 143-file benchmark and 103-file regression manifest.
- `.cache/phase83-benchmark-a9995813924/`: Stage D full `stage-b-stage-d-optimized/` raw samples and summaries, `stage-d-read-comparison-final.json`, `stage-d-comparative-matrix.md`, overflow control/repeat and 95-file manifest.
- `.cache/phase83-stage-e/`: fresh regression logs and 56-file manifest; `.cache/phase77-browser-bf670dd0a4/`: Phase 7 browser verification/screenshots.
- `.cache/phase83-stage-f/`: fresh reconciliation and documentation verification. [Benchmark runbook](BACKEND_PERFORMANCE.md) contains restoration, reproduction, operational guidance and index procedures. [Stage F report](MILESTONE_8_3_STAGE_F.md) records cleanup and readiness.

## Per-operation historical comparison appendix

All 79 operations have 90 timed requests, 15 warmups and 3 cold observations. B is the effective historical baseline, D is the complete optimized matrix. Positive latency reduction indicates lower observed elapsed time. Expected responses/s includes the expected overflow 409. CPU is summed process seconds, RSS peak MiB and response bytes medians. The C paired baseline and optimized block values are in the selected table above and the comparison JSON; all explain documents, keys, returns and stages are in the actual plan summaries.

| ID / scenario / actor / route | p50 B → D ms | p50 reduction ms (%) | p95 B → D ms | p95 reduction ms (%) | Cold p50 B → D ms | Expected resp/s B → D | DB commands/req B → D | Bytes B → D | CPU s B → D | RSS MiB B → D | Errors B → D | Classification |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| 0 / empty / student / `/problems?page=1&limit=50` | 5.32 → 3.39 | 1.93 (36.27%) | 7.59 → 6.07 | 1.51 (19.94%) | 51.74 → 25.61 | 180.44 → 262.96 | 3.00 → 3.00 | 176.00 → 176.00 | 0.44 → 0.50 | 104.41 → 122.36 | 0 → 0 | Inconclusive |
| 1 / empty / student / `/problems?page=4&limit=50` | 5.25 → 3.14 | 2.11 (40.14%) | 7.83 → 5.14 | 2.69 (34.33%) | 47.99 → 26.35 | 180.85 → 279.14 | 3.00 → 3.00 | 175.00 → 175.00 | 0.50 → 0.39 | 104.47 → 125.82 | 0 → 0 | Inconclusive |
| 2 / empty / student / `/problems?page=100&limit=50` | 4.78 → 3.21 | 1.57 (32.76%) | 6.63 → 4.97 | 1.66 (24.99%) | 51.70 → 26.13 | 198.73 → 289.64 | 3.00 → 3.00 | 177.00 → 177.00 | 0.48 → 0.23 | 105.96 → 125.89 | 0 → 0 | Inconclusive |
| 3 / empty / student / `/problems?search=%5Bmatch%5D&sort=title&order=asc&page=1&limit=50` | 5.31 → 3.34 | 1.97 (37.15%) | 6.90 → 5.29 | 1.62 (23.41%) | 43.01 → 26.31 | 183.07 → 276.78 | 3.00 → 3.00 | 176.00 → 176.00 | 0.45 → 0.30 | 107.95 → 125.89 | 0 → 0 | Inconclusive |
| 4 / empty / student / `/problems?search=absent&limit=50` | 5.07 → 3.12 | 1.94 (38.35%) | 7.09 → 4.84 | 2.25 (31.74%) | 49.56 → 25.64 | 187.36 → 286.25 | 3.00 → 3.00 | 176.00 → 176.00 | 0.49 → 0.31 | 110.34 → 125.89 | 0 → 0 | Inconclusive |
| 5 / empty / student / `/problems?difficulty=easy&topic=arrays&sort=publishedAt&order=desc&limit=50` | 4.92 → 3.24 | 1.68 (34.18%) | 6.91 → 5.89 | 1.02 (14.79%) | 47.22 → 28.05 | 187.54 → 269.49 | 3.00 → 3.00 | 176.00 → 176.00 | 0.58 → 0.41 | 110.42 → 125.89 | 0 → 0 | Inconclusive |
| 6 / small / student / `/problems?page=1&limit=50` | 8.03 → 5.26 | 2.77 (34.49%) | 11.85 → 9.08 | 2.77 (23.39%) | 51.39 → 30.27 | 115.69 → 155.80 | 4.00 → 4.00 | 3738.00 → 3738.00 | 0.58 → 0.50 | 105.07 → 126.26 | 0 → 0 | Inconclusive |
| 7 / small / student / `/problems?page=4&limit=50` | 5.00 → 3.44 | 1.56 (31.19%) | 7.23 → 5.20 | 2.04 (28.15%) | 51.61 → 27.29 | 190.20 → 266.67 | 3.00 → 3.00 | 176.00 → 176.00 | 0.47 → 0.42 | 105.09 → 126.26 | 0 → 0 | Inconclusive |
| 8 / small / student / `/problems?page=100&limit=50` | 5.16 → 3.36 | 1.81 (34.98%) | 7.09 → 4.93 | 2.16 (30.50%) | 64.42 → 28.61 | 188.35 → 273.32 | 3.00 → 3.00 | 178.00 → 178.00 | 0.55 → 0.33 | 107.46 → 126.40 | 0 → 0 | Inconclusive |
| 9 / small / student / `/problems?search=%5Bmatch%5D&sort=title&order=asc&page=1&limit=50` | 7.90 → 5.59 | 2.32 (29.32%) | 11.75 → 7.55 | 4.20 (35.73%) | 62.60 → 29.85 | 118.48 → 170.12 | 4.00 → 4.00 | 994.00 → 994.00 | 0.61 → 0.34 | 110.75 → 126.48 | 0 → 0 | Inconclusive |
| 10 / small / student / `/problems?search=absent&limit=50` | 5.03 → 3.48 | 1.55 (30.76%) | 6.85 → 5.09 | 1.76 (25.70%) | 51.45 → 25.04 | 190.01 → 272.02 | 3.00 → 3.00 | 176.00 → 176.00 | 0.47 → 0.31 | 110.79 → 126.35 | 0 → 0 | Inconclusive |
| 11 / small / student / `/problems?difficulty=easy&topic=arrays&sort=publishedAt&order=desc&limit=50` | 7.78 → 5.21 | 2.57 (33.05%) | 11.09 → 9.20 | 1.90 (17.11%) | 53.50 → 30.76 | 119.53 → 165.26 | 4.00 → 4.00 | 719.00 → 719.00 | 0.74 → 0.48 | 110.79 → 126.35 | 0 → 0 | Inconclusive |
| 12 / history / student / `/problems?page=1&limit=50` | 13.04 → 9.00 | 4.04 (30.98%) | 17.34 → 12.80 | 4.54 (26.20%) | 65.49 → 35.80 | 71.95 → 102.57 | 4.00 → 4.00 | 6700.00 → 6700.00 | 0.86 → 0.53 | 127.36 → 161.36 | 0 → 0 | Inconclusive |
| 13 / history / student / `/problems?page=4&limit=50` | 12.71 → 8.70 | 4.01 (31.55%) | 19.75 → 13.86 | 5.88 (29.79%) | 57.80 → 41.00 | 71.71 → 102.71 | 4.00 → 4.00 | 6882.00 → 6882.00 | 0.68 → 0.56 | 127.59 → 160.73 | 0 → 0 | Inconclusive |
| 14 / history / student / `/problems?page=100&limit=50` | 4.78 → 3.21 | 1.57 (32.89%) | 7.41 → 5.78 | 1.63 (21.99%) | 43.61 → 24.62 | 193.61 → 275.42 | 3.00 → 3.00 | 179.00 → 179.00 | 0.30 → 0.28 | 127.64 → 160.74 | 0 → 0 | Inconclusive |
| 15 / history / student / `/problems?search=%5Bmatch%5D&sort=title&order=asc&page=1&limit=50` | 13.53 → 9.65 | 3.88 (28.70%) | 17.64 → 14.08 | 3.57 (20.21%) | 69.05 → 36.78 | 70.07 → 93.77 | 4.00 → 4.00 | 6739.00 → 6739.00 | 0.64 → 0.45 | 127.73 → 160.75 | 0 → 0 | Inconclusive |
| 16 / history / student / `/problems?search=absent&limit=50` | 5.79 → 3.76 | 2.03 (35.11%) | 7.50 → 6.03 | 1.47 (19.63%) | 53.40 → 27.70 | 168.39 → 240.62 | 3.00 → 3.00 | 176.00 → 176.00 | 0.27 → 0.23 | 127.73 → 160.39 | 0 → 0 | Inconclusive |
| 17 / history / student / `/problems?difficulty=easy&topic=arrays&sort=publishedAt&order=desc&limit=50` | 12.15 → 8.54 | 3.61 (29.74%) | 15.43 → 12.19 | 3.24 (21.00%) | 64.17 → 40.73 | 77.76 → 107.66 | 4.00 → 4.00 | 5574.00 → 5574.00 | 0.72 → 0.38 | 127.64 → 160.41 | 0 → 0 | Inconclusive |
| 18 / history / student / `/problems/bench-1/submissions?page=1&limit=50` | 5.43 → 3.73 | 1.71 (31.41%) | 6.86 → 5.36 | 1.51 (21.96%) | 48.63 → 27.03 | 174.49 → 237.57 | 3.00 → 3.00 | 3969.00 → 3969.00 | 0.49 → 0.31 | 127.71 → 160.57 | 0 → 0 | Inconclusive |
| 19 / history / student / `/submissions?page=1&limit=50` | 10.01 → 6.32 | 3.69 (36.89%) | 14.09 → 8.37 | 5.73 (40.62%) | 58.47 → 36.06 | 85.53 → 138.71 | 3.00 → 3.00 | 38343.00 → 38343.00 | 0.86 → 0.56 | 128.91 → 161.06 | 0 → 0 | Inconclusive |
| 20 / history / student / `/submissions?page=20&limit=50` | 11.49 → 8.04 | 3.45 (30.00%) | 15.48 → 10.95 | 4.53 (29.24%) | 59.88 → 34.49 | 77.54 → 111.50 | 3.00 → 3.00 | 38788.00 → 38788.00 | 0.87 → 0.58 | 128.91 → 161.06 | 0 → 0 | Inconclusive |
| 21 / history / student / `/submissions?page=100&limit=50` | 9.26 → 5.73 | 3.53 (38.09%) | 12.68 → 9.49 | 3.20 (25.22%) | 49.52 → 28.08 | 102.81 → 154.48 | 3.00 → 3.00 | 181.00 → 181.00 | 0.53 → 0.29 | 129.11 → 160.65 | 0 → 0 | Inconclusive |
| 22 / history / student / `/student/progress/summary` | 26.06 → 14.96 | 11.11 (42.61%) | 32.69 → 21.22 | 11.47 (35.10%) | 53.99 → 37.57 | 37.67 → 63.05 | 2.00 → 2.00 | 236.00 → 236.00 | 0.30 → 0.25 | 129.11 → 160.73 | 0 → 0 | Inconclusive |
| 23 / history / student / `/student/progress/problems?page=1&limit=50` | 29.34 → 16.46 | 12.87 (43.88%) | 40.71 → 23.92 | 16.79 (41.24%) | 75.46 → 40.68 | 32.46 → 56.14 | 2.00 → 2.00 | 23316.00 → 23316.00 | 0.72 → 0.77 | 129.46 → 161.58 | 0 → 0 | Inconclusive |
| 24 / history / student / `/student/dashboard` | 2.73 → 1.53 | 1.20 (43.89%) | 3.99 → 2.53 | 1.45 (36.41%) | 37.15 → 18.24 | 344.57 → 588.51 | 1.00 → 1.00 | 182.00 → 182.00 | 0.23 → 0.16 | 129.52 → 161.62 | 0 → 0 | Inconclusive |
| 25 / history / student / `/student/analytics/overview` | 96.80 → 34.04 | 62.77 (64.84%) | 128.99 → 44.05 | 84.93 (65.85%) | 167.81 → 60.16 | 9.84 → 28.64 | 6.00 → 7.00 | 32705.00 → 32705.00 | 2.34 → 2.11 | 149.46 → 133.01 | 0 → 0 | Inconclusive |
| 26 / history / student / `/student/analytics/difficulty` | 96.75 → 27.80 | 68.95 (71.27%) | 122.79 → 37.39 | 85.39 (69.55%) | 162.17 → 64.18 | 10.15 → 33.24 | 5.00 → 6.00 | 882.00 → 882.00 | 1.36 → 1.34 | 149.72 → 133.07 | 0 → 0 | Inconclusive |
| 27 / history / student / `/student/analytics/topics` | 103.30 → 28.27 | 75.02 (72.63%) | 141.09 → 37.03 | 104.06 (73.75%) | 147.69 → 59.80 | 9.24 → 32.11 | 5.00 → 6.00 | 30750.00 → 30750.00 | 1.69 → 1.36 | 150.42 → 133.08 | 0 → 0 | Demonstrably improved |
| 28 / history / student / `/student/analytics/recent-activity?limit=8` | 5.84 → 3.23 | 2.61 (44.73%) | 9.23 → 5.03 | 4.20 (45.50%) | 42.88 → 28.96 | 151.37 → 287.05 | 2.00 → 2.00 | 2983.00 → 2983.00 | 0.42 → 0.17 | 150.42 → 133.09 | 0 → 0 | Inconclusive |
| 29 / history / student / `/student/analytics/activity?period=90` | 27.17 → 13.84 | 13.34 (49.08%) | 38.43 → 24.70 | 13.73 (35.72%) | 81.44 → 44.18 | 35.48 → 58.34 | 4.00 → 4.00 | 45314.00 → 45316.00 | 0.95 → 0.63 | 143.71 → 132.96 | 0 → 0 | Inconclusive |
| 30 / history / empty / `/student/dashboard` | 2.75 → 1.47 | 1.28 (46.52%) | 4.22 → 2.44 | 1.78 (42.22%) | 32.84 → 19.38 | 335.37 → 615.10 | 1.00 → 1.00 | 178.00 → 178.00 | 0.22 → 0.15 | 130.43 → 161.72 | 0 → 0 | Inconclusive |
| 31 / history / empty / `/student/analytics/overview` | 11.74 → 8.71 | 3.03 (25.82%) | 25.42 → 11.76 | 13.66 (53.74%) | 74.64 → 43.84 | 69.66 → 100.96 | 5.00 → 5.00 | 35125.00 → 35125.00 | 1.14 → 0.81 | 149.85 → 133.23 | 0 → 0 | Inconclusive |
| 32 / history / empty / `/student/analytics/difficulty` | 10.34 → 6.98 | 3.36 (32.51%) | 21.93 → 9.96 | 11.97 (54.58%) | 68.19 → 36.64 | 83.10 → 134.48 | 4.00 → 4.00 | 819.00 → 819.00 | 1.08 → 0.50 | 150.15 → 133.23 | 0 → 0 | Inconclusive |
| 33 / history / empty / `/student/analytics/topics` | 10.24 → 6.95 | 3.29 (32.14%) | 15.25 → 8.72 | 6.54 (42.85%) | 66.73 → 38.72 | 85.13 → 130.51 | 4.00 → 4.00 | 30467.00 → 30467.00 | 1.08 → 0.61 | 150.24 → 133.09 | 0 → 0 | Inconclusive |
| 34 / history / empty / `/student/analytics/recent-activity?limit=8` | 5.37 → 2.82 | 2.55 (47.47%) | 9.13 → 4.31 | 4.82 (52.83%) | 48.50 → 23.32 | 173.40 → 330.85 | 2.00 → 2.00 | 147.00 → 147.00 | 0.34 → 0.20 | 150.25 → 133.09 | 0 → 0 | Inconclusive |
| 35 / history / empty / `/student/analytics/activity?period=90` | 9.22 → 5.93 | 3.29 (35.68%) | 16.82 → 8.31 | 8.51 (50.61%) | 57.81 → 35.04 | 82.52 → 138.44 | 4.00 → 4.00 | 41956.00 → 41956.00 | 0.91 → 0.40 | 148.21 → 133.03 | 0 → 0 | Inconclusive |
| 36 / tracks / student / `/placement-tracks?page=1&limit=25` | 9.94 → 6.97 | 2.97 (29.88%) | 16.60 → 9.79 | 6.81 (41.04%) | 63.32 → 38.40 | 89.51 → 133.97 | 3.00 → 3.00 | 9886.00 → 9886.00 | 0.97 → 0.52 | 160.41 → 169.46 | 0 → 0 | Inconclusive |
| 37 / tracks / student / `/placement-tracks?page=10&limit=25` | 10.12 → 6.85 | 3.27 (32.32%) | 13.81 → 8.67 | 5.14 (37.21%) | 66.83 → 34.39 | 91.82 → 140.60 | 3.00 → 3.00 | 9846.00 → 9846.00 | 1.20 → 0.67 | 160.08 → 169.71 | 0 → 0 | Inconclusive |
| 38 / tracks / student / `/placement-tracks/track-0` | 9.21 → 6.21 | 3.00 (32.60%) | 11.79 → 8.34 | 3.45 (29.24%) | 56.64 → 32.35 | 98.86 → 146.29 | 3.00 → 3.00 | 19620.00 → 19620.00 | 0.97 → 0.50 | 161.40 → 171.31 | 0 → 0 | Inconclusive |
| 39 / tracks / student / `/student/placement-tracks?page=1&limit=25` | 49.05 → 28.08 | 20.98 (42.76%) | 81.71 → 48.58 | 33.14 (40.55%) | 141.58 → 84.78 | 16.01 → 26.46 | 6.00 → 6.00 | 382618.00 → 382618.00 | 6.05 → 3.97 | 175.23 → 173.73 | 0 → 0 | Demonstrably improved (database work; latency attribution inconclusive) |
| 40 / tracks / student / `/student/placement-tracks/381acff520bedf5d1bc97a93/progress` | 16.59 → 10.74 | 5.85 (35.25%) | 22.68 → 16.15 | 6.53 (28.80%) | 81.91 → 44.22 | 56.84 → 82.06 | 5.00 → 5.00 | 15344.00 → 15344.00 | 0.92 → 0.75 | 175.25 → 173.73 | 0 → 0 | Inconclusive |
| 41 / planner / student / `/student/revisions/overview` | 140.35 → 52.34 | 88.01 (62.71%) | 198.77 → 71.73 | 127.04 (63.91%) | 230.50 → 87.26 | 6.63 → 17.50 | 12.00 → 10.00 | 2363.00 → 2363.00 | 3.47 → 1.90 | 116.54 → 129.10 | 0 → 0 | Demonstrably improved |
| 42 / planner / student / `/student/revisions?category=overdue&page=1&limit=25` | 43.54 → 26.43 | 17.11 (39.30%) | 74.45 → 39.38 | 35.08 (47.11%) | 95.85 → 51.70 | 19.85 → 32.45 | 3.00 → 3.00 | 13370.00 → 13370.00 | 0.89 → 0.66 | 117.13 → 128.90 | 0 → 0 | Inconclusive |
| 43 / planner / student / `/student/revisions?category=unavailable&page=1&limit=25` | 42.17 → 24.78 | 17.39 (41.24%) | 55.28 → 36.66 | 18.62 (33.69%) | 79.59 → 46.60 | 22.97 → 35.78 | 3.00 → 3.00 | 959.00 → 959.00 | 0.52 → 0.41 | 117.31 → 129.36 | 0 → 0 | Inconclusive |
| 44 / planner / student / `/student/revisions/history?page=1&limit=25` | 5.44 → 3.01 | 2.42 (44.55%) | 8.11 → 4.84 | 3.28 (40.40%) | 43.14 → 23.04 | 176.90 → 305.22 | 2.00 → 2.00 | 174.00 → 174.00 | 0.42 → 0.34 | 112.16 → 122.31 | 0 → 0 | Inconclusive |
| 45 / planner / student / `/student/practice-preferences` | 5.80 → 3.42 | 2.37 (40.93%) | 8.20 → 4.80 | 3.41 (41.54%) | 44.51 → 23.91 | 169.17 → 277.35 | 2.00 → 2.00 | 289.00 → 289.00 | 0.56 → 0.25 | 115.55 → 117.84 | 0 → 0 | Inconclusive |
| 46 / planner / student / `/student/study-plan/today` | 51.88 → 26.03 | 25.86 (49.84%) | 63.32 → 37.09 | 26.23 (41.42%) | 107.60 → 61.21 | 19.18 → 35.60 | 8.00 → 8.00 | 606.00 → 606.00 | 1.26 → 0.73 | 115.69 → 129.36 | 0 → 0 | Demonstrably improved |
| 47 / planner / student / `/student/study-plan/history?page=1&limit=25` | 32.11 → 19.57 | 12.54 (39.05%) | 45.44 → 27.92 | 17.52 (38.55%) | 100.78 → 49.09 | 28.50 → 46.13 | 6.00 → 6.00 | 32296.00 → 32296.00 | 1.14 → 0.83 | 115.65 → 130.09 | 0 → 0 | Inconclusive |
| 48 / planner / student / `/student/daily-goals` | 45.92 → 24.97 | 20.96 (45.64%) | 86.84 → 33.80 | 53.05 (61.08%) | 96.78 → 53.63 | 20.07 → 36.19 | 6.00 → 6.00 | 488.00 → 488.00 | 0.77 → 0.47 | 117.11 → 130.76 | 0 → 0 | Inconclusive |
| 49 / institutions / coordinator / `/coordinator/institutions` | 16.79 → 8.59 | 8.20 (48.84%) | 55.31 → 36.94 | 18.37 (33.21%) | 80.18 → 60.40 | 44.31 → 85.66 | 4.00 → 4.00 | 432.00 → 432.00 | 0.56 → 0.44 | 105.29 → 115.89 | 0 → 0 | Inconclusive |
| 50 / institutions / coordinator / `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/batches` | 80.71 → 25.81 | 54.91 (68.03%) | 90.39 → 46.44 | 43.95 (48.62%) | 125.18 → 78.72 | 12.71 → 34.34 | 7.00 → 7.00 | 869.00 → 869.00 | 0.84 → 0.48 | 105.55 → 116.21 | 0 → 0 | Inconclusive |
| 51 / institutions / coordinator / `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/students` | 80.66 → 24.14 | 56.52 (70.07%) | 96.34 → 33.00 | 63.35 (65.75%) | 121.56 → 79.41 | 12.71 → 38.35 | 6.00 → 6.00 | 4614.00 → 4614.00 | 0.84 → 0.52 | 105.64 → 115.78 | 0 → 0 | Inconclusive |
| 52 / institutions / coordinator / `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/batches/523961b3172d045319740c40/students` | 50.23 → 15.07 | 35.15 (69.99%) | 83.69 → 19.65 | 64.04 (76.52%) | 106.78 → 70.72 | 19.42 → 63.52 | 7.00 → 7.00 | 3093.00 → 3093.00 | 0.91 → 0.44 | 105.59 → 115.46 | 0 → 0 | Inconclusive |
| 53 / institutions / coordinator / `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments?page=1&limit=25` | 16.43 → 8.48 | 7.95 (48.39%) | 60.93 → 10.86 | 50.07 (82.18%) | 103.59 → 64.01 | 42.60 → 113.82 | 6.00 → 6.00 | 4756.00 → 4756.00 | 1.14 → 0.47 | 106.04 → 115.77 | 0 → 0 | Inconclusive |
| 54 / institutions / coordinator / `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments/2d8b251e84a0de459a62b6dd/participants?page=1&limit=25` | 32.33 → 14.43 | 17.89 (55.35%) | 83.53 → 18.04 | 65.50 (78.41%) | 107.59 → 77.36 | 21.77 → 66.37 | 12.00 → 12.00 | 4051.00 → 4051.00 | 1.29 → 0.98 | 106.95 → 116.21 | 0 → 0 | Inconclusive |
| 55 / institutions / coordinator / `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments/2d8b251e84a0de459a62b6dd/results?page=1&limit=25` | 34.16 → 12.18 | 21.98 (64.34%) | 80.12 → 19.99 | 60.13 (75.05%) | 114.87 → 75.73 | 21.70 → 72.08 | 8.00 → 8.00 | 23140.00 → 23140.00 | 1.25 → 0.89 | 98.52 → 116.36 | 0 → 0 | Inconclusive |
| 56 / institutions / coordinator / `/coordinator/institutions/13b1c8d959c75aa8b23ebae1/assessments/2d8b251e84a0de459a62b6dd/leaderboard?page=1&limit=25` | 30.90 → 11.62 | 19.28 (62.39%) | 79.93 → 14.51 | 65.42 (81.84%) | 105.63 → 73.69 | 24.32 → 84.98 | 8.00 → 8.00 | 5637.00 → 5637.00 | 0.94 → 0.67 | 99.01 → 116.55 | 0 → 0 | Inconclusive |
| 57 / institutions / member-0 / `/student/assessments?page=1&limit=25` | 31.86 → 16.23 | 15.63 (49.05%) | 82.22 → 37.88 | 44.35 (53.94%) | 113.40 → 75.25 | 24.26 → 52.20 | 9.00 → 9.00 | 2112.00 → 2112.00 | 1.13 → 0.97 | 106.98 → 115.68 | 0 → 0 | Inconclusive |
| 58 / institutions / member-0 / `/student/assessments/2d8b251e84a0de459a62b6dd` | 30.61 → 11.19 | 19.41 (63.43%) | 82.47 → 15.49 | 66.98 (81.21%) | 96.73 → 70.48 | 26.17 → 85.47 | 10.00 → 10.00 | 892.00 → 892.00 | 1.23 → 0.53 | 107.21 → 115.88 | 0 → 0 | Inconclusive |
| 59 / institutions / member-0 / `/student/assessment-attempts/4f03dc30f2f56cbf7435f68b` | 30.16 → 11.76 | 18.40 (61.00%) | 82.83 → 16.48 | 66.35 (80.10%) | 99.83 → 69.97 | 25.03 → 74.62 | 11.00 → 11.00 | 494.00 → 494.00 | 1.31 → 0.64 | 107.22 → 116.38 | 0 → 0 | Inconclusive |
| 60 / institutions / member-0 / `/student/assessment-attempts/4f03dc30f2f56cbf7435f68b/result` | 16.63 → 9.16 | 7.47 (44.92%) | 52.74 → 12.55 | 40.19 (76.21%) | 91.12 → 66.44 | 45.34 → 102.30 | 7.00 → 7.00 | 1272.00 → 1272.00 | 0.89 → 0.50 | 106.99 → 116.55 | 0 → 0 | Inconclusive |
| 61 / institutions / member-0 / `/student/assessments/2d8b251e84a0de459a62b6dd/leaderboard?page=1&limit=25` | 41.79 → 14.00 | 27.79 (66.50%) | 84.33 → 16.62 | 67.71 (80.29%) | 117.56 → 77.34 | 20.45 → 70.42 | 12.00 → 12.00 | 5412.00 → 5412.00 | 1.63 → 0.75 | 107.31 → 116.55 | 0 → 0 | Inconclusive |
| 62 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/dashboard/overview` | 89.43 → 28.26 | 61.16 (68.39%) | 111.63 → 81.17 | 30.45 (27.28%) | 176.44 → 127.27 | 11.23 → 28.77 | 21.00 → 21.00 | 3046.00 → 3046.00 | 3.15 → 2.09 | 113.29 → 117.38 | 0 → 0 | Inconclusive |
| 63 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/topics` | 61.35 → 15.98 | 45.37 (73.95%) | 87.51 → 22.82 | 64.69 (73.92%) | 128.02 → 75.93 | 17.04 → 58.26 | 9.00 → 9.00 | 10823.00 → 10823.00 | 1.06 → 0.94 | 113.29 → 116.82 | 0 → 0 | Inconclusive |
| 64 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/difficulty` | 56.69 → 15.21 | 41.48 (73.17%) | 85.00 → 21.69 | 63.31 (74.48%) | 124.13 → 77.58 | 19.28 → 62.67 | 9.00 → 9.00 | 941.00 → 941.00 | 1.40 → 0.78 | 113.24 → 116.53 | 0 → 0 | Inconclusive |
| 65 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/readiness` | 57.47 → 15.00 | 42.47 (73.90%) | 86.21 → 19.02 | 67.19 (77.93%) | 126.40 → 77.22 | 19.04 → 63.53 | 9.00 → 9.00 | 623.00 → 623.00 | 1.13 → 0.64 | 112.71 → 116.53 | 0 → 0 | Demonstrably improved |
| 66 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/assessments?page=1&limit=25&gradingMode=simulated` | 64.12 → 20.49 | 43.63 (68.04%) | 86.98 → 26.71 | 60.27 (69.29%) | 132.86 → 92.66 | 16.66 → 45.48 | 18.00 → 18.00 | 3563.00 → 3563.00 | 2.08 → 1.22 | 112.99 → 116.28 | 0 → 0 | Inconclusive |
| 67 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/students/6b3295c99f617a79c6cefa0f/analytics` | 84.82 → 28.04 | 56.79 (66.95%) | 106.60 → 80.11 | 26.49 (24.85%) | 162.76 → 109.79 | 12.03 → 27.67 | 24.00 → 24.00 | 33607.00 → 33607.00 | 3.48 → 1.75 | 114.68 → 116.98 | 0 → 0 | Inconclusive |
| 68 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/batches?page=1&limit=25` | 88.34 → 30.54 | 57.80 (65.43%) | 107.11 → 84.09 | 23.02 (21.50%) | 215.35 → 108.64 | 11.39 → 25.52 | 22.00 → 22.00 | 6432.00 → 6432.00 | 2.94 → 1.47 | 104.23 → 117.38 | 0 → 0 | Inconclusive |
| 69 / coord_small / coordinator / `/coordinator/institutions/6b3295c99f617a79c6cefa16/analytics/readiness?batchId=6b3295c99f617a79c6cefa24` | 60.00 → 15.65 | 44.35 (73.91%) | 84.17 → 21.63 | 62.54 (74.30%) | 121.71 → 83.16 | 18.08 → 61.13 | 10.00 → 10.00 | 659.00 → 659.00 | 1.22 → 0.70 | 104.87 → 117.78 | 0 → 0 | Inconclusive |
| 70 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/dashboard/overview` | 552.56 → 228.79 | 323.77 (58.59%) | 683.03 → 277.38 | 405.65 (59.39%) | 699.86 → 274.33 | 1.80 → 4.42 | 37.00 → 37.00 | 3056.00 → 3056.00 | 12.72 → 9.39 | 331.82 → 356.37 | 0 → 0 | Demonstrably improved |
| 71 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/topics` | 519.70 → 225.80 | 293.90 (56.55%) | 636.70 → 243.82 | 392.88 (61.71%) | 648.78 → 249.02 | 1.90 → 4.46 | 25.00 → 25.00 | 10957.00 → 10957.00 | 8.89 → 7.41 | 332.33 → 356.40 | 0 → 0 | Inconclusive |
| 72 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/difficulty` | 520.80 → 228.32 | 292.48 (56.16%) | 632.32 → 247.48 | 384.84 (60.86%) | 644.53 → 256.58 | 1.90 → 4.37 | 25.00 → 25.00 | 978.00 → 978.00 | 9.61 → 7.77 | 332.33 → 356.94 | 0 → 0 | Inconclusive |
| 73 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/readiness` | 523.79 → 226.29 | 297.50 (56.80%) | 623.32 → 242.44 | 380.88 (61.10%) | 718.99 → 262.56 | 1.88 → 4.42 | 25.00 → 25.00 | 631.00 → 631.00 | 10.08 → 7.23 | 332.47 → 356.96 | 0 → 0 | Demonstrably improved |
| 74 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/assessments?page=1&limit=25&gradingMode=simulated` | 118.61 → 94.27 | 24.34 (20.52%) | 143.89 → 127.24 | 16.65 (11.57%) | 216.13 → 123.37 | 8.40 → 10.39 | 19.00 → 19.00 | 3565.00 → 3565.00 | 2.08 → 1.92 | 332.32 → 356.50 | 0 → 0 | Inconclusive |
| 75 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/students/6b3297cfa70b32e882fe6461/analytics` | 85.78 → 39.89 | 45.89 (53.49%) | 109.77 → 83.73 | 26.04 (23.72%) | 331.99 → 113.17 | 11.56 → 18.29 | 24.00 → 24.00 | 33607.00 → 33607.00 | 2.45 → 1.88 | 332.40 → 356.87 | 0 → 0 | Inconclusive |
| 76 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/batches?page=1&limit=25` | 542.52 → 241.95 | 300.57 (55.40%) | 687.07 → 259.71 | 427.35 (62.20%) | 799.20 → 279.96 | 1.78 → 4.72 | 38.00 → 38.00 | 6434.00 → 6434.00 | 11.42 → 7.94 | 333.49 → 364.59 | 0 → 0 | Inconclusive |
| 77 / coord_large / coordinator / `/coordinator/institutions/6b3297cfa70b32e882fe6468/analytics/readiness?batchId=6b3297cfa70b32e882fe6476` | 63.11 → 18.24 | 44.87 (71.09%) | 86.27 → 23.82 | 62.44 (72.39%) | 124.91 → 80.46 | 16.80 → 55.52 | 10.00 → 10.00 | 659.00 → 659.00 | 1.14 → 0.77 | 332.88 → 365.47 | 0 → 0 | Inconclusive |
| 78 / coord_overflow / coordinator / `/coordinator/institutions/6b32969dc52f3cfde72d5805/analytics/topics` | 67.52 → 45.07 | 22.45 (33.25%) | 90.16 → 57.47 | 32.68 (36.25%) | 141.40 → 67.05 | 14.26 → 22.02 | 8.00 → 8.00 | 143.00 → 143.00 | 1.76 → 1.34 | 98.28 → 103.86 | 0 → 0 | Unchanged within measured variation |

## Controlled workload comparison appendix

C pre-change to D. Positive latency reduction means faster, and positive throughput change means higher active rate. Payload median is HTTP response bytes for mixed reads or accepted queue admissions. Planner service operations have no HTTP payload. Process CPU/RSS is measured during the associated timed blocks. Assessment capacity exceptions are expected and excluded from unexpected admission errors.

| Workload | p50 reduction ms (%) | p95 reduction ms (%) | Throughput change/s (%) | CPU s C to D | RSS MiB C to D | Payload B C to D | Errors C to D |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| planner generate | 103.81 (57.13%) | 117.82 (58.12%) | 7.25 (131.83%) | 2.98 → 2.03 | 224.55 → 232.21 | N/A → N/A | 0 → 0 |
| planner refresh | 101.81 (56.78%) | 114.67 (58.44%) | 7.20 (128.21%) | 2.47 → 1.90 | 236.29 → 248.04 | N/A → N/A | 0 → 0 |
| planner replay | 17.36 (45.78%) | 18.21 (40.87%) | 21.22 (82.15%) | 0.51 → 0.36 | 247.50 → 249.30 | N/A → N/A | 0 → 0 |
| queue 1 | 4656.00 (92.42%) | 10414.00 (94.41%) | 9.07 (1265.39%) | 2.61 → 0.89 | 152.84 → 155.12 | 692.00 → 692.00 | 0 → 0 |
| queue 4 | 4550.00 (90.80%) | 10213.00 (92.48%) | 8.99 (1248.40%) | 2.25 → 1.26 | 118.25 → 158.22 | 692.00 → 692.00 | 0 → 0 |
| queue 8 | 4444.00 (86.34%) | 10142.00 (91.13%) | 6.93 (972.89%) | 2.45 → 1.75 | 133.95 → 161.07 | 692.00 → 692.00 | 0 → 0 |
| assessment_queue 1 | 54.00 (3.70%) | 33.00 (2.17%) | 0.01 (1.57%) | 1.91 → 1.69 | 155.01 → 154.95 | 738.00 → 738.00 | 0 → 0 |
| assessment_queue 4 | -12.00 (-0.86%) | 27.00 (1.78%) | 0.01 (0.74%) | 1.81 → 1.14 | 118.46 → 120.83 | 738.00 → 738.00 | 0 → 0 |
| mixed 1 | 19.72 (50.21%) | 232.53 (63.57%) | 15.50 (133.27%) | 2.89 → 2.03 | 237.83 → 238.17 | 3969.00 → 3969.00 | 0 → 0 |
| mixed 4 | 15.63 (39.55%) | 257.67 (64.25%) | 22.47 (159.27%) | 3.13 → 1.76 | 247.95 → 252.72 | 3969.00 → 3969.00 | 0 → 0 |
| mixed 8 | 6.50 (15.65%) | 148.80 (45.78%) | 21.65 (92.69%) | 2.30 → 2.17 | 219.04 → 225.52 | 3969.00 → 3969.00 | 0 → 0 |
