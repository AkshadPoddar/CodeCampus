# Milestone 8.4 Stage A - frontend inspection and baseline

## Scope and repository identity

Entry was clean on `feature/phase-8-production-readiness`, HEAD `9fb7725bfd26cd1a1f49b59d73e094d2f653014c` (8.3 independent acceptance). The 8.2 independent acceptance `b5371981608da00b59b21e39ab75817042e5f244` is an ancestor. Client paths and 8.1/8.2 audit reports have no differences between these checkpoints. Prior evidence directories remain present. The owner approved only Stage A. See [execution plan](MILESTONE_8_4_EXECUTION_PLAN.md) for requirement mapping and stage gates.

## Architecture and source inspection

- `main.jsx` mounts React StrictMode and BrowserRouter. `App.jsx` nests all routes in AuthProvider and a common AppLayout. The shared header adapts navigation to student, coordinator and administrator roles, with a skip link, mobile toggle and health status.
- GuestRoute and ProtectedRoute gate the route tree. The API remains authoritative for role, ownership and institution scope. The coordinator Phase7Route additionally mounts CoordinatorScopeGate. Its pathname-keyed Suspense boundary revalidates on navigation.
- `AuthProvider.jsx`, `authService.js`, `api.js` manage in-memory session, generation-based stale-response handling, shared refresh and one retry per request. Refresh cookie handling remains on the existing server contract. Vite defines the validated API mode/base URL; release uses HTTPS or HTTPS same-origin, local-preview explicitly permits loopback.
- Student dashboard is lazy, then requests overview, activity, revisions, goals and enrollments independently, refreshing on return to a visible tab. The analytics chart renders only when evidence exists. Student dashboard is the student analytics UI. Coordinator overview, topics, difficulty, readiness, assessments and batches are tabs of the coordinator dashboard; individual analytics has its own route.
- React local state and Context are the state layer. Phase 6 and Phase 7 hooks use abort signals, stale scope guards and status/error UI. Phase 7 resource polling is visible-only (typically 15 seconds), prevents overlapping requests, stops on denied scope and cleans up listeners/timers. Health refresh is every 30 seconds. Assessment clock ticks every 250ms and is anchored on server time. These are required lifecycle behaviors pending measured evidence of redundant work.
- Tailwind 4 via Vite plugin with shared styles.css and dashboard/Phase 6/Phase 7 styles. Existing tests use Node test runner and cached manual Playwright workflows; no new package installed.

## Full route inventory

Public: /, /roadmap, unknown path fallback. Guest: /login, /register. Authenticated: /unauthorized, /problems, /problems/:slug.

Student: /student/dashboard, /submissions, /submissions/:id, /student/revisions, /student/placement-tracks, /student/study-plan, /student/institutions, /student/assessments, /student/assessments/:assessmentId, /student/assessments/:assessmentId/leaderboard, /student/assessment-attempts/:attemptId, /student/assessment-attempts/:attemptId/result.

Coordinator: /coordinator/dashboard, /coordinator/institutions/:institutionId/batches, /coordinator/institutions/:institutionId/batches/:batchId, /coordinator/institutions/:institutionId/students, /coordinator/institutions/:institutionId/students/:studentId, /coordinator/institutions/:institutionId/assessments, /coordinator/institutions/:institutionId/assessments/new, /coordinator/institutions/:institutionId/assessments/:assessmentId/edit, /coordinator/institutions/:institutionId/assessments/:assessmentId/results.

Admin: /admin/dashboard, /admin/institutions, /admin/institutions/:institutionId, /admin/institutions/:institutionId/assessments/:assessmentId/results, /admin/placement-tracks, /admin/judge/usage, /admin/problems, /admin/problems/new, /admin/problems/:id/edit, /admin/problems/:id/test-cases, /admin/problems/:id/preview.

## Secure release build

Node 24.14.0, npm 11.9.0, Vite 8.4.1, React 19.3.1, React Router 7.18.7, Monaco 0.53.0 with React wrapper 4.7.0, Recharts 3.11.3, Axios 1.22.0. Build with `VITE_API_BASE_URL=/api/v1`, 3,705 transformed modules. Vite 3.26 seconds, command wall-clock 6.80 seconds. Existing Monaco >500 kB warning and outside-root output warning from evidence directory. Total JS 4,046,097 bytes (1,087,424 gzip, 876,115 Brotli) inclusive of worker; CSS 140,346 (27,395 gzip, 23,753 Brotli). Independent compression is per file via Node zlib, while the Vite log has its own gzip settings. Sizes are decimal kB when presented below.

