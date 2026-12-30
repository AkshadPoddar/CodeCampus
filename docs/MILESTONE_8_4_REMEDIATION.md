# Milestone 8.4 — frontend performance regression remediation and Stage E re-verification

December 30, 2026. Owner authorization covers the confirmed Stage E frontend performance regressions and Stage E re-verification. Stage F and independent final acceptance are separate stages.

## Entry state and preserved failure

Clean working tree at `2be4820b03421b3e9e3fbb6d5fdb541d420ff956` on `feature/phase-8-production-readiness` (committed Stage E FAIL report). Stage A baseline `0dc9058905b4d31b3babb80586047681abbcce4e`, B–D failed performance candidate `9c530184d5fc6ea6c3b62e29f9556bd525308797`. Accepted 8.2 `b5371981608da00b59b21e39ab75817042e5f244` and 8.3 `9fb7725bfd26cd1a1f49b59d73e094d2f653014c`. At entry all 604 Stage A, 2784 B–D and 1724 Stage E manifest hashes verified. Exact original Stage E report and prior progress saved as `.cache/phase84-remediation/stage-e-failure.md` and `entry-progress.md`. Original evidence directories remain intact.

The mandatory [Performance and correctness](PHASE_8_CONTRACTS.md#performance-and-correctness) requirement and [Stage E execution plan](MILESTONE_8_4_EXECUTION_PLAN.md) require a measured targeted frontend improvement without unrelated regression. The original [Stage E report](MILESTONE_8_4_STAGE_E.md) recorded repeated cold/warm direct-route delays on login, registration, student library, submissions, admin dashboard, problem management and judge usage. Editor readiness medians were adverse and variable. The directly measured delay violated this requirement despite successful byte and correctness improvements.

Inspected the Stage A and B–D import/route diff, current `App.jsx`, `RouteBoundary.jsx`, `AppLayout.jsx`, `AuthRoutes.jsx`, `AuthProvider.jsx`, affected page data hooks, practice `ProblemDetailsPage.jsx`, `CodingWorkspace.jsx`, `MonacoEditor.jsx`, assessment workspace, chart loaders, approved contracts and historical evidence. No backend, API contract, schema, dependency, transport or CSP configuration change was required.

## Controlled reproduction and confirmed cause

Reused exact archive sources and matching previous release/preview assets in a new ignored cache root `.cache/phase84-remediation/`. Same Vite 8.4.1, React 19.3.1, Edge 159, Node 24.14.0, Windows host, fixed 1440×850, unthrottled loopback, actual Express and disposable MongoDB replica `phase77qa` on 27986. Each group had the same synthetic accounts, institution, problems, mock provider, cookies and backend for the two compared variants; A/B and B/A ordering, cold CDP cache clear, warm repeated path and the original meaningful readiness criteria were maintained. No live Atlas or JDoodle accesses. Three initial diagnostic groups, two pairs per workload across cold/warm, yielded 64 direct observations. For each first cold pair recorded a DevTools trace and both variants' exact browser-side mutation timeline; all pairs retained the original Playwright H1/data/editor readiness measurement and resource entries. Diagnostic tracing adds observation overhead and is kept separate from formal timing.

| Failed candidate, first cold diagnostic | Auth refresh finished (ms) | Route JS finished (ms) | Loading fallback (ms) | DOM heading present (ms) | Fallback-to-heading (ms) | Playwright heading (ms) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Login | 114 | 134 | 129 | 432 | 302 | 940 |
| Registration | 92 | 106 | 99 | 410 | 311 | 425 |
| Student library | 154 | 180 | 160 | 472 | 312 | 955 |
| Submissions | 132 | 150 | 139 | 454 | 315 | 915 |
| Admin dashboard | 101 | 111 | 106 | 409 | 304 | 885 |
| Admin problem management | 93 | 115 | 101 | 401 | 301 | 927 |
| Admin judge usage | 160 | 179 | 166 | 470 | 304 | 968 |

The seven paths were eager in Stage A. B placed their lazy imports beneath the shared outlet's Suspense loading boundary. Authentication restored normally; the request to load the selected route module finished promptly. The fallback then stayed committed for roughly 300 ms. For example, after the library module completed at 180 ms, data requests did not start until 474 ms and the heading committed at 472 ms. Baseline heading committed at 167 ms and data requests began at 171 ms. API response durations were short and comparable. React's installed `react-dom` implementation sets `FALLBACK_THROTTLE_MS = 300` and schedules a retry relative to `globalMostRecentFallbackTime`. The trace shows login timer installations at 132/138 ms with 297/291 ms delays; library at 163/189 ms with 297/270 ms delays; and the same timing for all other affected routes. No application minimum-loading timer was found. This is the confirmed shared Suspense retry bottleneck; actual React commit and API starts are delayed even with a warm browser cache. Playwright's polling quantizes some 400–500 ms real DOM headings into approximately 900 ms observations. Both baseline and candidate use the same original readiness criteria, so this explains the magnitude without dismissing the real user delay or changing the benchmark.

The independent frozen-clock browser regression holds the requested route chunk, freezes browser timers, then releases it and polls DOM readiness using Node's clock. The failed B–D build could not reveal login while browser timers were frozen (expected failure), while the revised deferred loader revealed it under the same conditions (PASS). This counterfactual supports causal attribution independently of diagnostic instrumentation. `clock-candidate/`, `clock-final/`, `clock-results.txt`, `matched-diagnostic*/` and `diagnostic-summary.json` preserve the evidence. DevTools events separate refresh/download/evaluation/JS timers from DOM commit, and the network records show the downstream data request delay. No empirical real-user or production guarantee follows from these local tests.

The editor has a second sequence. In the first traced cold pair, Stage A auth finished at approximately 121 ms, problem heading appeared at 142 ms, Monaco module downloaded 141–249 ms, and editor DOM appeared at 477 ms. B–D refresh finished at 118 ms, split practice page module finished at 145 ms, problem heading appeared at 187 ms, Monaco module downloaded 185–321 ms, editor DOM appeared at 510 ms. Both builds had a nested editor Suspense retry; candidate trace installed retries at 199 and 217 ms with 287 and 269 ms timeouts. Large module evaluation and editor initialization vary by sample, and locator polling also amplifies some cold observations. The serial shell import delays the independent practice reads and Monaco startup relative to the eager A shell.

## Targeted changes and attempts

1. Replace the newly introduced lazy route page retry behavior with the same explicit import-on-mount pattern already used by the Stage C practice page route. Loading and existing error recovery remain. Every selected module still loads only after its enclosing route guard mounts the page. Existing Phase 6/7 Suspense routes and chart boundaries continue to work. Three-pair targeted repeats for the seven paths plus editor (`targeted-repeatAuth`, `targeted-repeat`, `targeted-repeatMore`) all completed; the large seven-route regression disappeared, with editor adverse medians remaining. First attempt source/build retained under `remediated`.
2. Extract this loading lifecycle into `client/src/components/deferredComponent.js` and apply it to practice Monaco's loader in `CodingWorkspace.jsx`. This uses ordinary loading state and native dynamic imports, ignores late resolution after unmount and throws failed page imports to the existing route error boundary. Practice editor fallback text area remains via the pre-existing failed module alternative. No custom application caching or state store; browser module cache applies normally. Five target editor pairs in `formal-editorTarget` showed cold 499 → 501 ms and warm 295 → 321 ms. The warm adverse median and later Monaco resource starts justified continuing investigation. Source and build retained under `final`.
3. Restore only the lightweight practice detail page shell to eager loading, as in A. Its independent problem/topic data requests can now start immediately after authorization, and Monaco itself and the worker remain deferred to practice use. Five matched targeted pairs under `final-run-editorTarget` showed cold 1001 → 410 ms, warm 304 → 318 ms, with large baseline cold polling outliers explicitly retained. Warm request timelines show refresh and editor starts in close proximity; the remaining small timing difference is examined again in formal E. This increases the entry versus the B–D split candidate (Vite 357.44 → 381.24 kB) while retaining a substantial reduction from 420.74 kB A. No chart library or Monaco runtime is moved to the entry; the practice shell is the justified partial reversion. Exact final hashes and bundle inventory are recorded against `final-eager`.

New permanent browser regression `client/tests/manual/routeLoading.js` is invoked by `client/tests/manual/phase7Browser.js` for login, registration and protected library. It asserts that the module is requested, the heading is absent before release, and the expected heading commits while browser time is fixed. This directly detects the confirmed retry-timer regression without creating a numerical latency tolerance. Existing navigation, role protections, failure recovery, layout, editor drafts and deadline assertions are preserved.

## Verification results

**Stage E re-verification PASS.** All mandatory local requirements pass. Stage F is eligible for separate owner authorization and has not started.

### Formal matched comparison

All 13 final groups completed before interruption. Recovery independently confirmed 118 Git-clean working client blobs against the final-eager source archive; 108 baseline and 116 failed-candidate blobs also matched. No timing workloads required repetition. Across 16 workloads there were 280 direct observations (140 complete pairs), plus 20 final editor target observations and 26 SPA observations. All valid attempts remain in the distinct evidence directories. All final direct runs had zero page exceptions, failed requests or duplicate JavaScript URLs; 52 HTTP errors were expected anonymous refresh 401 responses. API counts are identical. The table contrasts the original failed Stage E comparison with the fresh paired final comparison, in milliseconds, plus actual cold JS transferred bytes and API counts. Individual values, ranges, warm JS/CSS transfers, paint and local layout observations are in `matched-summary.json`.

| Workload | Pairs/cache | Original A → B–D cold | Original A → B–D warm | Fresh A → final cold | Fresh A → final warm | Cold JS bytes A → final | API count |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Landing | 3 | 103 â†’ 108 | 89 â†’ 93 | 123 â†’ 116 | 86 â†’ 95 | 131511 â†’ 121844 | 2 â†’ 2 |
| Login | 5 | 127 â†’ 663 | 117 â†’ 664 | 123 â†’ 121 | 102 â†’ 109 | 131511 â†’ 124045 | 2 â†’ 2 |
| Registration | 5 | 139 â†’ 416 | 107 â†’ 415 | 125 â†’ 130 | 131 â†’ 112 | 131511 â†’ 125856 | 2 â†’ 2 |
| Student dashboard | 5 | 940 â†’ 934 | 940 â†’ 953 | 931 â†’ 240 | 928 â†’ 222 | 146600 â†’ 138625 | 7 â†’ 7 |
| Monaco editor ready | 5 | 493 â†’ 609 | 303 â†’ 340 | 483 â†’ 408 | 312 â†’ 313 | 827021 â†’ 817355 | 5 â†’ 5 |
| Student library | 5 | 186 â†’ 922 | 181 â†’ 926 | 187 â†’ 185 | 174 â†’ 169 | 131511 â†’ 126115 | 4 â†’ 4 |
| Submissions | 5 | 180 â†’ 923 | 172 â†’ 908 | 188 â†’ 183 | 180 â†’ 179 | 131511 â†’ 125371 | 3 â†’ 3 |
| Coordinator chart | 5 | 934 â†’ 956 | 927 â†’ 936 | 943 â†’ 937 | 932 â†’ 916 | 266270 â†’ 258418 | 6 â†’ 6 |
| Coordinator batches | 5 | 936 â†’ 922 | 912 â†’ 898 | 950 â†’ 924 | 904 â†’ 917 | 266270 â†’ 134647 | 4 â†’ 4 |
| Coordinator students | 3 | 930 â†’ 919 | 913 â†’ 914 | 914 â†’ 919 | 916 â†’ 902 | 266270 â†’ 134647 | 5 â†’ 5 |
| Coordinator individual analytics | 3 | 944 â†’ 928 | 919 â†’ 933 | 937 â†’ 920 | 911 â†’ 918 | 266270 â†’ 134647 | 4 â†’ 4 |
| Coordinator assessment list | 3 | 907 â†’ 934 | 908 â†’ 927 | 923 â†’ 922 | 913 â†’ 918 | 272068 â†’ 129565 | 4 â†’ 4 |
| Admin dashboard | 5 | 203 â†’ 920 | 166 â†’ 913 | 187 â†’ 187 | 163 â†’ 181 | 131511 â†’ 124463 | 3 â†’ 3 |
| Admin problem management | 5 | 190 â†’ 928 | 182 â†’ 936 | 184 â†’ 189 | 166 â†’ 181 | 131511 â†’ 126115 | 4 â†’ 4 |
| Admin institutions | 3 | 926 â†’ 913 | 917 â†’ 903 | 927 â†’ 914 | 921 â†’ 902 | 145466 â†’ 131303 | 3 â†’ 3 |
| Admin judge usage | 5 | 191 â†’ 920 | 181 â†’ 917 | 182 â†’ 191 | 184 â†’ 181 | 131511 â†’ 122866 | 3 â†’ 3 |

### Performance dispositions

All seven original material direct-route regressions are resolved. Login, registration, library, submissions, admin dashboard, problem management and judge usage are unchanged within observed variation, with materially lower latency than the failed candidate. Admin warm medians retain small adverse differences (18 ms dashboard, 15 ms problems) with overlapping ranges and mixed paired differences. Landing has improved transfer with inconclusive latency (three pairs); coordinator batches, students, individual analytics, institutions and assessment list have demonstrably improved transfer with small readiness variation. Coordinator chart readiness is unchanged within variation. Dashboard readiness is demonstrably improved (all five pairs faster in each condition). Monaco cold readiness improved in all five formal pairs; warm readiness is unchanged within variation (312 → 313 ms, overlapping ranges). Pooling the ten final editor pairs yields cold medians 517 → 409 ms and warm 305 → 315 ms, ranges 473–1117/386–551 and 274–496/261–412 ms respectively. The small residual warm difference does not reproduce the material prior route regression. No P95 or field performance claim.

SPA library-to-editor median 853 → 399 ms, back 88 → 78 ms (three pairs); login-to-register 51 → 71 ms, back 58 → 52 ms; admin dashboard-to-problems 88 → 118 ms, back 74 → 78 ms (five pairs each). The two modest forward costs are associated with actual deferred route chunk downloads (2879 and 4271 bytes respectively), and no 300 ms retry delay. Their small-sample latency attribution remains limited; all navigation contracts pass. Cold/warm dashboard local shift medians fell about .43 to .08, editor .35 to approximately zero, chart .02 to approximately zero. These are bounded sample-window observations.

### Final secure build and dependency inventory

| Release metric | Stage A | Failed B–D | Final |
| --- | ---: | ---: | ---: |
| Entry bytes | 420741 | 357436 | 381249 |
| Entry Node gzip bytes | 131199 | 114806 | 121534 |
| Total JS bytes | 4046097 | 4056575 | 4053560 |
| Total JS Node gzip bytes | 1087442 | 1100652 | 1096140 |
| Total CSS bytes | 140346 | 141080 | 141080 |
| Chart bytes | 435806 | 435768 | 435774 |
| Monaco bytes | 2733116 | 2733113 | 2733117 |
| Worker bytes | 281032 | 281032 | 281032 |

Entry reduction from A is 9.39% minified and 7.37% Node gzip. Partial restoration adds 23813 entry bytes versus B–D, retains approximately 39.5 kB minified savings over A and resolves the practice shell waterfall. Vite reported gzip 122.76 kB vs 132.42 kB A. Total generated JS is only 7463 bytes above A (0.18%). Non-chart coordinator cold transfer is 266270 → 134647 bytes; charts remain isolated and render on chart routes. Public/auth pages omit Monaco and charts. The worker hash is unchanged; Monaco functionality and lazy loading remain. Exact chunk graphs and all attempt bundles are in `bundle-summary.json` and the variant inventory files. Existing large Monaco warning remains, no threshold or dependency change. Secure `/api/v1` release and separate explicit loopback preview passed.

### Recovery and fresh verification

Interruption recovery confirmed completed formal results, automated checks and browser outputs; no remaining formal workload. Original Mongo process was absent and task listener probes found no open ports. Phase 6, judge distribution and draft-retry had no completed status at recovery. Interrupted logs preserved and those incomplete workflows rerun against a new disposable replica on 27986. Historic Stage A/B–D/E evidence verified 604/604, 2784/2784 and 1724/1724 with original source/progress snapshots mapped for intentionally amended paths.

Fresh client automated tests 141/141 PASS, ESLint PASS, Postman 397 requests PASS and secure build PASS. Phase 7 passed, including all three new frozen-clock route checks, 63 readiness resize assertions, authentication, authorization, draft and deadline workflows. Responsive 27 runs, 1963 frame/mutation observations with zero document overflow; 693 cold/warm 320px initialization observations and 216 resize observations. All five widths, stable header and favicon 200 verified. Targeted accessibility 11 representative pages, 599 interactive controls, zero unnamed visible controls, 680 measurable contrast samples (minimum 6.833:1), zero below applicable thresholds. Keyboard, error/validation, focus and chart alternative verified. Monaco keyboard toggle moved focus outside to Run Code and route exit disposed editor DOM. No full screen-reader session or complete WCAG conformance claim. Actual CSP chart and worker passed, zero violations. Route regression exercises deep links, history, authorization, role-specific assets and chunk-failure reload recovery.

Reused unchanged independently accepted backend evidence 761/761, focused 382/382, Newman 291 requests/1384 assertions, authorization 260/260. Exact server/API/schema/dependency identity and fresh local browser integration establish applicability. No live Atlas or live JDoodle. Hosted transport and production deployment remain separate gates.

The resumed Phase 6 standard workflow passed all 18 groups with zero browser exceptions or judge usage. Judge distribution passed with injected synthetic provider. Fresh privacy 24/24, membership 5/5 and draft 11/11 passed. Incomplete Phase 6/draft logs are retained separately; resumed runs reused the respective output directories for their completed results. All status files show exit zero for the final required checks. The original failed frozen-clock test is expected and preserved along with successful final checks.

### Approved requirement mapping and verdict

| Approved source / requirement | Remediation and fresh evidence | Result / limitations |
| --- | --- | --- |
| Phase 8 plan §8.4, execution plan E, comparable build and import graphs | Verified 108/116/118 Git-clean blobs, release and preview inventories, same controlled protocol | PASS |
| Phase 8 contracts Performance and correctness, targeted improvement without unrelated regression | Seven repeated direct-route regressions resolved; 280 formal observations, 20 final targeted, 26 SPA; exact ranges and paired samples | PASS; modest related first-transition chunk costs and small residual timing variation documented |
| Plan §8.4 and B/C scope, lazy editor/charts and route dependency loading | 9.39% entry minified reduction; practice shell reversion justified, Monaco and charts isolated, non-chart coordinator transfers reduced, worker identical | PASS; large Monaco chunk warning retained |
| Plan §8.4, preserve Java, drafts, cancellation, scope revalidation, timer and result semantics | Fresh Phase 6/7, judge distribution, privacy/membership/draft, editor/chart and CSP probes; exact unchanged backend evidence reused | PASS |
| Contracts, all 18 Phase 7 routes and earlier workflows, direct URL, role authorization, logout | Fresh standard and route browser tests, three frozen-clock checks, history and reload, error recovery | PASS |
| Contracts, five widths, theme, overflow, layout and favicon | Fresh 1963 frame/mutation observations, 63 readiness resize assertions, stable header, favicon 200, screenshots | PASS |
| Contracts, accessibility keyboard/names/focus/contrast/status/error/empty states | Fresh AX trees, 599 controls, 680 contrast samples, keyboard/dialog/editor/validation checks, chart equivalent | PASS applicable targeted checks; full screen-reader and complete WCAG assessment unverified |
| Contracts, security/privacy, CSP/HTTPS and no new errors | Fresh local CSP/worker/transport build, privacy and scoped workflows, 300 final direct observations with zero exceptions or failed requests, unchanged accepted backend/transport evidence | PASS local; hosted checks remain release gates |
| Execution plan E, client tests/lint/build and relevant API verification | Fresh 141/141 tests, lint, secure build, Postman 397, browser HTTP integration; unchanged server 761/761 and relevant accepted suites reused | PASS |
| Execution plan E, evidence, reproducibility and findings | Original 604/2784/1724 hashes verified, raw attempts, traces, checkpoint, manifest and reports preserved | PASS |

### Reproduction and cleanup

From repository root, `node .cache/phase84-remediation/source-verification.mjs` verifies source snapshots; `verify-prior.mjs` maps historical amended docs and source. Before rerunning builds, recreate dependency junctions in isolated archive parents pointing to `client/node_modules`, set `VITE_API_BASE_URL=/api/v1` for `npm.cmd --prefix <variant>/client run build -- --outDir <release-directory> --manifest`, use explicit `build:preview` with `http://127.0.0.1:5098/api/v1`. Create a new disposable loopback Mongo replica `phase77qa` on 27986, set `CODECAMPUS_TEST_MONGO_PORT=27986`, run `diagnostic.mjs` with diagnosticPublic/Student/Admin, `clock-probe.mjs` candidate/final, `targeted.mjs` repeatAuth/repeat/repeatMore, `formal.mjs editorTarget` and `formal-final.mjs` with groups listed in `formal-results.txt`. Keep new outputs in separate directories. `summarize-final.mjs`, `aggregate-final.mjs`, `inventory-all.mjs` produce comparison summaries. Run `npm.cmd --prefix client test`, `npm.cmd --prefix client run lint`, secure build and `node scripts/validate-postman.mjs`; use preserved regression runners and `accessibility-complete.mjs`, `editor-keyboard-eager.mjs`. No live services required.

Recovery found original Mongo PID 14312 absent. Resumed owned PID 41012 verified `mongo-resumed` exact data path and system-only databases, stopped. Removed only the two confirmed remediation-owned database directories and exact dependency junctions. All 56 IPv4/IPv6 probes on 28 ports returned connection refused. All browser harnesses closed. No unrelated resources modified. No commit, push, merge or deployment. Remaining optimization candidates include supported selective Monaco contributions and further route-transition cost evaluation; no speculative change is necessary to satisfy Stage E. Stage F has not started; independent final acceptance and 8.5 remain unauthorized.
