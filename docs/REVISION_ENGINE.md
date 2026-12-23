# Milestone 6.2 spaced repetition engine

CodeCampus creates a private revision schedule when a student completes an eligible official problem submission. Milestone 6.2 implements the scheduling engine and secured historical reconciliation. The subsequent [Milestone 6.3 implementation](REVISION_REVIEWS.md) adds explicit revision ratings, queue and history APIs. Student screens and placement tracks remain planned.

## How the scheduler works

The [revision policy](../server/src/constants/revisionPolicy.js) defines methodology version 1, the stage intervals, a 100-candidate reconciliation cap, six requests per minute per student, a five-minute cooldown for starting another completed sweep, and a four-second database-operation deadline.

| Stage | Interval (local calendar days) |
| ---: | ---: |
| 0 | 1 |
| 1 | 3 |
| 2 | 7 |
| 3 | 14 |
| 4 | 30 |
| 5 | 60 |
| 6 | 90 |

The [calendar helper](../server/src/utils/analyticsDates.js) keeps the existing Phase 5 Kolkata default and can also resolve valid IANA timezone boundaries using Node's built-in Intl API. First get the local completion date, shift its calendar day by the interval, then resolve the target midnight as a UTC instant. For example, 15:30 IST on December 17, 2026 earns a December 18 local due date, stored as `2026-12-17T18:30:00.000Z`. This accommodates 23-hour and 25-hour days, calendar rollover, and leap years. A skipped local midnight resolves to the first valid instant after the gap. For a repeated midnight, choose the first occurrence after completion. All initialized schedules use Asia/Kolkata until timezone preferences are implemented.

The optional pure `stageAfterRating()` function prepares future review rules. Again resets to stage 0, Hard decrements, Good increments, and Easy increments by two, all within stage bounds. Skipped preserves the stage. The current engine always inserts stage 0 with zero reviews, zero lapses, null last review/outcome, schedule version 0, and methodology version 1.

## Eligibility and worker integration

```mermaid
flowchart TD
  A[Judge worker finishes official submission] --> B[recordCase commits verdict and credits]
  B --> C{Eligible successful official result?}
  C -->|Yes| D[Read committed Execution and canonical first completion]
  D --> E{Published Java problem available?}
  E -->|Yes| F[Insert missing RevisionSchedule using unique owner/problem key]
  G[Student reconciliation POST] --> D
  F --> H[Existing or new schedule]
```

The [completion query](../server/src/services/revisions/completions.js) combines `officialSubmissionMatch`, `eligibleExecution`, and `successfulVerdicts` from Phase 5. It additionally requires ObjectId references, valid creation/completion dates, terminal time on or after creation, and both timestamps no later than the service clock. The official markers require the JDoodle submission type and operation. Output-based success must have a complete set of executed, compared and matched cases. Verified acceptance uses the existing trusted `countsForProgress` evidence. This retains the established grading distinction.

Select the earliest successful `completedAt`, then the lowest `_id` among committed ties visible within the lookup. The origin is frozen once stored. The database groups requested problem IDs in one aggregation and returns only first-success IDs and timestamps. The worker checks the originating account is an active student and a batched catalog lookup confirms published Java availability before inserting a new schedule. An unavailable problem receives no new schedule; an already stored schedule is retained and a later sweep can initialize a missing one after publication.

The [worker](../server/src/workers/judge.worker.js) awaits `recordCase()` first. That function commits the preexisting queue transaction containing the execution verdict and credit ledger. On a successful official terminal verdict, the worker invokes the [initializer](../server/src/services/revisions/schedules.js) outside that transaction. If the initializer fails, the worker catches the error and logs a generic message with the execution ID. The committed verdict, credits, and existing schedules are safe. A later successful submission or reconciliation can recover a missing record.

The RevisionSchedule model has timestamps and the compound unique `studentId, problemId` index. It also has a `studentId, nextReviewAt, _id` index for future due queries. The service validates a fully initialized Mongoose document before an unordered bulk upsert with `$setOnInsert` only. Timestamps are also insert-only, so repeat initialization leaves the original document unchanged. Concurrent upserts rely on the database index and verify the presence of all requested owner/problem pairs if a duplicate-key race occurs. Collections and indexes are initialized lazily before schedule writes using the existing explicit index initialization approach. Completion reads and schedule writes use majority read/write concern.

## Historical reconciliation

The authenticated student calls `POST /api/v1/student/revisions/reconcile` with an empty JSON object. The API returns the number of eligible executions scanned, schedules actually created, whether more work remains, and the next permitted sweep time when caught up.

1. Load the student's optional private reconciliation marker on User.
2. For a new sweep, capture the highest eligible `createdAt, _id` key at the service clock. Reuse that upper bound for subsequent pages.
3. Query the next page in ascending `createdAt, _id` order, strictly after the saved cursor, at most 100 candidates. Resolve each distinct problem's earliest eligible terminal completion using one aggregation.
4. Fetch available problems and existing schedules in batches. Keep existing schedules intact and insert missing available schedules in one unordered bulk write.
5. Advance the marker through a version-conditional majority write only after all insert operations have succeeded or the requested schedules are confirmed to exist. If two calls share an old version, both may inspect the same page, but only one can advance the checkpoint. The other returns the current marker and its own actual counts.
6. A page shorter than 100 or reaching the captured upper key marks the sweep caught up. During the next five minutes requests return zero work and the saved retry time. Afterwards a new sweep can recover results that became eligible behind an earlier cursor or after a crash. Missing records from newly available problems can also be recovered.

