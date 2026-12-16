# CodeCampus Phase 4 handoff

Phase 4 resumed on December 11, 2026, on branch `feature/phase-4-code-execution`. The original pause inventory remains below for reference. The changes are unstaged and uncommitted. Isolated verification used no live execution credits. The later user-approved smoke request used the configured database for budget accounting.

## Resumed work and current status

- Ran the full backend suite with an isolated MongoDB replica set and injected provider results. Added regression tests for concurrent claims and reservations, idempotency, quota and reset boundaries, lease recovery, revision capture, privacy, role boundaries, and progress. Updated the Phase 3 assertions for the student problem projection.
- Added frontend tests for draft isolation, API calls and idempotency across token refresh, cleanup, polling backoff and timeout, verdict states, and view loading. Checked the production workspace with headless Edge and the real API in mock mode.
- Fixed all-sample execution to continue showing bounded, unverified provider output for each sample when there is no infrastructure fault. The worker-disabled configuration prevents new jobs. Credit reconciliation now conservatively includes subsequent local usage. The execution endpoints also have an IP limit for rejected requests.
- Reduced the size of the lazy editor chunk, added the opt-in `smoke:judge` command, and added 31 Postman requests while preserving the previous 54. Validated the new requests against the local mock API using Newman.
- The user-approved live smoke request returned the expected Java output. Its null `error` field exposed a response parsing bug, now fixed and covered by a regression test. Post-fix live verification and Postman Desktop graphical import remain separate checks. Official grading still depends on a reliable program-success signal.

