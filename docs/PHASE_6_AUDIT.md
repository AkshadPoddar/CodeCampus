# Phase 6 final acceptance audit — Milestone 6.8

December 22, 2026. Phase 6 passed its isolated acceptance gates on `feature/phase-6-smart-revision` at starting HEAD `eb70d89`. Existing uncommitted Milestone 6.7 work was preserved. The acceptance evidence uses real loopback MongoDB Community 8.0.38, synthetic accounts and submissions, the real Express API, Newman, and Microsoft Edge with the production Vite build. Phases 7 and 8 remain pending approval.

## Milestone verification

| Milestone | Acceptance evidence | Result |
| --- | --- | --- |
| 6.1 architecture and baseline | Reviewed approved design/contracts, branch ancestry, documented baseline, current implementation and status. Regression suites passed on current branch. | Pass |
| 6.2 revision engine | Policy and integration tests cover canonical first eligible completion, post-verdict initialization, duplicate/concurrent insert prevention, archived references, 100-candidate historical backfill, idempotent checkpoints, failure/recovery and unchanged verdict/credit accounting. Newman initialized one previously missing schedule and replayed reconciliation with zero new writes. | Pass |
| 6.3 reviews and priority | Policy and integration tests cover outcome/stage boundaries, overdue calendar transitions, deterministic weighted ranking, topic weakness integration and fallback, pagination, unavailable problems, atomic append/update, commit failure recovery, replay, changed payload, foreign references and submission reuse. Newman recorded both evidence types, and the browser verified queue, history, retry and keyboard behavior. | Pass |
| 6.4 administrator tracks | Tests cover metadata and duplicate references, ordered bounded curriculum, required/optional flags, existing published Java references, lifecycle/publication race, stable slug, versioning, seed replay and administrator-only authorization. Newman exercised create, edit, stale/duplicate rejection, publish, revise, republish and archive. | Pass |
| 6.5 enrollment and progress | Tests cover concurrent enrollment/primary selection, pause/resume/leave, target dates, immutable original version, unique first completions, required/optional/module metrics, unavailable references and student isolation. Newman verified ownership, stable replay and progress after archive. | Pass |
| 6.6 daily goals and planner | Tests cover preferences, cold start, Phase 5 evidence/weak topics, due review and primary track priority, deduplication, workload limits, multiple reasons, saved UTC windows, timezone cutovers, concurrent issuance/refresh, displaced earned work, capped refresh and explicit suggestion consent. Newman exercised default/changed preferences, null/issued plan, duplicate generation, real cooldown and refresh, history and owner-isolated goals. | Pass |
| 6.7 React integration | All Phase 6 pages and dashboard widgets, protected routes, navigation, forms, API requests, duplicate-click guards, loading, empty and partial error states, conflict resolution, account switching and keyboard/mobile workflows were covered in rendering and production browser checks. | Pass |
| 6.8 final audit | Final regression, all 25 HTTP routes, dependency advisory checks, database query plans, documentation and roadmap updates. | Pass |

The original contracts remain the authoritative definitions. See [initial scheduling](REVISION_ENGINE.md), [revision and priority methodology](REVISION_REVIEWS.md), [track lifecycle and progress](PLACEMENT_TRACKS.md), [daily planning, timezones and goals](STUDY_PLANNER.md), [typed API and schema contracts](PHASE_6_CONTRACTS.md), and [frontend workflows](PHASE_6_FRONTEND.md).

## Recorded verification

| Check | Passed | Failed | Skipped | Status |
| --- | ---: | ---: | ---: | --- |
| Backend, default configuration (17 of 25 files) | 372 | 0 | 130 | Pass with expected database skips |
| Backend, real isolated replica set (25 files) | 502 | 0 | 0 | Pass |
| Database integration subset included in full run | 130 | 0 | 0 | Pass |
| Frontend tests | 101 | 0 | 0 | Pass |
| Frontend ESLint | 1 | 0 | 0 | Pass |
| Production Vite build | 1 | 0 | 0 | Pass with existing warning |
| Postman export requests validated | 179 | 0 | 0 | Pass |
| Phase 6 Newman requests | 73 | 0 | 0 | Pass |
| Phase 6 Newman assertions | 267 | 0 | 0 | Pass |
| Phase 6 production browser check groups | 18 | 0 | 0 | Pass |
| Simulated judge production browser scenario | 1 | 0 | 0 | Pass |
| Server/client dependency audit commands | 2 | 0 | 0 | Pass |
| Starter dataset validation | 1 | 0 | 0 | Pass |

