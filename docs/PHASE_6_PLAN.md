# Phase 6 architecture and approved delivery plan

Milestone 6.1 covers repository inspection, baseline verification, and design. Milestone 6.2 implements and verifies the spaced repetition engine and historical reconciliation. Milestone 6.3 implements and verifies explicit transactional reviews, the ranked revision overview, schedule lists and history. Approved Milestones 6.4–6.6 implement the administrator tracks, student enrollment and daily planner backend in sequential verified checkpoints. Approved Milestone 6.7 integrates the protected React pages and student dashboard/navigation with real-API browser verification. Milestone 6.8 completes the isolated final audit. The following sections retain the approved design decisions and delivery gates. Phase 7 and later require approval. [Implemented engine](REVISION_ENGINE.md) · [Implemented reviews and queues](REVISION_REVIEWS.md) · [Placement tracks](PLACEMENT_TRACKS.md) · [Study planner](STUDY_PLANNER.md) · [React integration](PHASE_6_FRONTEND.md) · [Typed schemas and detailed API contracts](PHASE_6_CONTRACTS.md) · [Final audit](PHASE_6_AUDIT.md)

## Repository findings

The branch `feature/phase-6-smart-revision` starts at `1dae869`, the local Phase 5 merge on `main`, and contains Phase 5 implementation commit `6d68fd2`. The starting worktree was clean and the source tree contained no existing Phase 6 models or routes.

| Existing code | Phase 6 use |
| --- | --- |
| `server/src/models/execution.model.js`, `services/judge/queue.js`, `workers/judge.worker.js` | Official submissions and temporary runs share `Execution`. The worker already commits final case counts, verdict, credit accounting, and `completedAt`. Milestone 6.2 adds best-effort initialization after that commit. |
| `server/src/constants/analyticsPolicy.js`, `services/analytics/queries.js` | Match both official submission markers and JDoodle, apply the shared eligibility predicate, and then require a successful verdict. Select one completion per owner and problem. |
| `services/judge/read.js`, `services/analytics/overview.js`, `scoring.js`, `recommendations.js` | Existing judge progress has its own response contract. Share Phase 5 input facts, assessed topic scores, difficulty guidance, and candidate ranking. Keep both existing API contracts and their metrics intact. |
| `server/src/utils/analyticsDates.js` | Reuse local date keys and calendar-day arithmetic. Phase 5 stays on Kolkata dates and uses submission creation time for activity. Phase 6 uses terminal `completedAt` for a solve and the committed review time for a review. A job queued before midnight and finished after midnight earns Phase 6 credit on the latter date. |
| `User`, `Problem`, and problem lifecycle service | Store bounded preferences and the primary enrollment pointer on the student account. Reference published Java problems by ID. Keep availability separate from earned progress. |
| `app.js`, authentication and role middleware, Zod, response/error utilities | Mount dedicated route groups. Controllers pass the authenticated account ID to services. Use private response projections and the existing response envelope. |
| `client/src/App.jsx`, `AppLayout.jsx`, `DashboardPage.jsx`, `StudentDashboardPage.jsx`, `CodingWorkspace.jsx` | Extend the existing role boundaries and navigation. Reuse the protected Axios client, dark green theme, catalog widgets, and `/problems/:slug` editor. |
| `server/tests/*Integration.test.js`, weakness fixtures, client tests, Postman exports | Reuse the loopback-primary guard, disposable databases, synthetic identities and judge results, client test framework, and collection authentication. |

Introduce focused services under `server/src/services/` for completion facts and revisions, tracks, and daily planning. Keep policy calculations pure where practical and put intervals, estimates, limits, and adaptation thresholds in one server-side policy module, versioned independently from Phase 5. Plan generation is on demand. The Phase 6 services use MongoDB and Node.js without a scheduler, new server, paid service, or judge requests.

```mermaid
flowchart TD
  U[Student or administrator in React] --> R[Express routes and RBAC]
  R --> S[Phase 6 services]
  A[Existing analytics and recommendation services] --> S
  E[Committed official Execution records] --> S
  P[Published Problem catalog] --> S
  S --> M[(MongoDB revisions, tracks, enrollments, daily plans)]
```

