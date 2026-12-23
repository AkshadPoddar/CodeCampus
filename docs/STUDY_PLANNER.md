# Milestone 6.6 study planner backend

The planner uses the existing Express application, Phase 5 analytics policy, canonical eligible first-success query, explicit revision reviews and immutable placement enrollment snapshots. It runs on demand and requires no judge or external planning service. The [approved field and API contracts](PHASE_6_CONTRACTS.md#daily-goals-preferences-and-study-plan) remain authoritative.

## Implementation map

| File | Responsibility |
| --- | --- |
| `server/src/models/planningSchemas.js`, `user.model.js` | Private optional preference and planning-calendar records with lazy effective defaults |
| `server/src/models/dailyStudyPlan.model.js` | Unique owner/date record, immutable window and primary enrollment reference, embedded targets, bounded items and displaced evidence |
| `server/src/services/planning/calendar.js` | Calendar-day resolution, DST-aware UTC boundaries and pending timezone transitions |
| `server/src/services/planning/preferences.js` | Strict merged preference validation, published interests and compare-and-set preference version |
| `server/src/services/planning/activity.js` | Batched first-completion and distinct review evidence, time estimates and goal counts |
| `server/src/services/planning/allocation.js` | Bounded candidate collection, ranked revisions, weakness/primary alternation and budget allocation |
| `server/src/services/planning/plans.js`, `views.js` | Idempotent issuance, transactional refresh, history, derived item status and daily goals |
| `server/src/services/planning/suggestions.js` | Advisory goal changes derived from observed attainment and backlog |
| `server/src/routes/studentPlanning.routes.js`, `controllers/studentPlanning.controller.js`, `validators/planning.validator.js` | Student RBAC, account limits, validation and HTTP response envelopes |

## Preference and window lifecycle

Legacy students receive effective defaults of 60 minutes, two new problems, three revisions, `Asia/Kolkata`, and version zero without a migration or read-time database write. PATCH merges valid fields and increments the preference version. Interests must refer to currently published track slugs when selected. At least one activity target must remain positive. The user document keeps the private primary pointer and planning calendar. Unrelated profile responses omit these fields.

Use IANA timezone rules and UTC half-open `[windowStartAt, windowEndAt)` bounds. A timezone change keeps the currently resolved window until its end. Forward changes begin a new local-date label at that cutover. If the destination date repeats or falls backward, the next old-zone date is issued as a bridge and its end is the first destination midnight with a later label. Pending changes can be replaced or cancelled without changing the existing bounds. Calendar resolution during GET is read-only. Preference and plan mutations persist the resolved calendar on the user document, with issuance coordinated transactionally against concurrent preference/primary changes.

Existing revision due instants stay fixed. A rating now uses the effective zone to derive the next due instant, retaining the previous due instant in the immutable review event. Revision lists and overview use the same effective window; a saved zero revision target yields an empty recommended queue.

## Generation, refresh and progress

The planner reads one Phase 5 assessment and ranks at most 20 Phase 5 recommendations. It examines up to 100 available revision candidates and the captured primary curriculum (maximum 80 entries), checks availability and canonical first completions in the transaction, and fills gaps from bounded published Easy foundations. Revision estimates are 10 minutes and new-practice estimates are 15, 30 or 45 according to difficulty. Already earned daily practice and reviews reduce remaining counts and estimated capacity; overlapping work uses one time estimate. Oldest due revisions receive priority and the allocator reserves room for suitable new practice when both fit. On days when the available budget fits only one of the two categories, odd days prefer new practice and even days prefer revision. Ordered primary modules and assessed weak-topic candidates alternate; duplicate problem IDs are excluded.

Generation inserts one plan using the unique student/date key. An existing plan is returned on repeat, and preference updates do not change its issued targets or primary enrollment. Refresh uses the current preferences, original window and original primary enrollment. An inactive captured enrollment supplies no new primary-track candidates. The refresh compares the plan version, enforces the persisted 60-second cooldown and maximum three refreshes, and retains completed current items plus bounded displaced references. A completion that commits after the refresh transaction snapshot can still appear in the derived view through its displaced reference. No refresh deletes execution/review evidence.

Read progress from the saved window, grouping first successful completions and distinct reviewed problem IDs. Official-practice evidence takes precedence when the same problem was also conceptually reviewed. Primary curriculum completions overlap new practice. Progress uses distinct current items plus earned displaced items; unavailable or deferred current items remain in the denominator. `newProblemsPercentage` and `revisionsPercentage` cap at 100 with null for a disabled target. Actual counts remain unbounded by the target. Empty plan progress has null percentage. Estimates are planning inputs.

The suggestion rule examines seven prior issued plans, requiring at least five applicable active observations for historical attainment. The priority is backlog, repeated low attainment, then repeated full attainment when estimates fit capacity. At most one suggestion is returned, with a reason and proposed changes. Preference changes require an explicit PATCH.

## API inventory and verification

All seven endpoints are under `/api/v1/student` and require current active student authentication with private cache headers. GET `/practice-preferences`, GET `/study-plan/today`, GET `/study-plan/history` and GET `/daily-goals` are side-effect free. PATCH `/practice-preferences` requires `expectedVersion` and at least one preference field. POST `/study-plan/today/generate` accepts `{}` and returns 201 for a new plan or 200 for an existing plan. POST `/study-plan/today/refresh` requires `expectedVersion`, returns 200 on success, 409 for absent/stale plans and 429 with `retryAt`/`Retry-After` for cooldown or cap. GET today returns `{ plan, goals, suggestion }` with a nullable plan. History uses the saved per-plan windows, date ordering and standard pagination. Daily goals adds due revision count and captured primary progress.

Use the existing [disposable replica-set procedure](ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites). Set the test-port environment variable to its actual writable primary port, then run:

```powershell
npm.cmd --prefix server test -- tests/planningPolicy.test.js tests/planningIntegration.test.js --disableConsoleIntercept
```

The integration suite uses generated database names, real transactions, synthetic official outcomes and explicit review records, checks a real writable loopback primary and drops only its isolated database. The performance fixture contains owner-scoped schedules, historical executions and daily plans for two students. [Actual test and measurement results](PROGRESS.md#milestone-66--personalized-daily-study-planner)

Milestone 6.7 integrates the backend APIs into `/student/revisions`, `/student/placement-tracks`, `/student/study-plan`, and `/admin/placement-tracks`, with read-only student-dashboard summaries. The Milestone 6.8 audit verifies the persisted refresh cooldown, same-day replay, evidence separation, owner isolation and retained completed work. [Frontend workflows](PHASE_6_FRONTEND.md) · [Final audit and capacity measurements](PHASE_6_AUDIT.md).
