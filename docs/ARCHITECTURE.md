# CodeCampus architecture

## A modular MERN application
The client and server are separate packages in one repository. React draws the interface; Express handles HTTP; Mongoose communicates with MongoDB Atlas. Keeping one backend is simpler to learn, debug, and deploy than splitting the application into services.

```mermaid
flowchart LR
  Browser[React browser app] -->|Axios HTTP request| Route[Express route]
  Route --> Controller[Controller]
  Controller -->|Future business logic| Service[Service]
  Service -->|Future persistence| Model[Mongoose model]
  Model --> Atlas[(MongoDB Atlas)]
  Controller --> JSON[JSON response]
  JSON --> Browser
```

Health controllers do not need a service or model. Add those layers when actual business behavior needs them, not as pass-through boilerplate.

## Directory responsibilities
| Location | Responsibility |
| --- | --- |
| `client/src/components` | Reusable visual elements, including API status |
| `client/src/pages` | Route-level screens |
| `client/src/layouts` | Shared header, navigation, footer, and content outlet |
| `client/src/services` | HTTP client configuration and request functions |
| `client/src/hooks` | Reusable React behavior and request lifecycle |
| `client/src/context`, `utils` | Reserved for genuinely shared state/helpers |
| `server/src/config` | Environment validation and database connection |
| `server/src/routes`, `controllers` | URL dispatch and HTTP request/response handling |
| `server/src/middleware`, `utils` | Shared request handling, errors, responses, async wrapper |
| `server/src/models`, `services`, `validators`, `workers` | Reserved for later domain models, logic, inputs, and background judging |

## Backend startup and shutdown
1. `index.js` loads `server/.env` using a path relative to its own file, regardless of the shell's working directory.
2. Zod validates configuration. Invalid fields stop startup; logs name fields without printing their values.
   An optional `DNS_SERVERS` list is validated as IP literals. In development only, `configureDns()` applies it through `node:dns` before the listener or MongoDB connection starts. Blank settings make no resolver changes; production/test ignore a configured list. This process-only override does not change OS-backed lookup, Windows settings, TLS, or authentication.
3. `createApp()` configures Express. It does not start a listener or connect to the database, so Supertest can test it independently.
4. The HTTP listener starts, then Mongoose attempts a connection with a five-second server-selection timeout.
5. Blank development URI produces a warning. A failed connection leaves HTTP alive and readiness unavailable. Correct an initial connection failure and restart. Mongoose can reconnect after losing a previously established connection.
6. Shutdown signals close HTTP, then MongoDB, with a ten-second upper bound. Port conflicts produce a useful error.

Production requires `MONGODB_URI`, but HTTP liveness still does not imply database readiness. A future deployment must use readiness for database-dependent traffic and monitor failures.

In development only, connection failures include a sanitized `{ name, message, code }` summary and selected nested cause summaries when present. URI text, encoded/decoded credentials, hosts, database names, query values, and recognized environment secrets are masked. No raw Error, stack, or topology object is logged. Production and test modes retain generic messages. The validated startup mode is passed explicitly so the development default works even when `NODE_ENV` is absent from the file.

## Request and error flow
Helmet sets security headers → CORS sets the permitted browser origin → Express parses JSON up to 100kb → route → controller → JSON response.

Unknown routes become JSON 404 errors. Failed async handlers call `next(error)` through `asyncHandler`. The central handler maps safe errors to HTTP statuses and response bodies; unexpected exceptions become generic 500 errors. HTTP errors never return or print raw exception contents or stacks. The separate database logger provides only the selected sanitized development fields described above.

Express 5 already forwards promise rejections from async route handlers. The small `asyncHandler` is included as requested and provides an explicit reusable error boundary. Do not add duplicate response handling inside controllers.

## Liveness versus readiness
- `GET /api/v1/health`: Can this HTTP application respond? It does not query MongoDB.
- `GET /api/v1/health/ready`: Is Mongoose currently connected? Returns 503 while disconnected, connecting, or disconnecting.
- Both use `Cache-Control: no-store` so a cached response cannot imply a fresh check.
- The client indicator checks API liveness only. It is never a database connection badge.

## Frontend flow
React Router chooses a page inside the shared layout. The status hook calls the Axios health service on mount and 30 seconds after each completed check. Requests time out after five seconds. Cleanup aborts in-flight requests and removes timers; manual retry starts a new check.

`VITE_API_BASE_URL` is public browser configuration. Server secrets must never use `VITE_` names. Requests go directly to the backend; there is no fake adapter or development-only health stub. CORS permits the configured frontend origin. CORS is a browser policy, not authentication or server-to-server access control.

## Future trust boundaries (not implemented)
JWT verification authenticates an identity; role checks authorize an action; ownership and college scope restrict the actual record. A hidden navigation item does not enforce any of those protections.

```mermaid
flowchart LR
  Student --> API[Authorized submission API]
  API --> Store[(Submission and job state)]
  Store --> Worker[Future judging worker]
  Worker --> Judge[Isolated Judge0 service]
  Judge --> Worker
  Worker --> Store
  Store --> Safe[Student-safe result serializer]
  Safe --> Student
```

Never compile or execute Java on Express. Future judging needs resource limits, bounded outputs, provider timeouts, retry/idempotency rules, explicit runtime versions, and safe verdict mapping. Hidden test inputs and expected answers stay in restricted storage and never enter public serializers. Choose a durable job mechanism during Phase 4 rather than installing an unused queue now.