The implemented React destinations are `/student/revisions`, `/student/placement-tracks`, `/student/study-plan`, and `/admin/placement-tracks`. Each uses the existing protected route and layout.

## Proposed data model

Use UTC for timestamps, bounded arrays for curricula and plans, strict validation, and explicit indexes. Initialize index prerequisites before enabling Phase 6 writes and test the actual constraints in the isolated replica set.

| Record | Fields and invariants | Proposed indexes and reads |
| --- | --- | --- |
| `RevisionSchedule` | `studentId`, `problemId`, originating submission ID, original UTC completion time, zero-based stage, interval, due instant and calculation timezone, last review/outcome, review/lapse counts, concurrency version and methodology version. Availability is derived from the current published Java catalog. | Unique `(studentId, problemId)` makes initialization repeatable. `(studentId, nextReviewAt, _id)` supports due ranges and stable paging. |
| `RevisionReview` (RevisionHistory) | Owner, problem, schedule, optional submission and derived successful flag, evidence type, rating, bounded notes (500 characters), previous/resulting stage and due dates, review time, methodology version, request key and fingerprint. | Unique owner/request key, unique schedule/prior version, unique partial submission ID for official reviews. Owner/review time/ID supports history and daily windows. |
| `PlacementTrack` | Title, unique slug, description, category, optional independent company-style label, difficulty, duration, prerequisite topic IDs, objectives, ordered modules and problem references with required flags, status, published curriculum version, edit version, creator/updater, publication time. Proposed maximum is 10 modules, 20 problems per module, 80 total, each listed once. | Unique slug, status/title/ID for discovery order. Start with bounded title search and category/difficulty filters. Use measured query plans to justify any additional browse index. |
| `StudentTrackEnrollment` (TrackEnrollment) | Owner, track ID and enrolled version, bounded snapshot of the published curriculum and public problem labels, enrollment time, state version, status (`active`, `paused`, `left`), optional target date. Completion date is derived from required first successes and the enrollment time. | Unique owner/track pair; owner/status/time/ID for lists. The single primary enrollment ID on `User` serves as the source of truth. Changing enrollment state and clearing an affected primary pointer use the same transaction. |
| Practice preferences on `User` | Defaults of 60 minutes, two new problems, three reviews, `Asia/Kolkata`; configurable 15–240 minutes, 0–10 new, 0–15 reviews, at least one nonzero target. Optional difficulty, bounded preferred topic and explicit track-interest lists, and timezone transition state. An internal reconciliation marker records the cursor and sweep status separately from preferences. | Use the existing user ID lookup. Store only changed preferences and serialize an explicit allowlist separately from the auth profile. |
| `DailyStudyPlan` including DailyGoal | Owner, local date key, immutable calendar window and timezone, embedded goal targets/time budget and preference snapshot, primary track snapshot reference, methodology and plan versions, generation/refresh times, bounded items and replaced item references. Items store stable problem ID, source, activity type, reasons, estimate, and applicable schedule/enrollment refs. | Unique owner/local date; use the same index in reverse for history. Compare-and-set the version for refresh. Keep at most 25 current items and allow at most three refreshes per window, bounding replaced entries at 75. |

