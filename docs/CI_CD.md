# CI and release preparation

The GitHub Actions workflow .github/workflows/verify.yml runs on pull requests, branch pushes and manual dispatch. It has contents:read only, no persisted checkout credentials, no external deployment environment, no owner secrets, per-ref concurrency cancellation and bounded jobs.

| Job | Scope |
| --- | --- |
| backend | Node 24.14.0, npm ci for app and dedicated synthetic test tooling, MongoDB 8.0.40 container bound to runner loopback, single-node primary and explicit transactional probe, backend suites including the dependency security regression, process lifecycle, collection-runner tests, six Postman collection fixture suites and three browser workflows, system-only DB check and container/volume removal even on failure |
| frontend | Locked install, client tests, lint, Postman export validation, scoped source credential scan, secure release build and build fingerprint even if a later release gate fails |
| advisories | Registry advisory results for all three lockfiles with and without dev dependencies; nonzero or unavailable audit fails the gate and uploads reports |
| release | Requires all three preceding jobs. Secure same-origin Vite build, release scan, per-file SHA256, commit SHA and archived frontend assets and backend runtime source/package locks with archive SHA256. Artifacts are versioned by the tested commit. |

GitHub-hosted Ubuntu 24.04 supplies Docker. The test container starts with --replSet codecampus-ci and its single member advertises loopback port 27017. The database is empty, transaction-capable and owned by the job. Each suite creates its own random database name and drops only that database. Interrupted CI jobs lose the disposable container and runner; local scripts require a separate owned loopback port. The worker and provider tests use deterministic mock or explicitly injected adapters. No CI job consumes JDoodle credits or connects to Atlas.

Pinned public action releases were verified from their upstream signed commits: [checkout v5.0.0](https://github.com/actions/checkout/commit/08c6903cd8c0fde910a37f88322edcfb5dd907a8), [setup-node v6.0.0](https://github.com/actions/setup-node/commit/2028fbc5c25fe9cf00d9f06a71cc4710d4507903), [upload-artifact v6.0.0](https://github.com/actions/upload-artifact/commit/b7c566a772e6b6bfb58ed0dc250532a479d7789f). The [official Mongo image 8.0.40](https://github.com/docker-library/official-images/blob/master/library/mongo) is pinned to its patch tag. The isolated tools lockfile now contains Chai 6.3.0 and the unchanged Playwright 1.65.2 after dependency remediation. The maintained Newman release pinned vulnerable or incompatible major dependency versions, so the active fixture scripts invoke the local [collection runner](../scripts/ci/collection-runner.mjs) directly. Historical Newman reports and cached historical tooling remain evidence only.

The runner executes the existing versioned Postman JSON collection's six fixture suites, including inherited pre-request scripts, the real cooldown timer, environment/collection/local variables, bearer authorization, HTTP requests and genuine Chai assertions. It requires the exact owned loopback origin, refuses redirects and unsupported features, and fails on fixture guards or missing variables. The approved folder inventory enforces 291 requests, 1,384 assertions, 291 test scripts and 369 pre-request script executions. Its VM bounds execution of trusted repository test scripts and does not serve as an untrusted-code sandbox. Cookie refresh/logout flows are verified with the HTTPS/browser workflows. The runner is deliberately scoped to the required synthetic fixture workflows and does not implement every Postman feature. The focused tests exercise variable persistence, inherited scripts, request order, timers, real assertion failure, and rejection of external origins/unsupported requests.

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
node --test scripts/ci/collection-runner.test.mjs
foreach ($suite in @('phase6','phase72','phase73','phase74','phase75','phase76')) {
  node "server/tests/manual/${suite}Postman.js"
  if ($LASTEXITCODE) { throw "Collection fixture suite failed" }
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

Run npm audit --json and npm audit --omit=dev --json for server, client and scripts/ci. Keep outputs and exit status. Review advisories, affected dependency path, reachable use, severity and remediation. Registry/network errors are inconclusive and block the release gate until retried. GitHub CI fails closed for any nonzero result. Unresolved exploitable Critical/High issues block release. Lower severity or test-only findings require documented risk disposition and authorized exceptions; no automated force downgrade/upgrades or silent ignoring. The [8.5 dependency remediation report](MILESTONE_8_5_REMEDIATION.md) records six successful fresh registry audits with zero affected packages and the deliberate unavailable-registry exit 1. Keep all six audit commands, including isolated tools. This is local evidence pending the hosted run.

Reports expire in 14 days; candidate release artifacts expire in 30 days. Retain previous approved releases and integrity manifests in an approved restricted store before expiry. Review the verified SHA, environment settings, advisory results and smoke requirements before authorizing promotion. The release job prepares artifacts under the exact revision only after mandatory jobs pass. It does not publish to hosts. Provider-specific deployment and actual remote execution require owner approval. Preserve run URL, tested SHA, logs, artifact checksums and gate results after the first authorized GitHub run.

### Owner-controlled hosted verification

Owner review and commit from the repository root. Run `git status --short`, `git diff --check`, `git diff` and review the four new files listed by status. Stage only the reviewed remediation paths and inspect the staged diff with `git diff --cached --check` and `git diff --cached`. Commit with `git commit -m "fix: remediate milestone 8.5 dependency security findings"` after confirming the staged scope.

Confirm `git branch --show-current` returns `feature/phase-8-production-readiness`, `git status --short` is clean, and privately verify `git remote get-url origin` points to the intended repository. Record `git rev-parse HEAD`. On explicit approval, push only that branch with `git push origin HEAD:refs/heads/feature/phase-8-production-readiness`. In the repository's Actions tab open **Verify and prepare release** for the recorded SHA and branch. Confirm backend, frontend, advisories and release jobs all succeeded at that SHA; inspect and retain any failure log, audit JSON and release/report artifacts. Preserve the run URL, exact SHA, results and checked artifact SHA256 manifests in a new evidence directory. If any job fails, the release gate remains failed or blocked; diagnose and reverify the affected job on a reviewed revision. Only after the hosted CI gate passes can the owner authorize independent 8.5 acceptance. No deployment is configured by this workflow.
