# Phase 6 proposed schema and API contracts

Milestone 6.1 design supplement to the [architecture proposal](PHASE_6_PLAN.md). Milestone 6.2 implements RevisionSchedule, the private User reconciliation marker, the initial scheduling policy and the reconciliation POST. Milestone 6.3 implements RevisionReview, explicit transactional reviews, and the revision list, overview and history endpoints. Milestones 6.4–6.6 implement the placement tracks, enrollment, preferences and daily planner backend described in these approved contracts. Client screens and the Phase 6 final browser/Postman audit remain proposed for their respective milestones. [Implemented engine](REVISION_ENGINE.md) · [Review and queue implementation](REVISION_REVIEWS.md) · [Tracks and enrollments](PLACEMENT_TRACKS.md) · [Daily planner](STUDY_PLANNER.md)

## Proposed MongoDB field definitions

Use JavaScript Mongoose schemas with the existing explicit collection/index initialization pattern. Every new top-level document has an automatically generated ObjectId `_id` and UTC Date `createdAt` and `updatedAt` timestamps. History rows are immutable after insertion. Required fields marked with a default receive that default on new records. Optional fields are absent or explicitly nullable as specified. A reference names the Mongoose model it points to; the service must validate existence, eligibility, and ownership. Use safe integers for all integral Number fields. All identifier comparisons use ObjectIds in MongoDB and hexadecimal strings over HTTP.

### RevisionSchedule

Collection `revisionSchedules`. Represents an individual student's revision cycle for a previously completed problem.

| Field | Mongoose type | Required / default | Validation and reference |
| --- | --- | --- | --- |
| `studentId` | ObjectId | Required | `User`, authenticated student; immutable |
| `problemId` | ObjectId | Required | `Problem`; immutable |
| `originatingSubmissionId` | ObjectId | Required | `Execution`, same user and problem, earliest eligible successful completion visible at initialization; immutable |
| `firstCompletedAt` | Date | Required | Origin's terminal completion UTC instant; immutable |
| `stage` | Number | Required / 0 | Integer 0–6 |
| `intervalDays` | Number | Required / 1 | Must agree with stage and methodology version |
| `nextReviewAt` | Date | Required | Calendar boundary derived by the scheduling policy |
| `scheduleTimezone` | String | Required / Asia/Kolkata | Valid IANA timezone used to derive the due instant |
| `lastReviewedAt` | Date or null | Default null | Server review time, later than or equal to first completion |
| `lastOutcome` | String or null | Default null | `again`, `hard`, `good`, `easy` or null |
| `reviewCount`, `lapseCount` | Number | Required / 0 each | Nonnegative integers, lapses ≤ reviews |
| `version` | Number | Required / 0 | Monotonic, compare-and-set version |
| `methodologyVersion` | Number | Required / 1 | Supported scheduling policy version |

Indexes are unique `{ studentId: 1, problemId: 1 }` and nonunique `{ studentId: 1, nextReviewAt: 1, _id: 1 }`. Initial scheduling upserts use the unique pair and only set fields on insertion. A reset of the stage changes the same record.

Creation comes from eligible committed submissions or reconciliation. Milestone 6.2 skips new schedule insertion for unavailable or missing published Java problems; existing schedules remain intact and later sweeps can recover newly available problems. Milestone 6.3 student read and explicit due-review routes derive availability from the current catalog. Provide no schedule deletion, pause, or snooze API in version 1.

### RevisionHistory (RevisionReview)

Collection `revisionReviews`, model `RevisionReview`. Each event records an explicit review and its scheduling transition. There is no review array on the schedule.