For full results, see [Phase 4 verification](docs/PROGRESS.md#phase-4-verification). The [judge guide](docs/JUDGE_SETUP.md) has setup, API behavior, diagrams, file-level walkthrough, and manual acceptance checks.

| File added or updated after resuming | Role |
| --- | --- |
| `client/src/services/executionPolling.js` | Testable polling scheduler with backoff, abort, and a time cap |
| `server/scripts/smoke-judge.js` | Explicit, one-credit synthetic JDoodle check using the queue's credit ledger |
| `server/tests/judge.test.js` and `server/tests/judgeIntegration.test.js` | Provider and verdict unit checks and isolated MongoDB integration coverage |
| `client/tests/judge.test.js` | Draft, request, polling, and UI regression checks |
| `postman/CodeCampus.postman_collection.json`, `postman/CodeCampus.local.postman_environment.json`, and `scripts/validate-postman.mjs` | Mock-only sample workflows and validation |
| `docs/JUDGE_SETUP.md`, `README.md`, `AGENTS.md`, and the project docs under `docs/` | Setup, operation, phase boundaries, architecture, API contracts, and evidence |

## Implemented in the working tree

| Area | Implementation |
| --- | --- |
| Configuration and Java | Added validated disabled, mock, and JDoodle modes. Execution defaults to disabled, production rejects mock mode, and live mode requires server-side credentials. Java uses the Phase 3 default-package `Main` convention. The documented JDoodle Java 17 index is `4`. |
| Provider and verdicts | Added an adapter with a fixed HTTPS endpoint, redirects disabled, bounded response reads, request timeouts, and normalized results. The mock adapter returns an independent fixture and accepts injected fixtures for tests. The comparator normalizes CRLF, strips trailing spaces and tabs per line, and ignores one final newline. |
| MongoDB job persistence | One `Execution` model distinguishes official submissions from temporary runs and stores the source once. Admission takes a private snapshot of the published problem revision and required cases. The worker claims queued jobs, checks lease ownership, stops official submissions at the first decisive result, and removes private snapshots at finalization. Terminal runs are set to expire after 24 hours. |
| Credit and capacity handling | Admission and credit changes share a MongoDB transaction guarded by a singleton document. The code includes per-user submission and run rates, global and per-user credit limits, queue and concurrency limits, and user-scoped idempotency keys with a request fingerprint. The worker records credits as uncertain before the outbound call, settles them when it has evidence, and releases credits for unused cases. Provider usage polling is implemented as a periodic observation. |
| APIs and privacy | Added student-only run, submit, own-result, history, judge availability, and progress endpoints. Added an admin-only usage endpoint. Student responses use explicit projections. Official submissions expose source only to the owner on the detail route and expose aggregate results without case contents. The student problem detail exposes sample IDs and the revision for the workspace. |
| Monaco workspace | Added a lazy, locally bundled Java editor with Vite worker, syntax highlighting, indentation, folding, bracket matching, font sizing, keyboard shortcuts, and a text-area fallback. The problem statement and workspace use a desktop split layout and stack on small screens. |
| Drafts and execution UI | Drafts use local storage scoped to user, problem ID, language, and revision. Editing is debounced, reset and source import confirm before overwriting modified code, and drafts remain on the device after sign-out. The workspace has sample selection, all-sample and custom-input modes, execution state, result panels, and a retry key for ambiguous requests. Polling uses backoff and cleans up on unmount. |
| History, progress, and admin UI | Added private history and details pages with filtering, pagination, copying source, and loading a previous solution. Student dashboard and library show progress derived from qualifying submissions. Mock and unverified outcomes are excluded by the worker. Added an administrator usage panel and role-specific navigation. |

## APIs present

All routes below are relative to `/api/v1`.

| Method and route | Role | Result |
| --- | --- | --- |
| `GET /judge/status` | Student | Availability, execution mode, Java, and client input limits |
| `POST /problems/:slug/run` | Student | `202` with run ID. Requires `Idempotency-Key`, Java source, and a mode of `sample`, `all_samples`, or `custom`. |
| `GET /runs/:id` | Student owner | Run status and bounded public case results |
| `POST /problems/:slug/submit` | Student | `202` with submission ID. Requires `Idempotency-Key` and Java source. |
| `GET /submissions` and `GET /problems/:slug/submissions` | Student owner | Paginated history without source |
| `GET /submissions/:id` | Student owner | Submission, source, and sanitized aggregate result |
| `GET /student/progress/summary` and `GET /student/progress/problems` | Student | Genuine progress aggregates and paginated per-problem progress |
| `GET /admin/judge/usage` | Admin | Credit totals, queue counts, and reconciliation timestamps |

## Files changed

### Existing files modified

- `client/package.json` and `client/package-lock.json` pin `@monaco-editor/react@4.7.0` and `monaco-editor@0.53.0`.
- `client/src/App.jsx` and `client/src/layouts/AppLayout.jsx` register role-protected pages and navigation.
- `client/src/components/problems/ProblemContent.jsx` and `client/src/pages/ProblemDetailsPage.jsx` provide the coding workspace while retaining the read-only problem view.
- `client/src/pages/ProblemsPage.jsx` and `client/src/pages/DashboardPage.jsx` display progress and recent submission data.
- `client/src/pages/RoadmapPage.jsx` and `client/src/styles.css` update the roadmap and add workspace, results, history, and usage styles.
- `server/.env.example` and `server/src/config/env.js` connect judge settings to the existing environment loader.
- `server/src/app.js` and `server/src/index.js` mount the HTTP router and connect the worker to startup and shutdown.
- `server/src/controllers/problem.controller.js`, `server/src/models/problem.model.js`, and `server/src/services/problem.service.js` add student progress reads and public sample/revision identifiers, plus a private admission counter on the problem record.
- `server/src/middleware/errorHandler.js` surfaces safe judge error codes and retry times.

### New implementation files

| File | Responsibility |
| --- | --- |
| `client/src/components/judge/CodingWorkspace.jsx` | Workspace controls, request creation, sample/custom input, and previous submission import |
| `client/src/components/judge/ExecutionResult.jsx` | Status, verdict, metrics, and safe output presentation |
| `client/src/components/judge/MonacoEditor.jsx` | Local Java editor, worker, theme, and shortcuts |
| `client/src/hooks/useCodeDraft.js` | Scoped draft storage and replacement confirmation |
| `client/src/hooks/useExecutionPolling.js` | Abortable retrieval and polling |
| `client/src/pages/JudgePages.jsx` | History, details, dashboard progress, and admin usage |
| `client/src/services/judgeService.js` | Axios request, idempotency, and display helpers |
| `server/src/config/judge.js` | Java and judge configuration |
| `server/src/controllers/judge.controller.js` | HTTP handlers and response envelopes |
| `server/src/models/execution.model.js` | Executions, credit ledgers, and queue coordination |
| `server/src/routes/judge.routes.js` | Student and administrator routes |
| `server/src/services/judge/budget.js` | Budget windows, reservation accounting, and limits |
| `server/src/services/judge/providers.js` | JDoodle and deterministic mock adapters |
| `server/src/services/judge/queue.js` | Admission, revision capture, leases, recovery, and finalization |
| `server/src/services/judge/read.js` | Ownership queries, serializers, progress aggregation, and usage reads |
| `server/src/services/judge/verdicts.js` | Statuses, messages, output comparison, and verdict mapping |
| `server/src/validators/execution.validator.js` | Strict execution and history request schemas |
| `server/src/workers/judge.worker.js` | Background evaluation, polling, and shutdown |

## Known issues at the pause

These were the issues recorded before resuming. See the current status above for the subsequent fixes and verification.

- **JDoodle success is unverified by contract.** Its documented REST `statusCode` describes the request and its `output` can be program output or a diagnostic. The adapter returns an unverified result for this shape. Public runs can display bounded provider output, while official submissions receive a generic execution error and cannot receive Accepted from JDoodle. As a result, JDoodle cannot currently produce solved progress. A live smoke test must establish the observed contract. Reliable program success, distinct diagnostics, and metric units require evidence before changing the mapping. JDoodle manages the actual resource limits. [REST reference](https://www.jdoodle.com/docs/api/rest), [error handling](https://www.jdoodle.com/docs/api/errors), [Java versions](https://www.jdoodle.com/docs/api/languages), [credits and reset](https://www.jdoodle.com/docs/api/credits), [terms](https://www.jdoodle.com/terms)
- **All-sample results can stop early.** The worker continues after a sample mismatch, but an unverified JDoodle result stops at the first sample. Decide which failures still permit evaluating all requested public samples and test the behavior.
- **Budget and recovery claims need an isolated database.** Multi-worker claims, lease expiry and stale workers, crash recovery before and after dispatch, quota reset boundaries, provider usage overlap, TTL, and concurrent administrative edits have implementation paths but no Phase 4 runtime evidence. Review how new local calls affect a cached provider usage observation, whether usage outside CodeCampus can leave an outdated allowance estimate, and what a charge after the reset boundary means for accounting. The current provider reset window is anchored at 23:55 UTC, which is 5:25 a.m. IST the next day.
- **Admission rate and availability need review.** The persistent minute counter covers accepted jobs. Verify whether rejected attempts need an additional authenticated or IP-based limit. The availability endpoint currently reflects configuration and DB readiness. It can report available when `JUDGE_WORKER_ENABLED=false` and no other worker is present. Verify quota and pause feedback in the UI.
- **Existing Phase 3 assertions need updating.** The optional integration test in `server/tests/problemIntegration.test.js` asserts the old exact student problem fields. Update those student assertions for `id`, `revision`, public sample IDs, and library `progress`. Keep the original coordinator and privacy assertions.
- **Monaco is a large lazy chunk.** The recorded build succeeded with a Vite large-chunk warning for the approximately 3.57 MB minified editor chunk, about 908 KB gzip. Java tokens and worker are separate assets. Test the production build in a browser and assess whether the imported editor contributions can be narrowed while keeping editing and accessibility features.
- **No Phase 4 smoke CLI, tests, or Postman additions exist yet.** The current mock ships with a fixed output of `12\n`. Additional verdict, timeout, quota, and malformed-response scenarios need explicit test fixtures or mocked provider responses. Genuine progress needs a verified-success adapter fixture against an isolated database and eventual live-provider evidence.

## Verification recorded before the pause

| Check | Recorded result |
| --- | --- |
| Baseline `npm.cmd --prefix server test` | 143 passed, 13 optional replica-set tests skipped, zero failures |
| Baseline `npm.cmd --prefix client test` | 22 passed, zero failures |
| Baseline `npm.cmd --prefix client run build` | Passed |
| Baseline `node scripts/validate-postman.mjs` | 54 existing requests and script syntax passed |
| Server regression run after judge backend wiring | 143 passed, 13 skipped, zero failures. No Phase 4-specific tests were present. |
| Client regression run during workspace integration | 22 passed, zero failures. Lint and production build also passed on that snapshot. The final CSS and roadmap edits postdate those checks. |
| Client dependency install | The first Monaco version pulled in a dependency with reported advisories. Installing the pinned versions above reported zero known vulnerabilities. |
| Isolated MongoDB, live HTTP, and browser | Pending. The MongoDB Community 8.0.38 zip was downloaded to the ignored `.cache/phase4/mongo.zip`. No Phase 4 replica-set, worker, or browser verification was performed. |
| Live JDoodle and Postman Desktop | Pending. No live credentials were used or smoke test run. The Postman exports remain at the baseline. |

## Original resume plan

1. **Review the preserved work.** Run `git status --short --branch`, `git diff --stat`, and `git ls-files --others --exclude-standard`. Reread the original Phase 4 brief and the project docs. Install the locked dependencies if needed with `npm.cmd --prefix server ci` and `npm.cmd --prefix client ci`.
2. **Start a disposable loopback replica set in a dedicated terminal.** Reuse the ignored archive if it is present, or use an existing local MongoDB Community binary. For the cached archive, use the following PowerShell commands. Run the final command in a dedicated terminal and keep it open while testing.

   ```powershell
   Expand-Archive -LiteralPath .cache/phase4/mongo.zip -DestinationPath .cache/phase4/mongo
   New-Item -ItemType Directory -Force -Path .cache/phase4/mongo-data
   $phase4MongoBin = (Get-ChildItem .cache/phase4/mongo -Recurse -Filter mongod.exe | Select-Object -First 1).FullName
   & $phase4MongoBin --dbpath .cache/phase4/mongo-data --replSet codecampus-qa --bind_ip 127.0.0.1 --port 27183
   ```

   Initialize the new replica set once from a second PowerShell terminal at the repo root. Run the full suite after the node becomes primary. Use a separate synthetic database for browser QA and explicitly override the Atlas URI with the loopback URI in the QA API process.

   ```powershell
   node --input-type=module -e "import { MongoClient } from './server/node_modules/mongodb/lib/index.js'; const c = await MongoClient.connect('mongodb://127.0.0.1:27183/?directConnection=true'); try { await c.db('admin').command({ replSetInitiate: { _id: 'codecampus-qa', members: [{ _id: 0, host: '127.0.0.1:27183' }] } }); } finally { await c.close(); }"
   $env:CODECAMPUS_TEST_MONGO_PORT = '27183'
   npm.cmd --prefix server test
   Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
   ```

3. **Add and run backend tests.** Start with configuration, Java request validation, comparison edge cases, documented provider bodies, error mapping, timeouts and response caps. Add replica-set tests for duplicate keys and differing payloads, queue and budget races, quota exhaustion and reset, expired leases and stale finalization, revision consistency during admin changes, case ordering, early failure, privacy, run retention, role and owner boundaries, and live-fixture versus mock progress. Correct mismatches exposed by the tests, including the Phase 3 assertions noted above.
4. **Add frontend tests and run browser QA in mock mode.** Start the QA API with process-local `JUDGE_PROVIDER=mock`, `JUDGE_ENABLED=true`, a loopback test URI, and synthetic accounts. Use `npm.cmd --prefix server run dev` and `npm.cmd --prefix client run dev` in their respective terminals. Exercise loading, editing, resetting, refresh and account isolation, sample and custom runs, idempotency retry, queued and running status, failure and quota handling, polling cleanup and resumption, history and source import, progress, and the administrator panel. Check mobile layout and desktop Monaco and worker loading on the production preview.
5. **Finish the handoff requirements from the original brief.** Extend the existing Postman collection and environment with the judge, run, submit, status, history, progress, usage, authorization, and validation requests. Update `scripts/validate-postman.mjs` and document request order. Add an explicitly invoked, budget-aware JDoodle smoke CLI using synthetic Java and a stated maximum cost. Decide whether problem status filtering is worth adding within Phase 4 and apply it server-side if included.
6. **Update the project documentation and rerun the checks.** Update `README.md`, `AGENTS.md` as needed, and the project specification, architecture, schema, API, and progress docs. Document provider setup and limitations, retention, privacy, verification, and the six requested Mermaid flows. Rerun `npm.cmd --prefix server test`, `npm.cmd --prefix client test`, `npm.cmd --prefix client run lint`, `npm.cmd --prefix client run build`, and `node scripts/validate-postman.mjs`. Run `git diff --check` and record automated, runtime, and credential-dependent evidence separately.
7. **Leave the live provider test explicit.** After the smoke command exists, run it only when the user chooses to configure credentials and spend the stated credits. Record what the provider actually returned and keep official acceptance conditional on reliable execution success. Deliver the requested implementation report and stop at the Phase 4 boundary.