| Asset | Minified kB | Vite gzip kB |
| --- | ---: | ---: |
| Main entry | 420.74 | 132.41 |
| Monaco | 2733.11 | 700.07 |
| Charts | 435.80 | 123.64 |
| Editor worker | 281.03 | see inventory |
| Java language | 2.90 | 1.34 |
| Student dashboard | 30.41 | 8.35 |
| Coordinator Phase 7 | 19.39 | 5.41 |
| Admin tracks | 19.03 | 5.71 |
| Staff assessments | 19.01 | 5.51 |
| Study plan | 15.75 | 4.89 |
| Revisions | 12.90 | 4.04 |
| Student Phase 7 | 10.21 | 2.96 |
| Assessment workspace | 8.78 | 3.32 |
| Admin Phase 7 | 8.06 | 2.59 |
| Phase 7 UI | 7.71 | 2.87 |
| Student tracks | 7.11 | 2.27 |
| Track UI | 6.17 | 1.79 |
| Phase 6 UI | 4.76 | 1.79 |
| Phase 6 service | 1.67 | 0.81 |
| Analytics utility | 0.87 | 0.52 |
| Phase 6 mutation hook | 0.59 | 0.34 |
| Main CSS | 29.96 | 7.70 |
| Monaco CSS | 89.50 | 14.05 |
| Dashboard CSS | 13.20 | 3.03 |
| Phase 6 CSS | 4.79 | 1.58 |
| Phase 7 CSS | 2.88 | 1.05 |
| Codicon font | 90.18 | see inventory |
| College directory binary | 1618.76 | see inventory |

Exact names, bytes, gzip/Brotli and SHA-256 per asset are in ignored `.cache/phase84-stage-a/asset-inventory.json`. Full build output, generated assets and Vite manifest are preserved. Entry increased 1.26 kB against historical 8.1; Monaco/charts/worker match historical rounded sizes.

### Import graph

`index.html -> main.jsx -> App.jsx` eagerly imports landing, roadmap, login/register, problem list/detail, admin problem forms, judge pages, common layout/auth/services. These share one entry chunk including React, router, Axios and used Lucide icons. The manifest lists 11 dynamic entries: student dashboard, Monaco, revisions, tracks, study plan, admin tracks, student Phase 7, assessment workspace, coordinator Phase 7, staff assessments and admin Phase 7. The college binary is referenced by the entry but its search fetch is separate.

Monaco has a dynamic Java language chunk, local worker, font and CSS. StudentDashboardPage imports shared analytics utilities and phase6 UI/service/TrackUi, with Charts as a dynamic import. CoordinatorPhase7 imports CoordinatorAnalytics, which statically imports VerdictChart from AnalyticsCharts; this causes the chart dependency for all coordinator routes, including scope gates on assessment management. AdminPhase7 imports StaffAssessments. The manifest confirms no separate static JS dependency from index. No duplicate installed library has been confirmed; chunk naming alone cannot establish duplicate modules.

## Editor and charts

Both CodingWorkspace and AssessmentWorkspace have existing lazy editor boundaries. Monaco imports the ESM editor API, selectively listed core commands/contributions and Java language only; local editor.worker handles worker requests. Theme and keyboard commands are defined once; @monaco-editor/react owns editor lifecycle. Loader failures have a practice fallback and status messaging. Practice useCodeDraft and separate assessment draft handling preserve source; assessment behavior is server anchored. Browser observation and cleanup limits are documented below. No language removal or configuration change is supported based on size alone.

Recharts is conditionally lazy in student ActivityPanels, with data tables and empty/failure states. CoordinatorAnalytics directly imports the chart even for routes without charts. This is a measured loading boundary candidate. Chart data originates from server aggregates; scope suppression is preserved.

## Provisional optimization priorities

