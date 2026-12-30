# CodeCampus architecture

## A modular MERN application
The client and server are separate packages in one repository. React draws the interface; Express handles HTTP; Mongoose communicates with MongoDB Atlas. Keeping one backend is simpler to learn, debug, and deploy than splitting the application into services.

```mermaid
flowchart LR
  Browser[React browser app] -->|Axios HTTP request| Route[Express route]
  Route --> Controller[Controller]
  Controller -->|Business rules| Service[Service]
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
| `server/src/models`, `services`, `validators` | Authentication and problem persistence, domain rules, and request schemas |
| `server/src/workers` | Background judge and adapter orchestration |

## Backend startup and shutdown
1. `index.js` loads `server/.env` relative to its own file for the default/development mode. An explicit test or production mode uses injected process configuration and never loads the development file.
2. Zod validates configuration including two independent JWT signing keys. Invalid fields stop startup and logs name the fields.
   An optional `DNS_SERVERS` list is validated as IP literals. In development only, `configureDns()` applies it through `node:dns` before the listener or MongoDB connection starts. Blank settings make no resolver changes; production/test ignore a configured list. This process-only override does not change OS-backed lookup, Windows settings, TLS, or authentication.
3. `createApp()` configures Express. It does not start a listener or connect to the database, so Supertest can test it independently.
4. The HTTP listener starts, then Mongoose attempts a connection with a five-second server-selection timeout.
5. Blank development URI produces a warning. A failed connection leaves HTTP alive and readiness unavailable. Correct an initial connection failure and restart. Mongoose can reconnect after losing a previously established connection.
6. After MongoDB connects, production verifies a writable replica-set primary. The entry process provisions collections and declared indexes additively before becoming ready. Enabled judge modes then start the worker if its configuration permits. On shutdown, readiness is withdrawn, the listener closes, and judge polling/outbound calls are cancelled. In-progress startup and worker settlement are awaited before disconnecting MongoDB. Shutdown has a ten-second upper bound. Port conflicts produce a useful error.

Production requires `MONGODB_URI` with validated TLS and an explicit HTTPS frontend origin. A production deployment must use readiness for database-dependent traffic and monitor failures. HTTP liveness is independent of database readiness.

In development only, connection failures include a sanitized `{ name, message, code }` summary and selected nested cause summaries when present. URI text, encoded/decoded credentials, hosts, database names, query values, and recognized environment secrets are masked. No raw Error, stack, or topology object is logged. Production and test modes retain generic messages. The validated startup mode is passed explicitly so the development default works even when `NODE_ENV` is absent from the file.

## Request and error flow
Helmet sets security headers → untrusted forwarding headers are discarded → versioned API no-store and exact-origin CORS → production HTTPS check (except health probes) → Express parses JSON up to 100kb → route → controller → JSON response. Explicit `TRUSTED_PROXY_IPS` permits only the directly connected trusted ingress to supply client IP and unambiguous HTTPS scheme; keep blank until the topology is verified. [Security guidance](SECURITY.md).

Unknown routes become JSON 404 errors. Failed async handlers call `next(error)` through `asyncHandler`. The central handler maps safe errors to HTTP statuses and response bodies; unexpected exceptions become generic 500 errors. HTTP errors never return or print raw exception contents or stacks. The separate database logger provides only the selected sanitized development fields described above.

Express 5 already forwards promise rejections from async route handlers. The small `asyncHandler` is included as requested and provides an explicit reusable error boundary. Do not add duplicate response handling inside controllers.

## Liveness versus readiness
- `GET /api/v1/health`: Can this HTTP application respond? It does not query MongoDB.
- `GET /api/v1/health/ready`: Is Mongoose connected and runtime index provisioning complete? Returns 503 while disconnected, connecting, provisioning or shutting down.
- Both use `Cache-Control: no-store` so a cached response cannot imply a fresh check.
- The client indicator checks API liveness only. It is never a database connection badge.

## Frontend flow
React Router chooses a page inside the shared layout. The status hook calls the Axios health service on mount and 30 seconds after each completed check. Requests time out after five seconds. Cleanup aborts in-flight requests and removes timers; manual retry starts a new check.

`VITE_API_BASE_URL` is the sole public browser configuration. Release builds fail on unexpected VITE_ variables. Requests use the configured API via same-origin ingress routing or an explicit HTTPS API origin. CORS permits the configured frontend origin. Authentication and role checks run independently on the server. See [production configuration](PRODUCTION_CONFIGURATION.md) and [operational runbook](OPERATIONS_RUNBOOK.md).

## Problem library and authoring

`problem.routes.js` reuses the authentication and role middleware. It validates bodies, queries, and path parameters before dispatching to `problem.controller.js`. The controller calls the problem and test-case services and returns the shared JSON envelope. The server's `problemTopics.js` owns the topic catalog. Clients fetch the catalog from `GET /problems/topics` and use its identifiers and labels for forms, filtering, and display.

### Draft creation and publication

```mermaid
flowchart TD
  Form[Administrator saves a draft] --> Validate[Zod checks authoring fields]
  Validate --> Allocate[Atomically reserve a problem number]
  Allocate --> Draft[Create draft with a unique slug]
  Draft --> Cases[Add sample and hidden cases]
  Cases --> Publish[Start publication transaction]
  Publish --> Parent[Change parent state inside transaction]
  Parent --> Check[Validate statement, metadata and counts in that transaction]
  Check -->|Requirements met| Commit[Commit published state]
  Check -->|Requirements missing| Abort[Roll back and return missing fields]