| Field | Mongoose type | Required / default | Validation and reference |
| --- | --- | --- | --- |
| `studentId`, `problemId` | ObjectId | Required each | `User` and `Problem`, must equal schedule owner and problem |
| `revisionScheduleId` | ObjectId | Required | Own `RevisionSchedule` |
| `reviewType` | String | Required | `self-reported` or `official-practice` |
| `submissionId` | ObjectId | Conditional | Required for official practice; omitted for conceptual review. Same owner/problem eligible `Execution`, from current due cycle |
| `submissionSuccessful` | Boolean or null | Required / null | Derived from eligible linked verdict; null for self-reported |
| `outcome` | String | Required | `again`, `hard`, `good`, `easy`; eligible official failure requires `again` |
| `previousStage`, `resultingStage` | Number | Required each | Integer 0–6 |
| `previousDueAt`, `nextReviewAt`, `reviewedAt` | Date | Required each | UTC instants from previous state and pure scheduling policy |
| `scheduleTimezone` | String | Required | Effective zone used for resulting interval |
| `notes` | String | Optional / empty | Trimmed plain text, maximum 500 characters |
| `previousVersion` | Number | Required | Nonnegative schedule version consumed |
| `methodologyVersion` | Number | Required / 1 | Supported policy version |
| `idempotencyKey` | String | Required | Opaque request key, 1–128 ASCII letters, digits, hyphens or underscores |
| `fingerprint` | String | Required | Server-calculated SHA-256 hex of the canonical review request including schedule ID and expected version |

Use the following indexes.

- Unique `{ studentId: 1, idempotencyKey: 1 }`.
- Unique `{ revisionScheduleId: 1, previousVersion: 1 }`.
- Unique `{ submissionId: 1 }` with partial filter `{ submissionId: { $type: 'objectId' } }`, so each linked submission can fund one review and conceptual records can omit it.
- `{ studentId: 1, reviewedAt: -1, _id: -1 }` for history and date ranges. Assess need for a second owner/problem/time index using actual query plans.

Only the student's explicit review operation inserts an event. Transactions update the schedule and history together. Students can read their own immutable historical events even after the problem is archived. There are no update/delete history operations. Retain the review and its problem ID even if catalog availability changes. The fingerprint and key are private implementation fields and excluded from API results.

### PlacementTrack

Collection `placementTracks`. Global curriculum authored by administrators.

| Field | Mongoose type | Required / default | Validation and reference |
| --- | --- | --- | --- |
| `title` | String | Required | Trimmed 2–120 characters |
| `slug` | String | Required | Unique, immutable, lowercase URL slug up to 100 characters |
| `description` | String | Default empty | Max 2,000 characters; nonempty at publication |
| `category` | String | Required / general | `foundations`, `general`, `company-style` |
| `companyLabel` | String or null | Default null | Up to 80 characters; required for company-style tracks, null for other categories; independent style label |
| `difficulty` | String | Required / easy | Existing `easy`, `medium`, `hard` values; intended audience level |
| `estimatedDurationDays` | Number | Required / 30 | Integer 1–365 |
| `prerequisites` | String[] | Default [] | At most 24 unique existing topic IDs |
| `objectives` | String[] | Default [] | At most 10 trimmed, nonempty strings of 200 characters; at least one on publish |
| `modules` | Embedded module[] | Default [] | Ordered array, at most 10 modules, 80 problems in total |
| `status` | String | Required / draft | `draft`, `published`, `archived` |
| `version` | Number | Required / 0 | Published curriculum version; increment on every successful publication |
| `editVersion` | Number | Required / 0 | Increment for each edit or status change |
| `createdBy`, `updatedBy` | ObjectId | Required each | Administrator `User`; creator immutable, updater server-set |
| `publishedAt` | Date or null | Default null | Latest successful publication time |

Each embedded module consists of required `title: String` (2–120 characters), optional `description: String` (default empty, max 500 characters), and `problems: Array` (default empty, max 20 entries). Each problem entry consists of required `problemId: ObjectId` referencing `Problem` and required `required: Boolean` default true. Array position sets module and problem order. No duplicate problem IDs across the whole track. Drafts may be incomplete. Publishing requires a description, objectives, nonempty modules with at least one problem each, at least one required problem in the whole curriculum, and every reference to an existing published Java problem. The title and company label must explain that these curricula are independent practice resources.

Indexes are unique `{ slug: 1 }` and `{ status: 1, title: 1, _id: 1 }`. Discovery uses that status prefix and a bounded title search.

