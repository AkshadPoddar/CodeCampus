# Milestone 8.3 — Stage D comprehensive comparative benchmarking

December 29, 2026. Stage D only, authorized by the project owner. This report records comparative benchmark verification separately from independent Milestone 8.3 acceptance and production readiness.

## Repository and environment

- Clean entry on `feature/phase-8-production-readiness`, HEAD `66474dee4d8b8e46db93298e82da3f54fefe4778` (Stage C optimization commit). Verified Stage A/B `0703b67`, A-01 `e709a0c`, A-02 `19dff4c`, independent 8.2 acceptance `b537198` (30/30 mandatory local criteria). No application source edits authorized for this stage.
- Verified all 18 Stage C candidate hashes, 143 benchmark evidence hashes, 103 regression evidence hashes and both lockfile hashes against its handoff manifest. Verified the original 66 Stage B raw evidence hashes, six measurement source hashes and measurement configuration, all 11 live document/index snapshots and both saved snapshot sets. Original evidence retained.
- Verified owned MongoDB Community replica `phase83bench`, loopback `127.0.0.1:27984`, PID 27052, original data path and exactly 11 synthetic fixture databases plus admin/config/local. No Atlas or live JDoodle configuration used.
- Fresh evidence directory `.cache/phase83-benchmark-a9995813924/`, separate from Stage B and Stage C. Entry verification and run logs are in `.cache/phase83-stage-d/`. Fixed assessment/coordinator reference clock and current local date match the Stage C paired day. Readiness is checked individually by the existing benchmark workers.
- Independently evaluated the declared enrollment index on an isolated clone: 25 documents and 201 keys examined before, 25 documents and 25 keys after, 25 identical ordered results, blocking sort eliminated, new index size 24,576 bytes. Owned clone removed. Created only this approved index temporarily on the original synthetic track fixture for optimized timing, preserving all existing indexes and original snapshot evidence. Record `track-index-evaluation.json` contains both actual plans, and `temporary-index.json` identifies the temporary addition.

## Measurement protocol

The original `measurement.json`, HTTP read harness, synthetic fixture values, mock provider and rate-limit pacing are used. Each of 79 historical operations is scheduled for 5 warmups and 30 timed requests per block, three blocks, plus three cold observations. The original effective Stage B measurements and Stage C paired measurements remain separate baselines. Timing uses nearest-rank p50 and p95, command monitoring and expected status/response validation. Do not infer production capacity from local synthetic results.

## Complete optimized read matrix

Fresh full matrix completed **7,110/7,110 timed reads**, 1,185 warmups and 237/237 cold observations across all 79 historical operation definitions. Zero unexpected statuses, unstable response hashes or cold errors. All 79 responses exactly match the Stage C normalized hashes; 74 match historical Stage B hashes. The five date-window changes were already reconciled at Stage C (activity histories, revision overview, plan today and daily goals). 7,020 HTTP 200 and 90 expected HTTP 409 measured outcomes. All 79 Stage D median and p95 values are lower than historical Stage B. Host timing differs substantially from Stage B and Stage C, so the historical improvement alone cannot establish causation for an unpaired operation.

| Operation | Historical B p50/p95 ms | Paired C pre-change p50/p95 ms | Fresh D p50/p95 ms | Commands/request paired → D |
| --- | ---: | ---: | ---: | ---: |
| 27 student topics | 103.30/141.09 | 69.57/91.88 | 28.27/37.03 | 5 → 6 |
| 39 enrollment page | 49.05/81.71 | 32.85/53.92 | 28.08/48.58 | 6 → 6 |
| 41 revision overview | 140.35/198.77 | 86.12/127.12 | 52.34/71.73 | 12 → 10 |
| 46 plan today | 51.88/63.32 | 28.56/41.40 | 26.03/37.09 | 8 → 8 |
| 65 small readiness | 57.47/86.21 | 21.78/54.79 | 15.00/19.02 | 9 → 9 |
| 70 large overview | 552.56/683.03 | 344.02/434.56 | 228.79/277.38 | 37 → 37 |
| 73 large readiness | 523.79/623.32 | 330.34/449.95 | 226.29/242.44 | 25 → 25 |
| 78 cohort overflow (409) | 67.52/90.16 | 39.51/50.35 | 45.07/57.47 | 8 → 8 |

