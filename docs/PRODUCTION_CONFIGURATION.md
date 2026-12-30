# Production configuration

## Portable deployment

Use Node 24.14.0 (the repository's .node-version and both package engine ranges), static Vite hosting and one continuously running Express service on a transaction-capable MongoDB replica set. Production startup checks for a writable primary before index provisioning and readiness. The judge worker lives in the Express process and uses persistent leases, transactions and the existing JDoodle adapter. Choose a single backend instance initially. Sleeping services interrupt polling and cannot guarantee assessment or worker continuity. Keep judging disabled for the initial demo.

The preferred topology terminates TLS at a trusted ingress under one frontend origin and routes /api/v1/* to Express. Serve static files from client/dist, rewrite only unmatched frontend navigation paths to index.html, preserve assets, and pass API errors through unchanged. A separate HTTPS API subdomain on the same site is also possible with the exact frontend origin and verified cookie behavior. Different sites require an explicit cookie/origin decision. Set the CSP following [SECURITY.md](SECURITY.md), including local Monaco worker and stylesheet requirements. Versioned assets may be cached, but index.html should revalidate and protected API responses are no-store.

| Component | Build/start settings |
| --- | --- |
| Frontend | Root client, npm ci, npm run build, publish dist. Explicit VITE_API_BASE_URL=/api/v1 for same-origin routing or https://approved-api.example/api/v1 for a verified subdomain. |
| Backend | Root server, npm ci --omit=dev, npm start. Inject all production settings in the service environment. Listen on provider PORT or 5000; allow only ingress network access. |
| Health | GET /api/v1/health for liveness; GET /api/v1/health/ready for readiness. Probe the backend internally or through its API ingress. |
| Database | Separate database and narrowly scoped database principal, working DNS, TLS certificate and hostname validation, transaction support, backups and restricted network access. |
| Ingress | HTTPS, exact immediate proxy IPs in TRUSTED_PROXY_IPS, overwrite X-Forwarded-Proto to https; strip untrusted forwarding headers. Forward /api/v1 without SPA rewrites. Never trust arbitrary proxies. |

The provider, region, domain, ingress IPs, TLS termination, instance size, storage, network allowance, backup entitlement and budget remain owner decisions for 8.6. No provider-specific manifest is needed for these portable commands. Prefer an always-on native Node runtime and static hosting. Review the current provider's actual cost limits, memory/CPU and data-transfer allowances before subscribing.

## Environment matrix

Development uses server/.env.example copied to an ignored server/.env with private local values. Explicit NODE_ENV=test and NODE_ENV=production entry processes use the launching process environment only. Demo uses production restrictions and distinct synthetic accounts, DB and keys. The server reports invalid field names only. All supplied numbers must be integers in the indicated range. Use independently generated random 32-byte signing secrets as 64 hexadecimal characters. No real credentials belong in CI, source, client files, browser artifacts or logs.

| Variable | Classification and purpose | Default and validation | Development / test / demo-production |
| --- | --- | --- | --- |
| NODE_ENV | Public runtime mode | development; development, test or production | development / test / explicitly production |
| PORT | Public HTTP listener | 5000, 1–65535 | local separate port / disposable port / provider-injected |
| MONGODB_URI | Secret database connection | blank allowed outside production; valid MongoDB URI; production requires validated TLS | separate local/development DB / owned loopback replica / separately provisioned TLS replica and DB |
| CORS_ORIGIN | Public exact frontend origin | http://localhost:5173, canonical HTTP(S), no path or slash; HTTPS in production | configured local / test origin / one explicit HTTPS frontend origin |
| TRUSTED_PROXY_IPS | Internal network configuration | blank, comma-separated exact IPs, no wildcard/unspecified address | blank unless verified proxy / synthetic / exact trusted immediate ingress |
| DNS_SERVERS | Internal resolver override | blank, comma-separated valid IPs; only development applied | optional local DNS workaround / ignored / ignored |
| NODE_TLS_REJECT_UNAUTHORIZED | Node transport override | unset; 0 rejected in production | leave unset / leave unset / required normal TLS verification |
| JWT_ACCESS_SECRET | Secret access signer | required, 64 hex chars with entropy validation | independently generated per environment |
| JWT_REFRESH_SECRET | Secret refresh signer | required, same validation, different from access signer | independently generated per environment |
| JWT_ACCESS_EXPIRES_IN | Public token lifetime | 15m, 1 second–1 hour, s/m/h/d syntax | same bounds all environments |
| JWT_REFRESH_EXPIRES_IN | Public refresh lifetime | 7d, 1 second–30 days; must outlast access | same bounds all environments |
| BCRYPT_SALT_ROUNDS | Public hashing work | 12, 10–15 | 12 / synthetic tests may use 10 / 12 initially |
| JUDGE_PROVIDER | Public provider selection | disabled; disabled, mock, jdoodle; production rejects mock | disabled/mock / mock or injected synthetic adapter / disabled initially |
| JUDGE_ENABLED | Public admission switch | false, explicit true/false; disabled provider cannot be enabled | opt-in test/dev only / false or mock / false |
| JDOODLE_CLIENT_ID | Secret provider credential | blank; required if JDoodle enabled; max 256 characters | unused unless separately approved / synthetic or blank / blank initially |
| JDOODLE_CLIENT_SECRET | Secret provider credential | same as ID | same as ID |
| JDOODLE_JAVA_VERSION_INDEX | Public Java version selection | blank or 4; required if JDoodle enabled | blank unless adapter used / synthetic 4 or blank / blank initially |
| JUDGE_DAILY_CREDIT_LIMIT | Public shared credits | 20, 1–20 | bounded in all environments |
| JUDGE_USER_DAILY_CREDIT_LIMIT | Public student credits | 10, 1–20 | bounded in all environments |
| JUDGE_MAX_CONCURRENT_JOBS | Public worker slots | 1, 1–2 | 1 initially |
| JUDGE_MAX_ACTIVE_JOBS_PER_USER | Public admission bound | 1, 1–3 | 1 initially |
| JUDGE_MAX_PENDING_JOBS | Public pending queue limit | 10, 1–50 | 10 initially |
| JUDGE_REQUEST_TIMEOUT_MS | Public external request deadline | 20000, 500–30000 | synthetic tests may shorten |
| JUDGE_JOB_TIMEOUT_MS | Public execution lease deadline | 180000, 1000–300000; greater than request deadline | same bounds |
| JUDGE_MAX_SOURCE_BYTES | Public source bound | 32768, 1–32768 | same bounds |
| JUDGE_MAX_STDIN_BYTES | Public input bound | 16384, 1–32768 | same bounds |
| JUDGE_MAX_OUTPUT_BYTES | Public output bound | 32768, 1–32768 | same bounds |
| JUDGE_RUN_REQUESTS_PER_MINUTE | Public per-student runs | 3, 1–20 | same bounds |
| JUDGE_SUBMIT_REQUESTS_PER_MINUTE | Public per-student submits | 2, 1–20 | same bounds |
| JUDGE_MAX_SAMPLE_CASES_PER_RUN | Public sample count | 3, 1–5 | same bounds |
| JUDGE_MAX_TEST_CASES_PER_SUBMISSION | Public official test count | 10, 1–20 | same bounds |
| JUDGE_POLL_INTERVAL_MS | Public idle polling | 1500, 500–10000 | preserve 8.3 default |
| JUDGE_WORKER_ENABLED | Public worker switch | true, explicit true/false | false or synthetic / test as needed / true with provider disabled |
| VITE_API_BASE_URL | Public build-time API endpoint | development defaults to http://localhost:5000/api/v1; releases require canonical HTTPS URL or /api/v1 | local HTTP in development / explicit loopback preview / secure release setting |

Cookie flags are derived from mode, not environment overrides: HttpOnly, SameSite=Lax, Secure in production, Path=/api/v1/auth. CORS credentials are enabled only for the exact configured origin. Browser requests and redirect handling preserve HTTPS requirements. Production rejects insecure MongoDB URI TLS options and process-wide TLS bypass. Request limits use existing route-level constants and judge quotas; no additional logging/health environment variables exist. Logging uses level-prefixed sanitized messages and the existing no-store health endpoints. Unexpected public VITE_ settings fail a release build and Vite exposes only the explicit public API config.

## Deployment preparation, local commands

From the repository root in PowerShell:

```powershell
npm.cmd --prefix server ci
npm.cmd --prefix client ci
$env:VITE_API_BASE_URL = '/api/v1'
npm.cmd --prefix client run build
node scripts/ci/verify-build.mjs client/dist .cache/release-sha256.txt
Remove-Item Env:VITE_API_BASE_URL
```

For explicit local HTTP preview use $env:VITE_API_BASE_URL = 'http://localhost:5000/api/v1' and npm.cmd --prefix client run build:preview, then npm.cmd --prefix client run preview. A preview artifact is development-only. Configure the backend's exact preview origin when using a distinct port. To start the hosted backend set NODE_ENV=production and inject required settings privately before npm start. A committed example remains blank for secrets.

See [CI](CI_CD.md) and [operations](OPERATIONS_RUNBOOK.md) for verification and release promotion. Hosted HTTPS, database, network and domain settings require 8.6 verification.