The default skipped tests are the same 130 tests executed successfully with the isolated database port. The focused query-plan run passed 66 tests before the two additional audit integration tests were added. The final full suite includes both additions. The starter validator checked 30 problems, 60 sample outputs, 150 hidden outputs, and 1,000 randomized comparisons. No starter content was changed.

The production browser ran 18 grouped checks, including five page surfaces and two dialogs at 320, 375, 768, 1024 and 1440 pixels (35 viewport checks). It checked review replay after a lost response, duplicate clicks, history, focus containment, Escape, reconciliation, enrollment, stable plan generation, stale settings, pending timezone, administrator authoring/lifecycle, real refresh cooldown, preserved earned work, isolated dashboard errors, direct role rejection and account switching. No horizontal page overflow, clipped dialog controls or browser exceptions were recorded. Desktop and mobile screenshots were checked for the existing dark green theme and readable layout.

The judge regression built the current app, used a real queue/worker with an injected synthetic provider, and exercised Monaco edits, sample and custom execution, duplicate clicks, inferred compiler/runtime errors, seven-case full output match and mismatch, private submission detail/history, practice solve badge, verified/practice distinctions, analytics and the student quota. Nineteen simulated provider execution responses produced seven terminal jobs and exactly one initial revision schedule. No live provider call was made.

The current Vite bundles remain lazy for the four new screens (12.85 kB revisions, 7.06 kB tracks, 15.71 kB planner, 18.98 kB administrator editor). The existing Monaco chunk warning remains at 2,733.11 kB minified (700.06 kB gzip).

## Security and correctness

- Existing access JWT verification, live account/role checks and refresh-cookie rotation, origin validation, refresh reuse revocation and logout passed their regression tests. The 25-route matrix explicitly tested anonymous, wrong-role and coordinator access (75 rejected requests). Student identity is derived from authentication and owned resources are scoped in queries, with no caller-supplied owner override.
- Strict Zod objects, validated scalar filters and ObjectIds, bounded pagination (25 per page, pages through 1,000), the existing 100 kB JSON limit, per-account rate limits, no-store responses and sanitized errors were checked. Newman includes malformed IDs, oversized pages, an injected object operator, cross-student writes and draft/archive visibility. Tests also check transaction/version conflicts, retries and idempotency.
- Review, track, plan and history responses use explicit projections. Newman checked every response for private execution source, cases, tokens, credential fields, internal request keys and student IDs. Existing hidden-case and grading tests passed.
- One added integration test compared analytics and curriculum completion before and after a conceptual review and verified exactly one daily self-reported activity, unchanged official completion counts, unchanged executions and zero judge usage. The other exhaustively tested authentication/roles on every Phase 6 endpoint.
- Newman confirmed the fixture ends with four schedules, two immutable review events, one enrollment, one daily plan, unchanged execution history and zero `JudgeUsage` records. The real 60-second refresh wait is honored. The Phase 6 collection leaves fixture IDs and tokens blank on disk and requires an explicit isolated loopback mode.
- The npm registry advisory reports contained zero known vulnerabilities for the server (191 dependencies reported) and client (267 dependencies reported). Both include development dependencies. The client result was obtained after retrying the registry request. The successful server audit followed an authorized network retry. Advisory results and targeted application checks are point-in-time evidence; deployment configuration and broader penetration testing remain future work.

The audit corrected the public roadmap, which previously kept Phase 6 marked Planned and incorrectly included assessment simulation. A regression test checks Phase 6 Available and Phases 7 and 8 Planned. The audit also aligned obsolete documentation, added the missing complete Postman folder and two reproducible runtime runners. No production backend defect required a change to grading, authentication, algorithms, schemas or indexes.

## Database performance and storage

The following measurements came from the focused isolated integration run. Keys/documents refer to observed MongoDB execution statistics, and milliseconds are local fixture timings. These are single-run measurements, useful for checking query shape and owner isolation.

