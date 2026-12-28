# CodeCampus REST API specification

Local base URL: `http://localhost:5000/api/v1`.

## Implemented in Phase 1
### GET `/health`
Public HTTP liveness. Does not require or query MongoDB. HTTP 200:

```json
{ "success": true, "message": "CodeCampus API is running" }
```

### GET `/health/ready`
Public database readiness. It reveals only availability, not connection details. HTTP 200 when connected:

```json
{ "success": true, "message": "Database is ready" }
```

HTTP 503 otherwise:

```json
{ "success": false, "message": "Database is unavailable" }
```

Both endpoints send `Cache-Control: no-store`.

## Response and error conventions
Success: `{ "success": true, "message": "...", "data": {} }`. Omit `data` when there is none. Errors: `{ "success": false, "message": "..." }`, optionally with `errors: [{ "field": "...", "message": "..." }]` for validation.

| Status | Meaning |
| --- | --- |
| 200 | Successful read or operation |
| 201 / 202 | Resource created / future judging accepted |
| 400 | Invalid JSON or invalid fields |
| 401 / 403 | Missing or invalid authentication / insufficient permission or untrusted request origin |
| 404 | Unknown route, missing resource, or a problem excluded by access policy |
| 413 / 415 | Oversized JSON / unsupported body encoding |
| 409 | Duplicate email, problem identifier, or case order, or an invalid lifecycle transition |
| 429 | Authentication request limit exceeded |
| 500 | Unexpected server error; generic message only |
| 503 | Database unavailable, or future unavailable execution infrastructure |

The JSON body limit is 100kb. The error handler returns safe messages without internal exception details.

## Implemented in Phase 2

| Method and path | Authentication and role | Success |
| --- | --- | --- |
| `POST /auth/register` | Public, student role assigned by the server | `201` with `data.user` |
| `POST /auth/login` | Credentials for any active role and trusted `Origin` | `200` with `data.user`, `data.accessToken`, and a refresh cookie |
| `POST /auth/refresh` | Current refresh cookie for any active role and trusted `Origin` | `200` with `data.user`, `data.accessToken`, and a rotated cookie |
| `POST /auth/logout` | Trusted `Origin`. Revokes the family when a valid refresh cookie is present | `200` and an expired cookie |
| `GET /auth/me` | Bearer access token for any active role | `200` with `data.user` |
| `GET /student/dashboard` | Bearer access token, `student` | `200` with `data.user` |
| `GET /coordinator/dashboard` | Bearer access token, `coordinator` | `200` with `data.user` |
| `GET /admin/dashboard` | Bearer access token, `admin` | `200` with `data.user` |

### Register and log in

Send JSON to `POST /auth/register`. College and department are optional trimmed strings. The college name accepts 2 to 250 characters. `graduationYear` is an optional integer from 1900 through 2100. Passwords require at least eight characters and at most 72 UTF-8 bytes. The schema rejects unexpected fields, including `role`.

```json
{
  "fullName": "Sample Student",
  "email": "student@example.test",
  "password": "a synthetic test passphrase",
  "college": "Sample Engineering College",
  "department": "AIML",
  "graduationYear": 2028
}
```

Send the email and password to `POST /auth/login`, with `Origin: http://localhost:5173` when using the default configuration. Successful registration returns the same public profile shown below without the access token. Login creates the cookie and returns this shape.

```json
{
  "success": true,
  "message": "Signed in",
  "data": {
    "accessToken": "<access JWT>",
    "user": {
      "id": "507f1f77bcf86cd799439011",
      "fullName": "Sample Student",
      "email": "student@example.test",
      "role": "student",
      "college": "Sample Engineering College",
      "department": "AIML",
      "graduationYear": 2028
    }
  }
}
```

Use `Authorization: Bearer <access JWT>` for protected GET requests. Authenticated users with the wrong role get `403`. Missing or invalid tokens and inactive or deleted accounts get `401`. Incorrect credentials and inactive logins share the same generic `401` message. Duplicate registration returns `409`.

### Refresh and log out

Send `POST /auth/refresh` and `POST /auth/logout` with the browser or Postman cookie jar and the same trusted `Origin`. No request body or Bearer token is required. Refresh replaces the HttpOnly cookie and returns the profile and a new access token. Reuse of a rotated token revokes its family. Logout is idempotent, returns `{"success":true,"message":"Signed out"}`, and leaves issued access tokens valid until their short expiry while the account is active.

Authentication responses use `Cache-Control: no-store`. Auth POST requests have a shared limit of 60 per IP per 15 minutes. Login has a separate limit of 10 per IP per 15 minutes. The API returns `429` and `Retry-After` at the limit. Valid requests that require unavailable persistence receive `503`.

