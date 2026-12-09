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
| 201 / 202 | Account created / future judging accepted |
| 400 | Invalid JSON or invalid fields |
| 401 / 403 | Missing or invalid authentication / insufficient permission or untrusted request origin |
| 404 | Unknown route or inaccessible resource under future ownership policy |
| 413 / 415 | Oversized JSON / unsupported body encoding |
| 409 | Normalized email already registered |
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

## Planned endpoints — not implemented
Names below establish feature groups, not working endpoints or frozen wire contracts. Validate detailed inputs, pagination, token transport, and role policy at each phase.

| Phase | Proposed endpoints | Access boundary |
| --- | --- | --- |
| 3 | `GET /problems`, `GET /problems/:slug`, `GET /topics` | Public published problem and sample data only; private college data restricted |
| 3 | `POST /admin/problems`, `PATCH /admin/problems/:id`, `POST /admin/problems/:id/publish`; test-case management under `/admin/problems/:id/test-cases` | Authorized content administrators; hidden material never returned to students |
| 4 | `POST /executions` (sample runs), `POST /submissions`, `GET /submissions/:id`, `GET /me/submissions` | Authenticated owner, authorized problem access, quotas, durable async processing |
| 5 | `GET /me/analytics`, `/me/weaknesses`, `/me/readiness` | Current student only; evidence-based derived outputs |
| 6 | `GET /me/revisions`, `POST /me/revisions/:id/review`; `GET /tracks`, `/tracks/:id` | Own review state and authorized published tracks |
| 6 | `GET /assessments`, `POST /assessments/:id/attempts`, `GET /me/assessment-attempts/:id` | Eligibility, own attempts, server-controlled time |
| 7 | `GET /contests`, `POST /contests/:id/join`, `GET /contests/:id/standings` | College membership, contest timing, standings visibility |
| 7 | `/coordinator/assessments`, `/coordinator/contests`, `GET /coordinator/students`, `/coordinator/analytics` | Coordinator role plus authorized college scope on every query |

Future Judge0 callbacks/tasks are internal, authenticated interfaces rather than public student APIs. Final grading trusts server-side expected answers, not a browser-provided result. Standardized ownership and college checks must precede all record access.