All 347 actual distinct execution-plan captures succeeded. Fresh semantic checks **67/67** and boundary checks **36/36** passed using the existing `verify-baseline.js` procedure, including scope/role rejection, rate limit, historical calculations and the 200/201 cohort boundary. Raw sampled responses retain expected status, body hashes, bytes, command counts, per-block timing and resource measurements. The complete comparison JSON in the fresh evidence root includes all 79 per-operation metrics and before/after block distributions. Targeted plan reductions independently reproduce the Stage C mechanism; the complete explain summaries and index inventories accompany the final run.

## Mixed workload

All 270 fresh measured requests and 45 warmups succeeded; same six route mix, three 30-sample blocks at each level. No unexpected status or unstable response.

| Clients | Stage C paired pre-change p50/p95 | Stage D p50/p95 | Historical B / paired C / D active req/s |
| ---: | ---: | ---: | ---: |
| 1 | 39.28/365.80 | 19.56/133.27 | 7.95 / 11.63 / 27.13 |
| 4 | 39.52/401.04 | 23.89/143.37 | 10.23 / 14.11 / 36.58 |
| 8 | 41.53/325.03 | 35.03/176.23 | 14.20 / 23.35 / 45.00 |

These fresh results also improve on the two optimized Stage C mixed runs and the later fresh pre-change control. Throughput is active batch throughput; pacing and wall throughput are stored separately. Command counts, payload and process resource measurements remain in raw and summary evidence.

## Controlled planner and mock worker

Planner generated, refreshed and replayed 90 measured service operations each, no errors. Concurrent generation returned one created and one replay result; HTTP generation/replay/refresh 201/200/200. Controlled dates, issued snapshot and refresh limits retained.

| Planner | Paired C pre-change p50/p95 ms | Fresh D p50/p95 ms |
| --- | ---: | ---: |
| Generate | 181.70/202.71 | 77.89/84.89 |
| Refresh | 179.32/196.20 | 77.51/81.53 |
| Replay | 37.92/44.57 | 20.56/26.35 |

| Workload / clients | Paired C pre-change completion p50/p95 ms | Fresh D completion p50/p95 ms | Paired C → D jobs/s |
| --- | ---: | ---: | ---: |
| Practice 1 | 5038/11031 | 382/617 | 0.716 → 9.782 |
| Practice 4 | 5011/11043 | 461/830 | 0.720 → 9.712 |
| Practice 8 | 5147/11129 | 703/987 | 0.713 → 7.647 |
| Assessment 1 | 1461/1523 | 1407/1490 | 0.806 → 0.819 |
| Assessment 4 | 1395/1514 | 1407/1487 | 0.808 → 0.814 |

Practice all 72 measured jobs completed, 16 mock calls consumed per eight-job batch and reserved/uncertain zero. Assessment all 24 measured jobs completed, nine expected capacity rejections per level legally retried, eight mock calls consumed per four-job batch and reserved/uncertain zero. Capacity burst accepted 10 and rejected 22 of 32, consumed 20. Duplicate-lease restart preserved one execution and zero reserved/uncertain; interruption recovery retained consumed 2, uncertain 1, reserved 0. Idle poll probes remained three. The eight-client assessment scenario accepted four plus four idempotent replays, four completed, consumed 8, reserved 0, and concurrent finalization returned four results for both callers. The corrected assessment polling regression did not recur. Practice c8 admission p95 440.71 ms is above the paired aggregate p95 423.90, within the pre-change three-block maximum range 414.18–472.39; contention abort counts were 40/49/32 versus 42/29/34 before, with no change to the shared gate. Completion p95 improved substantially. No accounting or lifecycle deviation.

Prior Stage C final full regression (761 backend, 141 frontend, lint/build, 291 Newman requests and 1,384 assertions and three browser workflows) is reused after successful hash verification of all source/test paths and evidence. Stage D performs fresh benchmark semantic, boundary and mutable workload checks. A-01/A-02 source and regression paths remain unchanged at accepted commits. No application implementation edits.

## Explain and index verification

Fresh 347/347 successful explain captures compared with 439 historical captures. No winning collection scans or observed disk spills in either summary. Representative actual plans reproduced the following results.

| Query | Historical B | Fresh D |
| --- | --- | --- |
| Scoped large coordinator execution chunk | 250 documents, 250–251 keys, 125 returned facts, 125 problem lookup documents/keys | Same scope-leading `userId_1_type_1_createdAt_-1__id_-1`, same cursor and results, zero per-fact lookup documents/keys |
| History topic facts | 960 documents/keys, 252 facts, 252 problem lookup documents/keys | Same scoped `status_1_userId_1` access, 960 documents/keys, 252 facts, zero per-fact lookup; bounded fallback topic query |
| Revision overview | 122 count, 100 ranked, zero upcoming lookup documents | 122 lookup documents shared across the bounded facet; 12 → 10 commands/request |
| Unfiltered enrollment page | 25 returned, 25 documents, 201 keys, blocking SORT, status-leading owner index | 25 returned, 25 documents, 25 keys, no blocking SORT, `studentId_1_enrolledAt_-1__id_-1` |