Lifecycle is draft → published → draft (revise) or archived; draft → archived also allowed. Archive is terminal in version 1. Only administrators create, edit, preview unpublished details, and transition tracks. Students see published catalog entries and their own enrolled snapshots. Coordinators have no Phase 6 editing or student-data access. The current `User.college` is profile text, so verified college-scoped management is deferred. There is no delete endpoint. Preserve enrolled snapshots when a track is revised or archived. Revalidate referenced problem status on every student-facing read that exposes availability.

### TrackEnrollment (StudentTrackEnrollment)

Collection `studentTrackEnrollments`, model `StudentTrackEnrollment`.

| Field | Mongoose type | Required / default | Validation and reference |
| --- | --- | --- | --- |
| `studentId` | ObjectId | Required | `User`; immutable, current authenticated student |
| `trackId` | ObjectId | Required | `PlacementTrack`; immutable |
| `enrolledTrackVersion` | Number | Required | Positive published version; immutable |
| `curriculum` | Embedded object | Required | Immutable copy of the bounded published curriculum and safe public problem labels |
| `enrolledAt` | Date | Required | UTC server enrollment time |
| `status` | String | Required / active | `active`, `paused`, `left` |
| `targetCompletionDate` | String or null | Default null | Valid calendar date YYYY-MM-DD, on or after the student's current local date when set |
| `version` | Number | Required / 0 | Compare-and-set state version |

Snapshot copies track title, slug, category, company label, description, difficulty, duration, prerequisites, objectives and ordered modules. Each snapshotted problem entry also retains its slug, title, difficulty and topic IDs at enrollment so unavailable problems can still be identified. Retain the original problem ID and required flag to calculate progress. Use the same bounds as the track, including no duplicate IDs; never store problem statements, source, or cases in an enrollment snapshot.

Indexes are unique `{ studentId: 1, trackId: 1 }` and `{ studentId: 1, status: 1, enrolledAt: -1, _id: -1 }`. Student-scoped lists may include inactive enrollments so historical progress remains readable.

The enrollment belongs to its student and survives leave, pause, and track archive. Enrollment creation is idempotent. Pause/leave preserves history and clears the primary enrollment pointer in a transaction when necessary. Resume an existing enrollment's original snapshot. A new enrollment requires a published track. There is no public delete or curriculum replacement API. Derive required and optional counts, percentages, and completion dates from eligible first-success records without storing redundant progress counters.

For an all-required completion, `requirementsMetAt` is the latest first-success timestamp for any required problem. The enrollment's derived `completedAt` is the later of that timestamp and `enrolledAt`, so a student who already meets all requirements completes the enrollment on joining. A module with zero required problems reports null for required percentage and shows optional completion separately.

### DailyGoal (embedded in DailyStudyPlan)

Collection `dailyStudyPlans`, model `DailyStudyPlan`. The `targets` object represents the proposed DailyGoal schema within the persisted daily plan. The targets and plan share the same student and date key, so one document prevents mismatches across two collections. Completion is calculated on read using authoritative submissions and reviews.

| Field | Mongoose type | Required / default | Validation and reference |
| --- | --- | --- | --- |
| `studentId` | ObjectId | Required | `User`; immutable owner |
| `localDate` | String | Required | YYYY-MM-DD local date, unique per student; immutable |
| `timezone` | String | Required | Effective IANA zone or old zone for a bridge window; immutable |
| `windowStartAt`, `windowEndAt` | Date | Required each | UTC half-open bounds, end > start, immutable |
| `targets` | Embedded object | Required | `availableMinutes: Number` 15–240 / 60, `newProblems: Number` 0–10 / 2, `revisions: Number` 0–15 / 3; at least one positive activity target |
| `preferenceSnapshot` | Embedded object | Required | Preferred difficulty, topics and placement interests at selection time; same bounds as user preferences |
| `primaryEnrollmentId` | ObjectId or null | Default null | Own `StudentTrackEnrollment`; fixed for the issued window |
| `items` | Embedded plan item[] | Default [] | Max 25 distinct problem IDs |
| `displacedItems` | Embedded plan item[] | Default [] | Max 75 retained references to items removed by refresh |
| `generatedAt`, `lastRefreshedAt` | Date, Date or null | Required, default null respectively | Server clock; generation stays immutable |
| `refreshCount` | Number | Required / 0 | Integer 0–3 per window |
| `planVersion` | Number | Required / 0 | Monotonic compare-and-set version |
| `methodologyVersion` | Number | Required / 1 | Supported planner methodology |