```

A problem starts as `draft`. Only a draft accepts content changes or case mutations. An admin can unpublish a published problem to draft and archive either a published problem or a draft. A restored problem always becomes draft. The latest successful publication time stays on the record through other state changes. The slug and problem number stay stable through every transition. When submissions arrive, they will need to reference a fixed problem version with the exact statement, limits, and test cases used for the verdict.

### Administrator case management

```mermaid
sequenceDiagram
  actor Admin as Administrator
  participant API as Admin test-case route
  participant Tx as MongoDB transaction
  Admin->>API: Add, edit, reorder or delete a case
  API->>API: Authenticate, check admin role and validate input
  API->>Tx: Write the parent only while its status is draft
  Tx->>Tx: Check child belongs to parent and write case
  Tx-->>API: Commit parent and case changes together
  API-->>Admin: Return the result
```

The transaction writes and increments the parent problem's internal revision before doing case work. Publication writes the same document before reading counts. MongoDB detects conflicting writes across requests and processes. If a case deletion commits first, publication evaluates the new counts. If publication commits first, the draft-only guard rejects the deletion. The driver retries transient transaction conflicts. This requires MongoDB Atlas or a compatible replica set. The integration suite uses a loopback replica set.

### Student browsing

```mermaid
flowchart LR
  Reader[Student or coordinator] --> Filters[React URL filters and pagination]
  Filters --> List[Authenticated list with published filter]
  List --> Summary[Lightweight summaries and pagination]
  Summary --> Detail[Open problem by slug]
  Detail --> Snapshot[Read published problem and sample cases in one snapshot]
  Snapshot --> Serializer[Project and serialize permitted fields]
  Serializer --> Page[Render statement and read-only Java starter]
