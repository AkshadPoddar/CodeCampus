# Milestone 8.4 Stage D - responsive design, accessibility and implementation verification

**PASS - local combined implementation checkpoint, December 30, 2026.** Stages B and C passed in order. Stage E comparative benchmarking, Stage F consolidation and independent acceptance remain separately authorized work. The Stage A baseline and previous 8.2/8.3 acceptance evidence are preserved.

## Corrections

- Recharts ResponsiveContainer measures the outside host and intentionally renders its internal measuring div at zero width with visible overflow. The old measured SVG width could exceed the 320px viewport before ResizeObserver updated it; the coordinator chart also lacked the student-only sizing CSS. The first attempted percentage max-width incorrectly collapsed the chart inside the measuring div and was rejected after real browser visibility verification.
- Shared analyticsCharts.css establishes non-negative constrained grid tracks and an inline-size query container on each chart host. The Recharts wrapper is limited to 100cqw relative to that host (not its zero-width measuring div); SVG is limited to its wrapper. This prevents the old dimensions from expanding the document before observer reconciliation, without using overflow clipping. Both trend and pie retain their size/labels/data; fixed-height loading and unavailable chart placeholders reserve the chart area. Existing table scrolling remains functional. Phase 7 section/form static grid tracks use minmax(0,1fr).
- The role-dependent desktop header previously switched from a single row to a wrapping two-row layout after session restoration. A consistent two-row desktop header reserves space from first render; up to 1279px the existing menu toggle avoids crowded navigation. The main container reserves viewport space so the footer does not flash and move when long pages load. Session/route status shares padding. No artificial delay or protected content before authorization. The existing theme, labels, route paths, role links and footer are retained.
- Added local favicon.svg using the existing green brand palette/code glyph and HTML icon link. Dev and production local-preview HTTP 200, image/svg+xml, no missing favicon in final targeted network logs.
- Permanent regression in client/tests/manual/phase7Browser.js checks visible readiness chart, immediate document widths and eight animation frames at 1440/320/375/768/1024/1440/320. It also checks the favicon status/content type. Existing assertions retained. New test also records a 320px screenshot.

## Responsive and accessibility verification

Stage A resize document 320 -> 1163px then back to 320 by next 25ms sample. Corrected D browser measured 27 workloads and 2280 animation-frame, mutation, immediate and/or resize-event observations; zero document overflow >2px. Six independent 320px chart cold/warm starts (three pairs, 740 observations) had width exactly 320 including initialization; chart rendered at 254px. Seven resize conditions (236 observations) passed including two desktop-to-320 transitions, chart still visible. Settled chart widths at 320/375/768/1024/1440 were 254/309/679/925/1130px. Chart-to-Topics and Topics-to-Readiness navigation retained correct content and no document overflow. Permanent standard browser regression captured another 63 immediate/frame measurements, all exact document width. D final privacy historical trace at 320 remained 320 immediately and at subsequent delays, including readiness; component-level scroll tables still contained within the document.

Representative live pages inspected at all five widths: student dashboard, Java workspace, coordinator analytics and batches, administrator problem and institution pages, registration, plus standard Phase 6/7 routes/dialogs/management, and targeted privacy, membership, draft and assessment workflows. 320px readiness screenshot visually inspected: pie and table visible and contained, theme retained. Keyboard Tab focuses Skip to content with solid focus outline; Enter opens mobile navigation and follows Get started (aria-expanded checked). Phase 6 verifies dialog focus containment/Escape, retry and mobile navigation; Phase 7 verifies assessment dialog focus and cancellation behavior. Existing explicit labels, loading role=status, alert and native form control behavior preserved.

Sampled existing foreground/background contrast calculations (source colors) show body 15.34:1, navigation 7.92:1, focus against base 12.90:1, analytics muted 8.04:1, chart status 8.31:1 and error 9.59:1. These are limited theme samples, not a complete contrast audit. No screen reader session was run; complete assistive technology review belongs to the comparative verification/acceptance work.

Desktop student dashboard and practice restoration observed stable 111px header height and main top in all 12 candidate reloads; 320px coordinator chart start has stable 79px header. Stage A source rectangles showed main moving from 89 to 110.5px. Short bounded no-input layout-shift sum observations (medians, not field CLS) changed from Stage A .435/.432 cold/warm on student dashboard to .083/.083 and .348/.348 for practice to .00245/.00245. Remaining shifts exist due to data arrivals; do not claim zero CLS. User role links stay gated while restoring auth.

## Preliminary bundle and timing comparison

Same secure release configuration, Node 24.14.0, Vite 8.4.1. Final build 12.98s with parallel implementation verification affecting elapsed time; Stage A 3.26s. Only large Monaco chunk warning and outside-output directory warning remain. No warning threshold change.