Each plan item has required `problemId: ObjectId` referencing `Problem`, `activityType: String` (`new-practice` or `revision`), `source: String` (`revision`, `weak-topic`, `primary-track`, `recommendation`, or `foundation`), `reasons: String[]` (1–4, up to 200 characters each), `estimatedMinutes: Number` (10, 15, 30, or 45 for v1), and `selectedAt: Date`. Optional `revisionScheduleId: ObjectId` is required for revision activities and must reference the student's schedule. Optional `enrollmentId: ObjectId` references the captured primary enrollment when the item belongs to that curriculum. A displaced item also records `displacedAt: Date`. Use the problem ID as the stable item key. Resolve current title, difficulty and availability from public catalog projections in a bounded join.

Indexes are unique `{ studentId: 1, localDate: 1 }` for today and history, using the index in reverse for recent dates. An issued plan stays after the date closes. Use existing MongoDB uniqueness plus plan-version compare-and-set on refresh. Concurrent generation returns the winning record. Updates occur only while the current window is open. Completed items and displaced evidence references remain available for progress. There is no delete endpoint or TTL on the student's historical plans.

### Added optional fields on User

The current auth profile and role schema remain intact. Default preferences are read lazily for existing students without a stored preference object. Extend the schema only as the relevant milestones proceed.

| Field | Mongoose type | Required / default | Validation |
| --- | --- | --- | --- |
| `practicePreferences.availableMinutes` | Number | Effective default 60 | Integer 15–240 |
| `practicePreferences.newProblems`, `practicePreferences.revisions` | Number | Effective defaults 2, 3 | Integers 0–10, 0–15; at least one positive |
| `practicePreferences.preferredDifficulty` | String or null | Default null | Existing difficulty enum |
| `practicePreferences.preferredTopics` | String[] | Default [] | Up to eight distinct existing topic IDs |
| `practicePreferences.placementInterests` | String[] | Default [] | Up to ten distinct existing published track slugs when selected |
| `practicePreferences.timezone` | String | Effective default Asia/Kolkata | IANA timezone; settings update schedules a change |
| `practicePreferences.version` | Number | Default 0 | Compare-and-set for preference changes |
| `primaryEnrollmentId` | ObjectId or null | Default null | Own active `StudentTrackEnrollment`; server-set only |
| `planningCalendar` | Embedded object | Optional | Current effective zone and window, pending zone and effective instant, bridge marker; server-managed |
| `revisionReconciliation` | Embedded object | Optional | Server-managed sweep cursor, upper bound, state, version and retry time |

The planning calendar stores `timezone: String`, `localDate: String`, UTC `windowStartAt: Date` and `windowEndAt: Date`, `pendingTimezone: String or null`, `effectiveAt: Date or null`, and `bridge: Boolean` (default false). Window keys and instants are controlled by the server. The reconciliation marker stores `state: String` (`in-progress` or `caught-up`), optional `cursorCreatedAt: Date` and `cursorId: ObjectId`, required UTC `sweepStartedAt: Date` and `upperCreatedAt: Date`, optional `upperId: ObjectId`, `version: Number` (default 0), and `nextSweepAt: Date or null`. Cursor pairs must both be present when set; cap work per batch and advance only after its schedule inserts have succeeded.

The existing user ID index serves these reads. One atomic user pointer makes multiple primary enrollments impossible and transactions coordinate enrollment state with pointer updates. Track publication/enrollment lifecycle writes may use an internal monotonic coordination field on the referenced `Problem` or `PlacementTrack` documents (optional Number, default 0). Such a field serializes reference validation with catalog state changes and is excluded from public serialization. Plan those fields and concurrency tests with the respective milestones.

