# Milestone 6.3 revision reviews and smart queues

Milestone 6.3 implements the student-only backend review, revision list, overview and history APIs. It builds on the [Milestone 6.2 scheduler](REVISION_ENGINE.md) using the approved [architecture](PHASE_6_PLAN.md) and [contracts](PHASE_6_CONTRACTS.md).

## Review events and scheduling

The `revisionReviews` collection contains an immutable event per recorded review with owner, problem, source schedule, review type, linked submission when applicable, derived submission success flag, outcome, previous/resulting stage and due times, review time and timezone, notes, previous version, methodology version, private idempotency key and fingerprint, and UTC timestamps. Mongoose validates the review type and evidence combination, stage transition, due-time ordering, bounded notes, and version. Application model guards prevent edits/deletions; there are no edit/delete routes. Unique indexes enforce the following rules.

- `{ studentId: 1, idempotencyKey: 1 }` permits one event per owner and request key.
- `{ revisionScheduleId: 1, previousVersion: 1 }` permits one event per consumed cycle.
- `{ submissionId: 1 }`, with partial filter `{ submissionId: { $type: 'objectId' } }`, permits one official event per linked submission while allowing multiple conceptual reviews.
- `{ studentId: 1, reviewedAt: -1, _id: -1 }` supports history ordering and daily counts.

Index creation is explicit and lazy before the review mutation. Reads have no creation side effects.

The existing revision policy defines intervals of 1, 3, 7, 14, 30, 60 and 90 local calendar days. Again resets stage to 0 and increments lapses. Hard decrements by one, Good increments by one, and Easy increments by two. Clamp to stages 0–6. Every recorded review increments the review count and schedule version exactly once. The transition uses actual server review time and the student's effective planning timezone to calculate the following due date, recording the zone used. For example, a stage-0 due review rated Good on December 20 in Kolkata advances to stage 1 and is due December 23 locally, storing December 22 at 18:30 UTC. A skipped review leaves the schedule untouched and is rejected as an API rating. Changing preferences never rewrites a stored due instant.

### Transaction and replay flow

```mermaid
flowchart TD
  A[Authenticated student submits explicit review] --> B[Begin snapshot transaction]
  B --> C{Owner key exists?}
  C -->|Exact fingerprint| D[Return recorded event and current owned schedule]
  C -->|Changed fingerprint| E[409 conflict]
  C -->|New key| F[Validate owned due schedule, version, availability and evidence]
  F --> G[Compute and validate transition]
  G --> H[Insert immutable review]
  H --> I[Compare-and-set owned due schedule by version]
  I --> J[Commit both with majority write concern]
  J --> K[201 created]
```

The service uses the existing Mongoose connection transaction helper. Each attempt rechecks the active student's role, reads the existing owner/key record before checking the new cycle, validates current snapshot availability, inserts the event and updates the schedule by owner, ID, version and due condition. Validate a hydrated full schedule document so cross-field constraints continue to apply. A failure rolls back both operations. Database uniqueness and driver transaction retries handle contention across processes. A duplicate-key loser checks for its owner/key replay; an exact replay returns 200 with the original review event and the latest owner schedule, including its availability. Changes to body/key combinations and stale versions return 409. The fingerprint is SHA-256 of the normalized schedule ID, expected version, rating, review type, linked ID or null, and trimmed notes. The key and fingerprint stay private.

The catalog's availability is read within the review transaction snapshot as authorized in the architecture. An archive after that snapshot can make the next read unavailable. The transaction writes only the private review and schedule documents, never the hot catalog row. Read operations use a four-second query limit. The review service checks a ten-second callback retry budget and uses a four-second commit time limit. The pinned MongoDB driver also manages its bounded retry loop for uncertain commits; a response can be delayed during network/commit ambiguity. If a response is lost, retry the same key and normalized body.

## Official evidence

A self-reported review has no submission ID and a null submission-success flag. A linked official-practice review first resolves the ID under that student's existing `Execution.userId` and the schedule's problem ID. The shared Phase 5 eligibility predicate, official scope, and valid creation/completion timestamps are applied. The submission must have been created on or after the current due instant, completed after originating completion and no later than the review time, and evaluated at the current published problem revision.

Verified and output-based acceptances both qualify as successful practice evidence using the existing verdict definitions. An eligible unsuccessful official attempt supports Again only. Infrastructure, quota, cancelled, incomplete, mock and sample/custom execution records are ineligible. An accepted submission alone still initializes a missing schedule or leaves its existing state untouched. Only an explicit transaction advances a cycle. The review route makes no provider requests and consumes zero execution credits.

