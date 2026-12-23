# CodeCampus agent instructions

## Read first
- Read `docs/PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`, and `docs/PROGRESS.md` before changing the project.
- This is a college-focused MERN placement preparation platform. Use JavaScript and ES modules, not TypeScript.
- Phase 6 spaced revision, placement tracks, enrollment, and daily planning are implemented. The final audit is recorded in `docs/PROGRESS.md` and `docs/PHASE_6_AUDIT.md`. Stop at Phase 6. Phase 7 and later phases require user approval.
- Preserve planned features in documentation without claiming they are implemented.

## Structure and conventions
- `client/` is React with Vite, Tailwind CSS, React Router, Axios, and Lucide React.
- `server/` is Express with Mongoose, dotenv, CORS, Helmet, and Zod.
- Keep HTTP setup in `server/src/app.js`; startup, environment loading, and shutdown belong in `server/src/index.js`.
- Routes select controllers; controllers handle HTTP; services hold business rules when they are needed. Do not add empty service abstractions.
- Use descriptive names, named exports, two-space indentation, single quotes, and semicolons in JavaScript.
- Validate external input with Zod. Use centralized JSON error handling and appropriate HTTP status codes.
- Prefer small focused components and accessible, responsive interfaces. Comments should explain a non-obvious reason.
- Use Windows PowerShell-compatible commands. Use `npm.cmd` where PowerShell blocks `npm.ps1`.
- Do not add unnecessary packages or delegate to other agents unless the user asks.

## Security boundaries
- Never commit secrets, real `.env` files, connection strings, tokens, or private keys. Keep example values blank or nonsensitive.
- Never execute submitted programs on the Express server. CodeCampus uses an external JDoodle adapter for Java and a development-only mock. A qualifying full output match may earn **Accepted (Output-based)** for practice. Verified **Accepted** requires an independently verified execution outcome.
- Never expose hidden test inputs, expected answers, or judge diagnostics that reveal them to students.
- Future protected APIs must enforce authentication, roles, resource ownership, and college scope on the server.
- Never claim database connectivity from mocked tests. Only a successful real connection verifies it.
- Never expose internal errors or stack traces in production responses; redact credentials from logs.

## Verification and handoff
- Run `npm.cmd --prefix server test`, `npm.cmd --prefix client test`, `npm.cmd --prefix client run lint`, `npm.cmd --prefix client run build`, and `node scripts/validate-postman.mjs` when relevant. Run `npm.cmd --prefix server run validate:problems` for starter dataset changes.
- Use an isolated database for write and concurrency verification. The Phase 3 starter seed on the development Atlas database is user-run.
- Check the live HTTP endpoints and frontend integration when changing their behavior.
- Do not overwrite an existing `.env`. Do not create credentials, external accounts, deployments, or Git commits without authorization.
- Update `docs/PROGRESS.md` using actual evidence. Separate automated, runtime, and credential-dependent checks.
- Report commands, test outcomes, remaining manual setup, and beginner-friendly explanations. Stop at the approved phase boundary.