Global account deactivation prevents access through existing authentication. Phase 6 provides no account deletion operation. Retain owned records for future account lifecycle policy and exclude private fields from `publicUser()`. Database-level reference checks, immutable fields and uniqueness complement request validation. They do not authorize requests independently.

## REST API proposal

All paths below are relative to `/api/v1`. Every route requires the existing Bearer access token and current role. `student` is required for all student and placement discovery routes. `admin` is required for the admin group. A coordinator can continue using the existing library and dashboard.

Use the existing `ApiResponse` envelope `{ "success": true, "message": "...", "data": { ... } }`. A list's data is `{ items, pagination }` with `page`, `limit`, `totalItems`, `totalPages`, `hasPreviousPage` and `hasNextPage`. Default page 1, limit 20, max page 1000 and max limit 25. Sort by documented order plus a unique identifier. DTO terms in the tables refer to the serialized representations defined below. All timestamps are ISO UTC strings, all resource IDs are 24-character ObjectId strings, and calendar-only fields are YYYY-MM-DD. Nullable values are explicit.

Validate route params, query keys and bodies using strict Zod schemas. Reject unknown fields, arrays where scalars are expected, invalid dates/IDs/enums, and repeated query keys. Validate all references server-side against the authenticated owner and current state. A dash in the request column means no body or query beyond the specified path parameters. POSTs without parameters accept an empty JSON object. GET reads have no side effects. All private responses carry `Cache-Control: no-store`.

### Revision schedules, completion, history and planner

| Method and path | Validated request | Success response data |
| --- | --- | --- |
| GET `/student/revisions/overview` | — | 200, `{ overdueCount, dueTodayCount, upcomingCount, unavailableCount, reviewGoal, reviewedToday, recommendedQueue, upcomingPreview, reconciliation }`; queue capped by revision target and candidate limit; preview max 10 |
| GET `/student/revisions` | `category` overdue/today/upcoming/unavailable, default today; page, limit | 200, paginated schedule summaries by ascending due instant and ID; unavailable items show no review action |
| GET `/student/revisions/history` | page, limit, optional `problemId` | 200, paginated review summaries by descending reviewedAt and ID |
| POST `/student/revisions/reconcile` (implemented in 6.2) | Empty JSON object and empty query | 200, `{ scanned, created, state, nextSweepAt }` (server controls cursor and cap; a caught-up sweep may restart after five minutes) |
| POST `/student/revisions/:revisionId/review` | `Idempotency-Key` header; `{ expectedVersion, outcome, reviewType, submissionId?, notes? }` | 201 first event, 200 replay, `{ schedule, review }` |

The schedule summary contains `id, problemId, problem, availability, firstCompletedAt, stage, intervalDays, nextReviewAt, scheduleTimezone, lastReviewedAt, lastOutcome, reviewCount, lapseCount, version, methodologyVersion, reviewable`. A problem summary is the current public `id, slug, title, problemNumber, difficulty, topics` or null. Recommended queue entries add `priorityScore` from 0–100 and bounded `reasons`. Reconciliation overview exposes `state, nextSweepAt` without raw cursors.

The review summary contains `id, revisionScheduleId, problemId, reviewType, submissionId` (null for conceptual reviews), `submissionSuccessful, outcome, previousStage, resultingStage, previousDueAt, nextReviewAt, reviewedAt, scheduleTimezone, notes, methodologyVersion`. `reviewedToday` reports `{ total, officialPractice, selfReported, again }` counts of distinct reviewed problems (official wins over self-reported in the evidence split; Again may overlap either evidence category).

For an explicit attempt to review a schedule still in the future, return 409. A missing/unavailable problem prevents new reviews. An ineligible linked submission belonging to the student returns 400 when its type/outcome is invalid and 409 when it belongs to an obsolete cycle or was already used. A foreign or mismatched linked submission returns 404. Return 409 for a changed payload under an existing key or a stale expected version. A same-owner same-key replay of the exact normalized request returns the recorded review and current schedule even if the problem later becomes unavailable.