| Generated asset | Stage A kB | Final D kB | A Vite gzip kB | D Vite gzip kB |
| --- | ---: | ---: | ---: | ---: |
| Main application | 420.74 | 357.43 | 132.41 | 115.96 |
| Monaco | 2733.11 | 2733.11 | 700.07 | 700.08 |
| Chart bundle | 435.80 | 435.76 | 123.64 | 123.63 |
| Editor worker | 281.03 | 281.03 | — | 85.91 (Node gzip) |
| Total JS including worker | 4046.10 | 4056.58 | 1087.42 (Node gzip) | 1100.75 (Node gzip) |
| Total CSS | 140.35 | 141.08 | 27.40 (Node gzip) | 27.75 (Node gzip) |

Entry reduced 63.31kB (15.05%); total generated code slightly increased because of additional lazy modules/metadata and loading/recovery implementation. Stage A and D independent Node gzip also available for exact per-file comparison. Full final asset inventory / static dependency graph includes exact bytes, both compression sizes, hashes and every lazy/shared chunk.

| Initial static JS closure (includes entry; excludes dynamic editor/chart and separate authorization gate if applicable) | D minified bytes | D Node gzip bytes |
| --- | ---: | ---: |
| Landing | 357436 | 114821 |
| Login | 360549 | 116423 |
| Register | 365083 | 118234 |
| Problem library | 369811 | 119932 |
| Student dashboard | 417925 | 135032 |
| Problem detail shell | 383974 | 125759 |
| CoordinatorPhase7 | 393807 | 127280 |
| Coordinator scope gate | 373591 | 121427 |
| Staff assessment list | 375180 | 121973 |

Static closure is not actual transfer; overlapping shared modules count only once per visit. Final browser confirms no heavy chart on batch/list/individual analytics, no editor/chart on public/guest and no unrelated protected modules on public routes. Before C, coordinator batch loaded 435.80 kB chart; final route uses a small lazy chart wrapper (1.40 kB) and chart CSS (0.69 kB), not chart implementation. Existing student chart boundary and editor worker verified. Initial editor still requests Monaco Java assets when needed; subsequent client-side visits reuse loaded module. Data request counts unchanged at 7 student dashboard, 5 practice, 6 coordinator overview, 4 batch. No speculative caching/render memoization.

| Workload | Stage A cold/warm ms | Candidate cold/warm ms | Context |
| --- | --- | --- | --- |
| Student dashboard heading | 972/961 | 857/854 | D three desktop pairs; other verification running |
| Practice editor | 627/471 | 660/491 | C five serial pairs final route loading, D CSS unchanged editor logic |
| Practice editor | 627/471 | 697/633 | D three desktop pairs; other verification running |
| Coordinator chart | 1009/947 | 990/1017 | C three desktop pairs |
| Coordinator chart | 1009/947 (desktop) | 1011/1159 | D three 320px pairs, different width; descriptive only |
| Coordinator batch heading | 958/957 | 957 warm observation | D single desktop observation; chart absent; not matched pair |

Earlier B/C eager-to-lazy direct editor heading/readiness regression was addressed by measured targeted C route-import refinement; broader direct-route heading delays (e.g. administrator problem management in the exploratory D run) remain a specific comparison point for Stage E. Candidate timing samples are too small for meaningful P95; parallel suite load and unmatched viewports preclude causal claims. Formal matched repeated comparison remains Stage E, including direct authenticated route entry and observed variation. Existing editor bundle was retained rather than removing supported imports.

## Combined implementation verification

| Verification | Final result |
| --- | --- |
| Frontend tests | 141/141 PASS |
| ESLint | PASS |
| Secure same-origin release build | PASS |
| Postman export | 397 requests PASS |
| Phase 6 standard browser | 18 groups PASS; zero browser exceptions, zero judge usage |
| Phase 7 standard browser | PASS including permanent readiness resize + favicon, 3 mock calls, 0 page errors |
| Practice injected-provider browser | PASS (serial retry with additional wait for actual editor content before run; all original assertions retained) |
| Targeted privacy browser | 24/24 PASS, 8 mock calls |
| Targeted membership browser | 5/5 PASS |
| Targeted draft/lifecycle browser | 11/11 PASS, 3 mock calls |
| Targeted route/chunk recovery | PASS in final C route check; final D direct navigation/responsive/keyboard also PASS |
| Candidate CSP | Final D local-preview exact loopback policy, lazy route/worker/chart renders, zero violation events |
| Stage A evidence | 604/604 before implementation and reverified before progress update |

