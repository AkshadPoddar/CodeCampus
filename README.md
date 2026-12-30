# CodeCampus

A college-focused coding judge and placement preparation platform, built step by step with the MERN stack.

## The problem
Students often spread DSA practice, revision, mock assessments, and placement preparation across unrelated tools. Practice counts alone do not explain what to improve next. Placement coordinators also need an accurate view of preparation within their own college.

CodeCampus connects coding practice with evidence about the topics a student can work on next, deliberate revision, and institutional placement-style assessments.

## Current release
**Phase 5 adds the student analytics dashboard at `/student/dashboard`.** It shows practice accuracy, published-catalog progress, topic scores with evidence, recommended problems, streaks, a 365-day heatmap, trends, verdicts, and a practice readiness indicator. It reads persisted official submissions and uses zero judge credits. New students receive Easy recommendations and see which metrics need more evidence. [Analytics guide](docs/ANALYTICS_METHODOLOGY.md), [verification](docs/PROGRESS.md)

The Phase 1 foundation includes the responsive landing page and roadmap, live API status, Express error handling, MongoDB readiness, and Postman health requests.

Phase 2 supplies registration, sign-in, role-specific dashboards, and an optional college directory picker. Phase 3 adds the published problem library, Java starters and sample cases, and administrator authoring. Phase 4 adds Java execution and private submission history. JDoodle can earn **Accepted (Output-based)** and one practice completion when every required output matches. Verified execution is tracked separately. [Judge setup](docs/JUDGE_SETUP.md)

Phase 6 implements spaced repetition and historical reconciliation, explicit revision reviews and history, administrator placement tracks, student enrollments and progress, private practice preferences, daily goals and on-demand study planning. Students have Revisions, Placement Tracks and Study Planner pages, and administrators have Placement Tracks management. Milestone 6.8 records the isolated final acceptance audit, including all 25 Phase 6 API routes in Newman, browser verification and query execution plans. [Final audit and reproduction commands](docs/PHASE_6_AUDIT.md) · [Revision reviews](docs/REVISION_REVIEWS.md) · [Placement tracks and seed](docs/PLACEMENT_TRACKS.md) · [Daily planner](docs/STUDY_PLANNER.md) · [Frontend workflows](docs/PHASE_6_FRONTEND.md) · [Phase 6 architecture](docs/PHASE_6_PLAN.md) · [Project requirements](docs/PROJECT_SPEC.md) · [Architecture](docs/ARCHITECTURE.md) · [MongoDB schema](docs/DATABASE_SCHEMA.md) · [API contracts](docs/API_SPEC.md)

Milestone 7.2 adds the backend institutional foundation. Administrators verify institutions, approve student memberships and assign coordinators. Assigned coordinators can manage institution-scoped batches and their approved-student membership. The registration college name remains profile text, and individual practice remains available independently of institutional enrollment. The [institution management guide](docs/INSTITUTION_MANAGEMENT.md) covers all 23 endpoints, local isolated verification and the Milestone 7.2 Postman folder. The [Phase 7 contracts](docs/PHASE_7_CONTRACTS.md) describe the approved assessment and institutional APIs.

Milestone 7.3 implements coordinator assessment drafts, scoped administrator oversight, immutable problem snapshots, frozen eligible rosters and atomic simulated-capacity reservations against the existing judge ledger. Live assessment publication remains gated pending separate approval. The [assessment management guide](docs/ASSESSMENT_MANAGEMENT.md) includes the API and verification evidence.

Milestone 7.4 implements student assessment discovery, server-timed attempts, immutable snapshot submissions and single-sample runs through the existing simulated judge and shared credit ledger. Assessment execution is isolated from ordinary practice and learning progress. Staff have scoped participant oversight. The [assessment participation guide](docs/ASSESSMENT_PARTICIPATION.md) covers the 12 routes, transaction and recovery behavior, and isolated Newman verification.

Milestone 7.5 adds deterministic full-problem scoring, competition rankings, immutable finalized result records, controlled release and scoped result/leaderboard APIs. The [assessment results guide](docs/ASSESSMENT_RESULTS.md) covers the ten routes, evidence rules, historical integrity, verification and cleanup.