Consider a conceptual request for a stage-0 schedule that is due today.

```http
POST /api/v1/student/revisions/507f1f77bcf86cd799439011/review
Authorization: Bearer <student-access-token>
Idempotency-Key: review-example-1
Content-Type: application/json

{
  "expectedVersion": 0,
  "outcome": "good",
  "reviewType": "self-reported",
  "notes": "Recalled the two-pointer approach."
}
```

Illustrative 201 response for a review submitted on December 20 in Kolkata. The student earns one review, with stage 1 and the next due date December 23 locally.

```json
{
  "success": true,
  "message": "Revision recorded",
  "data": {
    "schedule": {
      "id": "507f1f77bcf86cd799439011",
      "problemId": "507f1f77bcf86cd799439012",
      "problem": {
        "id": "507f1f77bcf86cd799439012",
        "slug": "reverse-an-array",
        "title": "Read the Badges Backward",
        "problemNumber": 4,
        "difficulty": "easy",
        "topics": ["arrays", "two-pointers"]
      },
      "availability": "available",
      "firstCompletedAt": "2026-12-17T10:00:00.000Z",
      "stage": 1,
      "intervalDays": 3,
      "nextReviewAt": "2026-12-22T18:30:00.000Z",
      "scheduleTimezone": "Asia/Kolkata",
      "lastReviewedAt": "2026-12-20T10:00:00.000Z",
      "lastOutcome": "good",
      "reviewCount": 1,
      "lapseCount": 0,
      "version": 1,
      "methodologyVersion": 1,
      "reviewable": false
    },
    "review": {
      "id": "507f1f77bcf86cd799439013",
      "revisionScheduleId": "507f1f77bcf86cd799439011",
      "problemId": "507f1f77bcf86cd799439012",
      "reviewType": "self-reported",
      "submissionId": null,
      "submissionSuccessful": null,
      "outcome": "good",
      "previousStage": 0,
      "resultingStage": 1,
      "previousDueAt": "2026-12-17T18:30:00.000Z",
      "nextReviewAt": "2026-12-22T18:30:00.000Z",
      "reviewedAt": "2026-12-20T10:00:00.000Z",
      "scheduleTimezone": "Asia/Kolkata",
      "notes": "Recalled the two-pointer approach.",
      "methodologyVersion": 1
    }
  }
}
```

### Placement track catalog and enrollment

| Method and path | Validated request | Success response data |
| --- | --- | --- |
| GET `/placement-tracks` | page, limit, optional search (≤100 chars), category, difficulty, `recommendations=true/false` (default false) | 200, published track summary list by title and ID; optional `recommended` array of up to 5 ranked summaries with reasons |
| GET `/placement-tracks/:slug` | Lowercase track slug | 200, published track detail |
| GET `/student/placement-tracks` | page, limit, optional status | 200, own enrollment summaries by descending enrolledAt and ID, rows contain track progress |
| POST `/student/placement-tracks/:trackId/enroll` | Optional `targetCompletionDate`, default null | 201 created, 200 existing, own enrollment detail with progress |
| PATCH `/student/placement-tracks/:trackId` | `expectedVersion` plus at least one of `status`, `targetCompletionDate` (nullable), `primary` (Boolean) | 200, updated enrollment and progress |
| GET `/student/placement-tracks/:trackId/progress` | — | 200, own enrollment detail and ordered per-module progress |

A track summary exposes `id,title,slug,description,category,companyLabel,difficulty,estimatedDurationDays,version,moduleCount,requiredProblemCount,optionalProblemCount` and independent-practice notice. Detail also returns prerequisites, objectives and modules in order with required flags and public problem summaries and availability. Enrollment data contains `id, trackId, enrolledTrackVersion, enrolledAt, status, targetCompletionDate, version, isPrimary, curriculum, progress`. Use the primary pointer to derive `isPrimary`. `progress` contains `requiredTotal, requiredCompleted, requiredPercentage, optionalTotal, optionalCompleted, requirementsMetAt, completedAt`; module rows contain the same required and optional count/percentage metrics with their array index and no enrollment completion dates. Display percentages to one decimal place, after computing from counts. Unavailable unsolved requirements stay in denominator.

