# CodeCampus project specification

## Purpose and audience
CodeCampus is a college-focused online coding judge and placement preparation platform. It helps students choose useful practice, understand weaknesses, revise deliberately, and prepare for college assessments. Placement coordinators need college-scoped participation and progress information; administrators maintain the platform and trusted content.

The project is being built by a third-year AIML student learning full-stack development. Favor understandable modules, explicit data flow, and tested increments over clever abstractions. A production-oriented foundation is a design goal, not a claim that this foundation is production-ready.

## Authoritative technology choices
- Client uses React, Vite, JavaScript, Tailwind CSS, React Router, Axios, Lucide React, React Context, and Recharts.
- Server uses Node.js, Express, JavaScript ES modules, MongoDB Atlas, Mongoose, dotenv, Helmet, CORS, Zod, bcrypt, jsonwebtoken, cookie-parser, and express-rate-limit.
- Phase 2 enforces server-side authentication and roles. Resource ownership and verified college scope are required when those resources are introduced.
- Phase 4 uses Monaco for Java editing and a provider-independent adapter with JDoodle REST and a development mock.
- Tests use Vitest, Supertest, and Node's test runner. Postman supports API exploration.
- Java is the first supported judge language. Phase 3 provides read-only starters and standard input/output metadata. Execution begins in Phase 4.
- Use free services where feasible. Do not subscribe, deploy, or enable paid execution automatically.

The MERN implementation replaces the earlier Next.js and PostgreSQL proposal. Provider limits, contracts, and deployment assumptions need verification before changes to judging.

## Phase 2 deliverables

- Public student registration and separate login, protected profiles, and dashboards for `student`, `coordinator`, and `admin`. Registration suggests institutions from the AISHE directory and accepts a manually entered college name.
- bcrypt password hashing, short-lived access JWTs, and fixed-lifetime refresh sessions with rotation and replay revocation.
- A local interactive script creates coordinator and administrator accounts. Roles are enforced using the current database record.
- React authentication screens and in-memory access tokens. A refresh cookie restores a session after a page reload.
- Automated tests and Postman requests for the authentication and role boundaries. See [progress and verification](PROGRESS.md).

## Phase 3 deliverables

- An authenticated problem library with title search, topic and difficulty filters, server-side sorting and pagination, and public problem statements and examples. Students and coordinators share read access.
- Global administrator tools for creating and editing drafts, managing sample and hidden cases, previewing, publishing, unpublishing, archiving, and restoring.
- Separate test-case storage and sample-only read projections. Published and archived records require a transition to draft before editing.
- A 24-topic catalog, read-only Java starters, execution metadata, and 30 starter problems with independently verified fixtures. An explicit seed command requires an existing active administrator.
- Automated model, API, dataset, frontend, and isolated replica-set checks. Manual Atlas and Postman Desktop sign-off are tracked in the progress log. [Verification evidence](PROGRESS.md)

## Phase 4 deliverables

- Java workspace using Monaco, per-user revision-scoped browser drafts, public sample or custom runs, official submissions, and owner-only history and details.
- MongoDB queue, credit reservations, execution rate limits, leases, provider isolation, and an administrator usage view.
- Per-student progress derived from qualifying submissions. A complete JDoodle output match earns one practice solve per problem. Verified progress requires a confirmed outcome. Submission history records the grading method, execution verification, and reported provider metrics. [Judge contract and setup](JUDGE_SETUP.md)

## Phase 5 deliverables