## Queue and overview

The current local day uses the Kolkata default until preferences are implemented. Compute its UTC start and next local midnight with the existing calendar helpers. Available schedules with due instants before the start are overdue, instants within the half-open window are due today, and instants at or after the next midnight are upcoming. A draft, archived, missing or non-Java problem yields unavailable status and a null public problem. Due-today items whose instant has not arrived are visible with `reviewable: false`.

Schedule list queries match the owner and category due range and sort by `nextReviewAt, _id` using the existing index before a projected problem lookup. Availability filtering precedes pagination and exact count. History lists match owner and optional problem, sort by `reviewedAt, _id` descending, and return only safe projected rows. Their exact count and page are derived together from the matching stream. An archived problem's reviews remain readable.

The overview counts the categories without loading all schedule records into Node, previews up to ten available upcoming problems, and groups committed reviews in the UTC day window by problem ID. Official-practice takes precedence over self-reported within a problem's evidence split; Again overlaps either. It reports `reviewGoal: null` until goal preferences exist, and the implementation uses the planned default of three review activities minus today's distinct reviewed count to cap recommendations. A student who has already met that default receives an empty recommended queue. For an absent reconciliation marker, eligible historical evidence indicates in-progress initialization and an empty eligible history indicates caught-up; reading the overview writes no marker. Existing marker state and retry time are exposed without cursors.

### Priority ranking

The candidate query offers at most 100 available due-by-end-of-day schedules ordered by due instant and ID. The database may inspect additional rows while filtering for availability. Use the oldest due-date cohort first, then compare the priority score within that cohort.

| Factor | Weight | Normalized value |
| --- | ---: | --- |
| Calendar overdue urgency | 40% | Days overdue / 14, clamped to 0–1 |
| Topic weakness | 30% | Largest assessed topic deficit, (100 − score) / 100 |
| Lapses | 20% | Lapse count / 5, clamped to 0–1 |
| Review age | 10% | Calendar days since review / 90, clamped to 0–1 |

Use the approved weighted score `100 × Σ(weight × component) / Σ(present weights)`. Omit weakness if none of the problem's topics has an assessed score, and omit age for a first review. With no assessed topic data, use the other present factors and a bounded reason grounded in actual revision activity. A single optional Phase 5 analytics breakdown supplies topic scores for every candidate. If it fails, log a generic warning and use the deterministic missing-weakness policy. Break score ties by due instant and stable ID. No score is persisted.

## API and manual verification

All five revision routes require the existing Bearer token and current active student role. All private responses use no-store caching. Lists validate category/page/limit and history's optional problem ID. Review validates the schedule parameter, strict discriminated request body, empty query, and one ASCII idempotency header. It derives ownership and evidence from the server context. Existing reconciliation remains at six requests per minute; revision reads share 30/minute and reviews have 10/minute per student. The limiter is per process; correctness relies on the database.

| Endpoint | Result |
| --- | --- |
| GET `/student/revisions/overview` | Counts, today's reviews, recommendations, upcoming preview, reconciliation summary |
| GET `/student/revisions` | Categorized paginated schedules (page 1, limit 20 by default, maximum 1000/25) |
| GET `/student/revisions/history` | Paginated immutable owned history, optional problemId |
| POST `/student/revisions/:revisionId/review` | 201 new review or 200 replay, safe schedule and review DTOs |
| POST `/student/revisions/reconcile` | Existing bounded historical schedule initialization |

Use `/api/v1` before each path. Errors use the existing JSON envelope with 400 for invalid input/evidence, 401/403 for authentication/roles, 404 for foreign or missing owned references, 409 for unavailable/future schedule, stale version, obsolete or reused linked submission, or idempotency conflicts, and 429 for throttling. The existing 413/415 and generic 500/503 handling applies.

For manual Postman verification against a disposable database, sign in a synthetic student, send the existing reconciliation POST if necessary, then send `GET {{baseUrl}}/api/v1/student/revisions?category=overdue` with its student Bearer token. Use a returned schedule's ID and version to send the review POST, with a local-only `Idempotency-Key: manual-review-001` header and JSON body:

```json
{
  "expectedVersion": 0,
  "reviewType": "self-reported",
  "outcome": "good",
  "notes": "Recalled the approach."
}
```