```

`App.jsx` uses role-aware routes. `ProblemsPage.jsx` owns URL-driven filters and pagination. The search control waits 300 ms after typing, and changing a filter resets the page. `ProblemDetailsPage.jsx` reuses `ProblemContent.jsx` for the administrator's sample-only preview. `AdminProblemPages.jsx` uses common authoring and test-case forms. Page requests and pending mutations are canceled on unmount. The protected outlet unmounts on sign-out, role denial redirects out of the screen, and test-case state stays inside the admin pages.

The detail aggregation matches published status and projects only samples from `testCases` with a snapshot read. Admin preview relaxes the status check while retaining the sample filter. Explicit serializers shape all responses. Lists select summary fields and avoid case queries. Case visibility does not depend on client-side filtering. Search escapes user input and treats it as a literal substring, which may scan titles. At larger volumes, measure query plans and revisit substring search and deep offset pagination. Exact filters and the default sort are backed by the documented compound indexes. [MongoDB schema](DATABASE_SCHEMA.md)

### Java standard input and output

Each statement describes the token order and result, and its Java starter reads standard input in a default-package `Main` class. Print the requested values to stdout. The Phase 4 comparator normalizes CRLF, trims spaces and tabs at line ends, and ignores one final newline. Interior line breaks, case, and spaces matter. The authoring API stores original stream strings. Problem time and memory values remain reference metadata. The admin publication check recognizes the Java entry-point shape, while the offline validator compiles the supplied repository starters.

### Data handling for deployment

Phase 3 responses use `no-store`. Keep production hidden cases and reference material in restricted storage if the source becomes public. Repository seed files are readable to anyone with source access. Use authenticated transport, narrowly scoped database access, and restricted logs. Before deploying, review request quotas for library and admin endpoints, indexing under production traffic, database backups, and the session deployment boundaries below.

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

## Phase 4 judge and trust boundaries

`CodingWorkspace.jsx` lazy-loads Monaco and uses the protected Axios client for queue requests. Submission and run reads enforce the current student role and ownership in MongoDB queries. Polls wait for the previous request to finish, back off on temporary failures, and stop when the page leaves, the job finishes, or the status check reaches its eleven-minute deadline. A paused status check can resume by reading the same job ID.

Admission writes the queue gate and Problem record inside a MongoDB transaction to serialize credit, capacity, and revision decisions. A worker lease and fencing token authorize progress updates. The first outbound attempt is recorded as uncertain before it leaves the process. A timed-out or abandoned call is never retried automatically. Recent provider observations and the local ledger bound estimated usage. A single shared database and aligned configuration are required for coordinated processing.

Live student code runs through the provider adapter. The mock returns controlled data without compiling code. The worker compares bounded output even when JDoodle cannot attest to successful termination. It records grading method, comparison counts, execution verification evidence, and provider-reported metrics independently. A complete JDoodle suite with matching outputs earns a practice acceptance. A confirmed program failure or provider failure retains its original verdict. Progress groups qualifying submissions by owner and problem to count each practice solve once, alongside separate verified totals. The worker removes snapshots and excludes hidden execution output from public records. Later coordinator access requires verified college membership and college-scoped queries. [Detailed flows and provider limitations](JUDGE_SETUP.md)

## Phase 5 student analytics

The student dashboard uses two independently retryable GETs. The overview returns practice totals, difficulty, topics, readiness, and recommendations. The activity read returns calendar buckets, trends, verdicts, and up to eight recent submissions. React renders the protected dashboard using the existing Axios session and refresh handling. It loads Recharts only when a chart has data. Period controls slice the already-loaded 90-day response.

`/student/analytics/difficulty` and `/student/analytics/topics` expose the same breakdowns independently. `/student/analytics/recent-activity` limits the owner's indexed submission stream before projecting or classifying the rows. All three share the existing analytics role and rate guards. [API contracts and examples](API_SPEC.md#implemented-in-phase-5)

`studentAnalytics.routes.js` applies token authentication, the current student role, per-student throttling, and strict query schemas. Controllers pass the authenticated identity to `services/analytics/`. `queries.js` filters by owner and official execution type before grouping, projects only needed fields, and joins topic metadata using the problem ID. JavaScript constructs response shapes, calculates the versioned scores, and ranks recommendations using the published Java catalog.

The page has no analytics cache. Navigation back to the dashboard or returning to a visible dashboard tab reads current committed facts, and manual refresh retries both reads. The protected outlet remounts on account changes and aborts in-flight requests. Existing execution indexes support the owner query, while bounded projections and aggregate groups keep raw submission history out of Node.js. [Methodology and performance trade-offs](ANALYTICS_METHODOLOGY.md)

The initial dashboard load uses two analytics GETs. Selecting a trend window or metric uses data already in the browser. Each consolidated read makes three analytics database operations in parallel after its own authentication lookup. The overview fetches compact problem facts and the published catalog, and counts excluded infrastructure results. Activity aggregates dated attempts, first completions, and verdicts with recent data. The overview's infrastructure summary and the activity's verdict summary remain independently available when the other request fails. [Final measured checks](PROGRESS.md#phase-5-final-audit--milestone-58)

## Phase 6 architecture

Milestone 6.2 implements a recoverable revision initializer after the judge's existing verdict/credit transaction. Owner-scoped queries reuse Phase 5 eligibility and the existing execution indexes. The student's reconciliation POST batches historical successes, inserts missing schedules atomically by owner and problem, and conditionally advances the private User cursor after successful writes. [Implemented engine and verification](REVISION_ENGINE.md)

Milestone 6.3 adds append-only reviews in a transaction with the owned versioned schedule update. The student read APIs use indexed date windows, projected catalog availability joins, bounded candidates and a single optional Phase 5 topic breakdown. [Review architecture and verification](REVISION_REVIEWS.md)

Milestone 6.4 implements global administrator placement curricula with transactional problem reference validation, optimistic edit versions and explicit seeding. Milestone 6.5 implements published discovery, immutable enrollment snapshots, primary selection and derived progress. Enrollment coordinates with the track lifecycle in a transaction, and primary changes coordinate on the user document. Milestone 6.6 implements private versioned preferences and timezone cutovers, on-demand plan issuance, bounded candidate ranking, transactional refresh and authoritative daily progress. Plans retain their original UTC window and primary enrollment. An owner/date index, user calendar coordination and plan-version compare-and-set govern concurrent generation and refresh. Earned displaced references preserve evidence committed during a refresh. Milestone 6.7 integrates four protected lazy React routes and independent read-only dashboard summaries. Existing resource-hook cancellation and the user-keyed route guard protect account-scoped state, and the planner issues a POST only after a read returns a null plan. [Placement track implementation](PLACEMENT_TRACKS.md) · [Planner implementation](STUDY_PLANNER.md) · [Frontend architecture and workflows](PHASE_6_FRONTEND.md) · [Design and verification gates](PHASE_6_PLAN.md)

Milestone 6.8 verifies the 25 Phase 6 endpoints, database constraints and production React workflows with disposable replica-set databases. Phase 6 remains within the same Express process and MongoDB deployment, using demand-driven deterministic algorithms and existing submission evidence. The [final audit](PHASE_6_AUDIT.md) records dependency checks, observed database query plans, remaining storage and resource limits, and repeatable runtime checks.

## Milestone 7.2 institutional architecture

`institution.routes.js` applies shared authentication, role checks, strict schemas, no-store and per-account rate limits. Thin controllers translate service results into ApiResponse. The institution services validate scoped IDs and current relationships using a consistent read snapshot. Coordinator queries join only authorized institution/batch/student references. The student read path starts with the verified caller's relationship. The profile's college-name string has no membership significance.

```mermaid
flowchart TD
  A[Authenticated active actor] --> R[Role and strict input validation]
  R --> T[Snapshot transaction]
  T --> I[Write institution coordination counter for mutation]
  I --> M[Current approval and institution status]
  M --> U[Write user coordination for cross-institution caps]
  U --> V[Scoped resource and version checks]
  V --> W[Mutation with unique indexes]
  W --> L[Append safe audit event]
  L --> C[Commit both with majority writes]
  T --> Q[Scoped read and bounded projections]
