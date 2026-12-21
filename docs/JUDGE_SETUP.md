# Phase 4 judge setup and operation

The coding workspace supports Java 17. Students can edit drafts, run a public sample or custom input, submit solutions, and review their own history. Execution is disabled by default. The mock verifies CodeCampus behavior without running Java or spending provider credits. JDoodle mode provides output-based feedback under the documented REST contract. See [verification evidence](PROGRESS.md#phase-4-verification).

## Start locally

Use Node.js 24 and an Atlas database or an isolated local MongoDB replica set. Transactions require a replica set. Use synthetic users and problems for mock and Postman checks. [Base setup and user provisioning](../README.md#run-locally)

```powershell
npm.cmd --prefix server ci
npm.cmd --prefix client ci
```

In the API terminal, set overrides for the current session and start Express. If you are doing verification, first set `MONGODB_URI` to your disposable replica-set database, then provision synthetic users and seed that database if needed. The worker starts in the same process after MongoDB connects.

```powershell
$env:JUDGE_PROVIDER = 'mock'
$env:JUDGE_ENABLED = 'true'
npm.cmd --prefix server run dev
```

In a second terminal, start Vite.

```powershell
npm.cmd --prefix client run dev
```

Open `http://localhost:5173`, sign in as a student, and open a published problem. The workspace shows **Mock judge · simulated results**. The default fixture returns `12\n` for every call. A public sample expecting 12 illustrates a passing run. Different expected output illustrates a mismatch. A custom run displays the fixture output and never attempts to grade it. Automated tests inject normalized success, application failure, and infrastructure failure results. Mock executions never count toward progress.

To disable execution, set `JUDGE_ENABLED=false` and restart the API. You can leave `JUDGE_PROVIDER=disabled`. The editor and existing history remain accessible. Setting `JUDGE_WORKER_ENABLED=false` pauses new jobs and processing, so the student API reports unavailable until the worker is enabled.

## Configure JDoodle

1. Sign in or create an account and select the Free **Compiler API** plan. The published plan includes 20 ordinary REST execution credits per day. Review the service terms and privacy practices before sending student data. [API introduction](https://www.jdoodle.com/docs/api), [current credits](https://www.jdoodle.com/docs/api/credits), [terms](https://www.jdoodle.com/terms), [privacy policy](https://www.jdoodle.com/privacy)
2. Generate a Client ID and Client Secret in the JDoodle API dashboard. Keep both in your local `server/.env`. The Java runtime identifier is `java` and the pinned Java 17 index is `4`. Verify the index in the provider's current list before upgrading. [Java language version list](https://www.jdoodle.com/docs/api/languages)
3. Set the following fields and restart the API. If you used PowerShell overrides for mock mode, remove them or use a fresh terminal so the file takes effect.

   ```dotenv
   JUDGE_ENABLED=true
   JUDGE_PROVIDER=jdoodle
   JUDGE_WORKER_ENABLED=true
   JDOODLE_CLIENT_ID=
   JDOODLE_CLIENT_SECRET=
   JDOODLE_JAVA_VERSION_INDEX=4
   ```

4. Use the **Judge Usage** page to inspect local reservations, consumption, uncertainty, queue depth, reset time, and the last provider observation. The provider's `credit-spent` endpoint returns used credits without charging a credit. The app checks it at most once per worker every five minutes. [Provider credit tracking](https://www.jdoodle.com/docs/api/credits)
5. When you choose to spend at most one live credit, run the explicit smoke check from the repository root. It performs one free usage lookup, reserves one uncertain credit in the same MongoDB ledger as the worker, and sends only a synthetic Java sum program and `5 7\n`. It reports whether the returned output matches 12, whether execution success is verified, and any available metric observations without printing credentials or the raw response.

   ```powershell
   npm.cmd --prefix server run smoke:judge -- --live
   ```

## Execution and grading

CodeCampus sends one JSON POST to `https://api.jdoodle.com/v1/execute` per case. The server attaches `clientId`, `clientSecret`, Java `script`, text `stdin`, `language: "java"`, and string `versionIndex: "4"`. JDoodle currently lists Java indices 0–6. CodeCampus pins index 4 to JDK 17.0.1. [REST request reference](https://www.jdoodle.com/docs/api/rest), [Java version list](https://www.jdoodle.com/docs/api/languages)

JDoodle documents 200 for a handled request, 401 for credentials it refuses, and 429 for exhausted daily credits. Its REST response can put stdout, compiler diagnostics, or an explanation of a program timeout in the same `output` field. The `compileOnly` option can confirm compilation in a separate request. JDoodle's product page mentions exit status and stderr. The detailed REST schema and its examples omit both fields, and the schema supplies no success flag or complete-output flag for ordinary execution. CodeCampus keeps each case to one call. Problem time and memory limits remain reference metadata. The CodeCampus request timeout measures how long the server waits for the provider. [Compiler API overview](https://www.jdoodle.com/docs/api), [API product](https://www.jdoodle.com/compiler-api), [REST schema](https://www.jdoodle.com/docs/api/rest), [program failure behavior](https://www.jdoodle.com/docs/api/errors)

CodeCampus first handles the documented request status and error fields. For usable ordinary run output, it checks for an expected output match before looking for Java diagnostic patterns. A main-thread JVM exception followed by Java stack frames can produce **Runtime Error (Inferred)**. A javac file and line error followed by a source caret and error count can produce **Compilation Error (Inferred)**. The exception patterns cover arithmetic, null pointer, array bounds, number format, and stack overflow errors. Text that lacks a recognizable pattern goes through the ordinary output handling. A program can print a realistic diagnostic, so inferred errors leave execution verification unavailable.

| Action | Result with a usable JDoodle response | Maximum execution credits |
| --- | --- | --- |
| Selected sample | **Output Matched** or **Output Differs**, with expected and actual output and unavailable execution verification | 1 |
| All samples | Per-sample output comparisons and aggregate matches | One per public sample, subject to the configured run cap |
| Custom input | **Output Received — Execution Unverified**, with the returned text | 1 |
| Official submission | **Accepted (Output-based)** if the full suite matches, or **Wrong Answer (Output-based)** if any returned output differs and the suite completes without a known error | One per required case, normally 7 for starter problems |

Official jobs reserve the whole suite and continue after an unverified comparison, including a mismatch. A recognized Java diagnostic or a confirmed failure can end evaluation early. The worker releases unused reservations and records an inferred verdict separately from verified outcomes. Public runs show the returned provider text for inferred errors. Submission history shows the generic verdict, aggregate counts, and peak metrics. Only the owner can open the submission detail and view its source.

Only a new **Accepted (Output-based)** submission through JDoodle earns output-based practice credit. A practice solve requires every sample and hidden case to be evaluated and matched, with no known error. Sample runs, custom runs, mock results, incomplete suites, and failed jobs earn zero practice credit. Repeated accepts count once per problem. The dashboard shows **Practice solved (output-based)** and **Verified solved** as independent totals. A problem that qualifies for both contributes once to each. The problem library shows **Solved (Practice)** when there is only practice credit. Older verdicts such as **All Outputs Matched — Unverified** retain their original labels and do not contribute practice credit.

Valid values such as `cpuTime: 0.11` and `memory: 33912` are displayed as raw provider-reported observations. The public REST contract omits units, so CodeCampus leaves normalized runtime and memory fields unavailable. Judging time is measured separately by the worker from claim to completion. Official submissions report the highest available observation per metric across cases.

The repair addressed a local verdict-mapping failure. `caseVerdict()` previously converted every unverified response into **Execution Error** before reaching output comparison. The worker then ended official jobs on the first affected case and omitted the raw JDoodle metrics. [Current runtime evidence](PROGRESS.md#jdoodle-execution-repair--december-14-2026)

## Controls and environment

| Settings | Defaults and purpose |
| --- | --- |
| `JUDGE_ENABLED`, `JUDGE_PROVIDER`, `JUDGE_WORKER_ENABLED` | `false`, `disabled`, `true`. Mock is rejected in production. |
| `JDOODLE_CLIENT_ID`, `JDOODLE_CLIENT_SECRET`, `JDOODLE_JAVA_VERSION_INDEX` | Blank by default. Live mode requires all three. |
| `JUDGE_DAILY_CREDIT_LIMIT`, `JUDGE_USER_DAILY_CREDIT_LIMIT` | 20 globally and 10 per student. Each case can cost one ordinary execution. |
| `JUDGE_RUN_REQUESTS_PER_MINUTE`, `JUDGE_SUBMIT_REQUESTS_PER_MINUTE` | 3 admitted runs and 2 admitted submissions per user per UTC minute. Duplicate requests do not use an additional slot. A separate process-local IP limit of 120 execution POSTs per 15 minutes also covers invalid and unauthenticated requests. |
| `JUDGE_MAX_CONCURRENT_JOBS`, `JUDGE_MAX_ACTIVE_JOBS_PER_USER`, `JUDGE_MAX_PENDING_JOBS` | 1 globally running, 1 in flight per student, 10 globally queued. MongoDB enforces these under contention. Each process sharing a database must use identical judge settings. Phase 4 deployment assumes one API instance. |
| `JUDGE_MAX_SAMPLE_CASES_PER_RUN`, `JUDGE_MAX_TEST_CASES_PER_SUBMISSION` | 3 public cases per run and 10 cases per submission. A suite that exceeds the cap is rejected rather than truncated. |
| `JUDGE_REQUEST_TIMEOUT_MS`, `JUDGE_JOB_TIMEOUT_MS`, `JUDGE_POLL_INTERVAL_MS` | 20,000 ms per call, 180,000 ms for each queue and lease deadline before reset clamping, and 1,500 ms between worker polls. |
| `JUDGE_MAX_SOURCE_BYTES`, `JUDGE_MAX_STDIN_BYTES`, `JUDGE_MAX_OUTPUT_BYTES` | 32,768, 16,384, and 32,768 UTF-8 bytes. Express also caps the full JSON body at 100 KB. |

Monaco loads with the problem workspace and uses a bundled editor worker and Java tokens. Use Ctrl+Enter to run and Ctrl+Shift+Enter to submit (Cmd on macOS). A Java program reads from standard input using the default-package `Main` class and writes the answer to standard output. The comparator converts CRLF to LF, ignores spaces or tabs at each line end and one final LF, and preserves everything in between. An empty expected output is meaningful. Responses rejected by the local size or parsing checks are ineligible for comparison.

Drafts stay in browser storage across sign-out and are scoped to the user, problem ID, Java, and revision. Reset Code deletes the saved draft for the current revision after confirmation. Shared-device users can clear site storage to remove all saved drafts. Persisted official source stays available to its owner. Temporary runs and their idempotency keys expire 24 hours after completion. Official idempotency keys persist with their submissions. Credit ledgers are retained for accounting. Rate buckets expire through a TTL index.

## How the parts fit together

### 1. Complete submission flow

```mermaid
sequenceDiagram
  participant UI as Student workspace
  participant API as Express API
  participant DB as MongoDB
  participant W as Judge worker
  participant P as Provider adapter
  UI->>API: Submit source with Idempotency-Key
  API->>DB: Store revision and cases, reserve all credits, queue
  API-->>UI: 202 and submission ID
  W->>DB: Claim lease and record outbound attempt
  W->>P: Java and stdin for one case
  P-->>W: Normalized result
  W->>DB: Finish verdict and settle credits
  UI->>API: Poll own submission
  API-->>UI: Status and sanitized result
```

### 2. Execution job state machine

```mermaid
stateDiagram-v2
  [*] --> Queued
  Queued --> Running: claim with lease
  Queued --> Failed: queue deadline or exhausted budget
  Running --> Completed: terminal verdict
  Running --> Failed: lease expiry or infrastructure error
  Completed --> [*]
  Failed --> [*]
```

### 3. Database relationships

```mermaid
erDiagram
  USER ||--o{ EXECUTION : owns
  PROBLEM ||--o{ TEST_CASE : defines
  PROBLEM ||--o{ EXECUTION : evaluated_by
  JUDGE_USAGE ||--o{ EXECUTION : reserves
  JUDGE_GATE ||--o{ EXECUTION : coordinates
```

### 4. Credit reservation and reconciliation

```mermaid
flowchart LR
  A[Reserve entire suite under a transaction] --> B[Move one reserved credit to uncertain before dispatch]
  B --> C{Settled outcome}
  C -->|Ran| D[Move uncertain to consumed]
  C -->|Explicit provider refusal| E[Remove uncertain credit]
  C -->|Timeout or lost worker| F[Retain uncertain credit]
  D --> G[Release unused reservations when job ends]
  E --> G
  F --> G
  H[Periodic provider usage lookup] --> I[Retain conservative account usage estimate]
  I --> A
```

### 5. Student progress

```mermaid
flowchart LR
  A[Final submission] --> B{Grading result}
  B -->|Verified program outcome| C[Verified progress]
  B -->|All required JDoodle outputs matched| P[Practice solve]
  B -->|Other result| D[History]
  C --> E[Group by owner and problem]
  P --> E
```

### 6. Provider adapters

```mermaid
flowchart LR
  W[Judge worker] --> P{Configured adapter}
  P -->|Development fixture| M[Mock adapter]
  P -->|Live| J[JDoodle HTTPS adapter]
  J --> N[Normalized result]
  M --> N
  N --> V[Case comparison and verdict]
```

The queue serializes admission against the same Problem document that publication and edits mutate. A job therefore snapshots one published revision. Already accepted jobs can finish against that revision after the problem changes. Older accepted revisions, including archived problems, still count once per problem. The Phase 4 verified difficulty totals use the latest accepted revision. The Phase 4 attempted-problem counter uses qualifying verified outcomes. The Phase 5 eligible-attempt counter also includes output-based practice attempts and assessable inferred failures. [Analytics eligibility](ANALYTICS_METHODOLOGY.md#eligibility-and-practice-accuracy)

The worker publishes no hidden stdin, expected output, stdout, stderr, or diagnostics. JDoodle sees the submitted Java and case input along with the service credentials and language version. The server compares expected answers locally. Keep personal information and secrets out of code. Aggregate case counts and verdicts can reveal clues after repeated attempts. Per-user and global limits bound the number of attempts.

Milestone 6.2 adds one best-effort revision initialization after an eligible official successful verdict and its credit accounting commit. Initialization uses database reads and an insert-only schedule upsert. A scheduling failure preserves the terminal verdict and ledger, and an authenticated student reconciliation can recover missing schedules. [Revision scheduler and worker verification](REVISION_ENGINE.md#eligibility-and-worker-integration)

JDoodle resets at 23:55 UTC (5:25 a.m. the next day in India). The worker stops starting old-window calls before reset and fails jobs whose deadlines expire. A quiet usage lookup can reconcile the external estimate against confirmed local calls. An overlapping lookup updates the observed usage floor without treating newly confirmed local calls as external usage. The ledger retains active reservations and conservatively holds ambiguous calls. JDoodle reports an aggregate account total, so an ambiguous request may already appear in that total without an identifiable receipt. A provider 429 blocks further starts in that window. [Provider reset and quota rules](https://www.jdoodle.com/docs/api/credits)

The workspace shows JDoodle's last reported remaining credits, the amount currently available to CodeCampus, and the student's own remaining credits. A selected sample or custom input needs one credit. A submission reserves one credit per required case. Admission uses the actual case count and reports the limiting budget if the full request cannot fit. The default student cap is 10 for a shared application. A single-student development setup can set `JUDGE_USER_DAILY_CREDIT_LIMIT=20` in `server/.env` and restart the backend to use the full shared Free allowance. The global cap and JDoodle's enforcement still apply.

## Postman and verification

1. Import the collection and local environment. Use an isolated database, set synthetic account variables, and sign in for the student, coordinator, and administrator role tokens. In **Judge Availability**, get status and the sample identifier. The default problem slug is `sum-of-two-integers`. Set `judgeAllowMockWrites=true` only while testing mock mode locally, and refresh status after configuration changes.
2. Queue one sample and poll its status until terminal. Repeat the same key to verify that the original ID is returned. Run and poll custom input. Finish each job before queueing the next with the same user.
3. Queue a source submission, retrieve the owner's detail, and check history and progress. A second synthetic student should receive 404 for that ID. The default seven-case seed suite reserves seven credits per submission. Use a second synthetic student, a shorter disposable fixture, or another budget window for the second submission if the first used the allowance.
4. Inspect admin usage, test hidden ID rejection via the provided authorization fixture, and run validation requests. For the quota check, exhaust an isolated mock budget and wait for terminal jobs first. For the disabled check, disable execution, restart, and refresh status before posting. The Phase 4 write examples are guarded against live mode. The explicit smoke CLI is the live check.

```powershell
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
node scripts/validate-postman.mjs
```

Set `CODECAMPUS_TEST_MONGO_PORT` to a loopback replica-set primary port to run database integration tests. They create and clean up generated database names and use simulated provider responses. Use `npm.cmd --prefix client run preview` to check the production browser build. The smoke script is opt-in. [Worktree and isolated verification notes](../PHASE4_PROGRESS.md)

## Follow one execution in the code

| Step | What happens and where |
| --- | --- |
| 1–3. Open and edit | `ProblemDetailsPage.jsx` reads the problem statement and public sample IDs. `CodingWorkspace.jsx` mounts `MonacoEditor.jsx` with the Java starter. `useCodeDraft.js` restores and saves text under the user's revision-specific key. |
| 4–7. Run and view results | `judgeService.js` sends a protected Axios POST with an idempotency key. `execution.validator.js` and `judge.controller.js` validate and queue it. `judge.worker.js` claims it and calls `providers.js`. `useExecutionPolling.js` and `executionPolling.js` retrieve status and abort when the page leaves. `ExecutionResult.jsx` renders the result. |
| 8–10. Submit and reserve | The same workspace and API send an official submission. `queue.js` writes the gate and Problem row and snapshots the ordered suite in a transaction with `budget.js`. The gate makes simultaneous capacity and credit decisions take turns. The idempotency index and fingerprint make retries return the original job without another reservation. Rate limits cap admissions and the daily budget caps case calls. |
| 11–12. Execute and compare | The background worker leases one job, counts the call before dispatch, and sends stdin and Java to the adapter. `verdicts.js` compares bounded output and records execution verification separately. The worker uses a fixed, bounded lease covering the full evaluation window. It will only start a case if the request fits inside the remaining lease. An expired lease cannot overwrite a terminal record. |
| 13–15. Save, count, and show | `execution.model.js` stores the terminal aggregate result and grading method. `read.js` filters by owner and derives verified and practice progress from qualifying submissions. `JudgePages.jsx` displays history and details. The workspace shows the latest result from polling. |

`@monaco-editor/react` manages the editor lifecycle in React. `monaco-editor` supplies the local editor, worker, and Java language assets. Those are the two application dependencies added in Phase 4.

## Manual acceptance checklist

1. **Mock, zero live credits.** Sign in with a synthetic student and open a published problem. Check the Java starter, line numbers, highlighting, and editor controls. Type a draft, reload, and confirm it survives. Reject a reset once, then accept it. Sign in as a second student on the same browser and check that the first student's draft stays isolated.
2. **Mock, zero live credits.** Run a sample expecting 12 and check its input, expected output, and simulated result. Run custom stdin and check that the result has no expected output. Submit, watch the queue status, open history and details, and load the source back into the workspace. A mock run or submission should leave genuine solved totals unchanged.
3. **Isolated fixture, zero live credits.** Run the backend integration suite to exercise verified success, wrong answer, compiler error, network/timeout outcomes, partial grading, and genuine-eligible progress. The integration suite supplies verdict fixtures through adapter injection.
4. **Mock, zero live credits.** Sign in as an administrator, check Judge Usage, and lower the mock allowance on an isolated database to test exhaustion. Check that a coordinator cannot run code, a second student cannot read the first student's submission, and the official detail has no hidden inputs, expected values, or raw diagnostic output.
5. **Live, up to one credit.** Run the explicit smoke command after configuring the account. Expect API connectivity and comparison to pass for the sum program, with official execution verification unavailable.

### Manual live checks and budget

Use the seeded **Sum of Two Integers** problem and the sum program from [the smoke script](../server/scripts/smoke-judge.js). Finish each job before starting the next. The default per-student budget is 10, so spread a full live checklist across reset windows if needed.

| Check | Expected result | Maximum live credits |
| --- | --- | --- |
| Correct sample | Select the sample with input `5 7` and run the sum solution. Expected and actual are 12, the badge says **Output Matched**, and verification is unavailable. | 1 |
| Incorrect sample | Print 10 for the same sample. The badge says **Output Differs** and both values are displayed. | 1 |
| Custom input | Restore the sum solution, enter `10 20` in Custom Input, and run. The output is 30, the draft remains, and the result is unverified. | 1 |
| Compilation diagnostics | Remove a semicolon and run a selected sample. A matching javac diagnostic displays **Compilation Error (Inferred)** and the provider text. | 1 |
| Runtime diagnostics | Run a selected sample with a runtime division by zero, null dereference, or out-of-bounds access. A recognized JVM stack trace displays **Runtime Error (Inferred)** and the provider text. | 1 per variant |
| Correct official submission | Submit the correct sum program. Expect **Accepted (Output-based)**, 7 of 7 outputs matched, and unavailable execution verification. Check the practice total and **Solved (Practice)** in the library. | Up to 7 |
| Incorrect official submission | Submit a different result, such as a constant 10. Expect **Wrong Answer (Output-based)** if the suite completes with a mismatch. Check the practice total stays the same. | Up to 7 |
| Repeat a correct submission | After the credit reset if needed, submit the correct code again. Its history contains another acceptance, and the problem still contributes one practice solve. | Up to 7 |
| History, metrics, progress | Open submission history and filter by each output-based verdict. Check grading method, execution verification, counts, and raw provider metrics. The owner can view their Java source in details. | 0 |
| Quota and duplicate requests | Test quota on an isolated mock setup by lowering the cap, or inspect Judge Usage without a new run. Polling and replay of an existing key use zero additional credits. | 0 for inspection or isolated mock |

### Troubleshooting

- If the workspace reports **Judge unavailable**, check `/api/v1/health/ready`, the worker flag, and the API terminal. Restart the backend after changes to `server/.env`. PowerShell environment overrides take precedence over the file.
- If a job shows **Queued** for a long time, check Judge Usage for queue depth and reservations. The worker reconciles expired jobs when MongoDB is reachable. It releases unspent credits and retains uncertainty for a call that may have left the server.
- If the workspace reports a credit rejection, check the named budget. A seven-case submission needs seven credits from both the shared and student balances. A short balance can still admit a selected sample or custom run if one credit is available. A temporary reservation can be released when the other job finishes.
- If the browser loses a queue acknowledgement, retry the same action with the same code and input in that workspace. It reuses the request key. If an existing status check pauses, resume checking the same job. Both paths prevent an extra provider call for that job.

## After review

Use `git status --short` and `git diff --check`. Review the intended files before staging and check `git diff --cached --stat` before committing. A suitable commit message is `feat: add JDoodle output-based practice grading`.
