# Milestone 6.7 React integration

The four Phase 6 routes use the existing CodeCampus dark green layout, session provider, protected route guard, Axios client, problem workspace, and server response envelopes. Each route has its own lazy-loaded bundle. The new pages support server pagination, loading/error/empty states, labelled accessible controls and backend-derived progress.

## Pages and API integration

Every path in the API column is relative to `/api/v1`.

| Page | Role | Backend API integration |
| --- | --- | --- |
| `/student/revisions` | Student | GET `/student/revisions/overview`, GET `/student/revisions`, GET `/student/revisions/history`, POST `/student/revisions/reconcile`, POST `/student/revisions/:revisionId/review` |
| `/student/placement-tracks` | Student | GET `/placement-tracks`, GET `/placement-tracks/:slug`, GET `/student/placement-tracks`, POST `/student/placement-tracks/:trackId/enroll`, PATCH `/student/placement-tracks/:trackId`, GET `/student/placement-tracks/:trackId/progress` |
| `/student/study-plan` | Student | GET/PATCH `/student/practice-preferences`, GET `/student/study-plan/today`, POST `/student/study-plan/today/generate`, POST `/student/study-plan/today/refresh`, GET `/student/study-plan/history`, GET `/student/daily-goals` |
| `/admin/placement-tracks` | Admin | GET/POST `/admin/placement-tracks`, GET/PATCH `/admin/placement-tracks/:trackId`, POST `/admin/placement-tracks/:trackId/publish`, `/revise`, `/archive` |
| `/student/dashboard` | Student | Adds GET `/student/revisions/overview`, GET `/student/daily-goals` and a bounded active GET `/student/placement-tracks` list to the existing Phase 5 reads |

The revision dialog uses existing owner-only GET `/submissions?problemId=…` and GET `/problems/:slug` for the user's submission candidates and the current problem revision. Preferences and the track editor use GET `/problems/topics`; the editor uses GET `/admin/problems` with paginated search and status filters. Availability and lifecycle operations remain server validated.

## Student workflows

- Revisions shows server counts, priority reasons, overdue/today/upcoming/unavailable queues and paginated review history. Select a reviewable problem, choose the conceptual or official-practice review type, rate recall and enter optional notes. Official practice selects an existing submission from the current cycle using public history fields. The backend checks eligibility, ownership, reuse and version. An unchanged review attempt retains its in-memory idempotency key after an ambiguous failure. Reconciliation is a manual bounded action.
- Placement tracks supports search and filters, recommendation reasons, ordered curriculum and independent-practice labels. Enroll explicitly, then open the saved enrollment to set a target date, pause, resume, leave with confirmation or select primary. Required and optional/module progress uses the server counts. Snapshot problem labels remain visible when unavailable. The API exposes aggregate module progress and availability. Individual enrollment problem completion flags are not provided, so the UI does not assign solved badges to individual snapshot rows.
- Study planner GETs today, then issues a generation POST only when the response has `plan: null` and the request is still active. The cancelled initial Strict Mode effect cannot issue a duplicate POST. The dashboard only reads goals. Tasks reflect pending/completed/unavailable/deferred status and link to the relevant problem or revision route. Preferences send changed fields plus their expected version. The pending timezone and effective instant are shown beside the current zone. Suggestions require explicit consent and are applied by PATCH. Refresh uses the plan version and persisted cooldown/cap, and renders earned displaced evidence from the normal items response. History shows saved dates, zones, targets and tasks.

Review history includes stable problem IDs and review evidence, but the history DTO does not include problem titles. The interface uses public labels already returned by the queue/overview where available and shows the stored identifier otherwise. Official review rows link to their existing submission detail. The primary dashboard card uses the bounded active enrollment page. If a student's primary is outside the returned page, the card offers a link to manage enrollments.

## Administrator workflow