Milestone 8.2 applies `Cache-Control: no-store` to all versioned API responses, including parser errors. In production, requests to versioned API routes other than health probes require HTTPS (actual TLS or the explicitly trusted immediate ingress's HTTPS scheme). Insecure requests receive `403` with `HTTPS is required`. The existing exact Origin check, refresh cookie and authentication response contracts remain unchanged. [Production security configuration](SECURITY.md#production-configuration-82).

## Implemented in Phase 3

Paths are relative to `/api/v1`. All require `Authorization: Bearer <access JWT>` and use `Cache-Control: no-store`. **Reader** means an active student, coordinator, or administrator. The reader routes expose only published material to every role.

| Method | Path | Purpose | Role | Success |
| --- | --- | --- | --- | --- |
| GET | `/problems` | Published summaries and pagination | Reader | 200 |
| GET | `/problems/topics` | Catalog of stable topic IDs and display labels | Reader | 200 |
| GET | `/problems/:slug` | Published statement, Java starter, and ordered sample cases | Reader | 200 |
| GET | `/admin/problems` | Summaries in any lifecycle state | Admin | 200 |
| POST | `/admin/problems` | Create draft with assigned identity and author | Admin | 201 |
| GET | `/admin/problems/:id` | Metadata, lifecycle state and publication checklist | Admin | 200 |
| GET | `/admin/problems/:id/preview` | Student-facing preview of any state | Admin | 200 |
| PATCH | `/admin/problems/:id` | Edit draft content | Admin | 200 |
| POST | `/admin/problems/:id/publish` | Validate and publish a draft | Admin | 200 |
| POST | `/admin/problems/:id/unpublish` | Move published problem to draft | Admin | 200 |
| POST | `/admin/problems/:id/archive` | Archive a draft or published problem | Admin | 200 |
| POST | `/admin/problems/:id/restore` | Restore an archived problem as a draft | Admin | 200 |
| GET | `/admin/problems/:problemId/test-cases` | List all cases and their visibility | Admin | 200 |
| POST | `/admin/problems/:problemId/test-cases` | Add a case to a draft | Admin | 201 |
| PATCH | `/admin/problems/:problemId/test-cases/:testCaseId` | Edit or reorder a case on its draft | Admin | 200 |
| DELETE | `/admin/problems/:problemId/test-cases/:testCaseId` | Delete a case from its draft | Admin | 200 |

### List and detail requests

`GET /problems?page=1&limit=20&search=two&difficulty=easy&topic=arrays&sort=problemNumber&order=asc`

As of Milestone 7.7, the authenticated coordinator's published library items include the stable problem `id` (ObjectId string) required by assessment draft `problems[].problemId`. The existing student library DTO is unchanged. This reference grants no additional problem management or hidden-case permissions.

Pages start at 1, default to 1, and accept a maximum of 100,000. `limit` defaults to 20 and accepts at most 50. Search matches a literal case-insensitive fragment of the title up to 100 characters. Difficulty and topic use exact catalog values. Public sorting fields are `problemNumber`, `title`, `difficulty`, and `publishedAt`. The admin query also accepts `status` as both a filter and sort field, and `updatedAt` as a sort field. Number and ascending order are the defaults. Number breaks ties in the chosen direction. Unknown parameters and repeated scalar query parameters return `400`.

```json
{
  "success": true,
  "message": "Published problems",
  "data": {
    "items": [{"problemNumber": 1, "title": "Sum of Two Integers", "slug": "sum-of-two-integers", "difficulty": "easy", "topics": ["mathematics"]}],
    "pagination": {"page": 1, "limit": 20, "totalItems": 1, "totalPages": 1, "hasNextPage": false, "hasPreviousPage": false}
  }
}
```

Detail responses add description, input/output formats, constraints, hints, Java starter, language and limit metadata, and `sampleTestCases`. Sample items contain `input`, `expectedOutput`, `explanation`, and `order`. A missing, draft, or archived slug returns `404` on student-facing detail. Administrator detail returns `publication: { ready, checks, counts }` and creator/editor IDs. Preview uses the same sample-only projection as the reader detail.

### Drafts, cases, and publication

Create with `{"title":"Campus Kiosk Sum"}`. Add core content through create or patch using `title`, `description`, `difficulty`, `topics`, `constraints`, `inputFormat`, `outputFormat`, `hints`, `starterCode.java`, `timeLimitMs`, and `memoryLimitMb`. Slug, number, author and status are server-assigned. Every admin ID in a path is a 24-character hex ObjectId.

For example, send this body to `POST /admin/problems/:problemId/test-cases`.

```json
{
  "visibility": "sample",
  "order": 10,
  "input": "5 7\n",
  "expectedOutput": "12\n",
  "explanation": "The two credits add up to 12."
}
```

An input or output can be empty. Each stream accepts up to 6,000 characters. Explanations accept up to 1,000. Order is an integer from 1 to 10,000 and must be unique within the problem. Updating or deleting a child under another parent returns `404`.

Publication requires a valid title, difficulty, topic, statement, both formats, constraint, Java starter with a `Main` entry point, time and memory limits, two sample cases, and three hidden cases. If incomplete, the API returns `400` with `errors` entries such as `{"field":"sampleTestCases","message":"Add at least 2 sample test cases (0 added)"}`. Published and archived content changes return `409`.

## Implemented in Phase 4

All Phase 4 endpoints require a Bearer token and use `Cache-Control: no-store`. The public problem detail includes an ID, revision, and public sample IDs for students. Student problem listings include a `progress` status of `not_attempted`, `attempted`, `practice_solved`, or `solved`. Verified `solved` takes precedence when both kinds of credit exist. Other library roles retain the Phase 3 shape.

| Method and route | Role | Success | Parameters and behavior |
| --- | --- | --- | --- |
| `GET /judge/status` | Student | 200 | Returns availability, mode, Java, size limits, and the caller's credit balances. Pass a published problem's `slug` to receive `submissionCredits`, the number of required cases. |
| `POST /problems/:slug/run` | Student | 202 | `Idempotency-Key` plus `language: "java"`, `sourceCode`, and `mode`. Use `sample` with `sampleCaseId`, `all_samples` without an ID, or `custom` with `stdin`. |
| `POST /problems/:slug/submit` | Student | 202 | `Idempotency-Key` plus `language: "java"` and `sourceCode`. Reserves all cases on the published revision. |
| `GET /runs/:id` | Student owner | 200 | Poll run data by MongoDB ID. Bounded public samples or custom input/results are included when available. |
| `GET /submissions/:id` | Student owner | 200 | Poll or read a submission. Includes source and aggregate evaluation details. |
| `GET /submissions` | Student owner | 200 | `page`, `limit`, optional `slug`, `problemId`, `verdict`, and `language`. |
| `GET /problems/:slug/submissions` | Student owner | 200 | Problem-specific history with `page`, `limit`, `verdict`, and `language`. |
| `GET /student/progress/summary` | Student | 200 | Verified totals plus `practiceSolvedProblems`, a unique count of problems with an output-based acceptance. |
| `GET /student/progress/problems` | Student | 200 | `page` and `limit` for progress by problem, including verified `lastAccepted` and `lastPracticeAccepted` when available. |
| `GET /admin/judge/usage` | Admin | 200 | Daily local credits, queue counts, reset time, and the last provider observation. |

`202` replies have a `Location` header and a payload with `runId` or `submissionId`, problem metadata, and a status of `queued`, `running`, `completed`, or `failed`. Reusing a key with identical request data returns the existing ID within its retention period. Keys are scoped to user and operation and accept 8–128 letters, digits, dots, underscores, and dashes. Conflicting reuse or active user work returns `409`. A selected hidden case, unpublished problem, or someone else's result returns `404`. Pagination defaults to 20 and caps at 50. History lists omit source. Submission detail omits all per-case material.

Credit rejections use HTTP `429` and include `credits.required`, `credits.scope`, and the current balances. `provider_quota` identifies an exhausted JDoodle allowance, `global_daily_credits` identifies the shared CodeCampus budget, and `user_daily_credits` identifies the caller's student budget. `submission_credits_insufficient` identifies a positive balance that cannot cover all required cases. `credits.scope` identifies the limiting budget. When the system can predict the next eligible window, it supplies `retryAt` and `Retry-After`. An unavailable worker returns `503` with `judge_disabled`. Jobs stopped by quota after admission expose the reason in `quotaCode` alongside the `quota_exceeded` verdict. [Judge setup and verdict behavior](JUDGE_SETUP.md)

The credit balances are `providerRemaining` from the last free usage lookup, `applicationRemaining` after accounting for the shared budget and reservations, and `studentRemaining` after accounting for that student's budget and reservations. `providerRemaining` is null while the provider's usage is unknown or the mock is in use. `providerCheckedAt` records the observation time and `resetAt` identifies the current credit window. The queue computes the actual reservation against the published revision inside the admission transaction.

`executedCases` counts evaluated cases. `comparedCases` and `matchedCases` count output comparisons and matches. `verifiedCases` counts provider-verified case outcomes, including verified failures, and `passedCases` counts only verified passes within the adapter's mode. `executionVerification` is `verified`, `partial`, `unavailable`, or `null` when no outcome evidence is available. `gradingMethod` is `output_based` for the new practice verdicts and `verified_execution` for confirmed submission outcomes, or `null` when no method was recorded. For output-based practice results, `gradingVerified` is `false`. Check `simulated` for mock records.

Sample runs can end with `output_matched` or `output_differs`. Custom runs can end with `output_received_unverified` and have zero comparisons. A complete JDoodle submission with unverified execution returns `accepted_output_based` when every required output matches, or `wrong_answer_output_based` when an output differs. A confirmed program or infrastructure failure preserves its verdict and any partial counts. History filters accept both practice verdicts and retain historical verdicts such as `all_outputs_matched_unverified`. The dashboard's verified totals retain their meanings, and `practiceSolvedProblems` counts at most one qualifying practice solve per problem.

Ordinary Java runs and submissions can produce `inferred_runtime_error` or `inferred_compilation_error`. These verdicts identify patterns in JDoodle output and do not increase `verifiedCases`. Expected output matches take precedence over text inference. The history filter accepts the inferred verdicts. A submission can end early on an inferred error and keeps the aggregate counts from earlier cases.

Runs expose output in `cases[].output` and distinguish per-case verification via `cases[].executionVerified`. Submission responses expose no case-level streams. `reportedMetrics.cpuTime` and `reportedMetrics.memory` are nonnegative numeric observations or `null`. Job observations are the maximum values among evaluated responses, and public runs can also include per-case observations. The JDoodle REST documentation supplies no units, so JDoodle's `runtimeMs` and `memoryKb` remain null. `durationMs` measures CodeCampus worker wall-clock time from claim to completion.

## Implemented in Phase 5

Both routes are under `/api/v1` and require a Bearer token for an active student. They derive ownership from the token and current database role, return `Cache-Control: no-store`, and share a limit of 30 reads per student per minute per process. The existing `GET /student/dashboard` profile endpoint and Phase 4 endpoints remain available.

| Method and route | Accepted query parameters | Successful `data` fields |
| --- | --- | --- |
| `GET /student/analytics/overview` | `limit` from 1 to 20, default 8 | `computedAt`, `timezone`, `methodologyVersion`, `overview`, `difficulty`, `topics`, `topicAssessment`, `readiness`, `recommendations` |
| `GET /student/analytics/difficulty` | None | `computedAt`, `difficulty`, `lifetimeCompletedByDifficulty` |
| `GET /student/analytics/topics` | None | `computedAt`, `timezone`, `recentDays`, `topics`, `topicAssessment` |
| `GET /student/analytics/recent-activity` | `limit` from 1 to 8, default 8 | `computedAt`, `timezone`, `recentActivity` |
| `GET /student/analytics/activity` | `period` of 7, 30 or 90 days, default 90 | `computedAt`, `timezone`, `period`, `heatmapThresholds`, `heatmap`, `streaks`, `trends`, `verdicts`, `recentActivity` |

An empty overview includes the following fields in the regular response envelope (excerpt).

```json
{
  "success": true,
  "message": "Student analytics overview",
  "data": {
    "timezone": "Asia/Kolkata",
    "methodologyVersion": "1",
    "overview": {
      "completedProblems": 0,
      "attemptedProblems": 0,
      "eligibleSubmissions": 0,
      "successfulSubmissions": 0,
      "unsuccessfulSubmissions": 0,
      "practiceAccuracy": null,
      "excludedInfrastructureSubmissions": 0
    },
    "readiness": { "score": null, "status": "insufficient-data" }
  }
}
```

The overview's `excludedInfrastructureSubmissions` counts genuine official `judge_error` and `quota_exceeded` outcomes outside the eligible total. The overview's `readiness.score` is the raw value used to assign `readiness.status`. The `readiness.displayScore` field is the one-decimal dashboard value and stays within the assigned band. Both fields are null when evidence is insufficient. The difficulty and topic reads return the corresponding breakdown from the overview. The recent-activity read returns the same safe summaries as the activity response, with an adjustable limit. The dashboard uses its two consolidated reads.

Example `data` excerpts from the dedicated endpoints follow.

**Difficulty**

```json
{
  "difficulty": [
    {
      "difficulty": "easy",
      "availableProblems": 4,
      "attemptedProblems": 2,
      "completedProblems": 1,
      "remainingProblems": 3,
      "eligibleSubmissions": 5,
      "successfulSubmissions": 3,
      "practiceAccuracy": 60,
      "completionPercentage": 25
    }
  ],
  "lifetimeCompletedByDifficulty": { "easy": 2, "medium": 0, "hard": 0 }
}
```

The `difficulty` array always contains Easy, Medium, and Hard rows. Each row uses the current published Java catalog. Lifetime counts include archived problems and use the difficulty saved with the first eligible success. A missing historical difficulty contributes to the global lifetime total without a difficulty assignment.

**Topics**

```json
{
  "timezone": "Asia/Kolkata",
  "recentDays": 30,
  "topics": [
    {
      "topic": "arrays",
      "label": "Arrays",
      "availableProblems": 10,
      "attemptedProblems": 5,
      "completedProblems": 3,
      "publishedCompletedProblems": 3,
      "eligibleSubmissions": 10,
      "successfulSubmissions": 4,
      "unsuccessfulSubmissions": 6,
      "accuracy": 40,
      "coverage": 30,
      "firstAttemptSuccessRate": 20,
      "recentAccuracy": 50,
      "recentAttempts": 4,
      "averageAttemptsToFirstSuccess": 2,
      "lastPracticedDate": "2026-12-17",
      "score": 35,
      "displayScore": 35,
      "status": "weak",
      "confidence": "moderate",
      "components": { "accuracy": 40, "coverage": 30, "firstAttemptSuccessRate": 20, "recentAccuracy": 50 },
      "effectiveWeights": { "accuracy": 0.4, "coverage": 0.25, "firstAttemptSuccessRate": 0.2, "recentAccuracy": 0.15 },
      "evidenceRequirements": { "attemptedProblems": 3, "eligibleSubmissions": 5 },
      "reasons": ["Fewer than 60% of eligible submissions succeeded."],
      "improvementSuggestion": "Revisit the fundamentals and practice foundational problems in this topic.",
      "methodologyVersion": "1"
    }
  ]
}
```

Topics use the current catalog IDs. An attempt on a problem tagged Arrays and Hashing contributes to both topic rows, while it contributes once to the overview. `completedProblems` is lifetime topic progress, and `publishedCompletedProblems` supplies the coverage numerator.

Both `/topics` and `/overview` return the same topic assessment rows and `topicAssessment` summary. The summary includes `strongest`, `lowestAssessed`, `assessedCount`, `unassessedCount`, and `groups` keyed by the six status identifiers. `weakest` is the existing alias of `lowestAssessed`. Use `groups.weak` and `groups["needs-improvement"]` for actual improvement categories. `components` reports the four observed inputs, and `effectiveWeights` reports the weights applied after omitted inputs are removed. A null assessment score has zero effective weights. `displayScore` keeps rounding within the band assigned from `score`. [Rules and six Postman scenarios](ANALYTICS_METHODOLOGY.md#verify-weakness-assessment-scenarios-in-postman)

**Recent activity**

```json
{
  "recentActivity": [
    {
      "submissionId": "6761379550941cfb1041147a",
      "problemTitle": "Find the Maximum",
      "problemSlug": "find-the-maximum",
      "difficulty": "easy",
      "createdAt": "2026-12-17T08:00:00.000Z",
      "verdict": "accepted_output_based",
      "status": "completed",
      "gradingMethod": "output_based",
      "eligibleForAnalytics": true,
      "practiceCompleted": true,
      "reportedMetrics": { "cpuTime": null, "memory": null }
    }
  ]
}
```

`practiceCompleted` applies to the listed attempt. Genuine official failures and pending jobs can appear with `eligibleForAnalytics: false` and `practiceCompleted: false`. The order is newest submission first with descending ID as the tie-break. A student with no official history receives an empty array.

The activity endpoint returns 365 dates in `heatmap` and exactly `period` dates in `trends`. A day may look like the following example.

```json
{
  "date": "2026-12-16",
  "attempts": 2,
  "successes": 1,
  "unsuccessful": 1,
  "firstTimeCompletions": 1,
  "cumulativeCompletions": 3,
  "accuracy": 50
}
```

Dates are local calendar keys in Asia/Kolkata. Recent `createdAt` values are UTC timestamps. `streaks` contains `currentStreak`, `longestStreak`, `activeDays`, and a nullable `lastActiveDate`. Verdict percentages use eligible lifetime attempts as the denominator. `verdicts.excluded` tracks infrastructure, queued, running, cancelled, and other genuine official jobs outside that denominator. Recent activity is limited to eight genuine official records and includes progress eligibility and safe numeric provider metrics. Links can use `submissionId` with the existing owner-only detail route. [Eligibility and field definitions](ANALYTICS_METHODOLOGY.md)

Requests with unknown or repeated keys, student IDs, date overrides, timezone overrides, or out-of-range values receive `400`. Missing or invalid authentication returns `401`. Authenticated non-students receive `403`. Rate limiting returns `429`, connection unavailability returns `503`, and unexpected errors use the generic `500` envelope. No-data responses return `200` with zeros, nulls, and explicit assessment states.

### Verify analytics in Postman

1. Start Express and the frontend from the repository using the existing local settings. Check that `GET /api/v1/health/ready` returns `200` against a disposable MongoDB replica set. The analytics requests work with judging disabled.
2. Import [CodeCampus.postman_collection.json](../postman/CodeCampus.postman_collection.json) and [CodeCampus.local.postman_environment.json](../postman/CodeCampus.local.postman_environment.json), then select the local environment. Set `baseUrl` and `frontendOrigin` to your running URLs. Use `studentEmail` and `studentPassword` for the main disposable student, `coordinatorEmail` and `coordinatorPassword` for a disposable coordinator, and `secondStudentEmail` and `secondStudentPassword` for a freshly registered student with no submissions.
3. Send **Authentication → Login student**, **Authentication → Login coordinator**, and **Execution Authorization Tests → Sign in as a second student** individually. Each should return `200` and populate its environment access token. Use an existing coordinator in the disposable environment or provision one using the README instructions.
4. Run the **Phase 5 • Student Analytics** folder. Expect `200` for authorized overview, difficulty, topics, recent activity, and activity reads. The **Recent activity** request limits the response to three items. The fresh account's overview has zero attempts and null accuracy, and its recent activity is empty. Invalid limits and a student ID override return `400`, anonymous requests return `401`, and the coordinator request returns `403`.
5. Check that the runner reports 21 requests with passing assertions. To validate the export without a server, run `node scripts/validate-postman.mjs` from the repository root.

## Implemented in Milestone 6.2

### POST `/student/revisions/reconcile`

Requires an active student Bearer token. Send JSON `{}` with no query parameters. Strict validation rejects caller-supplied ownership, cursor, batch size, or other fields. The route uses private no-store responses, current-role authentication, and a six-requests-per-minute per-student limiter.

Illustrative HTTP 200 result for a partially processed historical sweep.

```json
{
  "success": true,
  "message": "Revision reconciliation processed",
  "data": {
    "scanned": 100,
    "created": 12,
    "state": "in-progress",
    "nextSweepAt": null
  }
}
```

`scanned` is 0–100 eligible execution candidates inspected by this call. `created` counts actual newly inserted schedules, at most the number scanned. A `caught-up` result includes the UTC `nextSweepAt` for a new sweep; until that time, successful retries report zero work. Repeating the action is safe because the unique student/problem index and insert-only writes prevent resets. Standard 400 validation, 401 authentication, 403 role, 429 throttling, and sanitized 500/503 error handling applies. [Manual request and isolated tests](REVISION_ENGINE.md#verification-and-manual-use)

## Implemented in Milestone 6.3

All student revision operations require the current active student Bearer token and return private no-store JSON. The existing reconciliation POST retains its contract and independent six/minute limit. Read endpoints share 30/minute; reviews have 10/minute per student.

| Method and path | Validated input | Result |
| --- | --- | --- |
| GET `/student/revisions/overview` | Empty query | 200, category counts, `reviewGoal` null, distinct daily reviewed counts, ranked recommendations, up to ten upcoming items, private-safe reconciliation state |
| GET `/student/revisions` | category (overdue/today/upcoming/unavailable), page, limit | 200, schedule DTO items and pagination |
| GET `/student/revisions/history` | page, limit, optional problemId | 200, immutable review DTO items and pagination |
| POST `/student/revisions/:revisionId/review` | Valid ObjectId, empty query, ASCII Idempotency-Key, strict JSON body | 201 first review or 200 exact replay with `{ schedule, review }` |

Lists default to page 1 and limit 20, with maximum page 1000 and limit 25. Schedule lists default to today and sort by due instant then ID. History sorts by review time then ID descending. The overview returns at most the remaining default three-review allowance while preferences await implementation; an unavailable problem has a null public summary. For absent reconciliation markers, the read reports in-progress if eligible historical evidence exists and caught-up for an empty eligible history, without writing.

For a due owned schedule, send the actual expected version and supported rating with `Idempotency-Key: manual-review-001`.

```json
{
  "expectedVersion": 0,
  "reviewType": "self-reported",
  "outcome": "good",
  "notes": "Recalled the approach."
}
```

For official practice, use `reviewType: "official-practice"` and supply the linked submission ObjectId. Qualifying unsuccessful official evidence requires Again. The transaction records the event and advances the schedule atomically. Repeat the exact normalized request with its original key for 200 and the recorded review plus current schedule. Invalid input/evidence returns 400, unauthenticated/role access returns 401/403, missing or foreign references return 404, and unavailable/future schedules, stale versions, obsolete or reused submissions and changed key payloads return 409. Existing oversized-body, encoding, rate-limit and sanitized failure handling applies.

[Exact response fields, schema and error examples](PHASE_6_CONTRACTS.md#revision-schedules-completion-history-and-planner) · [Implementation and manual test sequence](REVISION_REVIEWS.md)

## Planned endpoints

Timed online assessments, private contests, attempts, results, leaderboards and scoped coordinator analytics share the planned Phase 7 assessment domain. The approved [Phase 7 contracts](PHASE_7_CONTRACTS.md) provide proposed routes and role policies for subsequent milestones.

Any future provider callbacks are internal. The server grades against its own expected answers. Ownership and college checks must precede access to records with those scopes.
## Milestone 6.4 placement track APIs

The seven active-administrator routes under `/api/v1/admin/placement-tracks` implement GET list, POST create (201), GET `/:trackId`, PATCH `/:trackId`, and POST `/:trackId/publish`, `/:trackId/revise`, `/:trackId/archive` (200). Mutations require the approved authoring fields or expected edit version as applicable. Invalid curriculum returns 400 with field issues, absent IDs return 404 and conflicts return 409. Responses use the current API envelope and safe public problem metadata. [Request and response definitions](PHASE_6_CONTRACTS.md#administrator-placement-track-management)

## Milestone 6.5 student track APIs

Active students use GET `/placement-tracks`, GET `/placement-tracks/:slug`, GET `/student/placement-tracks`, POST `/student/placement-tracks/:trackId/enroll` (201 initially, 200 on replay), PATCH `/student/placement-tracks/:trackId` and GET `/student/placement-tracks/:trackId/progress` (200), under `/api/v1`. These routes use owner-scoped enrollment queries, strict filters and expected enrollment versions, with private responses. Publication visibility and availability are checked separately from earned progress. [Request and response definitions](PHASE_6_CONTRACTS.md#placement-track-catalog-and-enrollment)

## Milestone 6.6 student practice preferences and study plan APIs

Active student routes under `/api/v1/student` use the approved envelopes and the saved daily window.

| Method and relative path | Successful result |
| --- | --- |
| GET `/practice-preferences` | 200 effective preferences, preference version, primary pointer, pending timezone and effective instant |
| PATCH `/practice-preferences` | 200 same shape, after validated expected version and supplied changes |
| GET `/study-plan/today` | 200 `{ plan, goals, suggestion }`, with nullable plan and suggestion |
| POST `/study-plan/today/generate` | 201 first issue or 200 repeat, same today shape |
| POST `/study-plan/today/refresh` | 200 same today shape after expected plan version, persisted cooldown and cap checks |
| GET `/study-plan/history` | 200 paginated plan and goal views ordered by descending local date |
| GET `/daily-goals` | 200 `{ goals, dueRevisionCount, primaryTrackProgress }` |

GET routes are read-only. Strict validators reject unknown fields, invalid dates/timezones, repeated scalar filters and foreign ownership inputs. A stale preference/plan version or absent refresh plan is a 409. The refresh cooldown/cap produces 429 with retry metadata. Each response carries `Cache-Control: no-store`. [Full contracts](PHASE_6_CONTRACTS.md#daily-goals-preferences-and-study-plan) · [Planner methodology](STUDY_PLANNER.md)

## Milestone 6.7 frontend integration

React uses these existing contracts through the protected Axios client. The student revision dialog reads owner-scoped submission history filtered by `problemId` and the published problem's current revision before passing a selected submission ID to the review API. The planner generates only after its read returns a null plan, while dashboard summaries exclusively use GET endpoints. The admin curriculum editor uses the existing paginated admin problem library. Existing envelopes, role checks, eligibility and mutation versions are authoritative. [Page features and endpoint inventory](PHASE_6_FRONTEND.md#pages-and-api-integration)

## Milestone 6.8 API acceptance

The Postman collection's `Phase 6` folder exercises all 25 implemented routes with 73 fixture requests. Run the export validator and `node server/tests/manual/phase6Postman.js` with the isolated replica-set port configured. This runner supplies ephemeral tokens and resource IDs, exercises success contracts and failure responses, waits for the persisted planner cooldown, and checks that no execution or judge usage is created. [Complete verification and reproduction commands](PHASE_6_AUDIT.md).

## Milestone 7.2 institutional foundation

All 23 routes are under `/api/v1`. Every route authenticates the current active account and global role. Coordinator scope requires a current approved coordinator relationship to an active institution. The student routes expose only the authenticated student's relationship and effective batch memberships.

| Role | Relative path and methods |
| --- | --- |
| Administrator | GET, POST `/admin/institutions`; GET, PATCH `/admin/institutions/:institutionId` |
| Administrator | GET, POST `/admin/institutions/:institutionId/coordinators`; PATCH `/admin/institutions/:institutionId/coordinators/:coordinatorId` |
| Administrator | GET `/admin/institutions/:institutionId/memberships`; PATCH `/admin/institutions/:institutionId/memberships/:membershipId`; GET `/admin/institutions/:institutionId/audit` and `/admin/institutions/:institutionId/activity` |
| Coordinator | GET `/coordinator/institutions`; GET, POST `/coordinator/institutions/:institutionId/batches`; GET, PATCH `/coordinator/institutions/:institutionId/batches/:batchId` |
| Coordinator | GET `/coordinator/institutions/:institutionId/students`; GET, POST `/coordinator/institutions/:institutionId/batches/:batchId/students`; PATCH `/coordinator/institutions/:institutionId/batches/:batchId/students/:studentId` |
| Student | GET `/student/institutions`; POST `/student/institutions/membership-requests`; GET `/student/institutions/:institutionId/batches` |

Requests use strict Zod schemas, literal search, 1–25 items per page (default 20) and pages 1–1,000. Response envelopes and no-store handling follow existing conventions. Create returns 201; duplicate relationship request/assignment or explicit rejoin returns 200 when allowed. Mutations require expected version where specified. Conflicting duplicate references, state transitions and stale versions return 409. Missing, foreign or unavailable resources return generic 404. A known nonapproved student membership yields 403 on own batch reads. Rejected or revoked coordinator tokens lose scoped access immediately.

[Exact request/response DTOs and permission matrix](PHASE_7_CONTRACTS.md#5-rest-conventions-and-response-dtos) · [Complete Postman request sequence and examples](INSTITUTION_MANAGEMENT.md#manual-postman-verification-sequence)

## Milestone 7.3 assessment authoring

Coordinator routes under `/api/v1/coordinator/institutions/:institutionId/assessments` support GET list, POST create (201), GET/PATCH `/:assessmentId`, GET `/:assessmentId/capacity`, and POST `/:assessmentId/publish`, `/cancel`, `/archive` (200). Administrator routes under the equivalent `/admin/institutions/:institutionId/assessments` prefix permit GET list/detail and POST cancel/archive. The conditional POST `/admin/institutions/:institutionId/capacity-confirmations` checks scope and returns 409 grading_mode_unavailable until the separate live gate is approved.

Draft configuration is strict with optional fields, and publication requires complete valid schedule/eligibility/problems and simulated capacity. Expected version governs mutation, identical lifecycle replay returns the original committed state, and stale versions return 409. Scope failures use generic 404; malformed input returns 400, and invalid configuration/capacity/mode at publication returns 409 with the applicable safe code. Published snapshots and roster identities are frozen. The admin activity endpoint includes assessment counts by stored state.

[Assessment authoring request/response contracts](PHASE_7_CONTRACTS.md#assessment-authoring-and-capacity-73) · [Full endpoint inventory, examples and exact Postman sequence](ASSESSMENT_MANAGEMENT.md)

## Milestone 7.4 assessment participation and execution

The student assessment routes under `/api/v1` implement roster-scoped GET /student/assessments and /student/assessments/:assessmentId, POST /student/assessments/:assessmentId/start (201 or replay 200), GET /student/assessment-attempts/:attemptId and nested GET /problems/:problemId, POST /run and /submit (202 or replay 200), GET /executions and /executions/:executionId, and POST /finish (200). Coordinator and administrator GET /{role}/institutions/:institutionId/assessments/:assessmentId/participants provide scoped participant status.

Strict bodies, per-account limits, no-store, owned live eligibility, immutable snapshots and server deadlines govern execution; start/finish accept an empty JSON object, run/submit require Idempotency-Key. The response omits sample/problem content after terminal state and any private hidden-case or ledger fields. Only simulated mock mode is enabled. [Exact contract](PHASE_7_CONTRACTS.md#student-discovery-attempts-and-execution-74) · [API inventory and reproducible verification](ASSESSMENT_PARTICIPATION.md)

## Milestone 7.5 assessment results and leaderboard

Under `/api/v1/{coordinator|admin}/institutions/:institutionId/assessments/:assessmentId`, both staff roles have GET `/results` and `/leaderboard` and POST `/finalize` and `/release-results` with `{version}`. Results filter by evidenceStatus/attemptStatus and both lists accept page/limit. Finalize requires closed/cancelled event and settled admitted jobs, returning resultStatus, finalizedAt, resultCount and version. Explicit release follows configured visibility and returns resultStatus, releasedAt and version. The existing archive endpoint now accepts finalized closed or cancelled assessments. Mutations and repeat operations return 200, with 409 for conflicting versions, premature transitions or pending evidence.

GET `/api/v1/student/assessment-attempts/:attemptId/result` returns own availability and released result only. GET `/api/v1/student/assessments/:assessmentId/leaderboard` requires satisfied release gates and current eligible completed participation. Hidden boards return 403 and unreleased boards 409. Staff can read provisional and final facts within their institution. Student board entries expose display name, rank, score and own marker without other student identifiers. Both endpoint families use no-store, strict request validation, authorization and safe projections. [Exact contracts](PHASE_7_CONTRACTS.md#6-execution-evidence-and-results-75) · [Verification and examples](ASSESSMENT_RESULTS.md)

## Milestone 7.6 coordinator analytics

Under `/api/v1/coordinator/institutions/:institutionId` all seven routes are GET: `/dashboard/overview` (batchId, from, to), `/analytics/topics`, `/analytics/difficulty`, `/analytics/readiness` (batchId), `/analytics/assessments` (batchId, from, to, gradingMode, page, limit), `/students/:studentId/analytics` (from, to), and `/analytics/batches` (from, to, page, limit). All query fields are optional. Reads return 200 with current scope and methodology metadata, use no-store, and require an active assigned coordinator of an active institution. Invalid input returns 400, unauthenticated/inactive accounts 401, wrong role 403, out-of-scope institution/batch/student 404, excessive bounded work 409. The current cohort is at most 200 effective approved active students; the assessment window is inclusive-from/exclusive-to (default 30 days, maximum 90 days). Practice facts remain lifetime except for the specified recent activity. Assessment analysis preserves frozen roster tags, immutable results and independent grading modes, and suppresses comparative measures with fewer than three assessed students. [Exact DTOs, formulas, limits and verification](COORDINATOR_ANALYTICS.md).

Suppressed practice accuracy with nonempty evidence has null success and submission inputs as well as a null ratio. Assessment score means, bins and topic point comparisons use complementary suppression for protected historical batch cells, former-member complements and mode totals containing a withheld event. Exact permitted counts and frozen denominators remain available for all valid filters. Closed provisional event counts reuse the existing assessment evidence classification; score means always use finalized rows only. Persisted result/snapshot inconsistency returns 409 `invalid_transition` without modifying evidence. [Disclosure rules, bounds and verified scenarios](COORDINATOR_ANALYTICS.md#complementary-disclosure-control-focused-remediation).