No live Atlas or JDoodle. Injected practice provider response is synthetic even where adapter labels it JDoodle. All security/authorization, account-switch, privacy/suppression, assessment deadline, draft and worker checks preserved; no backend or API/configuration/dependency changes. 8.3 backend tests 761/761, focused 382/382, Newman 291 requests/1384 assertions, authorization 260/260, and 8.2 secure release transport acceptance reused from exact unchanged server/configuration. No full backend suite repeated. CSP was tested on explicit local-preview with same supported directives and exact loopback API origin; hosted release CSP and HTTPS remain later acceptance obligations.

Unsuccessful exploratory evidence retained: initial D CSS percentage max-width collapsed chart, corrected and rerun with host container sizing; original final judge run saw Output Matched instead of injected runtime error during concurrent tests, isolated retry had a test-only escaped-regex defect, corrected serial retry verified source text before run and passed every original assertion. Initial membership retry process collided with draft-retry port; reran using distinct ports and passed. No application guard, polling, timeout or test requirement weakened. C route timing trial and previous Stage A failed samples remain intact.

## Evidence and reproduction

Dedicated .cache/phase84-implementation includes B/checkpoint.json, C/checkpoint.json, D/checkpoint.json, current-checkpoint.json, exact release assets and inventory/graphs, browser screenshots, raw performance/response/overflow observations, fixture definitions, test logs, source fingerprints, and evidence-manifest.json. D/browser-retry/frames.json and verification.json hold raw final responsive and timing observations. D/final/phase7, phase6, privacy, membership-retry, draft-retry, csp hold final targeted data; D-final-judge-serial.log, D-final-tests.log, D-final-lint.log, D-postman.log and D-dev-favicon.log hold final checks. Final CSP evidence is D/final/csp/csp.json. D/contrast-samples.json contains theme checks.

Reproduce from repository root using PowerShell. Select fresh evidence output directories in scripts to avoid overwriting retained samples. The existing ignored browser tooling is unchanged. Use one browser workload at a time for comparison, with disposable fixture recreation and no real environment file loading.

```powershell
$env:VITE_API_BASE_URL = '/api/v1'
npm.cmd --prefix client run build -- --outDir ../.cache/phase84-implementation/D/final/release --manifest
Remove-Item Env:VITE_API_BASE_URL
node .cache/phase84-implementation/inventory.mjs D/final
npm.cmd --prefix client test
npm.cmd --prefix client run lint
node scripts/validate-postman.mjs
$dir = New-Item -ItemType Directory -Force .cache/phase84-implementation/mongo-reproduction
$mongo = Start-Process -FilePath (Resolve-Path '.cache/phase4/mongo/mongodb-win32-x86_64-windows-8.0.38/bin/mongod.exe') -ArgumentList @('--dbpath',$dir.FullName,'--port','27987','--bind_ip','127.0.0.1','--replSet','phase77qa','--logpath',(Join-Path $dir.FullName 'mongod.log')) -WindowStyle Hidden -PassThru
node --input-type=module -e "import mongoose from './server/node_modules/mongoose/index.js'; await mongoose.connect('mongodb://127.0.0.1:27987/?directConnection=true',{serverSelectionTimeoutMS:10000}); await mongoose.connection.db.admin().command({replSetInitiate:{_id:'phase77qa',members:[{_id:0,host:'127.0.0.1:27987'}]}}); await mongoose.disconnect();"
$env:CODECAMPUS_TEST_MONGO_PORT = '27987'
# Wait until hello confirms writable primary.
node .cache/phase84-implementation/D-browser-retry.mjs
node .cache/phase84-implementation/D-final-phase7.mjs
node .cache/phase84-implementation/D-final-phase6.mjs
node .cache/phase84-implementation/D-final-judge-serial.mjs
node .cache/phase84-implementation/D-final-privacy.mjs
node .cache/phase84-implementation/D-final-membership-retry.mjs
node .cache/phase84-implementation/D-final-draft-retry.mjs
node .cache/phase84-implementation/D-final-csp.mjs
node .cache/phase84-implementation/D-dev-favicon.mjs
# Verify isolated databases removed and exact ownership before stopping.
Stop-Process -Id $mongo.Id
Remove-Item Env:CODECAMPUS_TEST_MONGO_PORT
```

Final process ownership: new phase77qa primary 127.0.0.1:27987 PID 38964, final system-only database inventory admin/config/local. Stopped exact process, removed exact stage-owned empty data directory, checked 24 ports on IPv4 and IPv6 closed. Synthetic fixture definitions and raw evidence retained. Stage A evidence hashes 604/604 verified at entry and before updating PROGRESS.md; preserve the original Stage A progress bytes in stage-a-progress.md. Git remains uncommitted. No deployment. Stages B, C, D implementation PASS and ready for owner approval of combined E/F, with formal comparison, accessibility audit limitations, exact hosted controls and independent acceptance still pending.