Open Manage placement tracks from the admin navigation. Filter the list by search, category, difficulty or status. Create a draft with a title and immutable lowercase slug, description, category, independent company-style label as applicable, difficulty, estimated duration, prerequisites and objectives. Add ordered modules and search the existing admin problem catalog for references. Up/down buttons reorder modules and problems, and required checkboxes change flags. The form enforces the approved 10-module, 20-per-module and 80-distinct-problem bounds, and displays server field issues.

The saved draft preview shows publication issues and safe current problem metadata. Only a ready draft offers enabled publication. Published tracks are read-only with revise/archive actions and archived tracks are terminal. Confirm lifecycle transitions. Every edit or transition uses the current `editVersion`. Conflicts preserve unsaved inputs until the administrator explicitly reloads the current draft. The modal prevents normal background navigation, warns on cancellation or closing with unsaved edits, and uses the same native before-unload warning as the earlier problem editor. Browser history traversal within the single-page application relies on existing router behavior.

## Architecture and security

| Module | Responsibility |
| --- | --- |
| `client/src/services/phase6Service.js` | Bounded URL builders, standard response parsing, authenticated mutations with the appropriate expected versions/idempotency header |
| `client/src/hooks/usePhase6Mutation.js`, `useTodayPlan.js`, `useRetryDeadline.js` | Abortable mutation guard, read-before-generate flow and server/contract cooldown display |
| `client/src/components/phase6/Phase6Ui.jsx`, `phase6.css` | Shared theme primitives, native modal focus behavior, accessible progress, status text, localized errors and responsive grids |
| `RevisionReviewDialog.jsx`, `TrackUi.jsx`, `PracticePreferences.jsx`, `TrackEditor.jsx`, `DashboardPhase6.jsx` in the Phase 6 component directory | Feature-specific forms, cards, previews and dashboard summaries |
| `client/src/utils/phase6.js`, `revisionReview.js`, `practicePreferences.js`, `trackEditor.js` | Public presentation and request-form validation helpers |
| `client/src/pages/StudentRevisionsPage.jsx`, `StudentTracksPage.jsx`, `StudyPlanPage.jsx`, `AdminTracksPage.jsx` | Protected route entry points |

The existing `ProtectedRoute` unmounts private screens when the current user or role changes. Requests use the existing token interceptor and resource-hook cancellation. Private view, form and review-attempt state is held in component memory. A synchronous in-flight guard suppresses double mutation clicks. Server errors return localized validation, conflict/reload, rate limit/retry and general unavailable states. The original authentication, backend schemas, algorithms and judge behavior are used without changes. User-supplied text is rendered as ordinary React text.

## Verification commands

Run from the repository root:

```powershell
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
npm.cmd --prefix server test
node scripts/validate-postman.mjs
```

The focused test files are `client/tests/phase6-foundation.test.js`, `phase6-revisions.test.js`, `phase6-tracks.test.js`, `phase6-planner.test.js`, `phase6-admin-tracks.test.js` and `phase6-dashboard.test.js`. They use the existing Node/Vite SSR test pattern and exact API request/response shapes.

For real database regression, start the existing [disposable loopback replica-set procedure](ANALYTICS_METHODOLOGY.md#run-the-isolated-mongodb-integration-suites). Set `CODECAMPUS_TEST_MONGO_PORT` to its actual writable primary port before running the server suite. The manual browser fixture reuses the existing project Playwright cache (`.cache/qa/node_modules/playwright`) and installed Microsoft Edge. With the same disposable port set, run:

```powershell
node client/tests/manual/phase6Browser.js
```

The runner connects to loopback only, checks the replica-set primary, creates a uniquely named disposable database with synthetic identities and official-completion fixtures, uses the real Express app with the judge disabled and builds a production preview at local ports 5097 and 5197. It closes browser/listeners and drops its own database. Screenshots are produced under the ignored `.cache/phase67-browser-evidence` directory. No Playwright dependency was added to the application packages. [Observed checkpoint and browser results](PROGRESS.md#milestone-67--react-frontend-integration)

Milestone 6.8 reran this production-browser suite and the simulated judge regression, added the complete Phase 6 Postman folder and updated the roadmap. [Final acceptance and reproduction commands](PHASE_6_AUDIT.md).
