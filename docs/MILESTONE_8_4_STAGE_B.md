# Milestone 8.4 Stage B - route-based code splitting

**PASS - local implementation checkpoint.** Owner authorized B, C and D together; Stage A checkpoint 0dc9058905b4d31b3babb80586047681abbcce4e on feature/phase-8-production-readiness was clean, 604/604 evidence hashes verified, client/server source unchanged since independently accepted 8.3 (9fb7725), 8.2 acceptance b537198 is preserved. Original contracts and Stage A report remain authoritative.

## Changes and requirement mapping

- App.jsx leaves the shared layout, auth guards and landing available immediately. Login/register/roadmap, dashboard, library/detail, administration forms and judge routes use lazy named exports; already-lazy routes remain lazy. Student dashboard imports directly rather than loading the account dashboard wrapper first.
- RouteBoundary in AppLayout provides common status fallback and a scoped recovery screen on failure, with page reload (a rejected lazy import is cached) or navigation to overview. Error state resets on pathname change. Phase 7 pathname-keyed scope revalidation remains intact. All route paths, guard checks and existing role semantics remain.
- Extracted coordinator scope gate, shared problem pagination, staff assessment listing, administrator judge usage into separate modules. Student history no longer imports the full problem library or admin usage. Admin institution list no longer pulls the combined staff editor/results module. Coordinator assessment discovery can load scope and list independently of CoordinatorPhase7.
- Existing test imports follow the moved components; assertions are unchanged. Browser test injects failed registration chunk then verifies recovery using reload.

## Measurements

Secure release build with VITE_API_BASE_URL=/api/v1, Vite 8.4.1, 3.94s, unchanged Monaco large-chunk warning and out-directory warning. Entry 420.74 -> 357.21 kB (Vite gzip 132.41 -> 115.85 kB). Total generated JS 4,055,973 bytes (independent gzip 1,100,229); CSS 140,346 bytes. Total is slightly larger because split code/preload metadata adds overhead; initial route transfer is the target. Monaco 2733.11 and charts 435.80 kB unchanged. Vite parallel preloads shared dependencies; shared small chunks are emitted by bundler, review combined transfer/timing in Stage E.

| Static JS dependency closure (includes entry) | Bytes | Node gzip bytes |
| --- | ---: | ---: |
| Landing | 357212 | 114715 |
| Login | 360325 | 116310 |
| Register | 364859 | 118123 |
| Student dashboard before optional charts | 417383 | 134579 |
| Library | 369587 | 119813 |
| Submissions | 380298 | 123881 |
| Admin judge usage | 362656 | 117309 |
| Admin institutions | 383023 | 124423 |
| Coordinator assessment list (plus separate scope gate with shared modules) | 374956 | 121856 |
| Coordinator batch module before Stage C chart correction | 831152 | 250421 |

Complete exact closure/chunk sizes, asset hashes, compressed sizes and dynamic graph in B/asset-inventory.json and B/dependency-graph.json. Browser local-preview network observations confirm public pages load no protected page/editor/chart chunks; student library and submission routes load their own dependencies, admin judge usage excludes student history, admin institutions exclude staff editor/results, coordinator assessment list excludes chart and CoordinatorPhase7. Coordinator batches still load chart via CoordinatorPhase7 -> CoordinatorAnalytics; this is the Stage C target. Actual browser observation records each route and raw network/timing data.

## Verification

Client tests 141/141 PASS; ESLint PASS; secure release build PASS. Targeted real Edge browser passed all role sign-in, public routes, unauthenticated direct entry, student/admin/coordinator protected routes, direct unauthorized URL, back/forward and reload of editor, and injected chunk failure recovery. Zero unexpected page errors. Favicon 404 remains assigned D. Isolated replica phase77qa loopback 27987; synthetic users, problems and institution, mock judge only. Browser-owned DB dropped. Previous stage evidence intact. Stage C eligible.

Evidence: .cache/phase84-implementation/B/ including browser/verification.json, chunk-failure.json, build output, inventory and checkpoint; stage-b-tests.log, stage-b-lint.log and stage-b-browser.mjs.
