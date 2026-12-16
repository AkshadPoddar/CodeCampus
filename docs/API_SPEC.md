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

## Planned endpoints
Names below establish feature groups, not working endpoints or frozen wire contracts. Validate detailed inputs, pagination, token transport, and role policy at each phase.

| Phase | Proposed endpoints | Access boundary |
| --- | --- | --- |
| 5 | `GET /me/analytics`, `/me/weaknesses`, `/me/readiness` | Current student only; evidence-based derived outputs |
| 6 | `GET /me/revisions`, `POST /me/revisions/:id/review`; `GET /tracks`, `/tracks/:id` | Own review state and authorized published tracks |
| 6 | `GET /assessments`, `POST /assessments/:id/attempts`, `GET /me/assessment-attempts/:id` | Eligibility, own attempts, server-controlled time |
| 7 | `GET /contests`, `POST /contests/:id/join`, `GET /contests/:id/standings` | College membership, contest timing, standings visibility |
| 7 | `/coordinator/assessments`, `/coordinator/contests`, `GET /coordinator/students`, `/coordinator/analytics` | Coordinator role plus authorized college scope on every query |

Any future provider callbacks are internal. The server grades against its own expected answers. Ownership and college checks must precede access to records with those scopes.