Fresh independent index evaluation confirms the same ordered IDs and 24,576-byte additional index. The read-matrix explain verifies that the application uses it. The index was temporarily added only for the optimized measurements and removed after measurement; existing indexes remain. `index-sizes.json` represents the restored inventory, whereas the independent evaluation records the actual added index cost. Plans, command counts, CPU/RSS, payload and throughput statistics are in `stage-b-stage-d-optimized/summary.json` and the explain/read tables. MongoDB process sampling began during the serial run (after initial measurements), and continued through the focused recheck: 5,340 observations, 219.95 CPU seconds over the observed interval, peak RSS 240,951,296 bytes and private bytes 444,137,472. Per-request CPU/RSS and before/after Mongo resources cover the corresponding measured batches. No production throughput extrapolation.

## Focused regression investigation

The original optimized 201-student overflow had p50/p95 45.07/57.47 ms against Stage C paired baseline 39.51/50.35. The existing overflow scope guard is unchanged and the expected 409 body, eight commands/request and 143-byte payload matched. Retained the initial observation. Re-executed exactly this workload, three 30-request blocks and 15 warmups per side, using an isolated copy of accepted pre-optimization `b537198` from the verified Stage C archive and the unchanged final candidate. No working-tree source modification. The fresh pre-change control was 48.20/69.60 ms and optimized repeat 46.96/51.71 ms. All 180 additional measured responses and 30 warmups returned expected 409 with the identical normalized hash. Initial Stage D block medians 38.95/37.35/49.81 ms, fresh control 48.20/48.16/48.00 ms and repeat 48.37/45.92/46.96 ms support the observed run-to-run difference; no reproduced regression. The extracted temporary source was removed after the run.

Final per-operation classifications in `stage-d-read-comparison-final.json` and `stage-d-comparative-matrix.md`: seven demonstrably improved (including enrollment's deterministic index work, with endpoint latency attribution inconclusive), one unchanged within measured variation (overflow), zero regressed and 71 inconclusive for causal attribution. All 71 unpaired operations had lower observed historical p50 and p95. The eight comparable paired operations, mixed workloads, planner and mock worker, and execution-statistics evidence establish improvement on the selected bottlenecks. A complete historical comparison is available for every operation, but host variation precludes attributing the 71 unpaired timing changes to Stage C. No acceptance threshold was changed.

## Evidence, cleanup and verdict

**Stage D PASS — comprehensive local comparative benchmark verification.** No material correctness or performance regression reproduced. All 79 mandatory read definitions covered, mixed and controlled mutable workloads complete, semantic and boundary verification successful, with paired evidence for the targeted bottlenecks. Stage E requires separate approval. Milestone 8.3 independent acceptance and overall production readiness remain pending their mandatory gates.

- `.cache/phase83-benchmark-a9995813924/stage-b-stage-d-optimized/`: raw timed/cold/mixed/planner/queue/assessment JSONL, actual plans, correctness/boundary evidence, process resources, summaries, completion manifests.
- `stage-d-read-comparison.json` (initial classification), `stage-d-read-comparison-final.json`, `stage-d-comparative-matrix.md`, `stage-d-overflow-comparison.json` and `stage-b-stage-d-overflow-control/`, `stage-b-stage-d-overflow-repeat/`: complete comparison and both focused repeats. Initial measurements preserved. `stage-d-evidence-manifest.json` records evidence and documentation hashes.
- `.cache/phase83-stage-d/`: run logs, entry and final fixture verification, independent index evaluation, temporary ownership/index records and isolated control selection.
- Final verification confirms 11/11 original live fixture document/index hashes and saved snapshots, 66/66 original Stage B evidence hashes, six benchmark scripts and unchanged configuration, no clone databases, exact original benchmark primary PID 27052. Retained benchmark primary and fixtures for subsequent approved work. Removed only Stage D's temporary index and isolated extracted source. Worker processes closed connections/listeners on completion.
- No application, security, test, package or dependency changes; original Stage A/B/C evidence and reports retained. Git whitespace checks passed, no staging, commit, push, merge, deployment, Atlas or live JDoodle operations. Working-tree changes are limited to Stage D and related progress documentation. No Stage E work started.