Student discovery returns 404 for draft, archived or missing detail. New enrollments against a nonpublished track return 404. Repeated enrollment reads the existing record without changing its target date, snapshot, or status; explicit PATCH changes those. Pausing/leaving the primary and clearing its pointer must be atomic. Selecting primary requires active enrollment; two concurrent primary requests serialize on the user document so at most one primary exists. A stale enrollment version or conflicting request to pause and make primary returns 409. To leave a track, use `status: "left"` instead of deleting an enrollment. Resume the same snapshot using `status: "active"`.

### Daily goals, preferences and study plan

| Method and path | Validated request | Success response data |
| --- | --- | --- |
| GET `/student/practice-preferences` | — | 200, effective preferences, version, `primaryEnrollmentId`, nullable pending timezone and effectiveAt |
| PATCH `/student/practice-preferences` | `expectedVersion` plus at least one valid preference field from User table | 200, same shape as GET; validate full merged targets and timezone |
| GET `/student/study-plan/today` | — | 200, `{ plan, goals, suggestion }`; null plan if unissued, null suggestion if evidence insufficient |
| POST `/student/study-plan/today/generate` | Empty body | 201 new plan, 200 existing, same shape as GET |
| POST `/student/study-plan/today/refresh` | `{ expectedVersion }` | 200, same shape as GET; 409 stale version or no current plan, 429 persisted cooldown or cap reached |
| GET `/student/study-plan/history` | page, limit | 200, paginated plan+goals summaries by descending localDate |
| GET `/student/daily-goals` | — | 200, `{ goals, dueRevisionCount, primaryTrackProgress }` compact dashboard view |

The plan view exposes `id, localDate, timezone, windowStartAt, windowEndAt, targets, primaryEnrollmentId, generatedAt, lastRefreshedAt, refreshCount, planVersion, methodologyVersion, items, progress`. Item view exposes the problem summary, stable problem ID, activity type, source, reasons, time estimate, review/track references, and derived status (`pending`, `completed`, `unavailable` or `deferred`). It omits internal displaced metadata but includes displaced items with matching earned completions. The combined view is bounded by the 25 current plus 75 displaced entries and deduplicated by problem ID. `progress` exposes `plannedCount, completedCount, percentage, estimatedMinutes`; use a null percentage for zero plan items. The denominator includes the current selected items (even unavailable or deferred) and earned displaced items, with no duplicates. Refresh can remove unfinished items while retaining earned work.

The goals view exposes window fields, target snapshot, distinct `newProblemsCompleted, revisionsCompleted, officialPracticeReviewed, selfReportedReviewed, trackProblemsCompleted` counts, and new/revision target completion percentages. Use null for disabled targets; cap progress-bar percentages at 100 while preserving actual counts. Track activity overlaps new-problem activity and is a separate informational count. The plan-wide metric counts each planned problem ID once. A response may include `suggestion: { reason, proposedChanges }` computed by the rule-based planner. Applying it uses PATCH preferences.

If a day has no issued plan, derive current goals read-only using the effective calendar and preferences. Generate on the planner's first visit with POST. Once issued, the plan's window and primary enrollment are fixed. Changing the active track takes effect for planning on the next window; a pause/leave still suppresses new selection from that track immediately. A refresh uses the current capacity and difficulty/topic preferences and preserves prior earned progress. Preference version is separate from plan version. Do not let a settings update rewrite historical windows or reset today's refresh count.

Example practice preferences request for a shorter daily study session.

```json
{
  "expectedVersion": 0,
  "availableMinutes": 45,
  "newProblems": 1,
  "revisions": 3,
  "preferredTopics": ["arrays", "binary-search"]
}
```

### Administrator placement track management

