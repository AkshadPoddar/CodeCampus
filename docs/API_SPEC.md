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
| 201 / 202 | Future resource created / judging accepted |
| 400 | Invalid JSON or invalid fields |
| 401 / 403 | Future missing identity / insufficient permission |
| 404 | Unknown route or inaccessible resource under future ownership policy |
| 413 / 415 | Oversized JSON / unsupported body encoding |
| 429 | Future request or execution quota exceeded |
| 500 | Unexpected server error; generic message only |
| 503 | Database unavailable, or future unavailable execution infrastructure |

The JSON body limit is 100kb. Arbitrary exceptions never return stack traces or internal messages. No protected API exists yet, and CORS does not provide authorization.

## Planned endpoints — not implemented
Names below establish feature groups, not working endpoints or frozen wire contracts. Validate detailed inputs, pagination, token transport, and role policy at each phase.

| Phase | Proposed endpoints | Access boundary |
| --- | --- | --- |
| 2 | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`; `GET /auth/me` | Registration creates students only; JWT/refresh handling, bcrypt, validation, rate limits, and ownership |
| 3 | `GET /problems`, `GET /problems/:slug`, `GET /topics` | Public published problem and sample data only; private college data restricted |
| 3 | `POST /admin/problems`, `PATCH /admin/problems/:id`, `POST /admin/problems/:id/publish`; test-case management under `/admin/problems/:id/test-cases` | Authorized content administrators; hidden material never returned to students |
| 4 | `POST /executions` (sample runs), `POST /submissions`, `GET /submissions/:id`, `GET /me/submissions` | Authenticated owner, authorized problem access, quotas, durable async processing |
| 5 | `GET /me/analytics`, `/me/weaknesses`, `/me/readiness` | Current student only; evidence-based derived outputs |
| 6 | `GET /me/revisions`, `POST /me/revisions/:id/review`; `GET /tracks`, `/tracks/:id` | Own review state and authorized published tracks |
| 6 | `GET /assessments`, `POST /assessments/:id/attempts`, `GET /me/assessment-attempts/:id` | Eligibility, own attempts, server-controlled time |
| 7 | `GET /contests`, `POST /contests/:id/join`, `GET /contests/:id/standings` | College membership, contest timing, standings visibility |
| 7 | `/coordinator/assessments`, `/coordinator/contests`, `GET /coordinator/students`, `/coordinator/analytics` | Coordinator role plus authorized college scope on every query |

Future Judge0 callbacks/tasks are internal, authenticated interfaces rather than public student APIs. Final grading trusts server-side expected answers, not a browser-provided result. Standardized ownership and college checks must precede all record access.
