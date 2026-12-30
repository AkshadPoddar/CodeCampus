# Milestone 8.5 focused remediation — Finding 8.5-A-01

December 30, 2026. **Focused startup remediation PASS**. Independent acceptance remains pending hosted CI on the remediated commit and separate independent re-acceptance. Original independent FAIL (18 PASS, 1 FAIL, 0 BLOCKED), previous remediation BLOCKED and original implementation FAIL remain preserved. Milestone 8.6 remains unstarted.

## Baseline and exact requirement

Workspace `C:\Users\aksha\CodeCampus`, clean entry branch `feature/phase-8-production-readiness`, HEAD `d6351352fc959fda0b428f7d8c4082351c49c969` (owner's independent audit documentation checkpoint, one commit ahead of origin before local work). Prior remediated source `97d9e96c3f47885e9e8a9ef8b42b61f76b57343f`, hosted [run 52755232407](https://github.com/AkshadPoddar/CodeCampus/actions/runs/52755232407) successful on that SHA only. The difference between those commits is the two audit/progress docs. The approved [Phase 8 plan §8.5](PHASE_8_PLAN.md#85-production-configuration-and-cicd) requires fail-closed startup, and [contracts configuration/operations second clause](PHASE_8_CONTRACTS.md#configuration-deployment-and-operations) requires startup failure/recovery, readiness/index provisioning, termination and worker recovery. Original finding and evidence in [independent audit](MILESTONE_8_5_AUDIT.md). Reviewed project and architecture specifications, plan/contracts, original audit, dependency remediation, production configuration, operations, CI and progress, historical finding/repro and evidence manifests, index.js, database.js, judge worker, Express installed application.js, runtime script and existing TLS/integration tests. Evidence `.cache/phase85-a01-remediation/`.

## Reproduction and root cause

Before modifying source, repeated the matched wildcard occupied-port control on a fresh writable disposable 8.0.38 replica (`phase85`, loopback 27985), using a separately owned temporary wildcard listener at port 58144, synthetic independent signing keys, test mode, enabled mock judge and random fixture DB. `node .cache/phase85-a01-remediation/occupied-port-before.mjs` spawned the committed `server/src/index.js`. At 12,536.8 ms forced SIGKILL was required (process result null exit code, SIGKILL); output logged listening, then port conflict, actual MongoDB connection, index provisioning and mock worker startup. Created namespace verified and dropped on owned replica. The probe deliberately failed the expected no-DB condition, preserving exit 1 and raw output in `occupied-port-before.log`.

Express 5's `app.listen` implementation (`server/node_modules/express/lib/application.js` lines 598–605) registers the supplied once-wrapped callback on `error` as well as passing it to `server.listen`. The previous `server/src/index.js` callback discarded the error argument and wrongly logged listener success and called async initialization. Its separate error handler set process.exitCode without coordinating shutdown. An async connection, index provisioning and worker polling continued, leaving active handles. Shutdown also treated closing an unbound server as a fatal cleanup rejection, skipping database disconnect if another awaited resource rejected.

## Focused correction

`server/src/index.js` creates the native HTTP server with the existing Express application and attaches an explicit once-listening handler, error handler and signal handlers before calling listen. This is the same server transport used by Express; only a real listening event can start initialization. Fatal listener error sets nonzero exit code and invokes existing guarded shutdown. It invalidates readiness synchronously and blocks index/worker initialization at the existing async checkpoints. Closing an unbound server (ERR_SERVER_NOT_RUNNING) is benign. All listener, startup and worker settlement promises complete before disconnect even if another cleanup rejects. Existing ten-second fail-safe remains only for stuck cleanup. Normal DB unavailable behavior (health 200, ready 503) remains intentionally unchanged. No package, lock, schema, index, API, frontend, judge service or workflow definition change.

Regression coverage: `scripts/ci/runtime.mjs` performs three actual occupied-port child process trials with mock enabled, asserts exit 1, null signal, no forced intervention, sanitized bind failure and shutdown completion, no erroneous listening/DB/index/worker-start log or created collection. It also verifies occupying listener is responsive, then closes it. `server/tests/startupLifecycle.test.js` deterministically controls an in-flight DB connect promise and emits a fatal error twice. It asserts cleanup waits for connection completion, no index or worker start, exactly one close/disconnect and nonzero status. Added test is discovered by `npm --prefix server test -- --maxWorkers=1`; updated runtime coverage runs through existing `node scripts/ci/runtime.mjs` in backend job. No changes to CI triggers or job gates.

| Trial | Exit code | Signal | Elapsed | DB/index/worker | Forced |
| --- | --- | --- | --- | --- | --- |
| Original | null | SIGKILL | 12,536.8 ms | All started; disposable DB created | Yes |
| Candidate 1 | 1 | none | 1,272 ms | No initialization, zero collections | No |
| Candidate 2 | 1 | none | 1,228 ms | No initialization, zero collections | No |
| Candidate 3 | 1 | none | 1,306 ms | No initialization, zero collections | No |

Occupying listener remained responsive on all candidate trials, and closed in finally. Real production TLS startup and shutdown passed using separate loopback replica and ephemeral CA (trusted connection and committed transaction, untrusted CA rejected, cleartext auth rejected, trusted proxy and secure HttpOnly/SameSite cookie). Actual runtime smoke validated missing/invalid production settings, unavailable database and ready 503, 61 declared indexes across 23 models, healthy startup and disabled/mock worker, disconnect/reconnect, bounded shutdown, interrupted dispatch recovery, stale fence, queued work and credits reserved/uncertain/consumed 0/1/1. Windows signal handler verified via IPC (Windows process.kill SIGTERM is forcible); prior Linux actual OS SIGTERM run remains historical, new Linux run required. Normal shutdown verified, after-error synthetic late initialization and idempotence are covered by focused unit. Existing TLS tests freshly included in complete backend suite. No Atlas, live provider or student programs used.

## Verification and applicable reuse

| Check | Disposition |
| --- | --- |
| Focused asynchronous lifecycle test | 1/1 passed |
| Three real repeated port collisions and complete runtime | PASS, exit 0 |
| Full backend | 765/765 in 40 files, one complete run 192.39s, exit 0 (including three Mongoose tests and new startup regression) |
| Real synthetic TLS production process | PASS, exit 0 |
| Postman export validation | PASS, 397 requests |
| Workflow static validation | actionlint 1.7.12 exit 0; verified official legacy archive SHA256, unchanged workflow SHA256 23f588a0e986b8f73c1ffa846f30f67b5727d2d3aefdd0046ac1f25118fe5f3d |
| JS syntax and Git whitespace | PASS |

8.2 secure configuration/TLS/authorization/HTTPS cookie handling preserved by explicit actual TLS runtime, fresh complete backend and unchanged config/app/controllers and client. 8.3 query, worker scheduling, capacity, reservation/quota, deadlines, immutable facts and API behavior preserved by fresh complete real-replica backend and runtime recovery. Prior matched performance samples apply to unchanged services/models/driver and unaffected database query workload. 8.4 frontend source, Vite, all frontend bundles and locks unchanged relative to audited commit. Reuse independent 142/142 frontend, lint/build secure/preview, 47 identical local assets and prior 14 HTTPS checks, earlier 3 standard browsers as evidence of unchanged UI/transport. The collection fixtures create Express application via createApp independently of index.js; same runner, fixtures, app/routes and collections (291/1,384 actual independent and hosted) unchanged. Fresh backend API integration suites and real runtime HTTP/TLS validate affected entrypoint behavior; no need to repeat all collection runs, browser builds, backup/restore or comparative timings unrelated to bind error. Six advisory audit artifacts were previously zero and unchanged package/lock/tool source, no fresh advisory claim for this focused fix. Previous backup/restore 52/17/66 and rollback compatibility for unchanged data models and packages remain applicable; actual new hosted verification required. No production readiness or deployment claim.

## Updated 19-requirement disposition

Rows retain the original approved descriptive source references. I = original independent audit on 97d9e96. Current = focused local remediation + applicable verified evidence. This is not independent re-acceptance. Hosted requirement is pending on the new source; original hosted PASS remains tied to prior SHA.

| Approved requirement source and description | I | Current | Evidence |
| --- | --- | --- | --- |
| Contracts configuration first; Plan §8.5 — Node 24 and locked npm ci | PASS | PASS | Prior lock install and versions unchanged, current Node 24.14.0 |
| Contracts configuration first/security first — separate environments and keys | PASS | PASS | Fresh configuration/runtime tests, unchanged config |
| Contracts security first/third — validated TLS, cookie, CORS/proxy | PASS | PASS | Fresh actual TLS and complete backend |
| Contracts configuration first — secure frontend public config | PASS | PASS | Identical prior client code/config/locks, verified prior release |
| Plan §8.5/Contracts configuration first — portable build/start, SPA | PASS | PASS | Fresh valid local startup, prior unchanged frontend/deep link |
| Plan §8.5 — CI PR/push, reporting and controlled configuration | PASS | PASS | Unchanged workflow, fresh actionlint, existing test and runtime commands include new coverage |
| Contracts configuration first — disposable replica/transaction | PASS | PASS | Fresh actual two local replicas and transaction |
| Plan §8.5/Contracts configuration first — required suites, lint/build/Postman/collection/browser | PASS | PASS | Fresh backend/runtime/Postman, unchanged UI/collection fixtures and prior verified evidence |
| Plan §8.5 — actual hosted CI | PASS | BLOCKED | Prior run 52755232407 valid for older SHA. New source requires reviewed commit and authorized hosted run |
| Contracts configuration first/security fourth; Plan §8.5 — artifacts/version/secret isolation | PASS | PASS | Previous artifact checks and unchanged build/release process, final source scan |
| Contracts security fourth — advisory review/disposition | PASS | PASS | Unchanged dependency locks, prior six passing audits, no new dependency |
| Contracts configuration second; Plan §8.5 — startup failure, readiness/reconnect, indexes | FAIL | PASS | 3 actual occupied-port tests, deterministic partial initialization test, actual TLS/runtime, no force |
| Contracts configuration second — termination, worker restart/recovery/accounting | PASS | PASS | Fresh normal shutdown, runtime 0/1/1, complete backend |
| Contracts configuration second — redacted logs, queue/failure/quota/resources | PASS | PASS | Fresh sanitized listener and lifecycle logs, updated runbook |
| Contracts configuration third — disabled demo and synthetic judge | PASS | PASS | Fresh disabled production process and mock-only local verification |
| Contracts configuration second/Plan §8.5 — backup plan and isolated restore | PASS | PASS | Historical full verified backup, unchanged schema/index/tool/data logic |
| Contracts configuration second/Plan §8.5 — versioned rollback and compatibility | PASS | PASS | Prior rehearsal applicable to unchanged DB/model/locks, no actual promotion |
| Plan §8.5 and security/performance/correctness — preserve 8.2–8.4 | PASS | PASS | Fresh affected backend/security/recovery, unchanged frontend/query/worker source and prior accepted performance |
| Plan sequence/§8.5 — docs, evidence, cleanup and boundary | PASS | PASS | Historical 1161 files verified, current manifest, system-only and closed listener cleanup |

**Focused local disposition 18 PASS, 0 FAIL, 1 BLOCKED; independent re-acceptance pending.** The one confirmed 8.5-A-01 failure is locally resolved. Source change requires new hosted CI evidence before re-acceptance.

## Owner handoff and evidence

Review `git status --short`, `git diff --check`, `git diff` and the new startup test/report. Stage only reviewed files (index.js, runtime.mjs, startupLifecycle.test.js, operations guide, this report and audit/progress updates), inspect `git diff --cached --check` and `git diff --cached`. Suggested owner commit `fix: handle fatal HTTP listener startup failures (8.5-A-01)`. Privately verify `git remote get-url origin` and branch `feature/phase-8-production-readiness`. Record `git rev-parse HEAD` after commit. Owner pushes `git push origin HEAD:refs/heads/feature/phase-8-production-readiness`. In the `Verify and prepare release` workflow locate push run on exact full new SHA, confirm backend/frontend/advisories/release jobs and mandatory steps succeeded, including new lifecycle test and three runtime occupied-port trials. Preserve metadata, job report/console logs, four artifact ZIPs and digests associated to SHA, inspect failures if any and resolve separately. Authorize independent re-acceptance only after actual hosted evidence. No automatic deployment, new remote execution, staging, commit, merge or push performed by this audit.

At start verified all three historical manifests and files (358+412+391 = 1161). Final verification repeats them and checks all new evidence and source hashes, including the limited authorized files. Two owned replicas system-only before shutdown, temporary data/tools/TLS material removed, owned listeners closed. See `historical-integrity.json`, `manifest-verification.json`, `evidence-manifest.json`, `final-source.json`, `runtime.log`, `backend.log`, `checkpoints.md`, `cleanup.log`, `final-status.txt` under `.cache/phase85-a01-remediation/`. No live Atlas or JDoodle, external infrastructure, deployment or independent re-acceptance. Milestone 8.6 not started.