Milestone 7.6 adds backend coordinator analytics for overview, topic/difficulty evidence, readiness, assessment performance, individual students and batch comparison. Current practice scope and historical frozen assessment denominators remain distinct, and sparse comparative metrics are suppressed. The [coordinator analytics guide](docs/COORDINATOR_ANALYTICS.md) documents all seven approved contract routes and the isolated `Coordinator Analytics` Postman folder, verified by `node server/tests/manual/phase76Postman.js` on a disposable loopback replica.

Milestone 7.7 connects these Phase 7 APIs to the role-protected React application. Students can request institutional membership, discover assessments, work in a server-timed Java workspace, and access released results. Coordinators can select their assigned institution, manage batches, author and monitor assessments, release finalized results and view scoped analytics. Administrators have institutional and assessment oversight. Assessment grading remains subject to the server's existing simulated-only publication gate. See the [frontend integration guide](docs/PHASE_7_FRONTEND.md) and [implementation verification](docs/MILESTONE_7_7_AUDIT.md). Milestone 7.7 passed its independent re-audit and is committed. The [Milestone 7.8 final Phase 7 audit and focused re-audit](docs/MILESTONE_7_8_AUDIT.md) passed all 17 mandatory verification areas, four plan clauses and 15 previous finding regressions after correcting published assessment lifecycle reconciliation. Phase 7 is accepted for commit and merge approval.

Phase 8 local security acceptance (Milestone 8.2) passed all 30 mandatory criteria. Milestone 8.3 backend/database optimization and local verification Stages A–F are documented in the [consolidated implementation report](docs/MILESTONE_8_3_AUDIT.md), including 79 measured read operations, scoped database explain plans, mock queue measurements and regression results. The [performance runbook](docs/BACKEND_PERFORMANCE.md) covers reproduction and index migration/rollback. Milestones 8.3 and 8.4 subsequently passed independent local acceptance. Milestone 8.5 implements production configuration and CI preparation. The [dependency remediation report](docs/MILESTONE_8_5_REMEDIATION.md) records the locally passing six-audit gate and 18/19 requirements; authorized hosted CI remains blocked. Read the [configuration guide](docs/PRODUCTION_CONFIGURATION.md), [CI guide](docs/CI_CD.md), [operations runbook](docs/OPERATIONS_RUNBOOK.md), [backup and rollback](docs/BACKUP_AND_RECOVERY.md) and [8.5 verification report](docs/MILESTONE_8_5_AUDIT.md). Actual hosted CI, independent acceptance and deployment remain pending approval.

## Technology
The frontend uses React with Context, Vite, JavaScript, Tailwind CSS v4, React Router, Axios, Lucide React, and Recharts for student analytics.

The backend uses Node.js 24, Express 5, ES modules, MongoDB Atlas, Mongoose, dotenv, Zod, Helmet, and CORS. Phase 2 adds `bcrypt` for password hashing, `jsonwebtoken` for signing and verifying JWTs, `cookie-parser` for reading refresh cookies, and `express-rate-limit` for throttling auth requests. Tests use Vitest, Supertest, and Node's test runner.

Two packages keep the learning workflow explicit. Each has its own lockfile; no root package installation is required. Node's built-in watcher avoids adding Nodemon.

## Requirements
- Node.js **24.14.0 or newer on the 24.x line**, and npm.
- Git; Postman is optional for manual exploration.
- MongoDB Atlas account and cluster for a real database connection. No local MongoDB or Docker is required.

Use Windows PowerShell commands below. `npm.cmd` avoids systems where PowerShell blocks `npm.ps1`. Do not change the machine execution policy just to run npm.

## Installation
From the project directory:

```powershell
cd C:\Users\aksha\CodeCampus
npm.cmd --prefix server ci
npm.cmd --prefix client ci
```

`npm ci` installs exactly the committed lockfile versions. Use `npm install` only when intentionally changing dependencies.

Create local environment files only when absent:

```powershell
if (!(Test-Path server/.env)) { Copy-Item server/.env.example server/.env }
if (!(Test-Path client/.env)) { Copy-Item client/.env.example client/.env }
```

Actual `.env` files are ignored by Git. This repository supplies examples, never credentials.

## Environment configuration
`server/.env`:

```env
PORT=5000
MONGODB_URI=
CORS_ORIGIN=http://localhost:5173
NODE_ENV=development
DNS_SERVERS=
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
BCRYPT_SALT_ROUNDS=12
```

