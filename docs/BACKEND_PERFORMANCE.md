# Backend performance benchmark runbook

The Milestone 8.3 benchmark measures the existing authenticated API, scoped database work and the mock execution worker. The approved workload, fixture shapes and rate limits are defined in [the execution plan](MILESTONE_8_3_EXECUTION_PLAN.md) and [measurement.json](../server/scripts/benchmark/measurement.json). Stage A and Stage B reports and raw evidence remain the historical baseline. This is local synthetic evidence, and actual production capacity remains a later deployment gate.

## Environment and ownership

Use the documented [Stage A replica-set procedure](MILESTONE_8_3_STAGE_A.md) to start or restore a dedicated writable MongoDB Community 8.0.38 loopback replica set. Verify the exact executable, PID, set name, host, port, data path, `hello.isWritablePrimary`, and allowed database inventory before reading or writing fixtures. The benchmark runner expects port 27984 and set `phase83bench`, with data under `.cache/phase83-mongo-<run>`. Never point a benchmark or regression runner at Atlas or a shared database. Use `NODE_ENV=test`, synthetic JWT keys, disabled judge for reads and the existing injected/mock judge for writes.

When restoring the Stage B environment, preserve `.cache/phase83-benchmark-a42d1e0489d/` as historical evidence. Compare the manifest's recorded source hashes to the authorized changes since checkpoint `0703b67`, rather than requiring already accepted A-01/A-02 source to match its pre-remediation hash. Verify the recorded measurement configuration, original benchmark scripts, raw file hashes and all 11 snapshot SHA-256 values. A live fixture verification reads each declared collection in `_id` order, verifies its count and index list, and compares the canonical EJSON hash to the original saved snapshot. Preserve the original data and index state at handoff.

Use a separate evidence directory named `.cache/phase83-benchmark-a<10 hexadecimal characters>` for a subsequent run. Copy `fixtures.json`, `manifest.json`, `snapshot-hashes.json` and the 11 snapshot files into it, retaining the original run ID, database names and data path in `ownership.json`, but record the newly verified process PID/start time and current revision. Do not overwrite the historical ownership record or snapshot files. The runner verifies the actual process against the new ownership record. The new evidence directory is excluded from Git.

## Workload clocks and measurement protocol

- Use the original reference clock for assessment/coordinator reads and controlled planner mutation samples. Republish expired assessment work only in the temporary mutable clone with the same legal participant/case/credit bounds.
- For student reads that use wall-clock dates, verify the calendar window and response semantics. If the local date changes, repeat affected timing comparisons in a common current-day window. Compare stable historic heatmap/trend dates and explain legitimate date/overdue-reason changes.
- Use five warmup and 30 measured requests per block for three blocks, three fresh process/connection cold observations per selected operation, and the existing 1/4/8 concurrency mix. Do not change the sample counts, account rate limits, pool settings or mock execution quota. A paired focused run can supplement the full historical baseline. Label its operation coverage explicitly.
- Start the next run only after previous benchmark workers/listeners and mutable clones close. Run correctness, regression and resource-intensive unrelated work outside the timed interval. Record measured outcomes, command counts, explain plans, body lengths, per-process CPU/RSS, warm/cold p50/p95, expected rejections, and actual errors. Never substitute a failed sample with an unreported retry.

## Running the before/after comparison

The original read, mixed, write and verification utilities remain in `server/scripts/benchmark/`. Stage C adds [stage-c-probe.js](../server/scripts/benchmark/stage-c-probe.js) for one exact correctness request per original operation plus selected cold runs, and [stage-c-compare.js](../server/scripts/benchmark/stage-c-compare.js) to pair timed reads, mixed blocks, and write workloads. Run commands from the repository root. `$evidence` below is the verified new evidence directory, and the selection is a JSON array of `{ "operationId": number, "block": number }` values selecting the same three blocks on each revision. A cold selection is an array of operation IDs. Use `stage-b-` prefixes for the original harness's output names. These commands create distinct outputs, so choose unused names.

