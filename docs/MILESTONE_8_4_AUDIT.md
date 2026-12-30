# Milestone 8.4 — consolidated frontend implementation evidence

**Implementation-level PASS, December 30, 2026. Independent final acceptance pending separate owner authorization.** Stages A–D passed, the original Stage E failed, and remediation followed by matched Stage E re-verification passed. Stage F consolidates the accepted local implementation evidence. This report is prepared for the later independent audit.

## Scope and source identity

Approved [Phase 8 plan §8.4](PHASE_8_PLAN.md#84-frontend), [performance and correctness contracts](PHASE_8_CONTRACTS.md#performance-and-correctness), [security and privacy](PHASE_8_CONTRACTS.md#security-and-privacy) and [execution plan](MILESTONE_8_4_EXECUTION_PLAN.md) govern the work. Existing role, privacy, assessment, Java, draft, timer, cancellation, result and analytics semantics were preserved. Entry `24a4bb53196b8c2053632a8601166a4f0a630087`, branch `feature/phase-8-production-readiness`, clean at entry. Stage A `0dc9058905b4d31b3babb80586047681abbcce4e`; B–D `9c530184d5fc6ea6c3b62e29f9556bd525308797`; E FAIL `2be4820b03421b3e9e3fbb6d5fdb541d420ff956`. Accepted 8.2 `b5371981608da00b59b21e39ab75817042e5f244`, 8.3 `9fb7725bfd26cd1a1f49b59d73e094d2f653014c`. All 118 committed client files match tested remediation fingerprints. Server, API specification, schema, package/lockfile and Vite configuration have no change since accepted 8.3. Stage F changes documentation only.

## Implementation and historical issue disposition

- [Stage A](MILESTONE_8_4_STAGE_A.md) inspected the route/import graph and recorded 40 measurements. Original dashboard heading 972/961 ms cold/warm, Monaco 627/471, coordinator chart 1009/947, batch 958/957. Monaco 2733.11 kB was already lazy; chart bundle was downloaded on non-chart coordinator routes. Historical contract anchor entry 419.48 kB and actual A entry 420.74 kB are distinct measurements.
- [Stage B](MILESTONE_8_4_STAGE_B.md) split remaining eager page modules, introduced shared route recovery and retained role guards. Entry initially reduced about 15.05% by B–D. [Stage C](MILESTONE_8_4_STAGE_C.md) isolated charts using lazy chart components and separate assessment list, evaluated editor and network readiness, and preserved existing Java/worker contributions, polling and data revalidation. Avoided speculative caching and unsupported editor removal.
- [Stage D](MILESTONE_8_4_STAGE_D.md) reproduced 1163px transient document width at 320px. Recharts retained prior SVG width until ResizeObserver updated the zero-width measuring div. Shared chart CSS constrains grid tracks and uses the chart host as an inline-size query container, wrapper max-width 100cqw and SVG max-width relative to wrapper. This preserves visible charts and legitimate table scrolling. Desktop two-row header reserves dimensions before session restoration; compact menu through 1279px, loading placeholders maintain spacing, favicon added. Five widths verified.
- [Original Stage E failure](MILESTONE_8_4_STAGE_E.md) remains preserved. Repeated direct route regression on seven workloads persisted warm and cold, despite lower entry transfer. The [remediation report](MILESTONE_8_4_REMEDIATION.md) records traces showing module download completed quickly while React retry throttle held fallback approximately 300 ms; Playwright polling amplified some observations to ~900 ms. Explicit ordinary module-loading state using `deferredComponent.js` after auth guard removes the retry delay. Practice Monaco also uses explicit deferred load. Frozen-clock test fails on B–D and succeeds on corrected loader, with final login, registration and protected library probes passing. Practice page shell restored eagerly after evidence of extra import waterfall; editor runtime and worker remain lazy. All attempts and unsuccessful observations retained.

## Build and measured trade-off

| Release metric (bytes) | A | B–D | Final |
| --- | ---: | ---: | ---: |
| Entry JS | 420741 | 357436 | 381249 |
| Entry Node gzip | 131199 | 114806 | 121534 |
| Total generated JS | 4046097 | 4056575 | 4053560 |
| Total JS Node gzip | 1087442 | 1100652 | 1096140 |
| CSS | 140346 | 141080 | 141080 |
| Charts | 435806 | 435768 | 435774 |
| Monaco | 2733116 | 2733113 | 2733117 |
| Worker | 281032 | 281032 | 281032 |

Stage F independently read and compressed release entry files and summed generated JavaScript; worker SHA-256 identical. Entry reduction 9.39% minified / 7.37% Node gzip against actual A, vs 15.05% initial B–D minified. Partial shell restoration adds 23813 bytes vs B–D while eliminating the editor waterfall. Final total output +7463 bytes vs A; this represents generated assets and not every browser download. Monaco remains a large deferred asset; threshold unchanged. Actual public/auth transfers omit Monaco/charts, non-chart coordinator cold JS 266270 → 134647 bytes, chart workload 266270 → 258418. Actual API counts remain identical.

## Matched comparison

Same synthetic fixture within each paired group, actual isolated Express/Mongo replica, Edge 159, Node 24.14.0, Vite 8.4.1, 1440×850, unthrottled loopback, interleaved AB/BA, cold CDP cache clear, warm same route. Stage F recomputed medians and ranges from all 280 formal raw observations over 13 groups, independently matched every reported median and sample count. 20 final target observations and 26 SPA records also retained. Table shows original E A → failed B–D and fresh A → remediated cold/warm medians in ms, actual final cold JS bytes and API counts.

| Workload | Pairs/cache | Original cold | Original warm | Fresh cold | Fresh warm | Cold JS bytes | API count |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Landing | 3 | 103 → 108 | 89 → 93 | 123 → 116 | 86 → 95 | 131511 → 121844 | 2 → 2 |
| Login | 5 | 127 → 663 | 117 → 664 | 123 → 121 | 102 → 109 | 131511 → 124045 | 2 → 2 |
| Registration | 5 | 139 → 416 | 107 → 415 | 125 → 130 | 131 → 112 | 131511 → 125856 | 2 → 2 |
| Student dashboard | 5 | 940 → 934 | 940 → 953 | 931 → 240 | 928 → 222 | 146600 → 138625 | 7 → 7 |
| Monaco editor ready | 5 | 493 → 609 | 303 → 340 | 483 → 408 | 312 → 313 | 827021 → 817355 | 5 → 5 |
| Student library | 5 | 186 → 922 | 181 → 926 | 187 → 185 | 174 → 169 | 131511 → 126115 | 4 → 4 |
| Submissions | 5 | 180 → 923 | 172 → 908 | 188 → 183 | 180 → 179 | 131511 → 125371 | 3 → 3 |
| Coordinator chart | 5 | 934 → 956 | 927 → 936 | 943 → 937 | 932 → 916 | 266270 → 258418 | 6 → 6 |
| Coordinator batches | 5 | 936 → 922 | 912 → 898 | 950 → 924 | 904 → 917 | 266270 → 134647 | 4 → 4 |
| Coordinator students | 3 | 930 → 919 | 913 → 914 | 914 → 919 | 916 → 902 | 266270 → 134647 | 5 → 5 |
| Coordinator individual analytics | 3 | 944 → 928 | 919 → 933 | 937 → 920 | 911 → 918 | 266270 → 134647 | 4 → 4 |
| Coordinator assessment list | 3 | 907 → 934 | 908 → 927 | 923 → 922 | 913 → 918 | 272068 → 129565 | 4 → 4 |
| Admin dashboard | 5 | 203 → 920 | 166 → 913 | 187 → 187 | 163 → 181 | 131511 → 124463 | 3 → 3 |
| Admin problem management | 5 | 190 → 928 | 182 → 936 | 184 → 189 | 166 → 181 | 131511 → 126115 | 4 → 4 |
| Admin institutions | 3 | 926 → 913 | 917 → 903 | 927 → 914 | 921 → 902 | 145466 → 131303 | 3 → 3 |
| Admin judge usage | 5 | 191 → 920 | 181 → 917 | 182 → 191 | 184 → 181 | 131511 → 122866 | 3 → 3 |


Seven material direct-route regressions resolved. Dashboard improved in all five cold and warm pairs, Monaco cold improved in all formal pairs and warm unchanged within variation. Pooled ten editor pairs cold 517→409, warm 305→315 ms with overlapping ranges. Non-chart coordinator byte improvement is demonstrated; readiness generally unchanged within observed variation. Small residual admin warm adverse medians (18 and 15 ms) had overlapping ranges and mixed paired differences; login/landing small differences and limited samples do not establish material regression. SPA library→editor 853→399 ms and back 88→78; login→register 51→71 and back 58→52; admin dashboard→problems 88→118 and back 74→78. Modest first-transition costs correspond to deferred downloads, with no 300 ms delay. No unsupported P95, production guarantee or field CLS claim. Zero page errors/failed requests/duplicate JS in 300 final direct observations, 52 expected anonymous refresh 401s. Layout shift medians improved dashboard .43→.08, practice .35→approximately zero, chart .02→approximately zero (bounded observed windows).

## Responsive, accessibility and regression verification

Final 27 responsive runs, 1963 frame/mutation observations zero document overflow, 693 320px initialization and 216 resize observations, 63/63 separate readiness resize assertions. 320/375/768/1024/1440 verified incl. charts, editor, dialogs/forms/tables, stable authenticated header, favicon 200. Targeted accessibility 11 pages, 599 interactive controls zero unnamed, 680 measurable contrast samples min 6.833:1 zero below threshold, keyboard, focus, loading/error/empty states, labels, chart textual alternative, dialog focus and Monaco Ctrl+M/Tab exit. Screenshots and AX trees in remediation evidence. Full screen-reader session and complete WCAG compliance remain unverified.

| Reused completed Stage E verification (fresh during remediation) | Result |
| --- | --- |
| Client tests, ESLint, secure release, Postman | 141/141, PASS, PASS, 397/397 |
| Phase 6, Phase 7, judge distribution | 3/3 PASS, isolated synthetic provider |
| Frozen-clock tests | 3/3 PASS, original B–D counterexample preserved |
| Privacy/membership/drafts | 24/24 + 5/5 + 11/11 PASS |
| Readiness resize, responsive | 63/63 and 1963 zero overflow |
| Routes/chunk recovery, charts/editor, accessibility/keyboard, CSP | All PASS; worker and chart zero CSP violations |
| Resource listener probes | 56/56 refused at E, 56/56 refused fresh F |

Stage E interruption recovered complete formal data and automated checks. Only Phase 6, judge distribution and draft retry were unfinished and rerun on a new owned replica. Partial logs retained, final runs used respective output directories. Accepted 8.2/8.3 evidence (761/761 full backend, 382/382 focused, Newman 291 requests/1384 assertions, 260/260 authorization) reusable via exact unchanged backend/schema/API/security/dependency source and actual browser API integration. No repeat of unaffected expensive tests in F. No Atlas or live JDoodle. Security preservation includes guard-before-mount, server enforcement of scope and privacy, secure release HTTPS/same-origin configuration, exact origin refresh, local CSP and worker. Hosted transport and production performance remain later gates.

## Approved requirement traceability

| Source and requirement | Stage/implementation | Verification and history | Disposition |
| --- | --- | --- | --- |
| Plan §8.4 / E matched import graph, targeted bytes/readiness | A baseline, B split, C chart, E remediation | Fresh E matched; F raw recomputation and asset hashes | PASS |
| Contracts Performance and correctness, repeat cold/warm no unrelated material regression | B split initially caused retry delay; E explicit loader and practice shell | Original FAIL preserved, three attempts and frozen-clock proof, final matched comparisons | PASS, small related first-transition cost documented |
| Plan §8.4 / C Java, editor/worker/CSP, chart lazy, no arbitrary warning threshold | C and E deferred loaders, chart split, unchanged worker | Fresh E route inventories, editor and CSP; F reuse identity | PASS, Monaco warning retained |
| Plan §8.4 / C preserve drafts, cancellation, scope, deadlines, result/analytics, safe polling | Existing C/earlier APIs, E loading only | Fresh E standard and targeted flows; accepted backend reused | PASS |
| Contracts roles and 18 Phase 7 routes plus earlier workflows, logout/deep links | B guarded routes, E explicit load/failure | Fresh E three browsers and route history/recovery, frozen-clock | PASS |
| Plan §8.4 / D five widths overflow, theme, favicon, loading layout | D host CSS, header, favicon | Fresh E 1963 frames, screenshots, 63 assertions; F recomputed counts | PASS |
| Contracts keyboard focus names contrast status empty/error and no critical a11y | D accessible placeholders/alternatives, E preserved | Fresh E AX/keyboard/contrast, role workflows | PASS targeted; complete WCAG and screen-reader session unverified |
| Contracts security/privacy, CSP, HTTPS; preserve 8.2/8.3 | Guard and lazy lifecycle only; server unchanged | Fresh E local release/preview CSP/privacy and auth, reused accepted backend evidence | PASS local, hosted gates pending |
| E tests/lint/build/relevant APIs | B–D, E fixes | Fresh E tests 141, lint/build, Postman 397; three browsers; 40 targeted assertions | PASS |
| F before/after reports, screenshots, dispositions, reproduction, hash integrity, progress and cleanup | Stage F documentation | Fresh hash reconciliation, resource inspection, [guide](FRONTEND_PERFORMANCE.md), [Stage F report](MILESTONE_8_4_STAGE_F.md) | PASS |

## Evidence and operational handoff

Stage A `.cache/phase84-stage-a/`, B–D `.cache/phase84-implementation/`, original failed E `.cache/phase84-ef/`, remediation `.cache/phase84-remediation/`, Stage F `.cache/phase84-stage-f/`. All 604 + 2784 + 1724 + 2078 = 7190 historical hashes verified, historical progress and amended source/report snapshots mapped explicitly. Stage F saves reconciliation, bundle recalculation, process and listener checks, entry progress and its own hash manifest. Existing raw browser timing, build manifests, screenshots, fixtures and scripts remain available for independent review. [Frontend performance guide](FRONTEND_PERFORMANCE.md) provides reproduction, configuration, failure diagnosis and rollback considerations.

Deferred selective supported Monaco contributions and first-transition cost evaluation require new evidence and scope approval. Local synthetic timing does not establish production performance; hosted production, CI/CD, deployment, full screen-reader testing and complete WCAG compliance remain unverified. Stage F completed local documentation and preservation. No application changes, independent acceptance, Milestone 8.5, release, Git commit, push or merge. Proposed owner manual commit after review: `docs: consolidate frontend performance evidence (8.4 Stage F)`.


# Independent final acceptance audit — December 30, 2026

**PASS — Milestone 8.4 independent local acceptance.** All 21 traceability rows for applicable mandatory requirements pass, with zero failed and zero blocked rows. The approved Phase 8 plan §8.4, Phase 8 contracts (Performance and correctness; Security and privacy; Acceptance decisions), existing Milestone 8.4 execution plan A–F and independent audit gate, and earlier applicable contracts govern this decision. The original Stage E FAIL remains in the record. A low-severity route-loading trade-off is documented below. Phase 8 is still in progress. Milestone 8.5 requires separate owner authorization.

## Repository and evidence identity

Clean entry in `C:\Users\aksha\CodeCampus`, branch `feature/phase-8-production-readiness`, HEAD `aa141b4b732fb96a47a0fb60a211b06d673a005b`. Actual Git history confirms:

| Checkpoint | Commit |
| --- | --- |
| Independent 8.2 acceptance | `b5371981608da00b59b21e39ab75817042e5f244` |
| Independent 8.3 acceptance | `9fb7725bfd26cd1a1f49b59d73e094d2f653014c` |
| Stage A | `0dc9058905b4d31b3babb80586047681abbcce4e` |
| B–D implementation | `9c530184d5fc6ea6c3b62e29f9556bd525308797` |
| Original E FAIL | `2be4820b03421b3e9e3fbb6d5fdb541d420ff956` |
| Remediation/E PASS | `24a4bb53196b8c2053632a8601166a4f0a630087` |
| Stage F | `aa141b4b732fb96a47a0fb60a211b06d673a005b` |

Independent ignored root `.cache/phase84-independent/` holds entry Git status/history, changed paths, exact document snapshots, tree hashes, logs, scripts, screenshots, build outputs, raw observations, checkpoint, matrix and manifest. All 108 Stage A, 116 failed B–D and 118 final archive client files match committed Git blobs. All 118 historical working fingerprints match fresh SHA-256 and Git hashes, linked to the final archive. Stage F altered documentation only. Complete server and Postman trees, client dependencies, Vite configuration, API specification and schema, and client config/hooks/services/auth context match accepted 8.3. Business rules, indexes, scheduling and accounting are unchanged. See `source-identity.json` and `unchanged-tree-identities.txt`.

| Historical manifest | Verified | Mismatches |
| --- | ---: | ---: |
| A | 604 | 0 |
| B–D | 2784 | 0 |
| Original E | 1724 | 0 |
| Remediation/E re-verification | 2078 | 0 |
| F | 13 | 0 |
| Total | 7203 | 0 |

Hashes were recomputed from file bytes, mapping superseded documents/source to exact preserved snapshots. Stage F progress and audit versions are preserved as independent entry snapshots before this append. Original baseline, every retained failed attempt, interruption and resumed verification file remains intact. Recalculation of original E's 366 raw observations (364 paired, two unpaired) reproduced every original median/count. Recalculation of 13 formal final historical groups reproduced 280 observations, every median/count, 20 additional targeted and 26 SPA records. Historical 1963 responsive samples with zero overflow, 599 controls and 680 contrast samples reconciled. Evidence `reconciliation.json`, `original-failure-recalculated.json`, `comparison-integrity.json`, `diagnostic-recalculated.json`.

## Fresh secure builds and route architecture

Isolated Git archives used the same installed lockfiles, inherited root ignore rule and parent dependency junctions. Node 24.14.0, npm 11.9.0, Vite 8.4.1, Windows 10.0.26300 x64, Ryzen 7 7735HS, 16 logical processors, approximately 14.33 GB RAM. All three secure releases with `VITE_API_BASE_URL=/api/v1` and all three explicit loopback preview builds passed. Exact fresh release bytes:

| Metric | A | B–D | Final |
| --- | ---: | ---: | ---: |
| Entry JS | 420741 | 357436 | 381249 |
| Entry JS Node gzip | 131199 | 114806 | 121534 |
| Total JS including worker | 4046097 | 4056575 | 4053560 |
| Total JS Node gzip | 1087442 | 1100652 | 1096140 |
| Total CSS | 140346 | 141080 | 141080 |
| Total CSS Node gzip | 27395 | 27754 | 27754 |
| Charts | 435806 | 435768 | 435774 |
| Monaco | 2733116 | 2733113 | 2733117 |
| Worker | 281032 | 281032 | 281032 |

Reproduced **9.39% minified / 7.37% Node gzip** entry reduction via `(A − final)/A × 100`. Historical A Vite gzip 132.41 kB (matched A 132.42) uses Vite compression settings, while consistently applied Node zlib gzip gives 131199 bytes; final Vite 122.76 kB, Node 121534 bytes. Fresh exact byte counts agree with historical matched builds. Final entry 381249 bytes rounds to 381.25 decimal kB. Practice shell restoration adds 23813 bytes vs B–D, retaining 39492 minified entry bytes saved vs A. Total generated JS +7463 bytes represents split modules and recovery metadata. Inventories hold each asset SHA-256, Node gzip, manifest static/dynamic entry closure and individual chunks. Worker SHA-256 identical. The Monaco warning remains visible at 500 kB; required Java commands, syntax, Find, folding, indentation, keyboard, local worker and fallback justify retaining the deferred 2.73 MB editor asset. Browser route downloads below establish actual transfer, distinct from generated total. Evidence `bundle-summary.json`, variant inventories and build logs.

Actual `App.jsx` uses ordinary asynchronous `deferredComponent.js` state for formerly eager pages, loading on mount, updating on import resolution, and ignoring resolved/rejected promises after unmount via its active flag. Native module caching avoids duplicated runtime downloads. `RouteBoundary.jsx` handles rejected imports with reload/overview recovery and pathname reset. `AuthRoutes.jsx` gates page mounting on session restoration and sign-out, user-keyed outlets and auth generation protect old-account state, and server endpoints enforce role/ownership/college scope. Existing Phase 6/7 Suspense and coordinator scope gate remain. Practice shell eager, `CodingWorkspace.jsx` deferred Monaco and fallback textarea preserve draft value and commands; assessment uses its preserved lazy editor. Chart loading isolated through `LazyAnalyticsCharts.jsx`. Unchanged hooks/services and keyed effects preserve revalidation and polling. Fresh route regression verifies direct URL, refresh, history, wrong roles and failed chunk reload; it also held a guest chunk while navigating home and a protected submissions chunk while logging out and switching to admin, with no stale old page or unhandled rejection. `regression/routes` contains assertions and actual assets.

## Original E failure and independent comparison

Recomputed the failed E medians and diagnostic mutation/CDP timers. Failed login chunk finished around 134 ms, fallback at 129, DOM heading 432 and Playwright heading 940; retry timers 297/291 ms. Library chunk finished at 180, fallback 160, DOM heading 472, observation 955 ms. Original editor practice shell finished at 145 ms before data at 170 ms vs 126 ms in A; Monaco began at 185 ms vs 141 ms, with editor retry timers about 287/269 ms. These traces distinguish React fallback retry, polling amplification and the request waterfall. Fresh identical held-login-chunk frozen-clock probe B–D failed as expected (exit 1, timer wait after module resolved), final passed. Fresh tracked Phase 7 all three frozen clocks passed (login/register/protected library). Original failure history remains intact.

Fresh comparisons used real local Express and disposable writable MongoDB 8.0.38 `phase77qa` per group, same synthetic fixture, actor/session, role, origin and backend, four synthetic users, two institutions, two problems and four cases. Count inventories match historical fixtures. Identical Edge 159.0.4402.78, 1440×850, unthrottled CPU/network, AB/BA, CDP cache clear before cold, repeat same route warm. Common origin 5198 (variants 5199/5200, API 5098). Same H1 plus original workload-specific readiness; Monaco/chart use meaningful readiness, with 500ms observation window for actual network/paint/shift/long-task resources. Eight primary groups yield 228 observations and two targeted groups 60 additional (registration/library/submissions), with supplemental DOM mutation timestamps and same readiness. All 288 direct samples paired, plus 32 SPA observations. All valid unfavorable data retained. Table shows rounded pooled medians ms with primary and supplemental observations; ranges and raw rows in `matched-summary.json` and `targeted-summary.json`.

| Workload | Pairs/cache | Original E A → B–D cold/warm | Fresh A → final cold | Fresh A → final warm | Classification |
| --- | ---: | --- | ---: | ---: | --- |
| Login | 5 | 127→663 / 117→664 | 119→128 | 119→117 | Unchanged within variation |
| Registration | 10 | 139→416 / 107→415 | 143→160 | 137→144 | Unchanged within variation after targeted repeat |
| Student library | 10 | 186→922 / 181→926 | 197→223 | 188→202 | Modest measured readiness regression, related split cost |
| Submissions | 10 | 180→923 / 172→908 | 186→206 | 189→210 | Modest measured readiness regression, related split cost |
| Admin dashboard | 5 | 203→920 / 166→913 | 205→203 | 194→182 | Unchanged within variation |
| Admin problems | 5 | 190→928 / 182→936 | 216→207 | 207→189 | Unchanged within variation |
| Admin judge usage | 5 | 191→920 / 181→917 | 174→173 | 164→165 | Unchanged within variation |
| Student dashboard H1 | 3 | 940→934 / 940→953 | 922→199 | 938→199 | Demonstrably improved, every pair |
| Monaco meaningful readiness | 5 | 493→609 / 303→340 | 505→387 | 346→226 | Cold demonstrably improved, warm favorable but variable |
| Coordinator chart | 3 | 934→956 / 927→936 | 972→945 | 936→966 | Unchanged within measured variation across historical and fresh |
| Coordinator batches | 5 | 936→922 / 912→898 | 927→931 | 903→912 | Readiness unchanged, transfer improved |
| Landing | 3 | 103→108 / 89→93 | 122→126 | 134→112 | Readiness unchanged within variation, transfer improved |
| Admin institutions | 3 | 926→913 / 917→903 | 957→941 | 908→933 | Readiness unchanged within variation, transfer improved |

Targeted registration repeat 143→151 cold, 138→137 warm, mixed paired differences; DOM 104→132 and 103→112 ms. Pooled ranges overlap (cold 99–209 vs 128–225, warm 106–151 vs 103–183). Library repeat 203→239 cold, 181→196 warm, DOM 144→179 and 132→142. Submissions repeat 184→205 cold, 193→209 warm, DOM 125→153 and 133→160. Pooled library ranges 129–229 vs 192–261 cold and 139–201 vs 121–213 warm; submissions 154–226 vs 191–223 cold and 100–206 vs 181–232 warm. Library slower 8/10 cold and 7/10 warm, submissions 8/10 and 9/10; supplemental submissions DOM slower 4/5 cold and 5/5 warm. Warm traces show refresh completion followed by JudgePages fetch (300-byte cache revalidation, 6–10 ms), then heading/data request without retry delay. Pair 4 heading 147→160 ms, chunk 149–155 ms, data request 150→162 ms with near-equivalent auth timing. This substantiates a modest related direct-route latency cost along with variable refresh and locator polling. All seven original material fallback-delay regressions resolved. The approved contract calls for measured targeted improvement and absence of unrelated regression; the directly related byte/latency trade-off is disclosed, with no demonstrated separate unrelated material regression. No new threshold or waiver is introduced.

Fresh cold JS transfers for public/auth, library and submissions fall from 131511 B to 121844 landing / 124045 login / 125856 register / 126115 library / 125371 submissions. Monaco 827021→817355, dashboard 146600→138625, chart 266270→258418, non-chart batch 266270→134647. SPA median library→editor 941→439, back 100→88 (six pairs); login→register 57→70, back 57→74; admin dashboard→problems 87→97, back 89→92 (five pairs each). First forward chunk cost documented. Historical final non-chart coordinator students, individual analytics and assessment list (three pairs each) reused through source/fixture identity and raw reconciliation; transfer reduced and readiness unchanged within variation. Actual API counts unchanged per workload (dashboard 7, editor 5, chart 6, batch 4, library 4, submissions/admin dashboard/judge usage 3, public/auth 2). All 288 direct samples zero duplicated JS URLs, page exceptions and failed requests; 72 expected anonymous refresh 401. Baseline favicon console 404s absent on final. Fresh route/chart/editor probes confirm public/auth omit heavy dependencies, non-chart coordinator views omit chart implementation, chart renders on demand, practice and assessment load Monaco, unrelated role modules absent, no material waterfall and no duplicate assets on repeated editor visits. Local worker actual request recorded by editor and CSP probes. No P95 estimate or field-performance guarantee.

## Fresh workflows, responsive, accessibility and security

| Fresh procedure | Result | Evidence |
| --- | --- | --- |
| `npm.cmd --prefix client test` | 141/141 PASS, zero failed/skipped | `client-tests.log` |
| `npm.cmd --prefix client run lint` | PASS | `client-lint.log` |
| Secure release and local-preview builds | Six PASS on three revisions | Variant directories |
| `node scripts/validate-postman.mjs` | 397/397 PASS | `postman.log` |
| Phase 7 standard production-preview browser | PASS, 3/3 frozen clocks, 63/63 readiness resize, three mock calls, zero exceptions | `regression/phase7` and log |
| Phase 6 standard production-preview browser | PASS 18 workflow groups, zero browser exceptions or judge usage | `regression/phase6` and log |
| Practice distribution injected synthetic provider | PASS seven-case acceptance/mismatch, history, totals, badge, sample/custom runs, duplicate clicks, errors and quota | `regression-judge-dist.log` |
| Privacy, membership, draft/lifecycle | PASS 24 + 5 + 11 = 40/40; 8/0/3 mock calls | Respective regression directories/logs |
| Route loading, held imports, role guards, deep links, history, recovery | PASS | `regression/routes` |
| Chart/editor network, fallback, Java syntax, worker, draft, transitions | PASS | `regression/charts-editor` |
| Responsive probe | 27 runs, 1998 frame/mutation observations, zero overflow at 320/375/768/1024/1440, favicon 200 | `regression/responsive/frames.json`, screenshots |
| Accessibility probe | PASS 11 pages, 599 controls, 0 unnamed, 680 contrast samples, minimum 6.833:1, 0 failures | `accessibility-complete/accessibility-results.json`, AX trees |
| Editor keyboard and disposal | Ctrl+M announced tab navigation, Tab reached Run Code, route exit disposed editor DOM | `editor-keyboard` and log |
| Explicit local CSP | PASS chart/worker, zero policy violations | `regression/csp/csp.json` |
| Actual local HTTPS regression | 11/11 groups PASS, two HTTPS topologies, cookie rotation/logout, worker/CSP and cleartext rejection | `https-browser.json` |

Responsive sensitive sampling covered cold/warm 320 initialization, chart mount, viewport resize, navigation, session restoration, forms/tables and editor. Inspected readiness-320 and editor-375 screenshots showing chart/table and Java workspace contained, compact navigation and stable header. This independently resolves the transient 1163px document width at 320. Keyboard Tab sequences, skip link solid outline, menu, form labels/validation announcements, dialog focus containment/Escape restoration, loading/error/empty states, chart textual equivalents, Java editor functionality and computed contrast checked with browser assertions, AX snapshots and manually inspected screenshots. Full screen-reader session and complete WCAG conformance remain unverified; applicable targeted keyboard/assistive technology requirements verified. Expected auth/authorization 401/403/404, conflicts, controlled offline and deliberate chunk failure were preserved in targeted logs. No unexpected final exceptions or console errors.

8.2 security acceptance is preserved. Fresh secure build and 11 actual HTTPS groups confirm secure API configuration, same/cross-origin secure HttpOnly SameSite=Lax cookie refresh/logout, HTTPS-to-HTTP and cleartext release configuration/credential rejection, escaped content and no hidden sentinel, exact CSP and local worker. Explicit loopback preview remains available. Test TLS certificate/key generated solely for one-day loopback verification and removed. Production-mode configuration used synthetic values and actual DB connection explicitly loopback. Role/membership loss, scope denial, stale account/draft response, small-sample/complementary suppression, own released results, server-authoritative assessment deadlines and coordinator monitoring passed fresh actual local HTTP integration. Source reviewed independently. Prior 8.2 accepted 30/30 local criteria, 71 boundary assertions and earlier API tests remain applicable to unchanged server and API config. 8.3 accepted 761/761 real replica-set backend tests, focused 382/382, Newman 291 requests/1384 assertions, 260/260 authorization, benchmark and invariant evidence reused via exact Git identity plus fresh affected integration. No starter dataset change, extra API requests, poll-frequency changes, backend logic/query/index changes or accounting changes.

Fresh passes are recorded above; expected failed verification is the independently reproduced B–D frozen-clock login, with exit 1 and preserved log. The final candidate passes. Reused results are individually justified by exact source identity and affected real local integration. Replaying the full unchanged server suite, expensive backend benchmarks and Newman suites was skipped under the approved reuse boundary. Hosted TLS/DB, production deployment, CI, full WCAG/screen-reader verification and real-user field performance are later or outside local acceptance. No production credentials, Atlas or live JDoodle used.

## Documentation and operational readiness

Reviewed README, project spec, Phase 8 plan/contracts, execution plan, Stage A–F reports, original E failure/remediation, consolidated audit, frontend performance guide, prior independent acceptance reports, architecture, API, schema and progress. Original stage reports and guide retain the record as of authoring; this independent append records acceptance. Stage F size/timing comparisons, issue disposition, reproduction and operational troubleshooting match the source/evidence inspected. The approved local browser method and command paths remain reproducible with fresh ignored directories and local fixture. Copied audit harnesses changed only evidence/output paths, added two held-import assertions and supplementary DOM timing (same primary readiness definition); prior assertions intact. Detailed scripts and command sequence are preserved in the independent root, including source archives and asset inventories. Historical F hashes after append map to exact `entry-audit.md` and `entry-progress.md`. Independent manifest and verification report enumerate and hash retained files and final documentation.

Each browser harness closed owned browsers/servers and dropped its own synthetic DB. Both owned replicas verified system-only (admin/config/local) before exact PIDs stopped. Removed only two confirmed data paths and three dependency junctions after containment checks. 56/56 IPv4/IPv6 fixed-port probes refused connection. HTTPS dynamic listeners were closed in the harness finally block and process exit; ephemeral TLS key/cert removed. No unrelated process terminated. Historical fixtures/builds/observations preserved. Zero live Atlas and JDoodle requests, no deployment, application/test/source/dependency/API/schema/index changes, commit, push, merge or staging. Final tracked edits consist of this audit append and progress append. Whitespace clean. Evidence ignored. Suggested manual documentation commit after owner approval: `docs: complete milestone 8.4 independent frontend acceptance`.

## Independent requirement traceability matrix

The rows decompose the existing approved requirements for traceability. Source references use the actual plan and contract headings. Fresh means executed independently in this audit. Reused means exact source and historical evidence applicability verified.

| Approved source reference | Requirement | Independent implementation and verification evidence | Historical disposition and limitations | Verdict |
| --- | --- | --- | --- | --- |
| Execution plan A; independent audit prerequisite | Exact committed baseline and accepted 8.2/8.3 prerequisites | Fresh Git history/tree hashes, archive 108/116/118 fingerprints, 118/118 current SHA and Git blobs | Prior acceptances retained; Stage F doc-only | PASS |
| Plan §8.4; execution plan A/E | Repeatable secure release baseline, inventory, import graph and browser waterfall | Fresh six builds, asset SHA, manifest closure, Node gzip, historical measurement reconciliation and browser resources | Historical contract entry anchor 419.48 kB distinct from actual A 420.74 kB; compression methods identified | PASS |
| Execution plan A | Baseline fixtures, current tests, responsive/accessibility risks and documented limits | Reused 604/604 Stage A evidence; fresh equivalent fixtures, tests and five widths | Original chart 1163px, header movement and unnecessary coordinator dependency preserved | PASS |
| Plan §8.4; contracts Performance and correctness; execution plan B | Split remaining eager routes according to measured entry cost, compare route downloads | Fresh 420741→381249 entry, public/auth and batch transfer savings, manifest closures and network checks | B–D initial ~15% saving; shell restoration justified by waterfall | PASS |
| Execution plan B; Plan §8.4 | Direct URLs, all role guards, loading/error/recovery and navigation | Fresh held imports, three frozen-clock regressions, navigation/logout/account switching, reload/history, failed chunk recovery; inspected deferred lifecycle, pathname boundary, keyed guard | Original Stage E timer delay reproduced and resolved | PASS |
| Execution plan B/C; contracts Performance and correctness | Preserve lazy boundaries, shared dependencies, no duplicate downloads | Fresh 288 observations, zero duplicate JS URLs; route assets, chart/worker tests, repeated editor visits zero new asset downloads | Monaco remains deferred; size warning unchanged | PASS |
| Plan §8.4; execution plan C | Preserve Java editor, worker, fallback, drafts and commands | Fresh chart/editor suite, injected practice judge, Phase 7 workspace, editor keyboard/disposal, CSP; source review | Required Java contributions preserved | PASS |
| Execution plan C; Plan §8.4 | Chart rendering, data summaries, chart separation and workflows | Fresh chart dependency/render/failure/resize, privacy and monitoring; coordinator chart/batch comparisons | Lazy charts and text/table summaries preserved | PASS |
| Execution plan C; Plan §8.4 | Safe abort/poll behavior; preserve deadlines, cancellation, drafts, results and analytics | Fresh Phase 6/7 and 40 focused assertions, route transitions, identical server/hooks/services, equivalent API counts | Necessary revalidation retained | PASS |
| Execution plan D; contracts Performance and correctness | Five widths, responsive overflow, theme, layout, screenshots | Fresh 27 runs/1998 frames zero overflow, 63 permanent resize assertions; inspected narrow chart/editor screenshots | Transient 1163px overflow resolved; legitimate component scrolling | PASS |
| Execution plan D; Plan §8.4 | Favicon, actual console errors, mandatory usability/loading/menu defects | Fresh favicon 200, header stability, compact keyboard menu, fallback/error paths, no unexpected final direct exception or failure | Historical missing favicon/header shift resolved | PASS |
| Execution plan D; contracts Performance and correctness | Keyboard, focus, names, labels, contrast, status, empty/error UI, assistive technology and screenshots | Fresh AX and contrast 11 pages, 599 controls/680 samples, eight keyboard sequences, dialog focus, validation, chart equivalent, editor keyboard | Full screen-reader session and complete WCAG assessment unverified; applicable targeted assistive checks passed | PASS |
| Execution plan E; contracts Performance and correctness | Same runtime/fixture/viewport and repeat direct/SPA/editor readiness; individual observations/variation | Fresh 288 matched direct, 32 SPA, historical fixture counts/version, 60 targeted observations with DOM timestamps | No supported P95 | PASS |
| Execution plan E; contracts Performance and correctness | Targeted byte/startup/editor improvement without unrelated regression and no warning threshold change | Fresh entry, dashboard and cold editor improvement; original seven material delays resolved; matched transfers/API counts; targeted related library/submissions cost quantified | Related small measured direct latency regressions disclosed in finding 8.4-A-01; no unrelated regression outside observed variation demonstrated | PASS |
| Execution plan E; Plan §8.4 | Complete client tests, lint, secure build | Fresh 141/141, lint, secure release and preview builds | Existing large Monaco warning remains and features preserved | PASS |
| Execution plan E; contracts Performance and correctness | All 18 Phase 7 routes and earlier workflows | Fresh standard Phase 7 and Phase 6, practice judge, role switches, deep links, 63 resizes and three clocks | Historical workflow evidence corroborated fresh | PASS |
| Execution plan E; contracts Security and privacy; Plan §8.4 | Role authorization, ownership/scope, protected state, privacy and assessment integrity | Fresh 40/40 targeted browser, direct role denial, pending-load tests, mock judge, immutable server tree | Reused backend authorization/privacy semantics; documented inference limits remain | PASS |
| Execution plan E; contracts Security and privacy | Secure API transport, HTTPS/cookies, exact origin and CSP including local Monaco worker | Fresh local TLS 11/11, worker/chart CSP, client transport tests and escaped content | Accepted 8.2 controls preserved; actual host gates remain later | PASS |
| Execution plan E; relevant API verification and earlier contracts | Preserve accepted backend correctness/performance and affected API behavior | Fresh Postman 397, actual browser HTTP/DB integration, unchanged API counts; reused exact 8.3 761/761, focused 382/382, 291/1384 Newman, 260/260 authorization | No expensive unchanged backend tests/benchmarks replayed | PASS |
| Execution plan F; independent audit | Consolidate before/after evidence, screenshot links, findings, commands, progress and preserve history | Fresh raw reconciliation, 7203/7203 historical hashes, dedicated report, matrix, logs and manifest, documentation/snapshots | Original E FAIL and every retained attempt/interruption preserved | PASS |
| Execution plan F; independent audit; contracts Acceptance decisions | Clean owned resources; final decision with later production gates preserved | Both replicas system-only before stopping, exact PIDs gone, five owned paths removed, 56/56 listener probes refused; audit/progress documentation only | No deployment, staging, commit, Phase 8 completion or 8.5 implementation | PASS |

**Totals: 21 PASS, 0 FAIL, 0 BLOCKED.**

## Findings and dispositions

**8.4-A-01 — Low, related route-loading latency cost.** Affects Plan §8.4, execution plan B/E and Performance and correctness; files `client/src/App.jsx`, `client/src/components/deferredComponent.js` and deferred library/submissions routes. Reproduce `formal-final.mjs finalLibrary` and `targeted-repeat.mjs independentStudent` in the independent root using the controlled setup. Raw samples, `targeted-summary.json`, paired medians, DOM observations and network timelines support library +26/+14 ms and submissions +20/+21 ms pooled cold/warm, with repeat adverse medians and actual post-auth deferred module requests. User impact is a modest measured direct route reveal delay associated with entry and route transfer savings. The original ~300 ms timer wait is absent and API counts remain identical. The approved performance gate requires targeted improvement and no unrelated regression; this directly related byte/latency trade-off is explicitly recorded. No separate unrelated material regression demonstrated. If optimization receives separate authorization, evaluate measured route scheduling or safe prefetch for these routes with authorization, actual transfer and repeated readiness preserved. No source fix applied.

The seven original high-impact latency findings are closed on matched and frozen-clock evidence. The transient chart overflow finding is closed on sensitive sampling. Monaco size warning is a measured limitation with actual lazy loading and required features justified. Full screen-reader/WCAG conformance, hosted release checks and field performance remain unverified as documented. No confirmed unresolved mandatory local failure or blocker.

**Milestone 8.4 independently accepted.** Ready for separately authorized Milestone 8.5, with later production-release gates preserved. Await owner approval.
