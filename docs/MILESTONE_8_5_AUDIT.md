# Milestone 8.5 implementation verification — December 30, 2026

**Implementation verdict: FAIL (release advisory gate).** Local configuration, functional CI commands, operational lifecycle, backup and rollback preparation have passed. The GitHub-hosted run remains BLOCKED pending owner-approved remote execution. Current registry results identified additional app and test-tool advisories requiring remediation or an approved risk disposition before the release gate can pass. The workflow deliberately propagates the advisory failure and will withhold candidate promotion. This is an implementation-level report. Independent acceptance and Milestone 8.6 are pending.

## Entry and scope

- Actual workspace C:\Users\aksha\CodeCampus. Clean entry on feature/phase-8-production-readiness at 5032557089095a118fdec0feacde7cd734d4e466. Independent acceptance commits b537198 (8.2), 9fb7725 (8.3), 5032557 (8.4). Initial Git tree, document SHA256 and commit history in .cache/phase85/initial-*.txt. Owner approval covers 8.5 implementation and local verification only.
- Authoritative sources are [Phase 8 plan §8.5](PHASE_8_PLAN.md#85-production-configuration-and-cicd), [Phase 8 contracts](PHASE_8_CONTRACTS.md), and existing project/API/schema/security/operations and 8.2–8.4 audit records. Baseline, mandatory gaps and correction/verification plan are in [execution plan](MILESTONE_8_5_EXECUTION_PLAN.md). No contract amendment was made.
- Architecture stays static Vite frontend and persistent Express backend/worker with a transaction-capable MongoDB replica. Backend config, startup/shutdown and test harness are affected. Client application source, route loading, worker/provider logic, analytics, authentication/authorization, API schemas, models/index definitions, and both application dependency lockfiles are unchanged. Demo judge starts disabled. No Docker application image, cloud services or deployment manifests required.

## Checkpoints and evidence

| Checkpoint | Result | Actual work/evidence |
| --- | --- | --- |
| A | PASS | Entry fingerprints, required plan/contract extraction and gap inventory. Owned loopback Mongo 8.0.38 replica phase85 started and elected primary. |
| B | PASS | .node-version pinned 24.14.0, sanitized templates, production/test dotenv isolation, Vite sole-public-field enforcement, secure build and fail-closed startup. |
| C | Local preparation PASS; release gate FAIL, hosted run BLOCKED | .github/workflows/verify.yml, pinned action refs, locked CI tools, replica probe, all underlying functional commands, actionlint 1.7.12 exit 0, secure hashed artifacts, fresh advisory exits. No GitHub run requested. |
| D | PASS | Actual initialization/negative config, transaction-capable TLS DB, readiness/index gates, shutdown/restart, queue recovery, logs and read-only monitoring guide, MongoDB Tools backup/restore and rollback rehearsal. |
| E | Functional regression PASS; advisory FAIL | 761 backend, 142 client, six Newman, three browser workflows, HTTPS and previous release checks, registry advisory findings and retained failing attempts. |
| F | Consolidated, outstanding gate recorded | Configuration, CI, operations, backup/rollback guides, requirement matrix, source/build/evidence manifest, system-only cleanup and progress. |

## Production configuration, CI and operational verification

- Secure release and explicit local preview builds passed. The release rejected HTTP, missing, credential-bearing URL, and unexpected VITE_ input. No supplied sentinel appeared in the error. Source scan identifies only six explicit synthetic DB URI fixture signatures, and both matching release asset scans fingerprinted 47 files. No real environment file was read or modified by the verification entry processes. CI source/asset scan and advisory job fail on nonzero results. Release uses SHA-associated frontend tar archive and backend runtime-source/lock archive; local uncommitted candidate archives are associated with the final source manifest and base HEAD.
- Previous approved release rebuilt in an isolated Git archive using npm ci --offline against both original lockfiles. Candidate and previous entry bundles for explicit /api/v1 are both 381,249 bytes (Node gzip 121,533 and 121,534 bytes respectively). Worker 281,032 bytes, identical SHA256 8cc3621432517db26bea31665092a7aa6f35a36107a93d22b330f3e6d3259b3d. Same chart and lazy Monaco size anchors remain; unchanged expected Vite >500 kB warning. No new comparative performance claim or expensive benchmark rerun. See build-comparison.txt, previous-release-sha256.txt, release-sha256.txt, artifact-sha256.txt.
- Actual test entry process returned liveness 200 and readiness 503 with no DB and failed initial connection; connected readiness 200 only after all 61 declared index definitions across 23 models. TCP proxy disconnect/reconnect yielded 200/503 then 200/200. The Windows signal-handler IPC exercised the real registered shutdown callback, with listener closure and zero exit. CI runs actual Linux SIGTERM. Task worker started, stopped and restarted. Actual restarted process reclaimed an expired ambiguous dispatch and completed queued work; stale settlement rejected and reserved/uncertain/consumed credits 0/1/1. Existing real-replica worker tests separately verify interruption and assessment timing/credit rules. See runtime.log.
- Separate real TLS Mongo 8.0.38 replica phase85tls at owned port 27987. Test certificate failed Windows NCrypt import in restricted process twice (retained tls-mongo logs). An authorized local retry succeeded. Actual production entrypoint using validated TLS and the ephemeral CA returned readiness/liveness 200, committed a transaction, rejected untrusted CA and cleartext protected authentication, accepted exact configured trusted HTTPS forwarding and synthetic registration, and issued Secure/HttpOnly/SameSite=Lax refresh cookie. Judge disabled. Shutdown completed and system-only DB inventory verified. This is local synthetic TLS, distinct from hosted production connectivity or real credentials. See production-runtime.log.
- Existing liveness/readiness JSON contracts, no-store, Helmet, exact CORS and proxy checks, authentication/authorization, CSP, privacy and judge distinctions retained. No public operational endpoint was added. Monitoring guidance covers aggregate queue age, failures, quota, resource metrics, cost alert planning and least privilege. Provider thresholds and dashboards await selection.
- CI workflow uses Ubuntu 24.04, Node 24.14.0, pinned checkout/setup-node/upload-artifact releases, exact official Mongo 8.0.40 image patch and separate package locks. Windows Docker daemon unavailable; the local commands used the actual owned Windows primary 8.0.38. CI scripts prepare an isolated transaction probe and system-only check. Browser runner is Chromium for CI and installed Edge locally. No remote CI run or deployment. Static workflow verification and successful constituent commands are separate evidence from a hosted run.

## Fresh regression results

| Check/command | Actual outcome |
| --- | --- |
| npm.cmd --prefix server test -- --maxWorkers=1 (CODECAMPUS_TEST_MONGO_PORT=27985) | 761/761, 38/38 files, no skips, 124.36 s final run; initial pass 126.83 s retained. |
| npm.cmd --prefix client test | 142/142, 10 suites, zero fail/skip; includes new public Vite variable regression. |
| npm.cmd --prefix client run lint | exit 0 |
| npm.cmd --prefix client run build -- --outDir ../.cache/phase85/release --emptyOutDir | secure build exit 0, 47 files, scoped release secret-pattern scan/checksums PASS |
| node scripts/validate-postman.mjs | 397 requests, scripts and approved route inventories PASS |
| node scripts/ci/runtime.mjs | actual runtime lifecycle/worker recovery PASS |
| node scripts/ci/replica.mjs initialize/check | single-node writable primary, committed transaction, initial/final system-only inventory PASS |
| actionlint 1.7.12 | workflow static syntax/structure exit 0; binary downloaded from upstream release, SHA256 verified |
| CI tool lock npm ci --offline | 150 installed, locked Newman 6.2.3 and Playwright 1.65.2; fresh registry audit below supersedes offline advisory output |
| six Newman workflows | 291 requests / 1,384 assertions, zero failed/pending; 73/267, 68/331, 42/196, 44/229, 35/195, 29/166 respectively |
| Phase 6 browser | 18 check groups, five responsive widths, zero page exceptions and zero judge usage records |
| Practice/judge browser | injected adapter, 19 synthetic calls, practice accept/mismatch, history/details, verified vs practice, editor runs, inferred diagnostics and quota pass; zero live calls |
| Phase 7 browser | all role flows, three frozen-clock route assertions, five widths, assessment lifecycle, scope denial, privacy, coordinator analytics and 3 simulated calls with zero page errors; full trace at browser-evidence/phase77-browser-493c28e0f0/verification.json |
| HTTPS browser | 14 groups, same-origin/cross-origin and previous frontend release secure session rotation, private deep link, logout, Monaco worker/CSP, untrusted origin and redirect/transport negatives; no page errors/CSP violations or prohibited cleartext credential requests. Explicit loopback preview retains synthetic flow. |
| backup/rollback | actual official Database Tools 100.20.1, 52 documents, 17 collections and 66 index definitions including _id verified, then real candidate and prior backend startup/login/private released result with unchanged immutable and quota records. |

Fresh build and affected browser tests cover the small Vite configuration change. Full backend, Newman and real lifecycle verification cover the startup/configuration change. Previously accepted 8.2 boundary tests and 8.3 performance evidence remain applicable to unchanged service/model/query/provider code. 8.4 route/editor/chart logic is unchanged; its performance measurements and low finding 8.4-A-01 remain historical, with the affected release build and functional browsers rerun. Full screen-reader/WCAG and hosted performance remain unverified.

## Backup and rollback evidence

Phase 7.5 synthetic fixture reproduces actual finalized assessment grades 100/100/0 and ranks 1/1/3; six held credits = five consumed + one released. Native mongodump and mongorestore restored 52 documents without error into a new synthetic namespace on the disposable replica. Full ordered BSON SHA256 comparison and exact index definitions matched across users, memberships, institutions, problems, hidden/sample cases, assessment, frozen rosters/snapshot/attempts/results, executions, ledgers, audit, refresh sessions and gate. Final backup archive SHA256 e417041a998876fbf8446ad7cf67e9616faa4ffdf590527b917826b573cd68c2. The archive was removed after verification to avoid retaining even synthetic password hashes and private test content.

Candidate and previous approved backend from isolated source both started and returned the same own released assessment payload after synthetic sign-in. Dynamic server clock fields were separately validated and excluded from equality. Immutable assessment, attempts, snapshots, results, executions and credits were unchanged after both runs. The retained previous frontend artifact was checked with the same HTTPS session/deep-link/CSP workflow. See [backup and recovery guide](BACKUP_AND_RECOVERY.md). Local rehearsal demonstrates compatibility only; provider backup entitlement and hosted recovery objectives still require 8.6 verification.

## Confirmed advisory findings and disposition

Fresh npm registry checks completed after authorized registry access. Unlike the historical prior-milestone snapshots, current matching advisory entries were found. Full advisory IDs, URLs, affected version ranges, paths and suggested remedies appear in the six preserved audit JSON files. Exit 1 for server all and production, client all, and scripts/ci all and production; exit 0 client production. The CI job records every output, fails closed and prevents the release job on any unresolved nonzero result.

| Scope | Findings and severity | Reachability / disposition |
| --- | --- | --- |
| server app lock | 1 moderate (Mongoose GHSA-5cx5-32j5-vrmm, current 9.13.2, impacted below 9.13.5 in v9; registry proposes 9.14.1) | Query/aggregate option injection requires attacker-influenced option objects. Application routes use server-defined options and validated input. No exploit shown in this task. Requires a focused compatibility/security remediation or documented owner acceptance. |
| client app lock | 1 moderate dev-only (minimatch GHSA-p9q2-3w37-w9wr, range 11.0.0 to below 11.0.25); production 0 | Build/lint dependency, no matching production advisory. Review a targeted compatible lock update or accept with documented risk. |
| dedicated CI tooling lock | 20 affected packages: 1 critical, 12 high, 7 moderate. Critical Handlebars injection, high Faker, flatted, lodash, node-forge, underscore and impacted Newman dependency chains; moderate csv-parse, jose, qs, semver, uuid and related chains. | Newman 6.2.3 is also the current official registry release (newman-upstream.json). Tooling is isolated to disposable unprivileged CI and synthetic local verification, excluded from application deployment artifacts. The workflow runs openly supplied repo tests with no live credentials; there is no demonstrated app-runtime exploit from these tooling dependencies. The registry's suggested major downgrade to Newman 4.6.1 is not a verified safe/compatible fix. Do not force it. Owner-approved targeted dependency remediation, compatible upstream alternative or explicit scoped risk disposition needed. |

The app vulnerabilities are current external findings against previously accepted dependency versions. The Newman advisories apply to the existing local integration tool now pinned for CI. No application dependency upgrade was made because these newly surfaced security fixes require a separately reviewed change and regression verification. This report supplies the required evidence for that decision; it does not grant an exception. The independent security and performance acceptance records remain historical.

## Verification failures and remediation

- Runtime harness first Windows run failed to start its child because a Windows filesystem path was passed as an ESM --import specifier. Converted the local test helper to a file URL; actual shutdown and recovery then passed. runtime-first-failure.log retained.
- Phase 7 browser initially required hard-coded phase77qa; parameterized the expected owned replica while retaining exact single loopback host and writable-primary checks. A later run's immediate scoped metric assertion raced the DOM after institution switch. Failure screenshot shows the correct approved count 1 after the assertion. Added bounded waits for the same exact existing assertions; full final workflow passed. The older error/failure screenshots remain in browser-evidence and phase7Browser-first/second-failure.log.
- The first Phase 6 browser used its historical fixed working output path .cache/phase67-browser-evidence and refreshed that path before the fixed-path issue was found. The previously accepted milestone-specific evidence copies and reports remain intact. The original contents of that legacy working path were not independently fingerprinted before the refresh. Both fixed-output browser scripts now generate unique artifact paths. A concurrent retry conflicted on fixed port 5097, so final browser tests ran sequentially and passed; failed port run retained.
- Recovery first compared dynamic serverTime fields as immutable results. Actual dump/restore already passed; the corrected comparison validates clocks separately and retains equality of all immutable/result payload fields. Final recovery and prior backend check passed. recovery-first-failure.log retained.
- Actionlint initial invocation used an invalid color flag. Corrected it to -no-color, exit 0. TLS Windows restricted NCrypt attempts failed, then owner-authorized loopback retry passed. Local Docker is unavailable, so Linux hosted image execution remains pending.
- The final cold replica initialization check discovered listDatabases is unavailable before replica election (MongoDB code 13436). The initialization script now verifies the uninitialized replica state, initiates, waits for the declared primary, then checks the database inventory before the transaction. Fresh cold initialization and committed transaction passed on an additional owned local process.
- PowerShell's aggregated browser/Newman wrapper returned a nonzero shell exit despite the successful suite summaries. The last Phase 7.6 Newman and Phase 6 browser executions were rerun with separate stdout/stderr and explicit Node exit capture. Both exited 0 with the same successful assertions. See phase76-exit.txt and phase6Browser-exit.txt.
- Advisory checks genuinely failed. No forced dependency downgrade or advisory suppression was applied.

## Requirement traceability

The following 19 verification rows decompose actual approved §8.5 plan and three configuration/operations contract clauses plus applicable security and regression clauses. They are descriptive source references and do not create new requirement identifiers.

| Requirement source | Requirement, initial status | Change / evidence | Result |
| --- | --- | --- | --- |
| Contracts configuration first; Plan §8.5 | Node 24 and locked npm ci, partially satisfied | .node-version, locked application and separate tooling installs, CI setup/cache | PASS |
| Contracts configuration first/security first | Separate environment settings and keys, partly satisfied | Explicit test/production process config, sanitized templates and complete env matrix; missing secrets negative | PASS |
| Contracts security first/third | Production fail-closed TLS, cookie, CORS and proxy, accepted 8.2 | 761 tests, actual production TLS replica, 14 HTTPS groups and protected transport negatives | PASS |
| Contracts configuration first | Explicit secure public frontend configuration, gap for other VITE vars | Vite public allowlist, new regression, negative actual builds and artifact scans | PASS |
| Plan §8.5, Contracts configuration first | Portable frontend build/backend start and SPA routing | Production guide and browser deep links/reload, previous release verified | PASS |
| Plan §8.5 | CI on PR/push plus reports and controlled config | workflow and actionlint 1.7.12, read-only permissions, concurrency and timeout, pinned refs | PASS |
| Contracts configuration first | Disposable replica, transaction, synthetic isolation | actual Windows replica primary, transaction probe, 761 tests, synthetic tool lock, explicit loopback single node and cleanup | PASS |
| Plan §8.5, Contracts configuration first | Backend/frontend suites, lint/build, Postman/Newman and relevant browser local commands | fresh results above, CI job commands match | PASS |
| Plan §8.5 | GitHub-hosted CI run and runner compatibility | workflow written and locally validated, remote execution unauthorized | BLOCKED |
| Contracts configuration first/security fourth; Plan §8.5 | Release artifacts, version and secret isolation | two source/asset version artifacts and SHA manifests, source/asset scans, no publication | PASS |
| Contracts security fourth | Current dependency advisories and accepted dispositions | six registry audits, app moderate advisories and test-tool critical/high/moderate findings, gate fails closed | FAIL |
| Contracts configuration second | Health and readiness, startup failure/reconnect and index provisioning | actual runtime 61 indexes/23 models, no-DB/failed initial connection, disconnect/reconnect, real TLS production | PASS |
| Contracts configuration second | Termination, worker recovery, job fencing and credits | actual process shutdown, restart recovery and stale fence, existing assessment worker regression | PASS |
| Contracts configuration second | Redacted logs, queue/failure/quota/resource operation | startup and worker messages, existing admin usage route, bounded monitoring and alert planning | PASS |
| Contracts configuration third | Initial disabled production judge and mock/injected local/CI only | production process disabled, regression/CI mock or injected fixtures, no external calls | PASS |
| Contracts configuration second; Plan §8.5 | Backup plan and isolated restoration | actual 52 document/17 collection/66 index restoration and invariant comparison | PASS |
| Contracts configuration second; Plan §8.5 | Versioned rollback, previous artifact and compatibility rehearsal | isolated previous HEAD build/backend smoke against restored data, prior asset HTTPS workflow, checksum archives | PASS |
| Plan §8.5 and applicable security/performance/correctness | Preserve prior accepted application behavior | fresh functional/affected browser/TLS tests plus unchanged service and frontend source identity, unchanged entry size/worker | PASS |
| Plan sequence and §8.5 | Runbook, evidence, cleanup and approval boundary | linked guides, checkpoints, manifests, logs, system-only DBs and verified closed ports | PASS |

**Totals: 17 PASS, 1 FAIL, 1 BLOCKED.** Proposed provider choice and cloud backup configuration, hosted deployment, hosted smoke and live database/JDoodle, real production recovery/rollback, portfolio and Phase 8 final audit are expressly subsequent milestone work, outside the local implementation row count.

## Cleanup and handoff

Task-owned MongoDB processes 5904, 10816 and final cold-start recheck PID 37160 had system-only databases, shutdown completed and no remaining listener on ports 27985 and 27987. Actual test listeners 50985, 5094, 5194, 5097, 5197, 51217, 51791, 51125, 51235 were closed. Browsers/temporary HTTP processes closed through their runners; isolated DB, temporary binaries, TLS keys, backup archive and rollback dependency tree removed, release/previous artifacts and sanitized evidence retained. Locked CI tooling installation remains ignored and usable locally. Earlier milestone acceptance reports and dedicated evidence directories were preserved. The legacy fixed Phase 6 working output caveat is recorded above. No real Atlas, live JDoodle credits, cloud resources, deployment, staging, commit, push, merge or remote workflow.

Evidence is in ignored .cache/phase85/ with initial/final repository and source identities, local logs, failed attempts, build/rollback artifacts, browser snapshots, advisory JSON, cleanup and verified SHA256 manifests. All 1,599 unchanged entries in the previous 8.4 independent manifest were freshly verified (the remaining historical entry, PROGRESS.md, matched the 8.5 initial fingerprint and was intentionally updated). The prior manifest itself was preserved. Application files changed only for entry lifecycle and Vite configuration; example files, CI scripts/lock, test harness and documentation complete the scope. See [progress](PROGRESS.md).

### Files changed

- Modified runtime/config: server/src/index.js, server/src/config/database.js, client/vite.config.js, server/.env.example and client/.env.example.
- Modified verification: client/tests/apiConfiguration.test.js, client/tests/manual/phase6Browser.js, phase6JudgeRegression.js and phase7Browser.js, server/tests/manual/phase75Postman.js. New shared client/tests/manual/browserRuntime.js.
- Created .github/workflows/verify.yml, .node-version and scripts/ci/package.json, package-lock.json, replica.mjs, runtime.mjs, windows-shutdown.mjs, recovery.mjs, verify-build.mjs and verify-source.mjs.
- Modified README.md, docs/ARCHITECTURE.md and docs/PROGRESS.md. Created docs/MILESTONE_8_5_EXECUTION_PLAN.md, MILESTONE_8_5_AUDIT.md, PRODUCTION_CONFIGURATION.md, CI_CD.md, OPERATIONS_RUNBOOK.md and BACKUP_AND_RECOVERY.md.

Owner decisions before acceptance: authorize a focused security dependency remediation and re-verification or explicitly accept justified lower/test-only risks under the approved contract, then authorize the actual GitHub workflow run on the reviewed revision. Before 8.6 additionally agree host, domains, exact ingress IPs, budget/cost alerts, always-on resources, database credentials/network/TLS, backup entitlement/retention and recovery objectives. Independent 8.5 acceptance has not occurred and the release gate is currently unsuccessful.

## Subsequent dependency remediation — December 30, 2026

The owner committed the original implementation checkpoint f3e410f and authorized targeted remediation. The historical FAIL and 17/1/1 matrix above remain intact. See the [dependency security remediation and updated 19-row matrix](MILESTONE_8_5_REMEDIATION.md). Six fresh lockfile audits report zero affected packages after Mongoose 9.13.5, minimatch 11.0.25 and an audited isolated replacement of the unpatched Newman chain with the equivalent local collection runner. Local release gate PASS; 18 PASS, zero FAIL, one BLOCKED for actual authorized GitHub-hosted CI. All affected verification, recovery and targeted performance controls are recorded in the remediation report; actual remote execution and independent acceptance remain pending.