| Candidate / stage | Evidence and expected benefit | Risk and verification |
| --- | --- | --- |
| B: App.jsx eager earlier routes (medium) | 420.74 kB entry downloaded on public pages; defer role-specific editor forms/judge pages and older routes to reduce startup transfer/evaluation. | Direct URLs, all three role guards, fallback semantics, student and administrator problem flows, login/registration. |
| B/C: CoordinatorPhase7 -> CoordinatorAnalytics -> AnalyticsCharts (medium) | 435.80 kB chart chunk appears on non-chart coordinator scope routes; defer chart import to rendering boundary, reduce unnecessary chart bytes. | Tabs, data tables, privacy, loading/empty/error, navigation, actual chart rendering. |
| C: MonacoEditor.jsx (medium/high) | 2733.11 kB editor + 281.03 kB worker; already lazy and Java-selective, investigate contribution cost before changes. | Preserve commands, selection, folding, clipboard, context menu, Java syntax, CSP, practice/assessment drafts, timers, fallback and mock execution. |
| D: chart responsive layout (medium) | Historical transient overflow at 320px; verify initial and settled frames before targeted CSS/measurement fix. | All five widths, charts and tables, screenshots and keyboard. |
| D: favicon (low) | index.html has no icon link; browser recorded a 404 console error. | Confirm request path, preserve theme and all route navigation. |
| C: repeated API effects (deferred) | Five student dashboard reads and visible-only Phase 7 polling are intentional independent data/revalidation. No demonstrated redundant expensive request yet. | Require correlated request timing and UI lifecycle evidence; preserve auth, scope, deadline, worker status. |

Defer speculative memoization, caching, upgrading dependencies, replacing chart/editor libraries, removing languages/contributions, altering polling cadence, changing thresholds or claiming percentage improvement. No implementation in Stage A.
## Isolated browser benchmark and performance observations

Windows 10.0.26300 x64, AMD Ryzen 7 7735HS, 16 logical processors, 14,330,462,208 bytes visible memory. Headless Edge 159.0.4402.78 via the existing cached Playwright package. Disposable MongoDB Community 8.0.38 single-node replica phase77qa, loopback port 27987, stage-owned PID 13964; each harness creates a unique synthetic database and checks writable primary. Local-preview uses explicit loopback API URLs, NODE_ENV=test and mock provider. Actual readiness 200 was asserted before browser startup. Benchmark fixture counts: four users, two institutions, two published problems, four test cases, two institutional membership rows, zero assessments/executions/batches. The full workflow adds actual batches, assessments, roster, attempts and mock executions. Raw fixture counts and script definitions are retained.

Desktop viewport 1440×850, default browser network and CPU (no artificial throttle). Initial public measurements are alternating new browser context and immediate repeat navigation, three per condition. Protected exploratory run uses clearBrowserCache via CDP followed by normal reload, two pairs per path. Preview's revalidation transfers 300-byte resource entries. Timing is wall clock from goto to first H1, followed by 500ms observation for resource, navigation, FCP, LCP candidates, layout-shift and long-task entries. H1 readiness is a proxy; the heading can precede meaningful data. These are small sample synthetic observations, not statistically robust measurements. Concurrent verification processes may have influenced timing. Seven auth refresh 429s in the long workload contaminate the administrator block; those observations are retained and excluded. No reliable P95 from these samples.

| Route | Samples | H1 median cold/warm ms | FCP median cold/warm ms | Asset transfer bytes cold/warm | API resource count cold/warm | Disposition |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| / | 6 | 299/116 | 300/104 | 139468/600 | 2/2 | exploratory |
| /login | 6 | 260/137 | 204/88 | 139468/600 | 2/2 | exploratory |
| /register | 6 | 314/134 | 248/80 | 139468/600 | 2/2 | exploratory |
| /student/dashboard | 4 | 969/964 | 108/112 | 159762/2700 | 7/7 | exploratory |
| /problems | 4 | 239/195 | 122/102 | 139466/600 | 4/4 | exploratory |
| /problems/synthetic-echo | 4 | 225/228 | 110/94 | 849354/1500 | 5/5 | exploratory |
| /submissions | 4 | 210/169 | 98/68 | 139466/600 | 3/3 | exploratory |
| /student/revisions | 4 | 956/685 | 120/94 | 149759/2100 | 5/5 | exploratory |
| /student/placement-tracks | 4 | 947/924 | 112/90 | 150097/2400 | 4/4 | exploratory |
| /student/study-plan | 4 | 923/892 | 94/74 | 152700/2400 | 7/6 | exploratory |
| /student/assessments | 4 | 915/894 | 80/74 | 151207/2100 | 4/4 | exploratory |
| /coordinator/dashboard?institutionId=:id | 4 | 965/953 | 120/102 | 277467/2700 | 6/6 | exploratory |
| /coordinator/institutions/:id/batches | 4 | 903/904 | 80/76 | 277467/2700 | 4/4 | exploratory |
| /coordinator/institutions/:id/students | 4 | 893/895 | 76/72 | 277467/2700 | 5/5 | exploratory |
| /coordinator/institutions/:id/assessments | 4 | 919/892 | 88/62 | 283265/3000 | 4/4 | exploratory |
| /admin/dashboard | 4 | 114/104 | 88/76 | 139466/600 | 3/3 | excluded: refresh rate-limit contaminated admin block |
| /admin/problems | 4 | 127/115 | 76/70 | 139466/600 | 3/3 | excluded: refresh rate-limit contaminated admin block |
| /admin/institutions | 4 | 133/125 | 82/84 | 139466/600 | 2/2 | excluded: refresh rate-limit contaminated admin block |