| Setting | Meaning |
| --- | --- |
| `PORT` | HTTP port, 1–65535 |
| `MONGODB_URI` | Your private MongoDB URI; blank permits development without database access |
| `CORS_ORIGIN` | One allowed frontend origin, without a path or trailing slash |
| `NODE_ENV` | `development`, `test`, or `production`; production requires a MongoDB URI |
| `DNS_SERVERS` | Optional comma-separated IPv4/IPv6 resolver addresses; applied only in development; blank preserves Node defaults |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | Required independent 32-byte random secrets encoded as 64 hex characters each |
| `JWT_ACCESS_EXPIRES_IN` | Defaults to `15m`. Accepts positive integer values with `s`, `m`, `h`, or `d` and caps the lifetime at one hour |
| `JWT_REFRESH_EXPIRES_IN` | Defaults to `7d`. Uses the same units, must outlast the access token, and is capped at 30 days |
| `BCRYPT_SALT_ROUNDS` | bcrypt cost from 10 through 15. Defaults to `12` |
| `TRUSTED_PROXY_IPS` | Blank by default. Comma-separated exact IP addresses of a verified immediate reverse proxy. Production requires HTTPS on versioned API requests, except health probes. |

For production, use an explicit HTTPS frontend origin, a MongoDB URI with validated TLS, independent JWT secrets and a verified HTTPS listener or trusted ingress. The local-development configuration remains supported. See [security configuration and deployment requirements](docs/SECURITY.md) and the [threat model](docs/THREAT_MODEL.md).

`client/.env` contains public configuration only:

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

Every `VITE_` value is visible to users. Keep Atlas credentials, JWT secrets, and JDoodle credentials in server configuration. Restart Vite after environment changes. Frontend builds bake the API configuration into their assets.

For a release, set `VITE_API_BASE_URL` to the canonical, approved HTTPS API URL ending in `/api/v1` (for example `https://api.example.com/api/v1`), or explicitly use `/api/v1` for HTTPS same-origin routing. The release build rejects a missing, HTTP or malformed value. The deployed frontend must itself use HTTPS. Cross-origin deployments require the approved same-site cookie topology and exact backend `CORS_ORIGIN`.

### Configure the coding judge

Execution defaults to disabled. Use a disposable replica-set database to try mock mode. The worker starts with Express after MongoDB connects.

```powershell
$env:JUDGE_PROVIDER = 'mock'
$env:JUDGE_ENABLED = 'true'
npm.cmd --prefix server run dev
```

Start the frontend in a second terminal with `npm.cmd --prefix client run dev`. Follow the judge guide for the live setup, Postman request order, smoke test, and troubleshooting. [Phase 4 guide](docs/JUDGE_SETUP.md)

### Generate the JWT signing secrets

Run this once in PowerShell. The loop makes two separate calls to Node's cryptographically secure random generator.

```powershell
node -e "const { randomBytes } = require('node:crypto'); for (const kind of ['ACCESS', 'REFRESH']) console.log('JWT_' + kind + '_SECRET=' + randomBytes(32).toString('hex'))"
```

Paste the two generated lines into your existing `server/.env`. Replace those two entries if they already exist. Keep your current `MONGODB_URI`, `DNS_SERVERS`, `PORT`, `CORS_ORIGIN`, and other settings. The expiration and bcrypt settings are optional. Keep the generated values private and restart the backend. Missing or invalid JWT secrets stop startup and the error lists the setting names.

