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

## Planned collections

| Collection | Proposed fields | Relationships and indexes |
| --- | --- | --- |
| `colleges` | name, unique slug, status | Coordinators and students reference their college. No trusting a client-supplied college ID for access. |
| `problemVersions` | problemId, version, title, statement, difficulty, Java starter/runner metadata, limits, publication state | Unique problemId/version. Published versions immutable; submissions pin a version. Exact Java submission contract is reviewed before judging implementation. |
| `submissions` | studentId, problemVersionId, language, runtime version, source, context, processing status, verdict, metrics, submittedAt, completedAt | Index studentId/submittedAt and problemVersionId. Private source/history. Future idempotency key unique per user. |
| `submissionResults` | submissionId, testCaseId, status, time, memory, restricted diagnostics | Unique submission/test pair. Student-facing projection excludes hidden case data and raw hidden diagnostics. |
| `topicStats` | studentId, topicId, attempts, accepted attempts, evidence window, computedAt | Unique student/topic. Derived from submissions; recomputable, not the source of truth. |
| `revisionItems` | studentId, problemId, dueAt, interval, lastReviewedAt, review outcome | Unique student/problem; index studentId/dueAt. Scheduling algorithm reviewed in Phase 6. |
| `preparationTracks` | title, company-style label, description, ordered problem references, publication state | Track progress derived from student activity or explicit completion rules. No claim of company endorsement. |
| `assessments` | ownerId, collegeId, title, versioned problem references, duration, availability window, access rules | College/owner references and visibility/time indexes. |
| `assessmentAttempts` | assessmentId, studentId, startedAt, deadlineAt, completedAt, status, submission references | Index assessment/student. Server enforces deadlines; attempt limits defined before implementation. |
| `contests` | collegeId, coordinatorId, title, startsAt, endsAt, problem references, scoring/eligibility rules | Index college/start time. Private college access and timing enforced by API. |
| `contestParticipants` | contestId, studentId, joinedAt, derived score/penalty | Unique contest/student. Submission context links back to contest. |

## Key relationships
Today a problem owns many test cases. When submissions arrive, a version should capture the exact statement, starter metadata, and cases used to judge it. Future colleges will have many students and coordinators. Future student records will include submissions, topic statistics, revision items, and assessment attempts.

The Phase 2 `college` field is optional profile text. Future coordinator access requires verified membership records and college-scoped queries. Cross-college memberships need their own access policy. Administrators have a trusted platform-level role.

## Integrity and retention
- Normalize emails before enforcing uniqueness. Validate reference IDs and access to referenced resources.
- Archive published problems rather than destroying submission history.
- Validate test-case payloads and bound their size before insertion; MongoDB documents have size limits.
- Keep raw diagnostic retention short and configurable when judging is implemented.
- Use server-defined projections/serializers. A Mongoose `select: false` field alone is not an authorization boundary.
- JWTs must not contain passwords, test cases, or provider credentials.
- Define analytics/readiness formulas, minimum evidence, and versioning during Phase 5. Never fill absent evidence with fake metrics.

## Phase 1 database verification
Readiness observes Mongoose state. A simulated connected-state test verifies HTTP behavior only. A real Atlas connection and readiness 200 must be recorded separately in `PROGRESS.md`.