An interrupted batch can leave some insert-only schedules committed without advancing the cursor. The retry simply replays the bounded batch and fills its remaining missing schedules. Ineligible executions and unavailable problems create no new schedule. A newly discovered earlier eligible timestamp for an existing schedule generates a sanitized discrepancy warning containing only the schedule identifier; the origin and schedule stay intact.

The body and query are strict empty objects, and the route obtains ownership from the existing JWT authentication middleware. The current student role is required. Coordinator, administrator, inactive and anonymous requests cannot initiate student reconciliation. Use no-store caching and the existing sanitized errors. The internal marker is excluded from the auth profile. The endpoint works with judging disabled and makes no execution or provider calls.

## Implementation map

| File | Responsibility |
| --- | --- |
| [revisionPolicy.js](../server/src/constants/revisionPolicy.js) | Centralized version, intervals, limits, and pure stage changes |
| [analyticsDates.js](../server/src/utils/analyticsDates.js) | IANA local date keys and UTC calendar boundaries |
| [scheduling.js](../server/src/services/revisions/scheduling.js) | Pure due date calculation |
| [revisionSchedule.model.js](../server/src/models/revisionSchedule.model.js) | Schema validation and indexes |
| [user.model.js](../server/src/models/user.model.js) | Private optional reconciliation checkpoint |
| [completions.js](../server/src/services/revisions/completions.js) | Shared eligibility, first success grouping and indexed cursor queries |
| [schedules.js](../server/src/services/revisions/schedules.js) | Index initialization, active student/catalog checks and insert-only schedule writes |
| [reconciliation.js](../server/src/services/revisions/reconciliation.js) | Sweep boundaries, cooldown and conditional cursor advancement |
| [judge.worker.js](../server/src/workers/judge.worker.js) | Best-effort post-commit initialization |
| [studentRevision.routes.js](../server/src/routes/studentRevision.routes.js), [studentRevision.controller.js](../server/src/controllers/studentRevision.controller.js), [app.js](../server/src/app.js) | Authenticated POST, strict validation, limiter, controller and mounting |
| [revisionPolicy.test.js](../server/tests/revisionPolicy.test.js) | Policy, dates, schema, eligibility query contracts |
| [revisionIntegration.test.js](../server/tests/revisionIntegration.test.js) | Real isolated MongoDB, HTTP, worker, failure recovery, concurrent requests and performance |

## Verification and manual use

From the repository root in PowerShell, run the default suite and existing client regressions.

```powershell
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT -ErrorAction SilentlyContinue
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
node scripts/validate-postman.mjs
```

For database testing, start a fresh disposable MongoDB replica set bound to `127.0.0.1` and verify it reports a writable primary. Follow the [existing startup and initialization procedure](ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites), substituting the chosen port both in the replica-set configuration and test variable. These tests use generated database names and clean up their own data.

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27963'
try {
  npm.cmd --prefix server test -- tests/revisionPolicy.test.js tests/revisionIntegration.test.js --disableConsoleIntercept
  npm.cmd --prefix server test
} finally {
  Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
}
```

Use the example port only if it is the actual port of the disposable primary. Stop that MongoDB process when done. The focused suite prints an isolated executionStats and round-trip measurement. The full suite requires zero integration skips. [Actual results](PROGRESS.md#milestone-62--spaced-repetition-engine)

To manually inspect the endpoint, run an API against a disposable database containing a synthetic active student, published problems and eligible synthetic historical executions. Keep the judge disabled. In Postman, sign in as that student using the existing authentication request, then send a POST to `{{baseUrl}}/api/v1/student/revisions/reconcile` with the Authorization header `Bearer {{studentAccessToken}}`, JSON content type, and body `{}`. Expect 200 with the fields documented in the [API specification](API_SPEC.md#implemented-in-milestone-62). A second request while caught up should return zero work. A foreign student ID in the body returns 400 and a coordinator or administrator token returns 403. The test suite also checks the unique index, schedule timestamps, worker results and credit balance. For existing development accounts, the reconciliation endpoint intentionally creates missing schedule records; the user controls when to run it on Atlas.

## Capacity and remaining work

The measured candidate query used the existing owner/type/time index, the canonical aggregation used the existing owner/progress/problem index, and both used owner-scoped projections. The isolated performance fixture contains 2,000 student executions and 3,000 unrelated executions. With a 100-candidate page, the candidate query examined 100 keys and documents (62 ms), canonical grouping examined 1,822 keys and 1,820 documents (57 ms), and the reconciliation service made eight database commands in 238 ms. These are local measurements from one run. The canonical grouping still needs to inspect repeated eligible executions and sparse candidate searches may scan an owner's earlier nonmatching attempts. Remeasure query plans and timeouts at larger histories. No new execution index was required.

No application data migration or automatic global backfill is required. New schedules are lazy and the student initiates recovery. Worker initialization and reconciliation do not require a separate queue, a background scheduler, or live provider calls. Existing live Atlas and provider sign-off remains separate from the disposable test evidence.

Milestone 6.3 builds on these schedules, eligibility predicates and calendar rules with the immutable review model, history and due-list APIs, priority ranking, and transactional explicit review updates. [Review implementation and checks](REVISION_REVIEWS.md)

The final acceptance run reverified concurrent initialization, historical reconciliation and the post-verdict failure boundary with the complete real replica-set suite. It also confirmed unchanged execution history during the full Phase 6 Newman workflow and zero judge usage for revision/planner traffic. [Milestone 6.8 measurements](PHASE_6_AUDIT.md).