Replace the example version by the schedule's actual version. Expect 201 and an incremented version. Send the same key and body again for 200 and one persisted event. Change the outcome with the same key for 409. Using a different key with the old version returns 409. Confirm history and overview, then verify a second student's token cannot read the event or review the first student's schedule. The judge can be disabled throughout.

## File map and testing

| File | Responsibility |
| --- | --- |
| [revisionReview.model.js](../server/src/models/revisionReview.model.js) | Append-only review schema and indexes |
| [revision.validator.js](../server/src/validators/revision.validator.js) | Strict route, query, review and key contracts |
| [reviews.js](../server/src/services/revisions/reviews.js) | Transaction, evidence, idempotency, full schedule validation |
| [dto.js](../server/src/services/revisions/dto.js) | Safe problem, schedule and review projections and pagination |
| [queue.js](../server/src/services/revisions/queue.js) | Calendar categories, exact counts, candidates and overview |
| [history.js](../server/src/services/revisions/history.js) | History and distinct daily review aggregation |
| [ranking.js](../server/src/services/revisions/ranking.js) | Pure approved priority formula and cohort ordering |
| [revisionPolicy.js](../server/src/constants/revisionPolicy.js), [scheduling.js](../server/src/services/revisions/scheduling.js) | Shared scheduling transitions and ranking limits |
| [completions.js](../server/src/services/revisions/completions.js) | Shared eligible official practice predicate, retaining existing success-only initializer |
| [studentRevision.controller.js](../server/src/controllers/studentRevision.controller.js), [studentRevision.routes.js](../server/src/routes/studentRevision.routes.js) | New student-only HTTP operations and rate limits |
| [revisionReview.test.js](../server/tests/revisionReview.test.js), [revisionReviewIntegration.test.js](../server/tests/revisionReviewIntegration.test.js) | Pure/schema/validation/ranking and isolated transactional/API verification |
| [revisionIntegration.test.js](../server/tests/revisionIntegration.test.js) | Updates the prior unimplemented-overview assertion to the new authenticated boundary |

Follow the [existing disposable primary procedure](ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites) and substitute the actual unused loopback replica-set port. All tests create their own disposable database names. From the repository root:

```powershell
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT -ErrorAction SilentlyContinue
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
node scripts/validate-postman.mjs
```

After starting a verified writable replica-set primary in a separate process, run:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27964'
try {
  npm.cmd --prefix server test -- tests/revisionReview.test.js tests/revisionReviewIntegration.test.js --disableConsoleIntercept
  npm.cmd --prefix server test
} finally {
  Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
}
```

Stop the disposable database after testing. The final focused suite emits query executionStats and concurrent transaction command counts. [Recorded verification](PROGRESS.md#milestone-63--revision-reviews-and-smart-queues)

## Measured performance and limitations

One isolated fixture contained 1,200 schedules and 1,200 review events for the requesting student, plus equally sized records for another owner.

| Query | Selected index | Keys | Documents | MongoDB time |
| --- | --- | ---: | ---: | ---: |
| Available due candidate query | studentId/nextReviewAt/_id | 224 | 224 | 34 ms |
| Exact-count due list | studentId/nextReviewAt/_id | 1,200 | 1,200 | 381 ms |
| Exact-count history | studentId/reviewedAt/_id | 1,200 | 1,200 | 8 ms |
| Problem-filtered exact history | studentId/reviewedAt/_id | 1,200 | 1,200 | 6 ms |

These executionStats describe the indexed input cursor. The schedule query also performs a problem lookup in MongoDB, and the returned ranked candidates remain capped at 100. The overview completed in 420 ms and issued nine database commands including one getMore for the reused Phase 5 analytics data. Five concurrent HTTP reviews (three exact retries and two competing keys across two schedules) took 178 ms locally, with two distinct events persisted. Monitoring observed 36 finds, five insert attempts, two schedule updates, four commit commands and four abort commands. The extra commands arose from authentication, retries, and replay reads. The database committed each event once.

The history filter examined the same 1,200 owner rows with the approved index. Its local timing was small, so this milestone adds no owner/problem/time index. Exact category counts still perform owner-scoped lookups, and the Phase 5 breakdown reads compact owner facts and catalog metadata. Remeasure at larger workloads before changing indexes or adding stored aggregates. Isolated fixture results do not establish production scalability.

Milestone 6.4 can use the existing eligible completion policy for placement-track records and administrator management. Milestones 6.5–6.8 add enrollment/progress, preferences and daily planning, frontend pages, and full Phase 6 integration verification. Each requires the user's approval.