Full raw timing entries and per-response methods/path/status/resource type are in workflow-first/verification.json and route-bench/verification.json. Some cross-origin resource timings may be restricted, so transfer totals above include only same-origin generated assets. Public routes load entry JS and CSS only, no Monaco, editor workers, chart chunk or college directory data on initial visit. Student dashboard with empty analytics loads its own lazy module and shared utilities, not Monaco or charts. Student library and submissions load only entry assets. Empty student revisions/track/planner and assessment discovery each load their own shared route assets.

Practice coding route loads Monaco, CSS and Java separately: first editor DOM visible at 1238/554/1063/336ms for cold/warm/cold/warm (median 1151/445ms). First cold practice sample observed two long tasks; other three observed none during the window. This metric measures navigation-to-editor DOM, includes route and data load, and does not establish worker initialization duration. Coordinator overview chart wrapper appears at 963/988/998/946ms (cold/warm/cold/warm median 981/967). This measures navigation-to-chart DOM, including data load, not isolated chart rendering. Actual browser resources show AnalyticsCharts on non-chart batch, students and assessment routes. Admin assessment results in the standard workflow load staff and shared phase UI without chart or editor. Admin institution detail loads StaffAssessments because of the static import. No speculative duplicate download or rerender assertion is made.

API counts include auth restoration and health, plus route data (e.g. seven on student dashboard = five reads plus refresh and health). Valid read lifecycles include deliberate reloads and focus/visibility checks. Expected anonymous refresh 401, revoked scope 403/404, deadline conflict 409 and navigation abort are visible in logs. Missing favicon is independently identified as 404 in privacy CDP evidence. 429s resulted from the exploratory harness reload cadence and do not establish ordinary user regression. No protected request restriction weakened.

### Responsive/accessibility baseline

Fresh targeted historical privacy workflow reproduced the exact transient 320px chart issue on the Readiness tab following viewport resize. At initial measurement, document client width 320 and scroll width 1163, Recharts wrapper and SVG right edge 1163 and pie layers right edge 664. At the next measurement after a 25ms wait, document width and scroll width both 320 and no overflow elements; 75/150/250ms subsequent waits remained settled. Exact duration between samples is unknown. At 375/768/1024/1440 the readiness route had equal document/client width. Other analytics tabs were measured at all widths; table inner overflow can exist inside scroll containers, distinguish from document overflow. Separate direct 320px fresh arrival on coordinator dashboard recorded 179 animation frames through 3002.6ms, first chart at 515.5ms and no document overflow. This establishes resize/route condition sensitivity. Screenshots and raw frame samples are preserved. Standard Phase 7 workflow and Phase 6 responsive groups inspect workspace/editor, dialogs, management and student views. Keep theme.

Source and workflow inspection verify accessible labels, skip link, native dialogs, role=status and alert states, keyboard navigation and focus restoration, including assessment Escape returning focus to Finish assessment and Phase 6 dialog focus containment. Comprehensive screen reader and contrast audit remains unverified; manual or assistive technology review required under Stage D/E.

## Correctness and security baseline

Fresh frontend 141/141 passed, ESLint passed, secure release build passed with existing size warning; Postman export validation passed 397 requests. Historical 8.3 independent evidence is reused for full backend 761/761, focused 382/382, six Newman 291 requests and 1384 assertions, authorization/no-store 260/260 and 40 targeted browser assertions. The accepted 8.3 audit commit contains no application code changes from its verified checkpoint. 8.2 release HTTPS/cookie/CSP acceptance remains applicable with client unchanged from b537198, secure release build performed fresh. No production or real provider configuration invoked.

