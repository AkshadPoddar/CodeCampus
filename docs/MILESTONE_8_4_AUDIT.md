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