```

The institution write serializes approvals, assignments, archivals and suspension across competing scoped operations. A cross-institution approval cap also serializes on the target User document. The transaction rechecks account/relationship state and returns generic errors on unauthorized IDs. Audit and mutation commit together; a failed audit insert rolls back the associated write. Unique MongoDB keys and version checks prevent duplicate or stale mutations. Effective batch membership joins the stored row with the original approved membership generation, active batch and active student account, leaving revoked or archived history retained. The five new collections are created/indexed explicitly before a mutation using the existing lazy index convention. Read queries do not create indexes or modify data. [Lifecycle, API and test guide](INSTITUTION_MANAGEMENT.md)

## Milestone 7.3 assessment authoring architecture

Coordinator and administrator assessment routes mount under the existing institution routers, preserving live account/role checks and shared per-account limits. Drafts use scoped institution transactions and version checks. Capacity preview uses a read snapshot and safe projections. Publication acquires the existing JudgeGate first, then institution coordination and sorted eligible user/problem coordination records. Problem parents contend with current problem publication and testcase revisions. In the same transaction, validate and deduplicate eligibility, capture and verify immutable snapshots, compare shared/per-user credit ledgers and workload, reserve the event envelope, insert frozen roster rows, set published version and append audit. Any failure aborts all writes.

The mock-only simulated event uses a provider-window keyed reservation held in the existing JudgeUsage balance. Each roster's holdRemaining is released conditionally and keeps historical identity intact. Cancellation, institution suspension, membership revocation, batch archive/removal and lazy closed/inactive hold recovery use the existing queue gate to prevent inverse locking or double release. Ordinary practice admissions account for these holds through existing remaining-credit calculations; the claim/admission paths recover bounded mock holds using the same gate. No assessment execution, provider switch or additional worker/scheduler is introduced. A separate live pilot must satisfy approval and provider-wide controls before publication. [Assessment management, capacity and verification](ASSESSMENT_MANAGEMENT.md)

## Milestone 7.4 assessment participation and execution

Student discovery is roster-scoped. Start and admission enter JudgeGate, write the institution and User coordination records, check the current approval generation and event state, then use the frozen roster/attempt and snapshot. Attempt deadlines are persisted and half-open; both validated server request receipt and transaction admission time must precede the deadline. Finish, cancellation, revocation and worker recovery materialize effective terminal states while leaving admitted jobs available for fenced settlement. Batch removal preserves a started attempt if institutional eligibility remains valid.

The existing persistent Execution queue stores an immutable assessmentContext and the exact published case suite. Admission transfers unallocated roster credits into the job without increasing aggregate reserved credits, increments the bounded per-problem counter and persistent shared rate bucket atomically, and uses existing idempotency/lease and provider accounting. Unused job reservations return to an active eligible roster or are released after closure. F-01 current/noncurrent hold rotation continues; indexed attempt recovery additionally handles zero-hold expired or inactive attempts. Mode/config fingerprint checks fail closed, and evaluation is simulated mock only. Ordinary execution and practice evidence use the null/absent assessment-context predicate. [Assessment participation and verification](ASSESSMENT_PARTICIPATION.md)

## Milestone 7.5 assessment results

Staff provisional results derive bounded evidence from the published event, frozen roster, effective attempts and owned official submission records in a scoped consistent read. The full-problem-v1 scoring policy awards frozen integer points once, classifies pending/incomplete/no-evidence/cancelled outcomes and ranks assessable rows by score and individual elapsed time with shared competition ranks. Rank is derived before filtering or pagination.

Explicit finalization acquires JudgeGate and then institution coordination, checks current staff authority and event version/closure, validates each immutable snapshot, materializes attempt closure and releases unallocated holds. The existing queue expiry settlement operates within the same transaction scoped to the event. Active jobs block finalization. Resolved evidence is scored once and immutable AssessmentResult rows, finalized metadata and the institutional audit event commit together. Any failure rolls back result creation and related transactional changes. Finalization and release replays return committed metadata. Student result access follows the frozen owner relationship and the configured release policy, while student leaderboards additionally require current approved eligibility and a completed attempt. Archived finalized events retain their result records. [Assessment results and verification](ASSESSMENT_RESULTS.md)

## Milestone 7.6 coordinator analytics

The coordinator institution router applies existing current-account, role, read-throttle and strict validation middleware. `services/analytics/coordinatorScope.js` resolves current approved student accounts and effective batch membership within the institution-scoped read snapshot; the dedicated controller only handles HTTP. `coordinatorPractice.js` reads compact per-owner/problem facts in 25-member chunks using existing Phase 5 grouping and scoring with a shared published catalog. The existing execution owner/type/date index is selected for the cohort query based on actual execution-plan evidence. Individual track progress reads owned enrollment and Phase 6 eligible completions without writing reconciliation or planner facts.

### Milestone 8.3 backend optimization

Student and coordinator analytics share request-local prepared catalog/topic data and resolve distinct historical problem references in bounded topic-only queries. Cohort work retains its scope-leading index and existing transaction/session. Revision overview obtains exact counts and bounded previews from one owner-scoped availability join; planner counts use the minimal availability projection. Enrollment listing uses the additional owner/date/ID index described in the schema. Worker settlement schedules an immediate claim without shifting the regular idle deadline after an empty wake. The existing gate, lease/fencing, quota and transaction boundaries remain in place. [Consolidated local verification and operational limits](MILESTONE_8_3_AUDIT.md) · [Performance and index runbook](BACKEND_PERFORMANCE.md).

`coordinatorAssessments.js` selects bounded published events by institution and UTC endAt, reads frozen roster tags and per-event owned attempts, immutable results and snapshot topic projections using existing indexes. Current membership cannot rewrite historical denominators; no live judge, score mutation, rank recalculation, cross-mode score combination, or per-student request fan-out occurs. Aggregation never enables disk spilling, and cohort, event, row and grouped-fact bounds explicitly fail excessive work rather than returning truncated totals. The service composes safe DTOs, privacy suppression and deterministic pages after totals. There are no schema/index changes, new infrastructure or frontend changes. [Analytics guide and measured bounds](COORDINATOR_ANALYTICS.md).

Focused remediation reuses `scoreAttempt` and the shared projected official-job evidence fields for closed provisional assessments, reading at most ten events and 3,000 jobs per chunk with existing assessment-context indexes. Effective in-progress state uses the existing roster inspection; finalized grades remain immutable and are checked against the exact frozen problem/snapshot identities and awarded evidence. Corrupt rows fail closed. Practice comparison suppresses reconstructable inputs. Event/batch summaries protect small complementary frozen tag-signature cells and small historical complements to current individual authorization; mode totals propagate event suppression, and sibling topic sums cannot reveal withheld topic comparisons. No new state, cache, score math, schema, endpoint or filter restriction is introduced. [Focused privacy methodology](COORDINATOR_ANALYTICS.md#complementary-disclosure-control-focused-remediation).

## Milestone 7.7 frontend

React Router lazily loads the student, coordinator and administrator Phase 7 pages behind the existing role guards. The account-keyed protected outlet and path-keyed Phase 7 suspense boundary discard route-local state on scope changes. A coordinator scope gate checks current assigned active institutions; the server independently enforces all role, resource and institution permissions. The pages share the existing Axios refresh interceptor and Phase 6 form, dialog, paging and error components. Phase 7 reads abort on route/filter change, reject obsolete request results and reconcile on visibility/connection changes where timed state requires it.

The assessment workspace reads the attempt's server clock and deadline. A monotonic elapsed-time calculation, reduced by observed request latency, drives a local countdown and disables new admissions at zero. Only the attempt-specific execution routes receive Java source and idempotency keys. One controlled polling loop observes the selected admitted execution. The separate assessment draft namespace includes account, assessment, attempt, immutable snapshot, revision and language; session changes and observed terminal attempts clear the relevant keys. No scores, rank, analytics evidence or authentication tokens are persisted by the Phase 7 frontend.

Staff authoring submits versioned draft fields and uses the existing capacity preview before an explicit publication confirmation. The published problem catalog supplies an additional coordinator-only `id` reference because the existing assessment draft contract requires ObjectIds. Student and ordinary administrator library response fields, test-case projections and publication access checks are preserved. Staff result and analytics views display server-calculated evidence and grading modes, with explicit missing and suppressed metrics. See [frontend integration and workflow verification](PHASE_7_FRONTEND.md).