| Query or operation | Keys | Documents | Observed time |
| --- | ---: | ---: | ---: |
| Historical candidate page, 2,000 own and 3,000 foreign executions | 100 | 100 | 80 ms |
| Canonical first completion aggregation | 1,822 | 1,820 | 105 ms |
| Due candidate ranking, 2,400 total schedules | 224 | 224 | 43 ms |
| Paged revision list | 1,200 | 1,200 | 416 ms |
| Owner history, 2,400 total review events | 1,200 | 1,200 | 8 ms |
| Owner/problem filtered history | 1,200 | 1,200 | 7 ms |
| Published track list | 20 | 20 | 0 ms |
| All-status administrator track list (300-track catalog) | 0 | 300 | 1 ms |
| Publication reference lookup (80 problems) | 80 | 80 | 1 ms |
| Active enrollment page | 20 | 20 | 1 ms |
| Batched first completion for enrollment progress | 604 | 604 | 51 ms |
| Daily plan history page | 20 | 20 | 0 ms |
| Planner completion evidence | 964 | 964 | 75 ms |
| Planner due candidates | 124 | 124 | 89 ms |

The historical page uses the existing owner/type/createdAt/ID index and first-completion grouping uses the existing owner/progress/problem or owner/type/time index. Due lists and candidate ordering use student/nextReviewAt/ID, review history uses student/reviewedAt/ID, catalog discovery uses status/title/ID, active enrollment uses student/status/enrolledAt/ID and plan history uses student/localDate. The observed plan generation and refresh took about 506 ms and 482 ms respectively; historical reconciliation made eight commands in 379 ms. In the 300-track fixture, the unfiltered administrator browse scanned the global catalog for its all-status title sort. Owner history and exact availability counts still examine matching owner records. The unfiltered enrollment sort may also need to sort that owner's enrollments. At this catalog size, the measured query costs do not justify additional indexes. Recheck query plans with realistic larger catalogs, histories and concurrent users.

Unique indexes enforce owner/problem schedules, owner/request review keys, consumed schedule versions, linked submission IDs, track slugs, owner/track enrollment and owner/localDate plans. Snapshot reads and majority writes protect review consistency, publication, enrollment, primary selection and daily plan generation/refresh. The tests include supported transaction retries and failure injection. Candidate limits, projections and batched catalog and completion reads prevent one query per displayed item. The frontend fetches bounded sections on demand, uses cancellation on navigation/account changes, and computes a browser retry countdown from the server timestamp. Phase 6 introduces no background polling or persistent client cache.

Storage grows with usage. At most one schedule exists per distinct successfully completed problem, one enrollment per owned track, one immutable review event per recorded cycle, and one plan document per issued local day. A student issuing a plan every day can accumulate about 365 plan documents per year. Each plan stores up to 25 current and 75 displaced references, at most 36,500 item references per year at that theoretical maximum, with three refreshes per day. A track and each enrollment snapshot hold up to 80 problem references. Review notes are capped at 500 characters. Actual BSON and index bytes depend on history, reference counts, descriptions and locale. There is no Phase 6 TTL or deletion policy. Monitor storage including indexes, database query time, API memory and concurrency as usage grows. Larger histories may require an explicit retention or archival policy and measured index improvements.

Phase 6 fits the existing Node/Express and replica-set MongoDB architecture. Revision calculation, scoring and planning are deterministic and on demand. No paid AI, Redis, extra queue, notification service, scheduler, microservice or additional hosting dependency is required. The existing judge worker handles coding executions only. Revision/planning traffic uses zero JDoodle credits. Database storage, connection/request limits and compute constraints remain those of the selected hosting/database plan. The isolated fixtures establish correctness and query behavior at the measured fixture sizes.

## Reproduce the audit

From the repository root with the existing Node 24 version and installed dependencies:

```powershell
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT -ErrorAction SilentlyContinue
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
npm.cmd --prefix server run validate:problems
node scripts/validate-postman.mjs
npm.cmd --prefix server audit --json
npm.cmd --prefix client audit --json
```

