# CI and release preparation

The GitHub Actions workflow .github/workflows/verify.yml runs on pull requests, branch pushes and manual dispatch. It has contents:read only, no persisted checkout credentials, no external deployment environment, no owner secrets, per-ref concurrency cancellation and bounded jobs.

| Job | Scope |
| --- | --- |
| backend | Node 24.14.0, npm ci for app and dedicated synthetic test tooling, MongoDB 8.0.40 container bound to runner loopback, single-node primary and explicit transactional probe, 38 backend suites, process lifecycle, six Newman and three browser workflows, system-only DB check and container/volume removal even on failure |
| frontend | Locked install, client tests, lint, Postman export validation, scoped source credential scan, secure release build and build fingerprint even if a later release gate fails |
| advisories | Registry advisory results for all three lockfiles with and without dev dependencies; nonzero or unavailable audit fails the gate and uploads reports |
| release | Requires all three preceding jobs. Secure same-origin Vite build, release scan, per-file SHA256, commit SHA and archived frontend assets and backend runtime source/package locks with archive SHA256. Artifacts are versioned by the tested commit. |

GitHub-hosted Ubuntu 24.04 supplies Docker. The test container starts with --replSet codecampus-ci and its single member advertises loopback port 27017. The database is empty, transaction-capable and owned by the job. Each suite creates its own random database name and drops only that database. Interrupted CI jobs lose the disposable container and runner; local scripts require a separate owned loopback port. The worker and provider tests use deterministic mock or explicitly injected adapters. No CI job consumes JDoodle credits or connects to Atlas.

Pinned public action releases were verified from their upstream signed commits: [checkout v5.0.0](https://github.com/actions/checkout/commit/08c6903cd8c0fde910a37f88322edcfb5dd907a8), [setup-node v6.0.0](https://github.com/actions/setup-node/commit/2028fbc5c25fe9cf00d9f06a71cc4710d4507903), [upload-artifact v6.0.0](https://github.com/actions/upload-artifact/commit/b7c566a772e6b6bfb58ed0dc250532a479d7789f). The [official Mongo image 8.0.40](https://github.com/docker-library/official-images/blob/master/library/mongo) is pinned to its patch tag. The test-only package scripts/ci has its own lockfile to reproduce Newman and Playwright without including them in app runtime dependencies.

## Local reproduction

Use an already-owned disposable loopback single-node replica with a verified primary, never the development database. Windows example for the milestone replica:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27985'
$env:CODECAMPUS_TEST_REPLICA_SET = 'phase85'
npm.cmd --prefix server ci
npm.cmd --prefix client ci
npm.cmd --prefix scripts/ci ci
node scripts/ci/replica.mjs initialize
npm.cmd --prefix server test -- --maxWorkers=1
node scripts/ci/runtime.mjs
npm.cmd --prefix client test
npm.cmd --prefix client run lint
node scripts/validate-postman.mjs
$env:CODECAMPUS_NEWMAN_MODULE = (Resolve-Path scripts/ci/node_modules/newman).Path
foreach ($suite in @('phase6','phase72','phase73','phase74','phase75','phase76')) {
  node "server/tests/manual/${suite}Postman.js"
  if ($LASTEXITCODE) { throw "Newman suite failed" }
}
$env:CODECAMPUS_PLAYWRIGHT_MODULE = (Resolve-Path scripts/ci/node_modules/playwright).Path
foreach ($suite in @('phase6Browser','phase6JudgeRegression','phase7Browser')) {
  node "client/tests/manual/$suite.js"
  if ($LASTEXITCODE) { throw "Browser suite failed" }
}
node scripts/ci/replica.mjs check
```

Use installed Edge by default on Windows; on CI, install the locked Playwright Chromium binary using npm --prefix scripts/ci exec -- playwright install --with-deps chromium and set CODECAMPUS_BROWSER_CHANNEL=chromium. Run browser scripts sequentially because they share fixed test listener ports. The runtime script sends real SIGTERM on Linux and exercises the same handler via synthetic IPC on Windows, where Node child.kill(SIGTERM) is forcible. Backend tests skip database integration when CODECAMPUS_TEST_MONGO_PORT is absent; the CI job runs the transaction probe first to prevent a skipped-only success. Local verification uses MongoDB 8.0.38; hosted runner/image execution is still unverified.

## Advisory and release policy

Run npm audit --json and npm audit --omit=dev --json for server, client and scripts/ci. Keep outputs and exit status. Review advisories, affected dependency path, reachable use, severity and remediation. Registry/network errors are inconclusive and block the release gate until retried. GitHub CI currently fails closed for any nonzero result. Unresolved exploitable Critical/High issues block release. Lower severity or test-only findings require documented risk disposition and authorized exceptions; no automated force downgrade/upgrades or silent ignoring. See the [8.5 audit](MILESTONE_8_5_AUDIT.md) for fresh advisories requiring owner review.

Reports expire in 14 days; candidate release artifacts expire in 30 days. Retain previous approved releases and integrity manifests in an approved restricted store before expiry. Review the verified SHA, environment settings, advisory results and smoke requirements before authorizing promotion. The release job prepares artifacts under the exact revision only after mandatory jobs pass. It does not publish to hosts. Provider-specific deployment and actual remote execution require owner approval. Preserve run URL, tested SHA, logs, artifact checksums and gate results after the first authorized GitHub run.
