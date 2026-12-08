# CodeCampus

A college-focused coding judge and placement preparation platform, built step by step with the MERN stack.

## The problem
Students often spread DSA practice, revision, mock assessments, and placement preparation across unrelated tools. Practice counts alone do not explain what to improve next. Placement coordinators also need an accurate view of preparation within their own college.

CodeCampus aims to connect those activities: coding practice → evidence about weak topics → deliberate revision → placement-style assessments. The readiness indicator will describe practice evidence, not predict employment.

## Current release
**Phase 1 — Project Foundation is complete and finalized as of December 8, 2026.** Automated checks pass, a real Atlas connection and readiness HTTP 200 are verified, and the user has confirmed successful Postman import/request testing and the frontend's real `API online` status. Each installation still requires private Atlas configuration; this environment uses the optional development DNS override. See the acceptance evidence in [PROGRESS.md](docs/PROGRESS.md). Phase 2 has not started and requires explicit approval.

Available now: responsive dark landing page and roadmap, real backend health indicator, Express security/error foundation, Mongoose configuration, separate database readiness, automated tests, and Postman exports.

Planned, not implemented: student/coordinator/admin accounts; JWT and bcrypt; filtered problem library; Monaco editor; isolated Judge0 execution (Java first); sample/hidden grading; submission history; DSA weakness analysis; spaced revision; company-style tracks; assessment simulator; college contests; coordinator dashboard; analytics; preparation readiness indicator.

See [project requirements](docs/PROJECT_SPEC.md), [architecture](docs/ARCHITECTURE.md), [proposed collections](docs/DATABASE_SCHEMA.md), [API contracts](docs/API_SPEC.md), and [actual progress](docs/PROGRESS.md). Phase 2 requires approval.

## Technology
Frontend: React, Vite, JavaScript, Tailwind CSS v4 with its Vite plugin, React Router, Axios, and Lucide React.

Backend: Node.js 24, Express 5, ES modules, MongoDB Atlas, Mongoose, dotenv, Zod, Helmet, and CORS. Tests: Vitest and Supertest; manual API exploration: Postman. JWT, bcrypt, Monaco, Judge0, and Recharts are reserved for their future phases and are not installed prematurely.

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
```

| Setting | Meaning |
| --- | --- |
| `PORT` | HTTP port, 1–65535 |
| `MONGODB_URI` | Your private MongoDB URI; blank permits development without database access |
| `CORS_ORIGIN` | One allowed frontend origin, without a path or trailing slash |
| `NODE_ENV` | `development`, `test`, or `production`; production requires a MongoDB URI |
| `DNS_SERVERS` | Optional comma-separated IPv4/IPv6 resolver addresses; applied only in development; blank preserves Node defaults |

`client/.env` contains public configuration only:

```env
VITE_API_BASE_URL=http://localhost:5000/api/v1
```

Every `VITE_` value is visible to users. Never put Atlas credentials, JWT secrets, or Judge0 keys there. Restart Vite after environment changes. Frontend production builds bake this URL into their assets.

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

Build and preview the client:

```powershell
npm.cmd --prefix client run build
npm.cmd --prefix client run preview
```

Preview uses port 4173. To call the API from preview, set `CORS_ORIGIN=http://localhost:4173` and restart the backend. Restore 5173 for development. Deployment, TLS, SPA routing rewrites, and production token design belong to later phases.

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

No environment secrets are included. Collection export syntax/structure is validated with:

```powershell
node scripts/validate-postman.mjs
```

## Automated checks
```powershell
npm.cmd --prefix server test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
node scripts/validate-postman.mjs
```

Backend tests cover liveness, disconnected/simulated connected readiness, CORS, security headers, malformed/oversized bodies, 404, async errors, sanitized production errors, environment validation, and optional development-only DNS behavior. They do not need Atlas and do not prove a real connection.

Final verification on December 8, 2026: **56 backend tests across six files passed**, frontend lint and production build passed, and Postman export/script validation passed. Fresh npm audits reported **zero known vulnerabilities** in both package dependency trees. Live health/readiness returned 200; a separate fresh server process also connected to the real Atlas database using the existing `.env` without modifying it. The user separately confirmed Postman desktop import and requests, frontend startup, and `API online`.

Review found and fixed one configuration edge case: malformed `CORS_ORIGIN` values now produce the intended sanitized field-level startup error instead of a raw URL parsing exception. No features, frontend design, authentication, or architecture were added during finalization. There are no incomplete Phase 1 acceptance criteria. The underlying native Node DNS-discovery issue remains an environment limitation with a tested development workaround; production deployment is outside this phase.

## Understand the backend request flow
`index.js` loads settings and starts the server. `app.js` installs middleware. Helmet adds headers; CORS controls which browser origin can read responses; JSON middleware parses bounded request bodies. A route chooses a controller. The health controller returns an `ApiResponse`; readiness reads the real connection state. Unknown routes and thrown errors reach the central error middleware, which returns a safe JSON response.

Future controllers will call services for business rules and Mongoose models for data. Authentication establishes identity; authorization decides whether that identity may access a record. Neither is implemented yet.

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

## First Git commit — manual review only
The repository has no commits. Finalization did not stage or commit files. Commit candidates were reviewed against `.gitignore` and scanned for recognizable credential patterns and matches to private local database credentials; no findings were detected. The frontend build was also checked for those credentials. This is a focused review, not a guarantee against every possible secret format.

Include source code, tests, documentation, `.env.example` templates, Postman exports, `.gitignore`, and both package lockfiles. Real `.env` files, `node_modules`, builds, logs, private key/credential files, and temporary QA/audit artifacts are excluded. Do not use `git add -f` for ignored files.

When you choose to create the first commit, run these yourself from the project root:

```powershell
git status --short
git add -- .gitignore AGENTS.md README.md client server docs postman scripts
git diff --cached --check
git diff --cached --stat
git diff --cached
# Only after reviewing the staged contents:
git commit -m "chore: initialize CodeCampus Phase 1 foundation"
```

Check that the staged diff contains neither actual environment files nor credentials before the commit. If you later change files or configuration, rerun the checks above. Phase 2 still requires explicit approval.

## Security and troubleshooting
- Never commit `.env`, tokens, private keys, or connection strings. Never execute student source code on Express.
- Health online + readiness 503: HTTP works; the database does not. Check Atlas user credentials, IP allowlist, DNS, and cluster availability.
- Frontend unavailable indicator: check backend startup, `VITE_API_BASE_URL`, and browser origin/CORS. No fake fallback is used.
- Port already in use: stop the existing listener or deliberately update ports and both environment values.
- `npm.ps1` blocked: use `npm.cmd`; do not relax machine security policy.
- Future JWT, role, ownership, college-scope, hidden-test isolation, and abuse controls must be implemented and tested before protected modules launch.

## Before Phase 2
Understand HTTP status codes, middleware order, ES modules, promises/async errors, React state/effects, environment boundaries, CORS, MongoDB connection state, and the separation of authentication from authorization. Phase 2 will introduce JWTs and bcrypt with a reviewed session/token policy. It must not begin without approval.