- Student-only dashboard with persisted practice totals, difficulty and topic progress, activity, streaks, verdict distributions, and recent submissions.
- Deterministic evidence-based weakness assessment, rule-based Java problem recommendations, and a practice readiness indicator.
- Accessible calendar heatmap, 7/30/90-day trends, and verdict charts with text summaries. The default calendar timezone is Asia/Kolkata.
- Indexed reads from existing submissions and the published catalog. Analytics require zero execution credits and no paid service. [Methodology and verification](ANALYTICS_METHODOLOGY.md)
- Phase 5 passed final automated, API, and browser verification with isolated MongoDB and simulated execution. Remaining environment-specific checks are listed in the release handoff. [Final audit](PROGRESS.md#phase-5-final-audit--milestone-58)

## Planned functional requirements

9. Smart revision using spaced repetition, recording due dates and review outcomes.
10. Company-style preparation tracks; clearly describe them as practice, not company-endorsed assessments.
11. Timed online assessment simulator with server-enforced timing and attempt state.
12. Private college contests with college scope, eligibility, start/end times, and submission rules.
13. Coordinator dashboard limited to authorized college students and assessments.

Phase 6 covers requirements 9 and 10, private enrollment progress, configurable daily goals, and a unified study plan. Milestone 6.2 implements revision initialization and bounded historical reconciliation, Milestone 6.3 implements explicit review transactions, history, ranked revision overview and schedule lists, and Milestones 6.4–6.6 implement track management, student enrollment/progress, preferences and on-demand planner APIs. Milestone 6.7 integrates the student revision, placement-track and planner screens, admin track editor and dashboard/navigation summaries. Milestone 6.8 verifies the implementation with isolated integration, browser and API acceptance checks. Timed assessments remain on the later roadmap. [Architecture and milestones](PHASE_6_PLAN.md) · [Implemented reviews](REVISION_REVIEWS.md) · [Track and enrollment implementation](PLACEMENT_TRACKS.md) · [Planner](STUDY_PLANNER.md) · [Frontend workflows](PHASE_6_FRONTEND.md) · [Final audit](PHASE_6_AUDIT.md)

## Phase 1 deliverables
- Requested `client/`, `server/`, `docs/`, and `postman/` structure.
- Project rules, architecture, proposed schema, API contracts, roadmap, and setup documentation.
- Configured Express server, reusable Mongoose connection, validated environment, CORS, Helmet, bounded JSON bodies, consistent error utilities.
- Live API health and actual database readiness endpoints.
- Responsive dark React shell, landing page, honest future-module navigation, and a real API status indicator.
- Importable Postman files and automated health/security-boundary tests.

## Milestone 7.2 institutional foundation

The backend supports verified institutional organizations, admin-controlled coordinator assignments and student membership requests/decisions, coordinator-managed batches, soft removal and rejoining, historical membership audit and institution-scoped reads and writes. A student's optional registration college string carries no institutional authority. The verified relationship is a separate record. Subsequent backend assessment authoring, participation, scoring, leaderboards and coordinator analytics are implemented through 7.6. Frontend integration remains planned. [Institution management guide](INSTITUTION_MANAGEMENT.md) · [Phase 7 contracts](PHASE_7_CONTRACTS.md)

## Milestone 7.3 assessment authoring

Authorized coordinators can create, edit and publish institution-scoped timed assessments and private contests; administrators can inspect and cancel/archive according to the approved lifecycle. Publication validates schedule, current institutional eligibility, published Java problem revisions and capacity in one transaction, freezes immutable problem snapshots and roster generations, and reserves simulated execution credits through the existing shared judge ledger. Cancellation, suspension and eligibility loss release unallocated holds while preserving historical records. Live assessment grading remains disabled pending separate provider-capacity approval. [Assessment management](ASSESSMENT_MANAGEMENT.md)

## Scope boundary

The library and authoring tools cover global problems. Phase 4 judges against stored snapshots of published revisions. Phase 5 analytics are private to each student. Milestone 7.2 adds institutional membership and scoped batch management alongside independent practice. Milestone 7.3 adds scoped assessment authoring and reservations. Milestone 7.4 adds student discovery and owned attempts, server-enforced deadline and simulated immutable-snapshot execution using the shared ledger. Staff can read scoped participant status and assessment jobs remain separate from ordinary practice evidence. [Assessment participation](ASSESSMENT_PARTICIPATION.md). Milestone 7.5 adds deterministic score and rank calculation, immutable results, explicit transactional finalization and controlled result release with scoped student and staff APIs. [Assessment results](ASSESSMENT_RESULTS.md). Milestone 7.6 implements read-only authorized coordinator analytics with current practice membership scope, frozen assessment denominators, mode separation and small-sample suppression. [Coordinator analytics](COORDINATOR_ANALYTICS.md). Frontend integration belongs to 7.7.

## Acceptance and evidence
- Frontend lint/build and development startup pass.
- Express starts with valid configuration; health returns the exact documented HTTP 200 JSON.
- Frontend reaches the real backend and shows failures when it cannot.
- Readiness is 503 without a connection and 200 only after a real connection.
- Automated tests distinguish simulated database state from actual connectivity.
- Postman exports are valid importable JSON; separately record whether Postman UI import was tested.
- Documentation and Git exclusions exist; no secrets are tracked.

Record local replica-set evidence separately from Atlas sign-off. The user controls when to seed their development database.

## Delivery process
Follow the eight phases in `PROGRESS.md`. Phase 6 and Milestones 7.2–7.5 final acceptance audits are complete and committed. The user authorized Milestone 7.6 backend coordinator analytics, covering institutional overview, topics, difficulty, readiness, assessments, individual students and batch comparison with frozen historical facts and current institutional authorization. [Analytics guide](COORDINATOR_ANALYTICS.md). Its independent final acceptance audit and later milestones require explicit approval. Keep project context and verification evidence in the repository.
