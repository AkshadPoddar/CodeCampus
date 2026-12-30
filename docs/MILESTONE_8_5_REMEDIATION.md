# Milestone 8.5 dependency security remediation — December 30, 2026

**Dependency remediation PASS. Local dependency release gate PASS. Milestone 8.5 BLOCKED pending authorized GitHub-hosted CI verification.** The original implementation FAIL (17 PASS, 1 FAIL, 1 BLOCKED) remains historical evidence. All six fresh full/production registry audits report zero affected packages. No exception, severity filtering, forced downgrade, or remote action was used. The local requirement result is 18 PASS, zero FAIL, one BLOCKED. Independent acceptance remains separately authorized.

## Recovery and baseline

Workspace C:\Users\aksha\CodeCampus, branch feature/phase-8-production-readiness, clean initial checkpoint f3e410f71d991b301af69b1ad6573b42709d0500 (owner-committed original 8.5 implementation); preceding independent 8.4 acceptance 5032557. The actual interrupted state contained the fresh six failing/advisory baseline audits, public package metadata, Mongoose 9.13.5 lock/manifest and minimatch 11.0.31 lock resolution. The installed application versions were still 9.13.2 and 11.0.10, with Newman 6.2.3. There were no task-owned DB processes or completed dependency-sensitive test runs. Recovered the original and interrupted evidence, verified all 358 original evidence hashes, and continued from the changed lockfiles. The ongoing remediation directory is `.cache/phase85-remediation/`. Initial HEAD/tree, checkpoint records, six pre-remediation audits, metadata and attempted minimal resolution logs remain there. Milestones 8.2–8.4 independent historical evidence is preserved.

The governing [Phase 8 plan](PHASE_8_PLAN.md), [contracts](PHASE_8_CONTRACTS.md), [original 8.5 traceability](MILESTONE_8_5_AUDIT.md) and owner authorization govern scope. No application service, model, schema/index definition, frontend source, public API contract or security configuration changed.

## Actual advisory inventory and decisions

Fresh pre-remediation registry audits reproduced 22 affected package entries across the three workspaces, of which 20 were isolated Newman tooling packages, including one critical, twelve high and seven moderate entries. There are **78 unique registry advisory IDs**, two from application packages and 76 from the isolated tooling chain. Advisory counts differ from package counts because one package can have multiple advisories and a parent inherits the impact of its transitive dependencies.

The [complete machine-readable inventory](../.cache/phase85-remediation/advisory-inventory.json) records each actual advisory source ID, GitHub URL, title, affected range, unaffected boundary above that range, actual original lock-resolved version/path, direct/transitive classification, reachable dependency chain and parent paths, registry remediation suggestion, exposure, and verification. The six raw `*-before.json` reports and corresponding exit records remain authoritative registry evidence; `metadata-*.json` records the actual queried package release data. An upper affected-range boundary is not an assertion that arbitrary major versions are compatible. For the two app advisories, official patched versions were verified directly.