### Obtain the Atlas connection string
1. Sign in to [MongoDB Atlas](https://www.mongodb.com/atlas) and create a project and an available free cluster.
2. Under database access, create an **application database user**, distinct from your Atlas website login. Give it only the access your application needs.
3. Under network access, allow your current public IP. Prefer that specific address instead of broad public network access. Update it when your IP changes.
4. Open the cluster's **Connect → Drivers** dialog and choose Node.js. Copy the supplied URI.
5. Replace the username/password placeholders with your database user's credentials. URL-encode reserved characters in the password; do not paste an unescaped `@`, `:`, `/`, or similar character into URI credentials. Include the application database name, such as `codecampus`, in the supplied URI's database position.
6. Paste the final URI into `MONGODB_URI` in `server/.env`. Do not paste it into source code, screenshots, Postman exports, or chat.
7. Restart the backend. Confirm the sanitized connection-success log and HTTP 200 from `/api/v1/health/ready`.

Follow [Atlas driver connection documentation](https://www.mongodb.com/docs/atlas/driver-connection/) for current dashboard details.

An empty URI leaves health available and readiness at 503. An initial connection attempt times out after about five seconds if no server is found. Fix credentials/network access and restart after an initial failure. A lost established connection can reconnect through Mongoose. No connection is claimed until one actually succeeds.

### Development connection diagnostics
When the validated mode is `development`, initial connection failures and Mongoose connection-error events include sanitized error `name`, `message`, and `code` fields (when available). Selected nested driver causes are included for network/TLS failures. URI, user/password variants, hosts, database names, query values, and recognized secret environment values are redacted. Raw errors, stacks, and topology objects are never dumped. Production/test modes keep generic logs; responses remain unchanged.

For example, `querySrv ECONNREFUSED _mongodb._tcp.[REDACTED]` means DNS discovery failed before authentication. It is not evidence of an incorrect password. Check the active local DNS service or VPN DNS configuration and use a working network-approved resolver. Do not hardcode a DNS server in the application, disable TLS certificate validation, or broaden the Atlas allowlist to fix a DNS lookup failure.

Atlas documents Windows SRV diagnostics and DNS-related failures in its [connection troubleshooting guide](https://www.mongodb.com/docs/atlas/troubleshoot-connection/#connection-refused-using-srv-connection-string). After resolving DNS, restart the backend and require readiness 200; credentials or Atlas access rules may still need checking if a different error appears.

### Optional development DNS override
Node's SRV/TXT resolver uses c-ares and can behave differently from Windows name-resolution tools. In this environment, Windows adapters report non-loopback DNS addresses while a clean Node process reports `127.0.0.1`. No CodeCampus code or `NODE_OPTIONS` preload was setting it. This is consistent with c-ares falling back to loopback after failing to discover usable Windows DNS configuration; the exact native discovery failure is not confirmed. See [Node's DNS implementation notes](https://nodejs.org/docs/latest-v24.x/api/dns.html#implementation-considerations) and the [c-ares fallback implementation](https://github.com/c-ares/c-ares/blob/v1.34.6/src/lib/ares_init.c).

If the default resolver refuses SRV lookups, optionally add a working network-approved resolver list to `server/.env`. For example, if Google Public DNS is permitted on your network:

```env
DNS_SERVERS=8.8.8.8,8.8.4.4
```

Values must be IP literals, separated by commas; whitespace is allowed. Hostnames, URLs, port suffixes, and empty list items are rejected without printing their values. Keep this blank if your default DNS works, particularly on VPNs/private networks whose names require internal DNS.

Startup validates the setting, then calls `dns.setServers()` before starting the HTTP listener or connecting Mongoose. The setting affects Node's process-wide `dns.resolve*()` operations (including MongoDB SRV/TXT discovery), not Windows DNS settings or OS-backed `dns.lookup()`. It is ignored with a warning outside `NODE_ENV=development`. No DNS address is hardcoded in application source, and there is no automatic fallback to a public resolver.

Restart the backend after a change. To try an override for one terminal session without editing `.env`:

```powershell
$env:DNS_SERVERS = '8.8.8.8,8.8.4.4'
npm.cmd --prefix server run dev
# After stopping the server, remove the terminal override:
Remove-Item Env:DNS_SERVERS
```

Shell variables take precedence over `.env`; remove a previous shell override before expecting an edited file to take effect. TLS certificate validation, database authentication, Atlas IP rules, and the MongoDB URI remain unchanged. Require a real connection-success log and readiness HTTP 200 to verify the result.

## Run locally
Open two terminals from the project root.

Backend:

```powershell
npm.cmd --prefix server run dev
```

Frontend:

```powershell
npm.cmd --prefix client run dev
```

Open **http://localhost:5173**. The status indicator calls the real backend, times out after five seconds, checks again 30 seconds after each completed check, and offers retry after failure. It measures HTTP availability, not MongoDB readiness.

The dev server binds locally and requires port 5173; it will not silently change ports. Use `http://localhost:5173` in the browser to match the configured CORS origin. If you intentionally browse via `127.0.0.1`, update `CORS_ORIGIN` to that exact origin.

Production-mode backend (requires a configured database URI):

```powershell
$env:NODE_ENV = 'production'
npm.cmd --prefix server start
```

Clear that terminal override afterwards with `Remove-Item Env:NODE_ENV`. `start` does not force production; `NODE_ENV` controls it.

Build and preview the client against the local HTTP API:

```powershell
npm.cmd --prefix client run build:preview
npm.cmd --prefix client run preview
```

Preview uses port 4173. To call the API from preview, set `CORS_ORIGIN=http://localhost:4173` and restart the backend. Restore 5173 for development. The explicit preview artifact is restricted to loopback and is for local testing only. For release verification, build with an explicit secure value and serve the result over HTTPS with the approved API routing.

```powershell
$env:VITE_API_BASE_URL = '/api/v1'
npm.cmd --prefix client run build
Remove-Item Env:VITE_API_BASE_URL
```

### Provision privileged accounts locally

Run either command in a real interactive PowerShell or Windows Terminal tab after configuring `server/.env` and confirming database readiness.

```powershell
npm.cmd --prefix server run provision-user -- coordinator
npm.cmd --prefix server run provision-user -- admin
```

Enter the full name and an unused email, then type and confirm the password at the hidden prompts. The script validates the account, uses the same bcrypt and email uniqueness rules as registration, and refuses an existing email. Sign in on the same login page as students. Use a different email for each role.

### Validate and seed the starter library

The 30 original starter problems include 15 easy, 12 medium, and 3 hard problems. Each has two public samples, five private fixtures, and a Java starter. The offline check validates metadata, fixture constraints and expected output for every case. It also compares four reference algorithms with brute-force implementations on small deterministic randomized inputs.

```powershell
npm.cmd --prefix server run validate:problems
npm.cmd --prefix server run seed:problems -- --dry-run
# Optional compilation check with a JDK on PATH
npm.cmd --prefix server run validate:problems -- --check-java
```

After reviewing the dataset, choose the email of an existing active administrator on the database configured in `server/.env`. Run the seed explicitly:

```powershell
$CodeCampusAdminEmail = Read-Host 'Existing administrator email'
npm.cmd --prefix server run seed:problems -- --admin-email $CodeCampusAdminEmail
```

Each insert publishes the starter and its cases in one MongoDB transaction. The report classifies records as inserted, skipped, conflicting, or failed. Re-run the command after an interruption. Existing seed identifiers are skipped, including problems edited or archived by administrators. A slug conflict with an unrelated draft is reported, and the other compatible entries continue. Run against Atlas or a replica set that supports MongoDB transactions.

The dataset and reference algorithms live under `server/scripts/data/`. Anyone with repository access can inspect those starter fixtures. Keep production hidden cases out of a public source repository.

## Test the API
Browser or PowerShell:

```powershell
Invoke-RestMethod http://localhost:5000/api/v1/health
```

Expected HTTP 200 JSON:

```json
{ "success": true, "message": "CodeCampus API is running" }
```

Readiness: **http://localhost:5000/api/v1/health/ready**. It returns 200 only when Mongoose is connected, otherwise 503 with `Database is unavailable`. PowerShell may treat 503 as an exception; Postman displays its body directly.

### Postman
1. In Postman, choose **Import** and select `postman/CodeCampus.postman_collection.json` and `postman/CodeCampus.local.postman_environment.json`.
2. Select the **CodeCampus Local** environment. Its `baseUrl` is `http://localhost:5000` (no `/api/v1` suffix).
3. Start Express and send **Health check**. Open **Test Results** to inspect status/body/cache checks.
4. Send **Database readiness**. A 503 is expected before Atlas is configured. Tests validate the correct body for either documented status; passing 503 checks do not verify connectivity.
5. After supplying Atlas credentials and restarting, send readiness again and require a real 200 response to finish the database integration check.
6. Open the imported environment in Postman Desktop. Keep `frontendOrigin` equal to the backend's `CORS_ORIGIN`. Set `studentEmail` to a fresh test address and enter `studentPassword` in the local value only. The optional `coordinatorEmail`/`coordinatorPassword` and `adminEmail`/`adminPassword` are for accounts you provisioned. Keep the shared values blank for passwords and `accessToken`, and use the original blank template when sharing or exporting. [Postman environment variables](https://learning.postman.com/docs/use/send-requests/variables/environment-variables)
7. In **Authentication**, run **Register student**, **Duplicate registration**, **Invalid registration**, **Attempted privileged public registration**, **Invalid login**, and **Unauthorized request**. Then run **Login student**, **Get current user**, **Student dashboard access**, **Forbidden role access**, **Refresh access token**, and **Logout**. Login and refresh update the local `accessToken` variable. Leave Postman's cookie jar enabled for `codecampus_refresh`; the collection supplies `Origin`.
8. If you provisioned privileged test accounts, run **Login coordinator** then **Coordinator dashboard access** and **Logout**. Run **Login admin** then **Administrator dashboard access** and **Logout**. Use fresh emails when repeating the registration sequence.

#### Problem collection order

1. Run **Login student**, **Login coordinator**, and **Login admin** using the local environment values for existing test accounts. For this sequence, run **Logout** at the end. Each login fills its own role token, while the cookie jar follows the latest login.
2. In **Administrator Problems**, run **Create synthetic draft**, **Read administrator problem details**, and **Reject incomplete publication**. The draft request captures its ID and slug. In **Problem Authorization Tests**, run **Draft is hidden from students**.
3. Run **Complete draft content**, then the requests in **Administrator Test Cases** from top to bottom. They create two samples and three hidden cases, update a sample, then delete a disposable case. Confirm the administrator sees both visibilities.
4. Run **Preview draft sample data** and **Publish ready problem**. Run **Problem Library** and **Published response excludes private cases**. Check student and coordinator denials and **Anonymous access is rejected**.
5. Run **Unpublish problem**, then **Draft is hidden from students**. Run **Archive problem**, **Archived problem is hidden from students**, and **Restore archived problem as draft**. Run the draft visibility request once more. Archive the synthetic draft if you want to retain it without listing it among active drafts.

No environment secrets are included. Collection export syntax/structure is validated with:

```powershell
node scripts/validate-postman.mjs
```

## Automated checks
```powershell
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run lint
$env:VITE_API_BASE_URL = '/api/v1'
npm.cmd --prefix client run build
Remove-Item Env:VITE_API_BASE_URL
npm.cmd --prefix server run validate:problems
node scripts/validate-postman.mjs
```

Backend tests cover validation, auth, case serialization, fixtures, analytics, revision, placement tracks and planning. MongoDB integration suites skip when `CODECAMPUS_TEST_MONGO_PORT` is unset or empty. Start a disposable local MongoDB replica set and use its primary's port to include them. Each suite creates and removes its own test database. [Exact integration test conditions](docs/ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites) · [Placement API tests](docs/PLACEMENT_TRACKS.md#testing) · [Planner tests](docs/STUDY_PLANNER.md#api-inventory-and-verification)

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27183'
npm.cmd --prefix server test
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
```

Client tests use Node's test runner and Vite's JSX loading for rendering checks. See [verification evidence](docs/PROGRESS.md).

## Verify student analytics

Phase 5 passed the final audit on an isolated MongoDB replica set. The production dashboard, authenticated analytics endpoints, and simulated Java judge flow were verified before merge. [Final audit and remaining checks](docs/PROGRESS.md#phase-5-final-audit--milestone-58)

Start the API and client using [Run locally](#run-locally). Sign in as a student and open `/student/dashboard`. With a populated published catalog, a fresh account should show Easy suggestions, empty history, and unavailable accuracy and readiness. The dashboard works with execution disabled. To exercise assessed topics and trends without provider calls, use the isolated fixtures and the [manual verification guide](docs/ANALYTICS_METHODOLOGY.md#manual-verification).

In Postman, sign in as a student and a coordinator, then open **Phase 5 • Student Analytics**. For the empty-state request, first sign in as a freshly registered account using **Sign in as a second student** in **Execution Authorization Tests**. The analytics requests are read-only.

The [weakness assessment fixtures](docs/ANALYTICS_METHODOLOGY.md#verify-weakness-assessment-scenarios-in-postman) exercise six assessment and authorization scenarios with synthetic accounts on disposable MongoDB. Follow the [isolated integration test setup](docs/ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites) to include the problem, judge, and analytics suites in a backend run.

## Understand the backend request flow
`index.js` loads settings and starts the server. `app.js` installs middleware. Helmet adds headers; CORS controls which browser origin can read responses; JSON middleware parses bounded request bodies. A route chooses a controller. The health controller returns an `ApiResponse`; readiness reads the real connection state. Unknown routes and thrown errors reach the central error middleware, which returns a safe JSON response.

Problem controllers call services for lifecycle rules and Mongoose models for storage. Authentication establishes identity, authorization checks the current database role, and response serializers select fields for that request.

### Important files and concepts
| File or folder | What to understand |
| --- | --- |
| `AGENTS.md`, `docs/` | Project rules, approved scope, future requirements, and evidence that survives a new development session |
| `server/src/index.js` | The entry point: load settings, optionally configure development DNS, start HTTP, connect MongoDB, and handle shutdown |
| `server/src/app.js` | Middleware and routes without startup side effects, making HTTP behavior independently testable |
| `server/src/config/env.js`, `database.js`, `dns.js` | Validate settings, manage the real database connection, and apply only an explicitly configured development resolver |
| `server/src/routes/health.routes.js`, `controllers/health.controller.js` | A route maps a URL to a controller; a controller decides the HTTP response |
| `server/src/utils/`, `middleware/errorHandler.js` | Shared response/error formats, async error forwarding, and sanitized diagnostics |
| `client/src/main.jsx`, `App.jsx`, `layouts/AppLayout.jsx` | React startup, client-side routing, and the shared page shell |
| `client/src/services/api.js`, `hooks/useApiStatus.js`, `components/ApiStatus.jsx` | Axios makes the request; the hook manages state/timers/cancellation; the component displays the actual result |
| `server/tests/`, `postman/` | Repeatable automated checks and interactive API requests; a mocked database state is distinct from a real connection |
| `client/package-lock.json`, `server/package-lock.json` | Exact dependency versions for reproducible `npm ci` installations |

Middleware is code a request passes through before its controller. A promise represents a result that arrives later, such as a database connection. React state updates what the user sees; effects manage external work such as HTTP calls and must clean up timers and requests. Environment variables separate machine-specific settings from source, but only server variables are private. A health check proves HTTP is alive; readiness proves the database connection is available. CORS is a browser policy, not authentication or authorization.

## Understand the account flow

- A **Mongoose schema** defines which fields MongoDB documents are expected to have. `user.model.js` defines users and their unique emails. `refreshSession.model.js` records one login session per device or browser login.
- **bcrypt** turns the password into a salted hash. Registration checks input through Zod, then `auth.service.js` hashes and stores it. Login looks up the normalized email and uses `bcrypt.compare` to check the submitted password against the stored hash.
- A **JWT** has a header, payload, and signature. `token.service.js` creates a short-lived **access token**, which the browser sends as a Bearer header. The independently signed **refresh token** lets the browser obtain fresh access when its session is still active. Its HttpOnly cookie is sent by the browser and hidden from JavaScript.
- **Authentication** answers who is making the request. `authenticate.js` verifies the token and loads the active user. **Authorization** answers whether the user can open the requested resource. `authorizeRoles.js` enforces access using the current database role.
- Express **middleware** runs between the incoming request and its handler. `validateRequest.js` uses **Zod** to reject invalid input and pass typed, normalized fields to `auth.controller.js`. The controller calls the service and returns the public user or sets a cookie.
- **React Context** gives routes and the header access to the active user. `AuthProvider.jsx` keeps the access token in memory and restores the session from the cookie on page reload. The **Axios interceptors** in `api.js` attach the access token and can refresh and retry a protected request once. `AuthRoutes.jsx` sends signed-out visitors to login and directs signed-in visitors to the right dashboard.

Follow the request step by step in the [registration, login, protected access, and refresh diagrams](docs/ARCHITECTURE.md#authentication-and-authorization).

## Understand the problem flow

1. **Create a draft.** `AdminProblemPages.jsx` opens a controlled React form in `AdminProblemForms.jsx`. The form keeps values in component state and sends them through the existing Axios client. `problem.routes.js` checks the admin role and validates the payload, and `problem.controller.js` returns the new draft. `problem.service.js` reserves a display number with an atomic counter and writes the Problem document. MongoDB's unique indexes enforce number and slug uniqueness.
2. **Manage test cases.** `testCase.model.js` uses a MongoDB ObjectId reference to connect each case to its Problem. Create, read, update, and delete operations use a nested REST resource, `/admin/problems/:problemId/test-cases`. The service filters by both parent ID and child ID for updates and deletes. The unique case-order index also groups lookup keys by parent.
3. **Publish.** `problem.service.js` checks the content and case counts inside the transaction that moves the problem from draft to published. The API calculates the checklist shown by the editor. Unpublishing or restoring makes the problem editable again. Archiving retains the database record.
4. **Browse.** `App.jsx` combines dynamic routes with the existing role guards. `ProblemsPage.jsx` saves filters in the URL, waits briefly after typing, then requests one page through `problemService.js`. The database filter limits the result to published problems and matching fields. Sorting orders records and a stable number breaks ties. Pagination returns a bounded table plus metadata for Previous and Next.
5. **Open a problem.** The slug in `/problems/:slug` tells `ProblemDetailsPage.jsx` which API record to fetch. The service fetches the problem and only sample cases. `problemSerializer.js` allows only the fields displayed by the public problem view. Admin-only screens use separate responses, and sign-out removes them from component state.
6. **Load the starter data.** The seed script checks every fixture before writing. Its stable seed identifiers make re-running it idempotent. The first successful transaction inserts a problem and its cases. Later runs skip that identifier and preserve administrator edits.

## Manual browser verification

1. Start the server and frontend. Check readiness for `200` and look for **API online** in the browser.
2. Open `/student/dashboard` while signed out and confirm the login screen appears. Register a new student through **Get started**. Test mismatched confirmation and duplicate email first or in a separate attempt.
3. Submit an incorrect password. Then use the correct password and confirm the student dashboard displays your profile.
4. Reload the dashboard. Open `/admin/dashboard` or `/coordinator/dashboard` as the student and confirm **Access denied**. Use **Back to my dashboard**.
5. Choose **Sign out**, reload, and revisit the dashboard to confirm it redirects to login. Repeat login for your locally provisioned coordinator and administrator accounts and confirm each sees only its own dashboard.
6. Import and run the Postman requests above using separate test credentials. Do not export the populated local environment.

### Phase 3 checklist

1. Sign in as a student and open **Browse problems**. With seed data loaded, search for a title fragment. Combine difficulty and topic filters, try a no-match search, then clear the filters.
2. Use **Next** and **Previous**. Open a problem and verify the statement, sample I/O, copy feedback, and Java preview. Use **Back to problem library** and confirm the original query returns.
3. Sign in as an admin. Create a title-only draft, then try to publish it from **Manage problems**. Confirm the validation message lists missing requirements.
4. Edit the draft and complete its metadata. Add two samples and three hidden cases. Edit one case's order, preserve multiline input, and check **Preview** displays samples only.
5. Publish the problem and find it as a student or coordinator. Confirm the details show neither hidden cases nor authoring metadata. Visit an admin test-case URL from each reader account and confirm access is denied.
6. Unpublish, archive, and restore the problem. Check that it returns to draft, becomes editable, and disappears from the reader list whenever unpublished or archived.
7. Sign out from the administrator's test-case screen. Verify the private case content disappears. Run the [Postman problem sequence](#problem-collection-order) and confirm the role and hidden-case checks pass.

## Phase 3 Git commit

Include source code, tests, documentation, `.env.example` templates, Postman exports, `.gitignore`, and both package lockfiles. Real `.env` files, `node_modules`, builds, logs, private key/credential files, and temporary QA/audit artifacts are excluded. Do not use `git add -f` for ignored files.

After manual verification, review the changes from the project root before committing.

```powershell
git status --short
git add -- AGENTS.md README.md client server docs postman scripts
git diff --cached --check
git diff --cached --stat
git diff --cached
# Only after reviewing the staged contents:
git commit -m "feat: add Phase 3 problem library and test case management"
```

Check that the staged diff excludes private environment files and credentials before committing.

## Security and troubleshooting
- Never commit `.env`, tokens, private keys, or connection strings. Never execute student source code on Express.
- Health online + readiness 503: HTTP works; the database does not. Check Atlas user credentials, IP allowlist, DNS, and cluster availability.
- Frontend unavailable indicator: check backend startup, `VITE_API_BASE_URL`, and browser origin/CORS. No fake fallback is used.
- Port already in use: stop the existing listener or deliberately update ports and both environment values.
- `npm.ps1` blocked: use `npm.cmd`; do not relax machine security policy.
- Login, refresh, and logout require an exact frontend `Origin`. Keep host names consistent between the browser and API URLs so same-site cookies work.
- Review [session behavior and production hardening](docs/ARCHITECTURE.md#browser-session-and-deployment-boundaries) before deployment.