Start a fresh MongoDB Community 8.0 replica set in a separate PowerShell terminal. The final audit used port 27968 and replica-set name `phase68qa`. If `mongod` is outside PATH, supply the absolute path to the installed executable. Only use a free port and a fresh audit directory.

```powershell
$auditPort = 27968
$auditProbe = [System.Net.Sockets.TcpClient]::new()
try {
  try { $auditProbe.Connect('127.0.0.1', $auditPort) } catch [System.Net.Sockets.SocketException] {}
  if ($auditProbe.Connected) { throw 'Choose an unused loopback port.' }
} finally { $auditProbe.Dispose() }
$auditData = Join-Path (Get-Location) ('.cache\phase68-mongo-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $auditData | Out-Null
mongod --bind_ip 127.0.0.1 --port $auditPort --replSet phase68qa --dbpath $auditData
```

In a second terminal at the repository root, initialize the new replica set. Substitute the same free port in the startup, initialization and test commands if necessary.

```powershell
@'
import mongoose from './server/node_modules/mongoose/index.js';
const client = new mongoose.mongo.MongoClient(
  'mongodb://127.0.0.1:27968/?directConnection=true',
  { serverSelectionTimeoutMS: 6000 },
);
try {
  await client.connect();
  const admin = client.db('admin');
  await admin.command({ replSetInitiate: { _id: 'phase68qa', members: [{ _id: 0, host: '127.0.0.1:27968' }] } });
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const hello = await admin.command({ hello: 1 });
    if (hello.setName === 'phase68qa' && hello.isWritablePrimary) {
      console.log('Disposable audit replica set is ready.');
      break;
    }
    if (attempt === 39) throw new Error('Replica set did not become primary.');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
} finally { await client.close(); }
'@ | node --input-type=module
```

After the primary is ready, execute the isolated tests. These calls construct their own loopback URI independently of the development MongoDB settings.

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27968'
npm.cmd --prefix server test
npm.cmd --prefix server test -- tests/revisionIntegration.test.js tests/revisionReviewIntegration.test.js tests/placementTrackIntegration.test.js tests/enrollmentIntegration.test.js tests/planningIntegration.test.js --disableConsoleIntercept
node server/tests/manual/phase6Postman.js
node client/tests/manual/phase6Browser.js
node client/tests/manual/phase6JudgeRegression.js
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
```

The Newman runner uses the existing ignored `.cache/phase4/postman-runner/node_modules/newman` installation. If missing, install Newman into that isolated tools directory with `npm.cmd install --prefix .cache/phase4/postman-runner --no-save newman`, or set `CODECAMPUS_NEWMAN_MODULE` to an existing Newman module's absolute path. The reviewed collection folder is exactly `Phase 6`. The browser runners use the existing ignored Playwright installation at `.cache/qa/node_modules/playwright` and Microsoft Edge. If necessary, install Playwright with `npm.cmd install --prefix .cache/qa --no-save playwright`. The runners create uniquely named databases, validate a real writable loopback primary, and close their servers and database connections in cleanup. The Newman and Phase 6 browser runs wait on the actual persisted cooldown, so allow at least a minute and avoid starting immediately before local midnight. Newman may emit the existing toolchain `DEP0176` deprecation warning. Its assertions passed.

Stop the disposable mongod in its original terminal with Ctrl+C when all checks are done, and remove only the uniquely generated audit data directory after it stops. The audit verified that only the system databases admin, config and local remained on the disposable server before stopping it. The audit-owned process and data directory were removed.

## Known limitations and remaining verification

- The isolated acceptance gates passed. The user's existing development Atlas configuration, live JDoodle submission reliability and manual Postman Desktop import remain separate environment-dependent checks. The user controls real track seed and historical reconciliation.
- The revision history response includes problem IDs and uses known public labels in the UI where available. The primary enrollment preview is bounded by the returned page. The editor warns on cancel/close and browser unload, while native SPA history traversal follows the existing router behavior.
- Current queue ranking and recommendations consider bounded candidate sets. Local query measurements and responsive browser checks do not establish production load limits or certified accessibility compliance.
- Deployment, formal penetration/load testing, verified college membership and coordinator management remain later-phase work. No paid provider calls, development Atlas changes, package changes, commits, pushes, pull requests or merges occurred during this audit.