Fresh Phase 6 browser workflow passed 18 groups with zero page exceptions and zero judge usage records. Fresh injected practice judge browser passed seven-case accept/mismatch, history, library badge, duplicate clicks, runtime/compilation errors and quota; adapter calls injected synthetic responses. Fresh Phase 7 targeted privacy workflow passed 24/24 assertions, eight mock calls, zero page errors, Atlas or live calls; privacy suppression, analytics filters, role and membership denial, stale leaderboard/individual data clearing, exact expiry and admitted settlement verified. First instrumented Phase 7 run failed on copied-script non-ASCII text match; corrected copy advanced through student planner and failed final admin sign-in (rate/cadence investigation). Both logs retained. The clean original workflow is rerun independently of instrumentation.

### Reproduction

From repo root using PowerShell, existing dependencies and cached tools:

```powershell
$env:VITE_API_BASE_URL = '/api/v1'
npm.cmd --prefix client run build -- --outDir ../.cache/phase84-stage-a/release --manifest
Remove-Item Env:VITE_API_BASE_URL
node .cache/phase84-stage-a/inventory.mjs
npm.cmd --prefix client test
npm.cmd --prefix client run lint
node scripts/validate-postman.mjs
# New empty stage-owned Mongo directory, unused port 27987:
$dir = New-Item -ItemType Directory -Force .cache/phase84-stage-a/mongo-reproduction
$mongo = Start-Process -FilePath (Resolve-Path '.cache/phase4/mongo/mongodb-win32-x86_64-windows-8.0.38/bin/mongod.exe') -ArgumentList @('--dbpath',$dir.FullName,'--port','27987','--bind_ip','127.0.0.1','--replSet','phase77qa','--logpath', (Join-Path $dir.FullName 'mongod.log')) -WindowStyle Hidden -PassThru
node --input-type=module -e "import mongoose from './server/node_modules/mongoose/index.js'; await mongoose.connect('mongodb://127.0.0.1:27987/?directConnection=true',{serverSelectionTimeoutMS:10000}); await mongoose.connection.db.admin().command({replSetInitiate:{_id:'phase77qa',members:[{_id:0,host:'127.0.0.1:27987'}]}}); await mongoose.disconnect();"
$env:CODECAMPUS_TEST_MONGO_PORT = '27987'
# Wait for writable primary; use separate evidence folder for each rerun.
node .cache/phase84-stage-a/workflow-clean.mjs
node .cache/phase84-stage-a/phase6.mjs
node .cache/phase84-stage-a/judge.mjs
node .cache/phase84-stage-a/privacy.mjs
node .cache/phase84-stage-a/browser-retry.mjs
node .cache/phase84-stage-a/route-bench.mjs
node .cache/phase84-stage-a/overflow-bench.mjs
node .cache/phase84-stage-a/transition-retry.mjs
node .cache/phase84-stage-a/summarize.mjs
# Verify owned databases removed and stop only the created process.
Stop-Process -Id $mongo.Id
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
```

The instrumented benchmark intentionally preserves failed samples and should be refined in Stage A follow-up to avoid exceeding authentication read limits by pacing reloads within existing security configuration. Use distinct output paths to avoid overwriting original evidence. Existing unchanged fixtures and benchmark utilities are ignored and can be reused for later comparison. No live Atlas, live JDoodle, real credentials, deployment or Git commit.
### Fresh corrected transition and administrator measurements

The first transition harness had a coverage record schema error. The corrected run completed and retained JS coverage function ranges. Three library-to-editor client-side transitions (without page reload) took 574.55, 82.95 and 78.73ms; return to library 90.95, 93.74 and 99.97ms. First transition transferred Monaco JS 693,868 bytes, CSS 14,378 and Java JS 1,640 including header bytes; later transitions requested API data but did not download these assets again. The editor DOM count returned to zero on each library return. No automatic worker was visible at the sampled points. The prior accepted CSP test explicitly launched local worker and verified functionality; memory/disposal and natural worker readiness could not be established from DOM observations. Coverage captured 420,683 entry source characters, 2,732,754 Monaco source characters and 2,906 Java source characters with function ranges; these are character offsets with execution counts, not compressed unused bytes. Evidence transition-retry/transitions.json.

Fresh targeted administrator cold/warm H1 samples with successful role restoration: dashboard 135/167ms, problem management 151/182ms, institutions 947/918ms. Institution routes loaded AdminPhase7, Phase6Ui, Phase7Ui and StaffAssessments; no charts or editor. This corrects the rate-limited initial admin observations above. Four anonymous refresh 401s occurred during onboarding, zero page errors. Mobile keyboard test focused Skip to content with solid outline and opened the navigation menu to Get started. Evidence transition-retry/verification.json and keyboard.json. 

