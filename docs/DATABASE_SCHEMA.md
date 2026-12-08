# Proposed MongoDB schema

**Design only. Phase 1 creates no application models or collections.** Mongoose establishes a connection; real schemas are introduced with their features. Every collection below is proposed and must be reviewed in its implementation phase.

Use MongoDB ObjectIds for references and `createdAt`/`updatedAt` timestamps. Store dates in UTC. References connect documents without duplicating passwords, hidden answers, or authoritative attempt records.

| Collection | Proposed fields | Relationships and indexes |
| --- | --- | --- |
| `users` | name, normalized email, passwordHash, role (`student`, `placement_coordinator`, `admin`), collegeId, account status | Unique email; index collegeId/role. Hash excluded from ordinary selection and every response. Default student role. |
| `colleges` | name, unique slug, status | Coordinators and students reference their college. No trusting a client-supplied college ID for access. |
| `refreshSessions` | userId, tokenHash, expiresAt, revokedAt, rotation metadata | User reference; unique token hash; TTL on expiresAt. Exact JWT/session design belongs to Phase 2. |
| `topics` | name, unique slug | Canonical DSA topics for filtering and analytics. |
| `problems` | slug, currentVersionId, topicIds, visibility, collegeId if private, authorId, archivedAt | Unique slug; indexes for difficulty/topic browsing where fields are stored; public/private access enforced server-side. |
| `problemVersions` | problemId, version, title, statement, difficulty, Java starter/runner metadata, limits, publication state | Unique problemId/version. Published versions immutable; submissions pin a version. Exact Java submission contract is reviewed before judging implementation. |
| `testCases` | problemVersionId, position, visibility (`sample`, `hidden`), input, expectedOutput, sample explanation | Unique version/position; index version/visibility. Hidden rows are never serialized to student endpoints. Samples may expose both input and expected output. |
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
One college has many students/coordinators. One problem has many versions, and one version has many test cases and submissions. One student has many submissions, topic statistics, revision items, and assessment attempts.

The initial proposed user model has one college affiliation. Cross-college coordinators or multiple memberships require an explicit design change; do not quietly grant global coordinator access. Administrators have a trusted platform-level role.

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
