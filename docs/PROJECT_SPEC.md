# CodeCampus project specification

## Purpose and audience
CodeCampus is a college-focused online coding judge and placement preparation platform. It helps students choose useful practice, understand weaknesses, revise deliberately, and prepare for college assessments. Placement coordinators need college-scoped participation and progress information; administrators maintain the platform and trusted content.

The project is being built by a third-year AIML student learning full-stack development. Favor understandable modules, explicit data flow, and tested increments over clever abstractions. A production-oriented foundation is a design goal, not a claim that this foundation is production-ready.

## Authoritative technology choices
- Client uses React, Vite, JavaScript, Tailwind CSS, React Router, Axios, Lucide React, and React Context.
- Server uses Node.js, Express, JavaScript ES modules, MongoDB Atlas, Mongoose, dotenv, Helmet, CORS, Zod, bcrypt, jsonwebtoken, cookie-parser, and express-rate-limit.
- Phase 2 enforces server-side authentication and roles. Resource ownership and verified college scope are required when those resources are introduced.
- Future integrations: Monaco Editor, isolated Judge0 execution, Recharts.
- Tests use Vitest, Supertest, and Node's test runner. Postman supports API exploration.
- Java is the first supported judge language. Phase 3 provides read-only starters and standard input/output metadata. Execution begins in Phase 4.
- Use free services where feasible. Do not subscribe, deploy, or enable paid execution automatically.

These decisions replace the earlier Next.js/PostgreSQL/JDoodle proposal. Future judge runtime, provider limits, runner contract, queue, and deployment choices must be verified before their implementation phase.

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

## Planned functional requirements

4. Monaco coding editor and understandable execution feedback.
5. Automated execution through Judge0, never the application server.
6. Sample and hidden test evaluation, with hidden material inaccessible to students.
7. Private submission history, verdicts, and execution metrics.
8. Personalized DSA weakness analysis based on actual attempts and topic evidence.
9. Smart revision using spaced repetition, recording due dates and review outcomes.
10. Company-style preparation tracks; clearly describe them as practice, not company-endorsed assessments.
11. Timed online assessment simulator with server-enforced timing and attempt state.
12. Private college contests with college scope, eligibility, start/end times, and submission rules.
13. Coordinator dashboard limited to authorized college students and assessments.
14. Student progress analytics built from persisted activity, never fabricated statistics.
15. Practice-based placement readiness indicator with explainable contributing evidence. It is a preparation aid, not a hiring prediction or guarantee.

For analytics and readiness, define minimum evidence, sparse-data behavior, topic attribution, and scoring before Phase 5. Avoid misleading percentages for new students.

## Phase 1 deliverables
- Requested `client/`, `server/`, `docs/`, and `postman/` structure.
- Project rules, architecture, proposed schema, API contracts, roadmap, and setup documentation.
- Configured Express server, reusable Mongoose connection, validated environment, CORS, Helmet, bounded JSON bodies, consistent error utilities.
- Live API health and actual database readiness endpoints.
- Responsive dark React shell, landing page, honest future-module navigation, and a real API status indicator.
- Importable Postman files and automated health/security-boundary tests.

## Phase 3 boundary

The library and authoring tools cover global problems. Judging, submissions, per-student solved status, problem versioning, contests, analytics, verified college membership, and college-scoped assessment authoring belong to future phases.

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
Follow the eight phases in `PROGRESS.md`. Phase 3 is approved. Phase 4 requires explicit approval. Keep project context and verification evidence in the repository.