Clean uninstrumented Phase 7 workflow PASS: all original checks, mock calls 3, zero page errors, live requests or Atlas operations. Includes assessment draft restoration, deadline and lifecycle handling, student/coordinator/admin workflows, role denial, account switching, and all three standard browser suites complete. The earlier failed exploratory runs remain recorded and are not counted as passing checks.

### Controlled repetition and layout shift

An additional serial benchmark used five cold/warm pairs per targeted route. Default CPU/network, fixed viewport and fixture, explicit cache clearing followed by normal reload. The run produced 36 samples before a coordinator institutions API 429 in the batch workload; first 30 samples (three complete route groups) were retained. Batch route is repeated in a separate fresh app/database to respect existing read limits. Full timing data includes loadEventEnd, DOMContentLoaded, responseStart, FCP, LCP candidates, layout-shift records, long tasks, resource timings. The table reports medians; five samples per condition are useful for preliminary comparison, not statistically meaningful P95. The browser observation window is bounded; LCP is the last observed candidate and layout shift is the sum of non-input shift entries during the window, which is not field CLS. Script evaluation duration and React render commits were not reliably isolated. 

| Target | H1 cold/warm ms | FCP cold/warm ms | Load event cold/warm ms | LCP candidate cold/warm ms | Observed shift sum cold/warm | JS/CSS requests | API count |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |
| Student dashboard | 972/961 | 132/128 | 104/83 | 496/496 | .435/.432 | 6/3 | 7 |
| Practice coding | 275/250 | 128/100 | 88/59 | 224/220 | .348/.348 | 3/2 | 5 |
| Coordinator dashboard | 980/928 | 132/100 | 101/58 | 492/488 | .016/.016 | 6/3 | 6 |

Practice editor readiness median 627/471ms, two long tasks in the five cold samples and five in warm samples (warm median 58ms total). Coordinator chart wrapper readiness median 1009/947ms. Student dashboard and coordinator dashboard recorded zero long tasks during these observation windows. Cold/warm transfer bytes were 159747/2700, 849350/1500 and 277451/2700 respectively. Median shift observations on protected student dashboard and practice suggest a further Stage D loading-state stability candidate: header height/navigation wrapping changes as the auth state initializes, plus page loading-to-content transition. Raw layout-shift source rectangles show the main initial height change from 696 to 674.5px (top 89 to 110.5px). Inspect header and loading container responsibilities and test all roles, widths, auth restoration and keyboard focus before making targeted changes.

The separate coordinator batch repeat completed all five cold/warm pairs with no page exceptions; median H1 958/957ms, FCP 124/104ms, load event 79/59ms, LCP candidate 860/872ms, shift sum .002/.002, six JS and three CSS requests, four API resources, 277451/2700 transferred asset bytes. This independently confirms the non-chart route downloads the chart bundle. Controlled summary and raw data: controlled-summary.json, controlled-bench/verification.json and batch-repeat/verification.json. Pacing by independent synthetic server fixture avoids rate limits while preserving the same app security controls. Repeat those targeted fixtures separately for Stage E, rather than combining high-frequency reload flows.

## Disposition and handoff

**Stage A PASS for the local inspection and baseline objective.** Required build, source graph, representative real-browser workloads, measured optimization candidate evidence, responsive chart reproduction and fresh regression checks are available. Stage B is eligible for separate owner approval. The milestone remains in progress. Broader statistical confidence, route-specific meaningful-content timing beyond heading/data proxies, isolated editor worker readiness/heap and chart rendering cost, precise script evaluation attribution, and comprehensive contrast/assistive technology checks remain limitations. Stage E must compare fixed targeted workloads with sufficient repeated runs and report observed variation. There is no statistically meaningful P95 result from these small browser samples. Rate-limited samples, prior harness failures and expected denied requests remain visible; none are counted as successful baseline timings.

Final isolated replica inventory contained only admin/config/local, confirming all stage-created databases dropped. Owned PID 13964 stopped, ports 27987, 5097/5197, 5098/5198, 5099/5199, 5100/5200, 5101/5201, 5088/5188, 5095/5195 and 5094/5194 confirmed closed. Only stage-owned empty data directory removed. Synthetic seed scripts, build outputs, test logs, screenshots, raw samples and hashes retained in .cache/phase84-stage-a. No previous evidence overwritten. All changes limited to the two documentation reports, progress and ignored benchmark artifacts; no source, dependency, API or security changes. No commit, push, merge or deployment.