| Scope | Original package/version | Advisory and supported remediation |
| --- | --- | --- |
| Server production | Mongoose 9.13.2 direct | [GHSA-5cx5-32j5-vrmm / CVE-2026-162116](https://github.com/advisories/GHSA-5cx5-32j5-vrmm), moderate, v9 >=9.0.0-0 <9.13.5; exact minimum patched 9.13.5. Application options are server-defined and request inputs validated. Own prototype keys can inject inherited query/aggregation options if untrusted options enter the library. The update plus actual focused tests closes the dependency finding. |
| Client development | minimatch 11.0.10, via ESLint and @eslint/config-array (^11.0.5) | [GHSA-p9q2-3w37-w9wr / CVE-2026-162207](https://github.com/advisories/GHSA-p9q2-3w37-w9wr), moderate, >=11.0.0 <11.0.25; exact minimum 11.0.25. Untrusted glob compilation can impose CPU denial of service; this dependency serves repository linting, not browser runtime. |
| Isolated tooling | Newman 6.2.3 and vulnerable dependency chain | Current registry latest is still 6.2.3, with incompatible fixed dependency requirements. Replaced the executing toolchain with a scoped Node/Chai collection runner following compatibility investigation below. Playwright remains unchanged and all tooling is still audited. |

The original tooling inventory is reproduced below. Registry advisory IDs (GHSA/CVE URLs), ranges and thresholds for all 76 affected-tool advisory objects are in the linked inventory, including the critical Handlebars and high node-forge families. A zero direct-object count indicates propagated package risk.

| Affected package | Original lock version(s) | Severity | Direct advisory objects |
| --- | --- | --- | ---: |
| @faker-js/faker | 5.5.3 | High | 1 |
| csv-parse | 4.16.3 | Moderate | 1 |
| flatted | 3.2.6 | High | 2 |
| handlebars | 4.7.8 | Critical | 11 |
| httpntlm | 1.8.13 | High | 0 |
| jose | 4.14.4 | Moderate | 1 |
| lodash | 4.17.21 | High | 2 |
| newman | 6.2.3 | High | 0 |
| node-forge | 1.3.1 | High | 50 |
| postman-collection | 4.4.0 | High | 0 |
| postman-collection-transformer | 4.1.8 | High | 0 |
| postman-request | 2.88.1-postman.48, 2.88.1-postman.34 | Moderate | 0 |
| postman-runtime | 7.39.1 | High | 0 |
| postman-sandbox | 4.7.1 | High | 0 |
| qs | 6.5.6, 6.14.4 | Moderate | 5 |
| semver | 7.5.4, 7.6.3 | Moderate | 1 |
| serialised-error | 1.1.3 | Moderate | 0 |
| underscore | 1.12.1 | High | 1 |
| uuid | 3.4.0, 8.3.2 | Moderate | 1 |
| uvm | 2.1.1 | High | 0 |

These were test-tool dependencies that executed trusted repository collection scripts against synthetic loopback fixtures. They were not part of the deployment package, and no real application-runtime exploitation or real data exposure was demonstrated. Their Critical/High and Moderate findings nonetheless failed the mandatory gate. No risk acceptance was assumed.

### Application lockfile integrity

- Mongoose 9.13.5 retains the same manifest dependency ranges, including MongoDB driver ~7.9 (lock remains exactly 7.9.1), kareem, mquery, BSON driver dependencies and Node support >=20.19.0. Node 24.14.0 remains pinned. The [publisher release](https://github.com/Automattic/mongoose/releases/tag/9.13.5) and advisory identify compatible patch changes. Three new focused tests verify own prototype keys cannot disable schema-level projections, inject tailable options or disable aggregate middleware, while legitimate options remain supported. No schema or index changes.
- minimatch 11.0.25 retains Node 20/22+ support and both existing parent semver ranges. The [publisher patch release](https://github.com/isaacs/minimatch/releases/tag/v11.0.25) is the minimum patched release per advisory. Its new ranges require brace-expansion ^5.1.6 (resolved 5.1.6) and @isaacs/nonrecursive-glob-match ^1.1.13 (registry resolution 1.1.14). The interrupted update to 11.0.31 was refined to the minimum patch via temporary resolution; npm produced identical nested entries for both parents, so the exact registry-integrity-verified entry was deduplicated to the original shared root position. There is no permanent override and no client manifest change. Clean npm ci validated the lock. Initial attempted version assertion expected the hoisted position and failed before reinstall, with the valid nested lock entries subsequently recovered.
- Clean installs completed for server (165 packages), client (225), and tools (3), followed by npm ls --all --json exit 0 in each workspace. The tools lock removes 148 obsolete dependency entries and adds Chai 6.3.0; Playwright 1.65.2 and playwright-core remain their original versions. Both app lockfiles contain only the targeted package and the two compatible minimatch dependencies. No application dependency was added. Review `dependency-diff.patch` and the installed-tree outputs.

### Newman compatibility decision and equivalent runner

The registry's latest Newman 6.2.3 pins csv-parse 4.16.3, lodash 4.17.21, old collection/runtime packages and other vulnerable transitive versions. Even current postman-runtime 7.57.0 pins Handlebars 4.7.9 and node-forge 1.4.0, which the fresh advisory ranges still cover. Current postman-collection 5.3.1 pins Faker 5.5.3 and uuid 8.3.2. Compatible upgrades alone do not resolve every advisory. The suggested forced Newman major downgrade is not a supported safe resolution. Major overrides for the fixed Faker and csv-parse lines require API migrations (the original collection code calls legacy Faker phone/random methods and Newman calls the v4 CSV module as a callable function). They would introduce unsupported combinations. The official [Postman CLI](https://learning.postman.com/docs/postman-cli/postman-cli-installation/) downloads a binary; although it supports [local collections and JSON reporting](https://learning.postman.com/docs/postman-cli/postman-cli-reporters), the npm wrapper cannot establish the bundled runtime's nested dependency advisory status from a transparent audited lock. We did not adopt that alternative merely to remove the advisory signal.

The authorized tooling redesign replaces only the six required integration fixture entry points with a transparent, isolated, test-only runner using Node HTTP fetch, built-in VM script execution for trusted versioned repository test code, and Chai 6.3.0 matching the existing test assertion library. It imports no vulnerable historical Newman fallback. All original Postman collection/environment files, fixture logic and assertions remain unchanged. The runner enforces exact loopback origin and API path, supports explicit noauth/bearer, raw body/header and variable substitution, inherited scripts, the real cooldown timer, environment and collection scopes, sequential HTTP requests and real Chai assertions. Guard rejection, unsupported event/auth/body/redirect/feature, timeout or missing variable fails closed. Failures contain the request and test name, without secret values. It preserves environment metadata across the 7.4/7.5 folders; the final metadata-preservation adjustment was freshly tested in unit tests and both affected fixture sequences. Explicit browser tests retain cookie-jar refresh/logout coverage. The runner is limited to the supported collection fixtures; the VM is not an untrusted-code sandbox and there is no execution of student-submitted programs.

Three focused runner tests verify request order, bearer propagation, real HTTP, collection/environment/local variables, inherited scripts, Chai assertions, delayed pre-request, response headers, redacted failures, skip guards, timeout, and refusal of foreign targets/unsupported auth. An enforced coverage table for the 15 historical selected folders prevents omissions. The actual six full suites matched the previous **291 requests, 1,384 assertions, 291 test scripts, 369 pre-request script executions**, all zero failed/pending. The historical collection scripts remain editable and runnable with the existing Postman export; only required local automation uses the replacement runner. No opaque binary or disabled audit was substituted.

## Fresh release and regression results

| Check | Result (local) |
| --- | --- |
| Six registry audits | server full/production 0/0; client 0/0; scripts/ci 0/0; all six exit 0 and valid vulnerability metadata, gate exit 0. |
| Registry failure probe | Deliberately unreachable loopback registry returned ECONNREFUSED and exit 1, with no successful audit metadata. CI continues to aggregate nonzero results and fails closed. |
| Complete existing backend suite | 761/761 in 38 files, real disposable replica, zero skips, 254.02 s. Newly added focused Mongoose suite executed separately 3/3 in one file, so all 764 current tests covered. CI executes all files in one command. |
| Client | 142/142, zero fails/skips; ESLint exit 0. |
| Secure release / explicit local preview | Both commands and build scans passed, 47/47 release asset manifest byte-identical to original 8.5. Existing Monaco warning retained. |
| Postman export | 397 requests/scripts/approved route inventories validated. |
| Collection runner focused | 3/3 including guard, failure and environment propagation tests. |
| Integration fixtures | Phase 6 73/267, 7.2 68/331, 7.3 42/196, 7.4 44/229, 7.5 35/195, 7.6 29/166 requests/assertions. All six explicit process exit 0; final 7.4/7.5 reruns exit 0. Test script counts equal requests and all pre-request execution counts match. |
| Browser | all three standard scripts explicit exit 0, actual five widths, phase 7 frozen-clock route assertions, institutional roles, assessment deadlines, Monaco practice/assessment, flow, charts and scope/account switching. No page errors; mock/injected calls only. |
| HTTPS/browser boundary | 14 trace groups, same-origin/cross-origin, previous frontend secure cookie rotation, protected deep links/Monaco CSP/negative HTTP and redirect behavior, errors and CSP violations empty. |
| Production DB TLS | Real separate TLS replica, trusted CA connection and transaction, untrusted certificate rejection, no cleartext auth/proxy bypass, secure HttpOnly cookie, ready/health, clean shutdown. Backend database TLS tests also exercise trusted wrong-host certificate rejection. |
| Runtime lifecycle | Actual readiness during connecting/connection failure/reconnect, 61 indexes across 23 models, shutdown and worker restart, stale fence, accounting reserved/uncertain/consumed 0/1/1, exit 0. |
| Backup and rollback | Real Tools 100.20.1 restore 52 documents, 17 collections and 66 index definitions, full BSON hashes match. No lost immutable records, current 9.13.5 and original 8.5 checkpoint 9.13.2 backend both read matching own released result, preserved credit invariants; backup SHA256 808c2d16230a066492ed4532d631d53633df125fe383bd8044b6e2eeb8d21b52. Old artifact is local compatibility evidence, not currently an approved secure release candidate. |
| CI | Final actionlint 1.7.12 exit 0, exact workflow checksum in actionlint.log. Actions/runtimes, read-only permissions, disposal, six audit commands, report handling and release dependencies unchanged. Hosted workflow pending owner execution. |

### Performance preservation and additional investigation

Mongoose driver remains locked at 7.9.1, application query/pipeline/worker/model source unchanged, and fresh full backend integration covers 200-member readiness, 1,960 attempts, scoped indexed aggregate examination bound (<=252), overflow denial, queue fencing, accounting and privacy. Fresh 7.4/7.5 fixture explain evidence matches previously accepted scope and result plans.

An extra paired 200-member readiness endpoint probe used 1,960 synthetic in-scope attempts plus 600 foreign decoys, the same database/fixture per pair, fixed clock, same machine/Node, five warmups and 30 timed measurements per side. Prior is original 8.5 checkpoint 9.13.2; candidate 9.13.5. Responses are identical, 631 bytes, and all actual plans show 252 documents/255 keys/252 returned and the same scope-leading index. The first two in-process comparisons showed candidate tail latency growth; they prompted a separate-process control to remove shared app-heap interference. All runs are retained; no samples discarded.

| Repeated readiness probe | Prior p50 / p95 ms | Candidate p50 / p95 ms | Interpretation |
| --- | --- | --- | --- |
| Alternating same-process | 297.33 / 352.60 | 312.88 / 498.62 | Tail elevated in initial comparison |
| Reverse-order same-process | 270.25 / 473.55 | 271.66 / 564.91 | Median nearly unchanged, both sides exhibit temporal tail spikes |
| Separate app process control, identical fixture per pair | 260.95 / 344.01 | 278.09 / 358.60 | Candidate median and tail fall within prior observed run-to-run ranges, with unchanged deterministic database work and payload |

The elevated initial tail did not reproduce as a material separate-process regression; no threshold changed and no production capacity/throughput claim is made. Retain the noise evidence and verify in future hosted capacity measurements. The previous 8.3 benchmark's complete historical findings are not claimed as fresh; preserved behavior has fresh full regression, indexed execution stats and this targeted matched check. The 8.4 client application source and build dependencies that affect runtime are unchanged, and the actual secure build is byte-identical to the accepted 8.5 artifact (entry 381249 bytes, Node gzip 121533; chart 435774; Monaco 2733117; editor worker 281032 with SHA256 8cc3621432517db26bea31665092a7aa6f35a36107a93d22b330f3e6d3259b3d). No unrelated browser timing benchmark or optimization rerun was warranted. Fresh functional/frozen-clock/responsive and CSP/worker checks preserve loading architecture evidence. Prior screen-reader/full WCAG and hosted performance remain unverified.

## Updated 19-requirement traceability

Each row uses the same approved source as the historical 8.5 matrix. The original FAIL and BLOCKED are retained in the original column. Fresh verification is required for affected dependency behaviors, while existing design/architecture and historical comparative measurements remain applicable only where unchanged.

| Approved requirement source and description | Original | Remediation impact / evidence disposition | Final |
| --- | --- | --- | --- |
| Contracts configuration first; Plan §8.5 — Node 24 and locked npm ci | PASS | Fresh three clean installs, installed versions/tree and exact lock changes; Node 24 unchanged | PASS |
| Contracts configuration first/security first — separate env settings/keys | PASS | Existing env code unchanged; fresh config/backend/runtime/TLS tests and synthetic env | PASS |
| Contracts security first/third — production fail-closed TLS, cookie, CORS, proxy | PASS | Actual TLS production/HTTPS, full backend including real wrong-host test; no security control edit | PASS |
| Contracts configuration first — explicit secure public frontend configuration | PASS | Fresh frontend/config tests, release/preview build and HTTPS; identical artifact manifest | PASS |
| Plan §8.5/Contracts configuration first — portable build/start/SPA | PASS | Fresh build/start, browser reload/deep links and previous frontend HTTPS | PASS |
| Plan §8.5 — CI PR/push, reports and controlled config | PASS | Collection runner job replacement only, static actionlint and underlying commands passed | PASS |
| Contracts configuration first — disposable replica, transaction and isolation | PASS | Fresh actual isolated Windows replica election/transaction, full tests and system-only cleanup | PASS |
| Plan §8.5/Contracts configuration first — suites, lint/build, Postman integration and browser commands | PASS | 761 existing +3 focused backend, 142 frontend, 397 Postman, 291/1384 collection assertions, all browser suites | PASS |
| Plan §8.5 — actual GitHub-hosted CI runner | BLOCKED | Static workflow verified locally only; no authorized remote run | BLOCKED |
| Contracts configuration first/security fourth; Plan §8.5 — artifact/version/secret isolation | PASS | Fresh current artifacts SHA and all 47 release assets identical, source scan, runtime lock updated | PASS |
| Contracts security fourth — correct advisory review and disposition | FAIL | 78 unique original IDs, 22 affected package entries; six current registry audits all zero, unavailable registry exit 1, no exception | PASS |
| Contracts configuration second — health/readiness, startup/reconnect/indexes | PASS | Fresh actual runtime and production TLS start; 61 indexes/23 models | PASS |
| Contracts configuration second — termination, worker recovery, fencing, credits | PASS | Fresh runtime recovery 0/1/1 and full worker/assessment tests, no worker code change | PASS |
| Contracts configuration second — redacted logs, queue/failure/quota/resources | PASS | Fresh sanitized runtime logs and unchanged operations/monitoring runbook, existing auth tests; hosted monitoring later | PASS |
| Contracts configuration third — initial disabled demo judge and injected mock only | PASS | Fresh production process disabled, synthetic fixtures, browser mock/injected execution, zero live calls | PASS |
| Contracts configuration second; Plan §8.5 — backup plan and isolated restore | PASS | Fresh 52/17/66 BSON/index invariant check using patched driver layer | PASS |
| Contracts configuration second; Plan §8.5 — versioned rollback/artifact compatibility | PASS | Previous checkpoint isolated lock install, new candidate versus previous result smoke, frontend HTTPS; no vulnerable rollback promotion | PASS |
| Plan §8.5 and security/performance/correctness — preserve prior accepted behavior | PASS | Fresh security/timing/behavior plus unchanged service/query/index/frontend source, same driver/query work, targeted 90 samples per side; identical client artifact, historical unrelated benchmark retained | PASS |
| Plan sequence/§8.5 — runbook, evidence, cleanup, boundary | PASS | Original evidence verified, new checkpoints/docs/manifest, task-owned DBs and listeners closed, no remote action | PASS |

Totals **18 PASS / 0 FAIL / 1 BLOCKED**. Local dependency release gate PASS. Actual hosted CI remains the single pending mandatory requirement. Deployment, real production connectivity, cloud backup, production capacity and independent 8.5 acceptance are subsequent separately approved actions.

## Process ownership, failures and handoff

Initial clean source and 358/358 historical evidence files verified. Interruption had applied only lockfile changes and public advisory/metadata collection. The first minimum-patch client lock resolution produced two identical nested entries; the initial version check failed because it assumed the original root placement. Corrected by consolidating the exact registry entry and verified reproducible install. Old pre-remediation audits and optional unavailable-registry failure remain in evidence. Initial same-process performance tail observations were retained and investigated rather than discarded. All required integration assertions and fixtures were preserved, with explicit exit capture.

Owned loopback replicas phase85 PID 24236 port 27985 and phase85tls PID 16096 port 27987 verified system-only and shut down, both PIDs gone, actual known listener ports closed (listener-cleanup.txt). Removed only owned temporary DB directories, isolated previous-source tree, TLS test material and downloaded tools/archives. Synthetic dump archived hash retained; archive removed. Browser runners closed and screenshots/verification retained. Release and previous-compatibility evidence preserved without rewriting historical paths. Local locked node_modules remain installed for owner review. No Atlas, live JDoodle credit, external infrastructure, deployment, Git staging/commit/push/merge or actual hosted workflow execution.

Files changed are narrowly scoped to the server Mongoose package/lock, client lock subtree, scripts/ci package/lock, new collection runner and focused test, six fixture runner invocations, new Mongoose focused regression, CI workflow, and affected documentation. See `dependency-diff.patch`, final status, source and evidence manifests under `.cache/phase85-remediation/`. Prior `.cache/phase85/` manifest remains intact.

Ready for owner remediation commit review, then exact hosted CI handoff in [CI guide](CI_CD.md). A successful hosted run tied to that committed SHA is required before authorizing independent acceptance. Milestone 8.6 remains unstarted.
