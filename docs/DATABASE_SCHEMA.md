# MongoDB schema

Phase 2 introduces `users` and `refreshSessions`. Phase 3 adds the global problem library. Store dates in UTC and use MongoDB ObjectIds for references.

## Implemented in Phase 2

| Collection | Fields | Indexes and constraints |
| --- | --- | --- |
| `users` | `_id` ObjectId, `fullName`, `email`, `passwordHash`, `role`, optional `college`, `department`, and `graduationYear`, `isActive`, `lastLoginAt`, `createdAt`, `updatedAt` | Unique trimmed lowercase email. Roles are `student`, `coordinator`, and `admin`. Defaults are `student`, `isActive: true`, and `lastLoginAt: null`. The password hash is excluded from ordinary query results and the public profile serializer. |
| `refreshSessions` | `_id` family UUID, `userId` ObjectId reference, current `tokenId` UUID, current `tokenHash` SHA-256 hex, `expiresAt`, `revokedAt`, `createdAt`, `updatedAt` | Unique `_id` and `tokenId`, lookup index on `userId`, and TTL index on `expiresAt` with zero delay configured. `revokedAt` starts as `null`. The API checks expiration on every refresh because TTL deletion is asynchronous. |

Each login creates a family, so several devices can sign in independently. Rotation updates the current token ID and hash in the same record. The fixed expiration and revocation timestamp apply to the entire family. See the [refresh sequence](ARCHITECTURE.md#refresh).

## Implemented in Phase 3

| Collection | Fields | Indexes and constraints |
| --- | --- | --- |
| `problems` | `_id`, immutable `problemNumber`, `slug`, optional `seedKey`, title, description, difficulty, topic IDs, constraints, input/output formats, hints, Java starter, supported languages, execution limits, `judgeMode`, status, author/editor references, `publishedAt`, timestamps, private write revision | Unique number and slug. A sparse unique seed key permits ordinary drafts without a seed identifier. Compound indexes cover status and number, status/difficulty/number, and status/topics/number. The topics index is multikey. |
| `testCases` | `_id`, immutable `problemId`, input, expected output, explanation, visibility, order, timestamps | Unique `(problemId, order)` across both visibilities. `(problemId, visibility, order)` supports ordered samples. Both indexes also support the leading problem ID. |
| `counters` | String `_id` of `problemNumber` and numeric `value` | MongoDB's unique `_id` index. One atomic `$inc` reserves the next number. Gaps are allowed after a conflict or interrupted write. |

`_id` is the stable relationship key. `problemNumber` is a human-facing number and `slug` is the URL key. A normalized slug is generated from the draft title at creation. A number-based fallback supports titles without ASCII letters or digits, and `topics` is reserved for the catalog route. Subsequent title edits preserve the original slug. Database uniqueness, rather than a preliminary count, resolves concurrent inserts.

The server validates IDs and checks the parent inside the same transaction as each test case mutation. Test-case input and expected output allow empty strings and preserve whitespace. Order values may have gaps, which leaves room for reordering. A problem can contain up to 100 cases.

```mermaid
erDiagram
  USER ||--o{ PROBLEM : creates
  USER ||--o{ PROBLEM : edits
  PROBLEM ||--o{ TEST_CASE : contains
  COUNTER {
    string _id PK
    number value
  }
  PROBLEM {
    ObjectId _id PK
    number problemNumber UK
    string slug UK
    ObjectId createdBy FK
    ObjectId updatedBy FK
    string status
  }
  TEST_CASE {
    ObjectId _id PK
    ObjectId problemId FK
    string visibility
    number order
  }
```

## Implemented in Phase 4

| Collection | Persisted data | Indexes and lifecycle |
| --- | --- | --- |
| `executions` | Owner `userId`, `problemId`, published revision, title/slug/number/difficulty, language, private source and temporary case snapshot, state and verdict, safe results, lease token and deadlines, budget reference, and idempotency key/fingerprint | Unique user/operation/key. Compound indexes cover owner history and problem-specific history, progress, queue claims, and active-job counts. Only terminal runs have `expiresAt`. Official submissions are retained. |
| `judgeusages` | Global provider/window and per-user credit ledgers, consumed/reserved/uncertain counts, conservative external usage estimate, provider block state, and short-lived rate buckets | Unique `_id` identifies a ledger or rate bucket. TTL on `expiresAt` applies only to rate buckets. |
| `judgegates` | The queue singleton with a mutation counter and optional smoke-test lease | Unique `_id` serializes capacity and budget decisions. |

The execution collection covers both persistent submissions and temporary runs, so each job stores source once. The accepted problem revision and ordered tests form its immutable evaluation input. Only the worker reads its private snapshot, which finalization removes. Run source is discarded at finalization and the terminal run expires 24 hours later. Student progress aggregates qualifying submissions from the same collection. The student response layer enforces ownership and field boundaries. [Relationships and worker lifecycle](JUDGE_SETUP.md)

The execution record can store `comparedCases`, `matchedCases`, `verifiedCases`, and the maximum `reportedMetrics.cpuTime` and `reportedMetrics.memory` observed across returned cases. Only temporary sample and custom runs store a public per-case record. New practice verdicts `accepted_output_based` and `wrong_answer_output_based` record `gradingMethod: "output_based"`. Verified submission outcomes use `gradingMethod: "verified_execution"` and `countsForProgress`. Practice solves are derived from completed JDoodle submissions with `accepted_output_based` and full matching counts, grouped by owner and problem. Historical verdicts and missing grading fields are read as stored. There is no migration or backfill.

## Implemented in Phase 5

Analytics derive from `executions` and `problems`. Phase 5 adds no collection, index, migration, or persisted aggregate. The execution index `{ userId: 1, type: 1, createdAt: -1, _id: -1 }` supports the owner and type prefix, timestamp filtering, and recent submission sort. Problem lookups use the built-in `_id` index. The catalog read uses the existing `{ status: 1, problemNumber: 1 }` index to fetch published metadata in problem-number order and filters for Java.

The dedicated recent-activity pipeline matches the owner and official job markers, sorts newest-first, and limits to at most eight rows before checking their scoring eligibility. The infrastructure count is scoped by the same owner and type fields. It shares the activity verdict summary's infrastructure and pending-job categories.

Difficulty at first eligible completion comes from the submission snapshot. Progress against the current published catalog uses the current difficulty and lifecycle. Submissions carry a revision number and no topic snapshot, so topic attribution follows the current tags on the referenced problem. An execution with a missing problem still contributes to its owner's lifetime totals and dated activity. [Historical rules](ANALYTICS_METHODOLOGY.md)

The final isolated explain run selected `userId_1_type_1_createdAt_-1__id_-1` for the per-problem analytics and dedicated recent reads and `status_1_problemNumber_1` for the published catalog. The per-problem read examined 1,200 owned documents in a collection with 1,500 additional unrelated executions. The recent read examined eight documents for eight results. These plans describe the local fixture. [Final performance verification](PROGRESS.md#phase-5-final-audit--milestone-58)

## Implemented in Milestone 6.2

| Collection or record | Fields | Indexes and constraints |
| --- | --- | --- |
| `revisionSchedules` | Student/problem/originating execution ObjectIds, first completion, stage and interval, next review timestamp and timezone, last review and outcome, review/lapse counters, schedule and methodology versions, timestamps | Unique `{ studentId: 1, problemId: 1 }`; `{ studentId: 1, nextReviewAt: 1, _id: 1 }` supports future due queries. Origin fields are immutable. Writes initialize missing records only. |
| `users.revisionReconciliation` | Optional private embedded state, sweep start and upper key, cursor key, version, next sweep time | Existing user ID lookup; compare-and-set marker after successful batch insertion. Excluded from public user serialization. |

The revision engine reuses existing execution and problem indexes. The active student's historical success records drive first completion by terminal date and ID. Collection initialization uses explicit lazy index creation before inserting schedules. Existing unavailable schedules are preserved; missing schedules for unavailable problems are eligible for recovery upon republication. [Field definitions](PHASE_6_CONTRACTS.md#revisionschedule) · [Engine methodology](REVISION_ENGINE.md)

## Implemented in Milestone 6.3

The `revisionReviews` collection stores append-only review events with student, problem and schedule references, evidence type and optional submission, derived submission-success flag, outcome, previous/resulting stages and due times, actual review time, zone, notes, previous and methodology versions, private request key and fingerprint, and UTC timestamps.

The exact indexes are:

| Index | Constraint |
| --- | --- |
| `{ studentId: 1, idempotencyKey: 1 }` | Unique per owner request |
| `{ revisionScheduleId: 1, previousVersion: 1 }` | Unique consumed cycle |
| `{ submissionId: 1 }` | Unique partial filter `{ submissionId: { $type: 'objectId' } }` |
| `{ studentId: 1, reviewedAt: -1, _id: -1 }` | Owner history and day ranges |

The existing schedule model supplies the due index and compare-and-set version. Review insertion and schedule update commit in a majority-write transaction with snapshot reads. The model guards edits/deletions, and the API has no history mutation operations. Existing schedule collection fields and reconciliation markers retain their earlier structure. [Typed fields](PHASE_6_CONTRACTS.md#revisionhistory-revisionreview) · [Review flow and measured query plans](REVISION_REVIEWS.md)

## Implemented in Milestones 6.4–6.6

| Collection or private field | Implemented fields | Relationships and indexes |
| --- | --- | --- |
| `placementTracks` | Implemented ordered bounded curricula, immutable slug, status, publication and edit versions, author IDs and timestamps | Unique slug and status/title/ID indexes; [field definitions](PHASE_6_CONTRACTS.md#placementtrack) |
| `studentTrackEnrollments` | Implemented immutable bounded curriculum snapshot, student/track ownership, version, status and target date | Unique owner/track; owner/status/enrolledAt/ID; owner/enrolledAt/ID for unfiltered enrollment listing. [Field definitions](PHASE_6_CONTRACTS.md#trackenrollment-studenttrackenrollment) · [Index provisioning and rollback](BACKEND_PERFORMANCE.md#enrollment-page-index-migration-and-rollback) |
| `users.primaryEnrollmentId` | Private pointer to own active enrollment, transactionally maintained | Existing user ID index |
| `dailyStudyPlans` | Implemented immutable owner/date/timezone/UTC window, embedded goal targets and preference snapshot, fixed primary enrollment, bounded current and displaced items, timestamps, refresh count and plan version | Unique owner/localDate; [field definitions](PHASE_6_CONTRACTS.md#dailygoal-embedded-in-dailystudyplan) |

Milestone 8.3 retains three declared enrollment indexes in `studentTrackEnrollments`: unique `studentId_1_trackId_1`, non-unique `studentId_1_status_1_enrolledAt_-1__id_-1` and non-unique `studentId_1_enrolledAt_-1__id_-1`. The last supports the unfiltered owner list ordered by `enrolledAt` and `_id` descending; the status-filtered and uniqueness indexes remain required. The local 401-row fixture measured 201 → 25 keys, 25 identical results, no blocking sort and 24,576 bytes added. Production index size and write/build cost are unverified. Index provisioning and rollback are documented in the [performance runbook](BACKEND_PERFORMANCE.md#enrollment-page-index-migration-and-rollback); no production migration has run.
| `users.practicePreferences`, `users.planningCalendar` | Optional private versioned preferences and server-managed effective/pending calendar state with lazy defaults | Existing user ID index; [field definitions](PHASE_6_CONTRACTS.md#added-optional-fields-on-user) |

The `problems.trackCoordination` and `placementTracks.coordination` fields are private monotonic reference-lock counters. Track publication performs ordered conditional writes to the referenced published Java problem documents, and enrollment conditionally writes its published track. They share the documents used by lifecycle transitions without incrementing the problem judge revision or track authoring version. Embedding targets avoids a separate DailyGoal collection. History derives progress and preserves original date windows without stored completion counters.

Revision history grows by one immutable event per committed review. Daily plans have one owner/date document for each issued day, at most 25 selected items, 75 displaced items and three refreshes. A curriculum and its enrollment snapshot contain at most 80 problems. These records currently have no automatic expiry. The final audit reports owner-scoped query costs and growth considerations. [Measured capacity and retention limitations](PHASE_6_AUDIT.md#database-performance-and-storage)

## Implemented in Milestone 7.2

| Collection or private field | Implemented purpose | Indexes |
| --- | --- | --- |
| `institutions` | Stable verified organization reference, optional confirmed AISHE code, status, administrator verification, version and private coordination counter | Unique reference; partial unique string aisheCode; status/normalizedName/_id |
| `institutionmemberships` | Separate student or coordinator relationship, approval/rejection/revocation, consent marker, generation and version | Unique institutionId/userId/membershipRole; userId/membershipRole/status/institutionId; institutionId/membershipRole/status/userId |
| `batches` | Institution-scoped named group, optional department and years, active/archived state and version | Unique institutionId/normalizedName; institutionId/status/normalizedName/_id |
| `batchmemberships` | Student/batch relationship referencing a specific institutional membership generation; own generation and version, removal timestamp | Unique batchId/studentId; institutionId/studentId/status/batchId; institutionId/batchId/status/studentId |
| `institutionalaudits` | Append-only safe actor/resource/action/status/version metadata and bounded private rationale | institutionId/createdAt descending/_id descending |
| `users.assessmentCoordination` | Optional private cross-institution membership-coordination counter, reused by future attempt coordination | Existing user ID index |

The existing user documents require no backfill. Active batch eligibility requires a live institution, active batch and student account, and matching approved institutional membership generation. Institutional revocation invalidates old batch assignments immediately. Reapproval increments the institutional generation and explicit batch reassignment increments its own generation. Historical records survive removal/archival. [Complete field definitions and constraints](PHASE_7_CONTRACTS.md#2-models-and-indexes) · [Institution management and verification](INSTITUTION_MANAGEMENT.md)

## Implemented in Milestone 7.3

| Collection | Implemented behavior and indexes |
| --- | --- |
| `assessments` | Institution scope, draft configuration/version, frozen published problem references, schedule, release policies, private provider window budget and lifecycle actor/time. institutionId/status/startAt/_id and institutionId/status/endAt/_id indexes. |
| `assessmentproblemsnapshots` | Immutable revision-specific statement and private ordered sample/hidden cases with SHA-256 digest. Unique problemId/revision. |
| `assessmentrosters` | Immutable event/student and approval/batch generations/tags; mutable withdrawal and unallocated hold state only. Unique assessmentId/studentId, studentId/assessmentId, institutionId/studentId/assessmentId, partial budgetKey/holdReleasedAt/assessmentId for positive holds. |
| Existing `judgeusages`, `judgegates`, `institutionalaudits` | Existing ledger reserved totals include assessment holds by shared and per-student window keys; gate serializes publication and release. Audit accepts assessment resource and lifecycle actions. No duplicate workload ledger or new provider infrastructure. |

See [field definitions](PHASE_7_CONTRACTS.md#2-models-and-indexes) and [assessment implementation guide](ASSESSMENT_MANAGEMENT.md). The existing institution, user and problem coordination fields fence concurrent changes. CapacityConfirmation remains conditional on separate live-pilot authorization.

## Implemented in Milestone 7.4

| Collection | Implemented behavior and indexes |
| --- | --- |
| `assessmentattempts` | Immutable scope, student/roster/published version, start and deadline, status/finish/reason, bounded per-snapshot admissions. Unique assessmentId/studentId; studentId/status/deadlineAt/_id; assessmentId/status/studentId; institutionId/studentId/status/deadlineAt; status/deadlineAt/_id for bounded worker recovery. |
| Existing `executions` | Optional immutable assessmentContext with assessment, attempt, roster, snapshot, institution, version, validated receipt/admission time and mode. Two partial compound context indexes for attempt/problem history and assessment settlement. Ordinary practice accepts absent/null context. |
| Existing `assessmentrosters`, `judgeusages`, `judgegates` | Transfer unallocated holds into jobs and conditionally return/release unused credits under the existing gate. Bounded attempt and window recovery; no second ledger. |

See [participation and judging guide](ASSESSMENT_PARTICIPATION.md). Existing records require no backfill.

## Implemented in Milestone 7.5

| Collection | Implemented behavior and indexes |
| --- | --- |
| `assessmentresults` | Immutable finalized record per owned attempt and student/event, pinned roster, event version, grading mode, terminal status/timestamps, evidence classification, frozen per-problem score and execution receipt references, aggregate score/rank, finalizedAt and createdAt. Unique attemptId, unique assessmentId/studentId, compound assessmentId/evidenceStatus/rank/_id. No source or hidden test content. |
| Existing `assessments` | Existing resultState, finalizedAt/By and releasedAt/By become authoritative transactional finalization/release metadata. Closed-finalized archival retains result, attempt, roster and snapshot records. |
| Existing `institutionalaudits` | Two added action values, assessment-finalized and assessment-results-released, committed with their mutations. |

Results are inserted atomically with finalized metadata and audit after the shared queue gate has coordinated closure and settlement. No backfill or independent mutable release flag is needed. See [result schema and evidence contracts](PHASE_7_CONTRACTS.md#assessmentresult-75) and [assessment results guide](ASSESSMENT_RESULTS.md).

## Planned collections

| Collection | Proposed fields | Relationships and indexes |
| --- | --- | --- |
| Optional live-pilot capacity confirmation | Provider capacity gate, separately authorized | Unique institution/budget window |

The later-phase model names and fields are planned in [PHASE_7_CONTRACTS.md](PHASE_7_CONTRACTS.md).

## Key relationships
A problem owns many test cases and can be referenced by many executions. Each execution pins a revision and records the cases used for grading until it reaches a terminal state. Students own revision schedules, review events, enrollments and daily plans. Institutions have scoped student and coordinator relationships; batches own separate student membership records. Assessment attempts pin the published assessment and frozen student roster; assessment executions additionally pin immutable problem snapshots and the owned attempt.

The Phase 2 `college` field is optional profile text. Coordinator access requires a live account, active institution and approved coordinator relationship. Multiple approved institutional relationships are bounded independently. Administrators have a trusted platform-level role.

## Integrity and retention
- Normalize emails before enforcing uniqueness. Validate reference IDs and access to referenced resources.
- Archive published problems rather than destroying submission history.
- Validate test-case payloads and bound their size before insertion; MongoDB documents have size limits.
- Store only bounded public sample/custom diagnostics. Official submissions keep aggregate results.
- Use server-defined projections/serializers. A Mongoose `select: false` field alone is not an authorization boundary.
- JWTs must not contain passwords, test cases, or provider credentials.
- Keep analytics formulas, minimum evidence, and versioning centralized. Use null for unavailable metrics.

## Phase 1 database verification
Readiness observes Mongoose state. A simulated connected-state test verifies HTTP behavior only. A real Atlas connection and readiness 200 must be recorded separately in `PROGRESS.md`.