| Method and path | Validated request | Success response data |
| --- | --- | --- |
| GET `/admin/placement-tracks` | page, limit, optional status, search, category, difficulty | 200, track summary list with status, editVersion and last update time |
| POST `/admin/placement-tracks` | Required title and slug; optional remaining track authoring fields defined below | 201, draft detail |
| GET `/admin/placement-tracks/:trackId` | — | 200, admin preview detail with all safe draft fields and publication issues |
| PATCH `/admin/placement-tracks/:trackId` | expectedVersion (editVersion) and at least one editable field | 200, draft detail |
| POST `/admin/placement-tracks/:trackId/publish` | `{ expectedVersion }` | 200, published detail |
| POST `/admin/placement-tracks/:trackId/revise` | `{ expectedVersion }` | 200, returns published track to draft |
| POST `/admin/placement-tracks/:trackId/archive` | `{ expectedVersion }` | 200, archived detail |

Editable fields are title, description, category, companyLabel, difficulty, estimatedDurationDays, prerequisites, objectives, and modules. Slug is create-only. Validate the entire curriculum after any array update, including duplicate problem references, sizes, and valid IDs. Server alone assigns versions, lifecycle state, creator/updater and publication date. Admin detail uses the track detail DTO plus `status, editVersion, createdBy, updatedBy, createdAt, updatedAt, publishedAt, publicationIssues`. Do not expose sensitive problem fields in drafts or previews. Use existing admin problem search to choose references.

Example draft creation request.

```json
{
  "title": "DSA Foundations",
  "slug": "dsa-foundations",
  "description": "Independent practice in arrays and strings.",
  "category": "foundations",
  "difficulty": "easy",
  "objectives": ["Practice array traversal"],
  "modules": [
    {
      "title": "Arrays",
      "problems": [
        { "problemId": "507f1f77bcf86cd799439012", "required": true }
      ]
    }
  ]
}
```

The example ObjectId is illustrative; resolve actual problem IDs from the catalog. Missing references fail validation. Published and archived records reject direct edits. Duplicate slug, stale version, and invalid lifecycle transitions return 409. Incomplete or unavailable curriculum at publication returns 400 with field issues.

### Error and authorization policy

| Status | Meaning for these routes |
| --- | --- |
| 400 | Strict validation failed, malformed JSON/ID/date, unknown field, invalid own-submission outcome, or incomplete curriculum |
| 401 | Bearer token missing or invalid, including disabled account per existing auth handling |
| 403 | Authenticated role lacks permission |
| 404 | Missing or inaccessible resource, foreign schedule/enrollment/submission, unpublished catalog track |
| 409 | Stale version, unavailable review cycle, conflicting transition, duplicate slug/key with changed payload, reused submission |
| 413 / 415 | Existing oversized-body or unsupported-encoding handling |
| 429 | Per-account limiter or persisted refresh cooldown/cap; include retryAt and Retry-After where meaningful |
| 503 / 500 | Existing database-unavailable or generic server-error envelope |

For example, a version conflict returns `{ "success": false, "message": "The revision changed. Reload and try again.", "code": "revision_version_conflict" }`. A validation error can include `errors: [{ field, message }]` via the existing Zod/error handling. No new response envelope is needed.

Authentication uses `authenticate` to reload the current user, followed by `authorizeRoles`. Always put `studentId` from that context in database filters, including joins or linked submissions via their existing `userId`. Limit cheap and expensive routes separately, with an initial 30 reads/minute and 10 review/enrollment mutations/minute per account, six reconciliation batches/minute, and the stricter persisted plan regeneration cap. Treat per-process limits as local abuse controls; database uniqueness, versions and persisted cooldown enforce correctness across processes. Tune these values using an isolated load fixture. Keep existing origin, refresh-cookie, and JWT protections. Notes and descriptions render as escaped text.

No endpoint accepts a client-supplied owner, verdict, solve timestamp, progress count, curriculum version, or derived priority score. Explicit input validators and output DTOs exclude submitted source, cases, credentials, provider diagnostics, token material, and internal coordination fields.