The [typed schema definitions](PHASE_6_CONTRACTS.md#implemented-mongodb-field-definitions) specify the implemented records' fields, types, defaults, reference checks and retention. Embedding DailyGoal targets in DailyStudyPlan avoids two independent records for one student's day.

Reuse the execution owner/type/time index for chronological reconciliation and the built-in problem ID index for catalog joins. Batch completion, availability, and progress reads. Measure the first-completion query using the existing index set before considering a new execution index. Use query deadlines and bounded projections. Counts may require scanning an owner's matching rows in MongoDB while response rows remain bounded. [MongoDB transactions](https://www.mongodb.com/docs/manual/core/transactions/) · [MongoDB partial indexes](https://www.mongodb.com/docs/manual/core/index-partial/)

## Revision methodology for version 1

Eligible first completion is the earliest successful official `Execution` for the student and problem by `completedAt`, breaking ties with `_id` among committed records visible at initialization. Freeze the originating reference; two eligible submissions with exactly the same terminal timestamp are equivalent first-completion evidence. Reuse the Phase 5 predicate with its official-scope check and success filter, requiring valid creation and terminal timestamps no later than the service's clock. Full output match may earn **Accepted (Output-based)**. Only independent execution evidence supports verified **Accepted**. Runs, custom input, mocks, partial or legacy ineligible results, pending/cancelled submissions, and infrastructure errors earn no completion. Student ratings affect the revision schedule and review stats only.

After a committed worker result, attempt a bounded, best-effort initializer using the committed execution ID and the shared completion query. An atomic upsert sets the first completion reference, original time, stage 0, and zero counters only on insertion. Repeated acceptances can repair a missing row. Keep the upsert outside the verdict/credit transaction and log only sanitized scheduling failure information.

The implemented revision reconciliation POST resumes an owner-scoped sweep using the indexed `createdAt, _id` order and a cap of 100 execution candidates per call. Capture an upper bound at sweep start, batch-resolve the authoritative earliest completion for the distinct problem IDs in each page, and bulk upsert missing schedules for available problems. Advance the cursor conditionally after successful writes so concurrent callers cannot skip a batch. A caught-up marker can start a new sweep after five minutes to recover late results and interrupted initialization. Show progress before reconciliation finishes. Existing schedules stay intact when availability changes; skip initial schedule creation for unavailable references and revisit them on a future sweep. Historical work keeps its original due date and creates no review history. Future plan generation can reuse reconciliation, and the queue workload limits below will govern how much of a backlog is presented.

```mermaid
flowchart LR
  A[Official submission committed] --> B[Look up first eligible completion]
  C[Historical reconciliation batch] --> B
  B --> D[Insert missing schedule]
  D --> E[Student rates a due revision]
  E --> F[Commit schedule update and review history together]
```

| Stage | 0 | 1 | 2 | 3 | 4 | 5 | 6 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Calendar-day interval | 1 | 3 | 7 | 14 | 30 | 60 | 90 |

| Rating | Result |
| --- | --- |
| Again | Reset to stage 0, use one day, and add one lapse. |
| Hard | Step back one stage, with stage 0 as the floor. |
| Good | Advance one stage, with stage 6 as the ceiling. |
| Easy | Advance two stages, with stage 6 as the ceiling. |
| Failed recorded review | An explicit Again rating resets to stage 0 and adds one lapse. An eligible unsuccessful official submission can support only Again. |
| Skipped or unfinished | Leave due date and stage unchanged, add no review event, and let the problem remain due or become overdue. |

Use the actual local completion/review date, shift the calendar date, and resolve the start of the resulting date in the schedule's calculation zone. For example, a December 17 solve in Kolkata is due December 18. A late Good review on December 20 moves from stage 0 to stage 1 and makes December 23 the next due date. An Easy rating at stage 5 advances to stage 6 and schedules another review in 90 days. The rule is a practice heuristic with fixed intervals. It has no individual memory prediction.

### Completing a revision

A student explicitly rates a due schedule with its expected version and an idempotency key. A conceptual review records `self-reported` evidence. An `official-practice` review attaches the student's eligible submission for that problem. A genuine eligible success supports any rating; a genuine eligible unsuccessful learning attempt supports only Again. Store the derived submission success flag separately from the rating. The result must follow the originating completion and belong to the current review cycle. It must be submitted on or after that cycle's due instant, terminal by review time, and evaluated against the current published problem revision. An ordinary acceptance initializes schedules or leaves them as they are. It advances a schedule only when linked through the review action. Unrecorded code failures, skipped work, infrastructure/provider/quota failures and pending results cannot advance or reset the schedule. Provide a conceptual option independent of judge availability. A recorded unsuccessful review counts as a review activity, and the outcome remains Again; it does not award a new solve.

In one transaction, validate ownership, current catalog eligibility, and any linked submission, then compare-and-set the due schedule version and insert the history event. Treat a same-key request with the same normalized data as a replay and return the event plus the current schedule. Changed data under the same key, stale versions, and submission reuse return 409. The client cannot supply grading evidence, timestamps, or ownership. Accept availability as of the transaction snapshot for an in-flight review; the next read reflects a later archive. This keeps hot catalog documents outside the student review write path. One review event per cycle and immutable prior/result fields make retries and audits predictable. Defer pause and snooze in this proposal.

### Ranking and response limits

Partition visible work into overdue, due today, upcoming, and recently reviewed. Compare UTC due instants with the current local window, and enable rating once the due instant arrives. Use the oldest overdue date cohort ahead of newer due work, with the following score within a cohort. An upcoming preview uses chronological order. A configured revision target of zero yields an empty daily recommendation list while queue counts remain available.

| Component | Weight | Normalization |
| --- | ---: | --- |
| Urgency | 40% | Calendar days overdue divided by 14, clamped to 0–1. |
| Topic weakness | 30% | Highest deficit `(100 - score) / 100` across assessed topic tags. If none are assessed, omit this weight and normalize by the remaining weights. |
| Lapses | 20% | Lapse count divided by 5, capped at 1. |
| Review age | 10% | Calendar days since last review divided by 90, capped at 1. Omit for a first review and explain that it is the first scheduled review. |

Resolve ties by due instant, then stable schedule ID. Return count totals, a bounded queue and upcoming preview (up to 10), today's distinct reviewed problems split by evidence type, and paginated recent/history rows (maximum 25 per page). Fetch a fixed candidate window ordered by due date before scoring. Rank the bounded recommended queue and give deeper browsing an explicit chronological order. Keep exact count queries separate from ranking. Reuse Phase 5 assessed topic facts at most once per planning request. Return reasons grounded in the data, such as days overdue, an assessed weakness, prior lapses, or first revision.

Initially inspect at most 100 available candidates due by the end of the current window, ordered by due instant and ID, and offer at most the remaining revision goal. Score = 100 × sum(weight × normalized component) / sum(present weights). A brand-new student has no schedules or assessed weaknesses, so the queue is empty and the study planner selects suitable Easy foundations. A student with eligible historical solves and missing schedules can use the reconciliation action to populate the queue without fabricating review events.

## Placement tracks and progress

Administrators create and edit drafts, preview ordered modules and public problem metadata, and publish or archive. Publish requires at least one required problem, unique references, and current published Java problems. For publication, lock the bounded referenced problem records in ID order with a conditional write in the same transaction as the track transition. This serializes publication validation with the existing problem lifecycle writes. Read availability again for discovery detail, enrollments, and planning because any referenced problem can subsequently be archived. [MongoDB write conflicts and snapshot reads](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/)

Publish assigns a curriculum version. An explicit revise action returns a published track to draft for editing. Republishing increments the version. Students discover and enroll in published tracks; an atomic status/version check and curriculum snapshot protect enrollment from a concurrent track lifecycle change. A student's existing snapshot survives revision, archive, pause, and leave. Resume a left or paused enrollment on its original curriculum. An archived track accepts no new enrollments. Existing students can continue with still-available curriculum problems.

Track and module progress use distinct required problem IDs from the enrolled snapshot. For example, two solved required problems out of three give 66.7% even if a student solved both optional problems. A solved problem earned before enrollment counts. The enrollment completion date is the later of the latest required first success and enrollment time. Previously earned credit survives an archive, and unavailable unfinished required problems remain visible in the denominator. Keep optional completion separate. For track recommendations, rank a bounded published candidate list using assessed weak topic overlap, Phase 5 difficulty guidance, explicit interests, remaining eligible problems, daily minutes, and current primary workload. Explain matches and let students choose whether to enroll. Label company-style curricula as independent CodeCampus practice. Use existing starter data for a small set of defensible tracks, with explicit slug resolution and an offline dry-run. Seed only on explicit invocation and preserve administrator-edited data.

The existing starter source includes `largest-array-element`, `reverse-an-array`, and `check-palindrome-string`, which can anchor a short DSA Foundations track. Confirm published availability at seed time. Keep company-style seeds small enough to match the available topic coverage. [Starter catalog](../server/scripts/data/starter-problems.js)

## Daily windows, goals, and planner

Use IANA timezone validation, the Phase 5 local date-key approach, and DST-aware conversion to UTC boundaries. Query half-open intervals `[start, end)` so each boundary belongs to one window. Extend the calendar helper with optional zone support while keeping its existing Kolkata default. Test Kolkata midnight plus 23-hour and 25-hour DST days. Store each plan's original date, timezone, and UTC window for history.

Apply a timezone change at a day boundary, never rewriting issued windows or counting the same UTC event in two plans. Keep the current window until it ends, even if the student has generated no plan yet. If the new zone then has a later local date, start that date's window at the cutover and end at its next local midnight. If its date repeats or goes backward, issue one bridge window using the old zone's next date. Extend that bridge to the first midnight in the requested zone with a label later than the bridge date. Record effective cutover state when settings are updated or a plan is issued. Display the effective change time in settings. Keep only one pending timezone transition, replacing or canceling a pending request without moving an already issued window's boundaries. Test repeated changes and large offsets. A revision keeps its stored UTC due instant across preference changes; its next review uses the effective zone.

- **New practice** counts unique eligible first completions at their terminal time. **Track activity** is the subset in the primary enrollment curriculum captured by the plan. **Revision** counts distinct qualifying reviewed problems per window, with official and conceptual evidence called out separately. A repeated acceptance can be official review evidence after explicit linking, and it never creates another first solve.
- **Overall plan progress** is completed distinct planned problem IDs divided by distinct planned problem IDs. A new problem from the primary track can satisfy two category metrics while contributing one activity. Count out-of-plan work in daily category totals and use an empty state when no plan items exist.
- **Adaptation** is advisory. Start with a seven-day lookback and at least five prior issued plans with applicable targets and recorded activity to assess consistency. Evaluate their end-of-window goal attainment using the saved targets. For a category with a positive target, low attainment means below half the target, and full attainment means meeting or exceeding it. Suggest reducing one target by one after four observed low-attainment days for that category, increasing it by one after five observed full-attainment days when minutes allow, or shifting capacity toward reviews when the backlog is at least twice a positive revision target. In order of precedence, consider due backlog, repeated low attainment, then consistent full attainment; choose at most one suggestion, favor assessed weaknesses or the active primary track when protecting new-practice capacity, and break ties in favor of revisions. Missing or inactive days alone do not trigger a reduction. Apply a suggestion only through an explicit preference update.

### Generation and refresh

Generate a daily plan on the planner's first visit if absent. Keep GET requests read-only and use an idempotent generation POST when the planner first needs the plan. Reuse a single Phase 5 breakdown and ranker invocation. Mix available due revisions, unfinished assessed weak-topic recommendations, and unfinished primary-track problems, then fill with existing suitable Phase 5 recommendations and Easy foundations when data is sparse. Free-form preferences influence candidate ordering.

Allocate categories within the daily targets and budget. Estimate Easy/Medium/Hard new practice at 15/30/45 minutes and a conceptual revision at 10 minutes. These are estimates.

1. Use the saved window to count distinct earned activities. Subtract completed category counts and their estimated workload, counting track and weak-topic overlaps once. Clamp remaining capacity at zero.
2. Fetch the bounded ranked due revision queue, up to 20 suitable Phase 5 recommendations, and available unsolved problems in the captured primary track. Prefer assessed weak-topic recommendations first within that source. Respect preferred difficulty and topics as ordering preferences while retaining the Phase 5 suitability checks. Use ordered modules then problems for the primary track, and break recommendation ties by problem number then ID.
3. Give the oldest overdue queue first consideration and reserve space for one suitable new problem when both categories can fit. On a day when both categories are possible individually but cannot fit together, prioritize reviews on even calendar day numbers and new practice on odd day numbers. Alternate between assessed weak-topic and primary-track candidates when both are available.
4. Walk the ordered lists, skip unavailable or already selected problem IDs, and fill remaining category slots while their estimates fit. Use Phase 5's existing recommendations to fill gaps, including Easy foundations for insufficient evidence. If no suitable task fits, return fewer items and explain the constraint.
5. Retain all earned item IDs and merge reasons for candidates selected from multiple sources. A qualifying solved problem can appear only as a new revision candidate; retain a completed new-practice item if the same problem is also due in an extended day. A plan counts its distinct problem IDs only once.

For a student with 60 minutes, two new-problem and three-revision targets, three ten-minute reviews plus two fifteen-minute Easy problems fit exactly. If both new tasks cannot fit because a Medium problem needs 30 minutes, select only what the available time supports. A cold-start student with no reviews receives up to two new tasks under those same preferences. The unused revision target remains visible with a reason that no schedule is due.

Concurrent generation converges on the unique daily record. GET returns that plan with progress derived from authoritative events. Refresh uses the current capacity and practice preferences, the captured primary track, availability, the plan version, a persistent 60-second cooldown, and the daily refresh cap. A primary track change applies to the next issued window; pause/leave suppresses new selection from the captured track immediately. Carry completed items forward and replace only unfinished items. Retain the bounded displaced item IDs and metadata so a completion racing with refresh can still appear as a completed plan activity when the committed evidence is read. Defer unfinished items if newly observed completions or smaller targets consume the remaining capacity. If prior completed work already exceeds a lowered target, display earned progress and add no work to that category. Read history using each plan's saved window, target parameters, and track snapshot. No background regeneration is required.

## Implemented API under `/api/v1`

Use the existing `{ success, message, data }` and error envelopes. Student and admin routers require Bearer authentication and the current role. Private reads use `Cache-Control: no-store`. List routes accept validated pagination and return `items` and `pagination`; the dashboard summary uses bounded fields and one read request. A missing or foreign owned ID returns 404. Invalid parameters, unknown fields, unsupported outcomes or filters return 400; invalid/missing authentication returns 401; the wrong role returns 403; version, lifecycle and idempotency conflicts return 409; throttling returns 429. Resource creation returns 201 and replay/read/update returns 200.

See [complete request and response shapes, validation and examples](PHASE_6_CONTRACTS.md#implemented-rest-api-contracts).

| Method and path | Main input or result |
| --- | --- |
| GET `/student/revisions/overview` | Counts, evidence split, recent reviews, small upcoming preview and reconciliation status. |
| GET `/student/revisions`, GET `/student/revisions/history` | Queue filter `overdue\|today\|upcoming\|unavailable` and bounded page; history can filter on a problem ID. |
| POST `/student/revisions/reconcile` | Owner-scoped bounded initialization batch with server-managed cursor; returns scanned, created, and remaining-work status. |
| POST `/student/revisions/:revisionId/review` | `Idempotency-Key`, expected version, outcome, review type, optional notes and official submission ID when required. Returns updated schedule and review. |
| GET `/placement-tracks`, GET `/placement-tracks/:slug` | Student discovery with search/category/difficulty and published detail. Discovery can request recommendations explicitly. |
| GET `/student/placement-tracks`, GET `/student/placement-tracks/:trackId/progress` | Own enrollments, snapshotted modules, required/optional progress and current availability. |
| POST `/student/placement-tracks/:trackId/enroll`, PATCH `/student/placement-tracks/:trackId` | Idempotent published enrollment; status, target date, or primary selection on owned records. |
| GET/PATCH `/student/practice-preferences` | Effective validated preferences, pending timezone change, explicit goal changes. |
| GET `/student/study-plan/today`, POST `/student/study-plan/today/generate`, POST `/student/study-plan/today/refresh` | Read or create today's bounded plan; refresh requires expected plan version. Include daily goals, progress, and an adaptation suggestion when supported. |
| GET `/student/study-plan/history`, GET `/student/daily-goals` | Own paginated historical plans; compact current goal, due count, and primary progress summary for the existing dashboard. |
| GET/POST `/admin/placement-tracks`, GET/PATCH `/admin/placement-tracks/:trackId` | Admin list/create and private preview/edit. Patch validates draft bounds and expected edit version. |
| POST `/admin/placement-tracks/:trackId/{publish,revise,archive}` | Conditional transition with expected edit version. Publishing validates the complete ordered curriculum. |

Keep student-owned criteria in every private query, use strict Zod objects and ObjectId validators, and accept typed scalars or enumerated filters from the browser. Exclude source, case data, credential fields, auth secrets, and raw provider payloads from projections and responses. Render notes as escaped text. Apply per-student or per-admin limits to expensive reads and writes, with persisted safeguards for refresh and idempotency across processes. Own student state and published global learning content require no inferred college membership. Coordinator and cross-student access remain outside the Phase 6 API. Preserve established authentication origin, refresh, and cookie protections.

## Delivery and verification gates

| Milestone | Expected files and change | Evidence required before the next approval |
| --- | --- | --- |
| 6.1 | This proposal, progress, and documentation links. | Verify branch ancestry, inspect baseline, rerun backend default/isolated suites, client tests, lint/build, and Postman validator. |
| 6.2 | Revision policy/date helper, completion query and schedule model, worker hook and reconciliation. | Clock-controlled intervals, date transitions, and eligibility tests. Isolated first/repeat/concurrent completion, missed-hook recovery, bounded backfill, and archived/missing problem cases. |
| 6.3 | Review model, revision routes/controllers/services, and history contracts. | Isolated review transaction rollback, same-key recovery, changed key conflict, stale versions, parallel requests, history privacy, wrong submission owner/problem/type, and oldest overdue ordering. |
| 6.4 | Admin track schema, routes/services, and explicit seed/dry-run command. | Validate bounds, reference resolution, duplicate/invalid slugs, draft visibility, lifecycle races, and reruns against the isolated starter catalog. |
| 6.5 | Enrollment model, user primary pointer, track discovery, recommendations, and progress. | Exercise enrollment/archive and primary-selection races, role and ownership, pause/resume/leave, snapshot revision history, and required/optional totals. |
| 6.6 | Preferences, daily plan model, goals/planner routes and services. | Check empty/new/established accounts, caps, deduplication, weak-topic and primary-track selection, midnight/DST and timezone changes, concurrent generation, refresh racing completion, unavailable items, and adaptation consent. |
| 6.7 | Protected student routes, revisions/tracks/planner pages, admin editor, dashboard cards and navigation. | Client rendering and mutation tests, logout/account-switch cleanup, partial failure and retry, keyboard controls, and smoke tests against actual local API. |
| 6.8 | Postman Phase 6 folders, docs and roadmap update, full audit and handoff. | Default and full integration suites, lint/build, Postman validation, isolated Newman and 320–1440 px production browser checks, security review, query plans, and evidence-backed handoff. |

### Exact baseline commands

From the repository root in PowerShell:

```powershell
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT -ErrorAction SilentlyContinue
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
node scripts/validate-postman.mjs
```

For the real database run, follow the existing [replica-set startup and initialization steps](ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites). Use an unused loopback port and a new ignored data directory. The PowerShell test command, with the example port replaced by that replica set's port, is:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27961'
try { npm.cmd --prefix server test } finally { Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT }
```

Require setup to report a writable primary and the configured run to report zero skips. Suites create their own generated database names and remove them after testing. Stop the disposable process after the run.

For the Phase 5 HTTP baseline, use an isolated fixture app and confirm `GET /api/v1/health` and `GET /api/v1/health/ready` both return 200. Sign in a student with synthetic execution history, a fresh student, and a coordinator. Run **Phase 5 • Student Analytics** with those session tokens kept in the local runner environment. Expect 21 requests and 75 assertions with no failures. [Authentication and collection sequence](API_SPEC.md#verify-analytics-in-postman)

For Phase 6 final verification, use `node server/tests/manual/phase6Postman.js` with the isolated MongoDB port set. The runner invokes Newman on the "Phase 6" folder, provides ephemeral fixture IDs and tokens, waits for the real refresh cooldown, and checks unchanged execution history and zero judge usage before dropping its fixture database. The focused integration suites log representative `explain("executionStats")` query results. [Exact commands, measured results and limitations](PHASE_6_AUDIT.md). Development Atlas and live provider checks require their own explicit verification.

For the first scheduling milestone, use the disposable fixtures to persist one eligible success and confirm a single stage-0 schedule due on the next local date. Replay a success, simulate an initializer failure, and use reconciliation to restore the missing schedule without altering the verdict. Add a historical eligible completion and run reconciliation twice, then verify its original completion timestamp, one schedule, and no invented reviews. Run a failed or custom job as a negative case and check that it produces no schedule.

## Risks to verify

| Risk | Mitigation and verification |
| --- | --- |
| Scheduling misses a commit or changes grading | Keep worker initialization bounded and after commit. Inject an initializer failure and confirm the valid verdict survives, then recover the same canonical schedule on reconciliation. |
| Previously initialized history gains an earlier timestamp | The existing judge gate serializes finalization. Test concurrent timestamp ties and rely on consistent worker clocks and historical execution immutability. A later imported/backdated eligible success should be reported for reconciliation review rather than overwriting an existing schedule. |
| Duplicate review, enrollment, or refresh | Combine unique indexes, state/version conditions, and short transactions. Run concurrent isolated HTTP requests and check persisted rows, including replay after a lost response. |
| Same-day or historical credit drifts | Test queued-before-midnight results, timestamp ties, DST and timezone transitions, late reviews, archive and republish, and refresh racing a first completion. |
| Join or catalog costs grow | Limit response and candidate sizes, project fields, batch related reads, and measure indexes plus an owner with a large history. Free-tier compatibility is a design target and needs evidence on representative data. |
| Access or data leaks | Test across two students and all role boundaries. Inspect owner-scoped queries and response envelopes for exposure of source, hidden cases, diagnostics, and credentials. |
| Curriculum fit and sparse evidence | Use bounded original tracks, transparent scoring and availability, and a clear foundational fallback. Estimates are planning inputs and tracks have no endorsement or placement prediction. |

## Milestone 6.2 implementation and outstanding decisions

The scheduling milestone is implemented and verified. Its dependencies are the existing Mongoose connection and explicit index setup, `Execution` terminal result and eligibility predicates, `Problem` availability, worker-finalization transaction, calendar helper, and isolated integration fixtures. The database and request contract names are in [the detailed contracts](PHASE_6_CONTRACTS.md#revisionschedule).

Milestone 6.2 introduced the revision policy, timezone/date helper, first-completion query, RevisionSchedule model and index setup, narrow post-commit worker integration, bounded reconciliation, and its student-only endpoint. The scheduler uses Kolkata by default. The tests verified that worker verdict and credit accounting survive initialization failure. Milestone 6.3 implements the review completion and history routes, queue and overview. Track, preference, and daily plan functionality follow their own gates.

The implemented revision rules include the 1/3/7/14/30/60/90-day intervals, 100-candidate reconciliation and ranking bounds, explicit Again for eligible unsuccessful review evidence, and leaving skipped problems due. The implemented track policy uses administrator-only global authoring and immutable curriculum snapshots, while daily plans freeze their window and primary enrollment. Query costs, DST boundaries and concurrency behavior were measured and retested during their milestones and the final audit. [Milestone 6.2 measurements](REVISION_ENGINE.md#capacity-and-remaining-work) · [Milestone 6.3 measurements](REVISION_REVIEWS.md#measured-performance-and-limitations) · [Milestone 6.8 final audit](PHASE_6_AUDIT.md)

## Milestone 6.1 acceptance

- [x] Inspect server and client structures, existing models, authentication/authorization, judging, analytics, recommendation logic, routes/controllers and tests.
- [x] Confirm the Phase 5 merge and application baseline.
- [x] Propose typed revision schedule, review/history, placement track, enrollment, and embedded daily goal schemas with bounds, indexes, ownership, lifecycle and retention.
- [x] Define success, explicit failure and skip scheduling, queue ranking, placement progress and deterministic daily selection.
- [x] Define REST methods, request validation, response shapes, role checks, status codes, idempotency and concurrent update policy with examples.
- [x] Document security, free-tier constraints, integration dependencies, testing gates, limitations and Milestone 6.2 prerequisites.
- [x] Verify the changed tracked and new files are documentation only. No dependencies, application logic, API contracts, database migrations, or live JDoodle use changed during planning.
- [x] Record regression results and distinguish the previous isolated database/HTTP evidence from documentation-only rechecks.

Timed assessments, contests, and coordinator analytics remain future roadmap items. Each subsequent implementation milestone requires approval before work starts.
