# CodeCampus architecture

## A modular MERN application
The client and server are separate packages in one repository. React draws the interface; Express handles HTTP; Mongoose communicates with MongoDB Atlas. Keeping one backend is simpler to learn, debug, and deploy than splitting the application into services.

```mermaid
flowchart LR
  Browser[React browser app] -->|Axios HTTP request| Route[Express route]
  Route --> Controller[Controller]
  Controller -->|Authentication logic| Service[Service]
  Service -->|Read or write| Model[Mongoose model]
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
| `client/src/context`, `utils` | In-memory authentication and small shared helpers |
| `server/src/config` | Environment validation and database connection |
| `server/src/routes`, `controllers` | URL dispatch and HTTP request/response handling |
| `server/src/middleware`, `utils` | Shared request handling, errors, responses, async wrapper |
| `server/src/models`, `services`, `validators` | Authentication persistence, session logic, and request schemas |
| `server/src/workers` | Reserved for future background judging |

## Backend startup and shutdown
1. `index.js` loads `server/.env` using a path relative to its own file, regardless of the shell's working directory.
2. Zod validates configuration including two independent JWT signing keys. Invalid fields stop startup and logs name the fields.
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

## Authentication and authorization

`app.js` mounts the auth and dashboard routes. `validateRequest.js` runs strict Zod schemas before controllers use input. `auth.controller.js` translates service results into the existing JSON envelope and writes the refresh cookie. The service owns bcrypt, token issuance, session rotation, and persistence. `publicUser()` in `user.model.js` picks the fields every auth response may expose.

The access JWT includes a type, subject (user ID), issuer, audience, issuance time, expiration, and unique token ID. Refresh JWTs also carry a session family ID. The server requires HS256, the correct secret for each type, matching issuer and audience, and a valid expiration. Tokens are signed and their claims are readable. The API reloads the current active user on each protected request, so role changes take effect independent of token age.

### Registration

The optional college picker searches a bundled AISHE directory with 71,465 colleges, universities, and standalone institutions across India. The browser downloads the compressed snapshot on the first search and filters it locally. Registration submits the selected institution name or a manually entered name as the existing `college` profile field.

The snapshot uses the names, districts, states, and institution codes from three JSON exports in the [AISHE data mirror](https://github.com/arpitagarwala/indian-institutions-data/tree/1157a585fd330afd71406dfb39d6f532589b9d2a/data/json). The upstream source is the Ministry of Education’s [AISHE Higher Education Institution Directory](https://dashboard.aishe.gov.in/). To refresh the bundled asset, download the mirror’s `colleges.json`, `universities.json`, and `standalones.json` into one directory and run `node scripts/build-college-directory.mjs path-to-downloads` from the project root. The mirror’s MIT notice is in `client/public/licenses/indian-institutions-data.txt`.

```mermaid
sequenceDiagram
  participant Browser
  participant Route as Express route and Zod
  participant Auth as Auth service
  participant DB as MongoDB
  Browser->>Route: POST /auth/register with profile and password
  Route->>Auth: Validated and normalized fields
  Auth->>DB: Check email availability
  Note over Auth: bcrypt hashes the password
  Auth->>DB: Insert student with hash under unique email index
  Auth-->>Route: Public user
  Route-->>Browser: 201 and user profile
```

### Login

```mermaid
sequenceDiagram
  participant Browser
  participant HTTP as Origin, rate limit, Zod, controller
  participant Auth as Auth service
  participant DB as MongoDB
  Browser->>HTTP: POST /auth/login with email and password
  HTTP->>Auth: Validated credentials
  Auth->>DB: Find user and password hash
  Note over Auth: bcrypt verifies password and service checks active status
  Auth->>DB: Update lastLoginAt and create session with refresh hash
  Auth-->>HTTP: Public profile and signed tokens
  HTTP-->>Browser: 200 with access JWT in JSON and refresh JWT in HttpOnly cookie
```

### Protected access

```mermaid
sequenceDiagram
  participant Axios
  participant Auth as authenticate middleware
  participant DB as MongoDB
  participant Role as authorizeRoles middleware
  Axios->>Auth: GET dashboard with Bearer access JWT
  Note over Auth: Verify signature and claims
  Auth->>DB: Look up active user by JWT subject
  DB-->>Auth: Current user and role
  Auth->>Role: Attach allowlisted profile
  Role-->>Axios: 200 via dashboard handler, or 403 for wrong role
```

### Refresh

```mermaid
sequenceDiagram
  participant Browser
  participant HTTP as Trusted Origin and controller
  participant Auth as Auth service
  participant DB as MongoDB
  Browser->>HTTP: POST /auth/refresh with browser cookie
  HTTP->>Auth: Refresh JWT
  Note over Auth: Verify refresh claims and check active user
  Auth->>DB: Replace ID and hash only if both still match active family
  alt Current token matches
    DB-->>Auth: Atomic update succeeds
    Auth-->>Browser: 200 with new access JWT and rotated cookie
  else Previously rotated token is presented
    Auth->>DB: Mark the affected family revoked
    Auth-->>Browser: 401
  end
```

Phase 2 uses one MongoDB document per login family. Filtering the update on the old token ID and hash means only one simultaneous request can rotate it. A second use of the same still-valid signed token revokes that family, including the successor issued to the winner. Other sessions remain independent. Rotation retains the original expiry, so a session lasts up to seven days by default from login. A lost successful refresh response can require signing in again because the browser may hold the old cookie. [MongoDB single-document atomicity](https://www.mongodb.com/docs/manual/core/write-operations-atomicity/)

Logout expires the cookie using its original path and attributes and revokes the family in MongoDB. Existing access tokens can still be used until their expiration for active users. If session revocation fails, the browser clears in-memory authentication and offers a retry while the server keeps the cookie available to retry revocation.

### Browser session and deployment boundaries

`AuthProvider.jsx` restores the session before sign-in, registration, or protected routes resolve. It stores the access JWT in React memory and exposes the user through Context. A separate protected Axios client attaches the Bearer token. On `401` it can share one refresh and retry once. A `403` goes directly to the caller. Public authentication and health requests use the original client, so their failures cannot recursively trigger refresh. Cookie mutations are queued in each tab and use Web Locks across tabs when available.

Login, refresh, and logout require the exact `CORS_ORIGIN` header. Origin checking blocks unwanted browser cookie mutations and complements credentialed CORS. An HTTP client outside the browser can supply the header, so the cookie or account credentials remain the authentication credential. The refresh cookie is host-only with `HttpOnly`, `SameSite=Lax`, and path `/api/v1/auth`. Production marks it `Secure`. Same-site HTTPS deployment, with accurate origin configuration, is the supported production topology. Cross-site cookies would require `SameSite=None`, HTTPS and `Secure`, explicit anti-CSRF design, and browser compatibility testing.

The limiter is a per-process IP counter, so production behind a proxy or multiple instances needs explicit trusted proxy configuration and shared abuse controls. Production review should also cover TLS, key storage and rotation, login monitoring, verified account recovery and email ownership, MFA for privileged users, and an explicit revocation policy if immediate access-token invalidation becomes necessary.

## Future trust boundaries

Ownership and verified college scope will restrict access to specific records. Route guards guide browser navigation. Server middleware and database queries enforce access.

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