```powershell
node server/scripts/benchmark/baseline-read.js $evidence stage-b-before $selection
node server/scripts/benchmark/baseline-writes.js $evidence queue stage-b-before
node server/scripts/benchmark/stage-c-probe.js $evidence stage-c-before-probe "$evidence/stage-b-before/operations.json" $coldSelection
node server/scripts/benchmark/baseline-mixed.js $evidence stage-b-before
node server/scripts/benchmark/baseline-writes.js $evidence planner stage-b-before
node server/scripts/benchmark/baseline-writes.js $evidence assessment_queue stage-b-before

# Implement the measured changes only after baseline verification.
node server/scripts/benchmark/baseline-read.js $evidence stage-b-after $selection
node server/scripts/benchmark/baseline-writes.js $evidence queue stage-b-after
node server/scripts/benchmark/stage-c-probe.js $evidence stage-c-after-probe "$evidence/stage-b-after/operations.json" $coldSelection
node server/scripts/benchmark/baseline-mixed.js $evidence stage-b-after
node server/scripts/benchmark/baseline-writes.js $evidence planner stage-b-after
node server/scripts/benchmark/baseline-writes.js $evidence assessment_queue stage-b-after
node server/scripts/benchmark/stage-c-compare.js $evidence stage-b-before stage-b-after stage-c-before-probe stage-c-after-probe
```

The comparison accepts comma-separated before/after warm-read directories when blocks were collected in separate runs. Its first directory on each side must contain the mixed and write JSONL results. If only worker scheduling changes after the initial comparison, an optional sixth argument selects a separate optimized queue/assessment output directory and a seventh selects a new `stage-c-comparison-<name>.json` file. The comparison refuses to overwrite an existing report. Create the unused write output directory before running `baseline-writes.js`. The probe records exact normalized response hashes (volatile response clock fields excluded) and expected status, and collects actual query explanations. The comparison retains raw measurements, including all samples and errors, and reports block variability separately from medians. Use `verify-baseline.js` with a complete original operation manifest and corresponding per-scenario correctness output when collecting the full baseline correctness and boundary suite.

## Enrollment page index migration and rollback

The new non-unique `studentTrackEnrollments` index is `{ studentId: 1, enrolledAt: -1, _id: -1 }` (`studentId_1_enrolledAt_-1__id_-1`). It complements the existing unique owner/track index and status-filtered owner/date index. The latter remains necessary for status-filtered listing. The new index supports the existing unfiltered owner query and exact descending enrollment-time/ID ordering, with the DTO, filter and offset pagination remaining the approved contract.

For optimized benchmark measurement, create this index only on the verified owned track fixture, confirm the actual winning plan and retain the original snapshot files. After measurement, verify and drop only the newly created index on that live synthetic fixture to restore its saved index set. For deployment after separate approval, build the declared index using the existing `StudentTrackEnrollment.createIndexes()` provisioning mechanism, verify collection/index inventory and the winning plan, and record index size and write cost. No automatic production index migration or drop occurred in this milestone. To roll back only this change, deploy the prior approved code and remove this exact additional index after verifying its key/options and impact. Do not drop any existing unique, TTL or filtered index.

## Regression and evidence handoff

Run regression tests against an isolated disposable primary on a separate port and outside timed benchmark intervals. All server tests require the task-owned primary through `CODECAMPUS_TEST_MONGO_PORT`; use the six existing Newman workflows and explicit `local-preview` browser runners for earlier functionality. A normal release build requires a valid secure API configuration, such as explicitly supplied `VITE_API_BASE_URL=/api/v1`. Use only local synthetic accounts and injected/mock execution. Follow the exact expected checks in the execution plan, including authorization, privacy, frozen evidence, queue lease/retry and accounting verification.

Retain sanitized timing JSONL, explain plans, correctness results, configuration/ownership manifest, scripts and test logs. Recheck original snapshot/evidence hashes and restore temporary indexes before handoff. Follow Stage A cleanup for the task-owned benchmark replica only after approved benchmark stages are complete. Production/Atlas operations and live JDoodle execution are outside this runbook.

## Full comparative matrix (Stage D)

See [Stage D benchmark verification](MILESTONE_8_3_STAGE_D.md). For the complete optimized matrix, use `baseline-read.js` with no retry selection in a new verified evidence root and unused output name. Run `verify-baseline.js`, `baseline-mixed.js`, then `baseline-writes.js` for planner, queue and assessment_queue sequentially using that output name. Retain the process resources and complete plan captures. After the approved temporary enrollment index has been restored to the original snapshot inventory, run `summarize-baseline.js` against the complete output with the copied original `declared-indexes.json` and `mongo-process.csv`. Use the independent index evaluation and actual optimized plans to report the temporary index cost and winning plan. A supplemental pre-change control can be executed from a verified accepted-source archive with the same installed dependencies and existing benchmark script, while preserving the candidate working tree and all previous data. Compare the historical effective Stage B results and paired Stage C observations; explicitly record any unpaired causal attribution limitations and preserve all rerun evidence. Stage D raw output and final comparison are in `.cache/phase83-benchmark-a9995813924/`.
