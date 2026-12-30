# Backup, recovery and rollback

## Planning and provider prerequisites

Use a separate transaction-capable MongoDB replica with restricted network access and least-privilege application and operator principals. At startup grant the application's database scope the permissions necessary for collections, index creation and existing transactions. An operational read-only user cannot write or drop collections. An independent restricted backup principal and a restore principal scoped only to a newly created recovery database are preferable. Verify the selected provider's snapshot/export capabilities and recovery semantics before release. Do not assume a hosting or Atlas tier includes backup or point-in-time restore.

Proposed initial recovery objectives are a 24-hour RPO and four-hour RTO, subject to owner approval, actual provider entitlement, costs and a measured hosted rehearsal. Keep seven daily and four weekly backups initially, including a verified pre-release recovery point. Encrypt at rest and in transit, restrict operator-only access and keep copies apart from the live service. Record timestamp, MongoDB and tool versions, schema/index revision, application commit, configuration version (without values), backup hash, encrypted storage location and restore test status. Review retention and cost with the owner. Protect user records, password hashes, hidden cases and assessment snapshots as sensitive data.

## Backup and restore procedure

Choose an approved provider-consistent snapshot or a quiesced logical dump. For a logical database-only dump, suspend write traffic, drain workers and any pending credit transactions and ensure no active assessment will be interrupted. Do not use a collection-by-collection dump of changing data as a consistent assessment backup. Document the recovery point and confirm the tools are compatible. For a private approved URI use an access-controlled Database Tools configuration file or interactive credentials, never command history, logs, source control or a shared environment. For example, with a restricted configuration file select the actual approved database using `mongodump --config <private-config> --db <database> --archive=<protected-path> --gzip`. Use the provider's approved snapshot procedure where continuous traffic is required.

1. Verify the backup completion and checksum, then create a distinct isolated destination database/replica. Confirm it is empty and the authorized restore principal can write only there. Restore with explicit source/destination namespaces, e.g. `mongorestore --config <private-restore-config> --archive=<protected-path> --gzip --nsInclude '<source>.*' --nsFrom '<source>.*' --nsTo '<isolated-restore>.*'`. Never restore over the active database or use --drop. Check restore exit code and document/index totals.
2. Compare collection counts, index key order, uniqueness, partial/TTL options and BSON types. Validate representative user and institution membership, problem access, roster/snapshot relations, immutable submission/attempt/results/deadlines, rank tie ordering and reservation/consumed/uncertain ledgers. Check student and coordinator visibility scope and auth refresh. Preserve the immutable original; never repair discrepancies by modifying historical facts.
3. Start the approved release with synthetic credentials and the restored isolated DB, judge disabled. Run liveness/readiness, login/refresh/logout, protected read and released-result smoke tests, and check that protected responses remain no-store. Record timings and any difference.
4. Recovery of real data requires separate authorization. After verification, plan an isolated cutover with owner-approved downtime and reconciliation. Rotate credentials if needed, preserve rollback source and retain the original backup. No live restore was authorized or attempted under 8.5.

## Reproduce the isolated rehearsal

The optional Phase 7.5 collection recovery hook uses a fully populated synthetic assessment fixture, real MongoDB Database Tools and a distinct randomly named destination. Install the isolated collection runner using npm ci --prefix scripts/ci and run on the owned loopback primary with the variables in [CI guide](CI_CD.md). Obtain MongoDB Database Tools from the [official distribution](https://www.mongodb.com/try/download/database-tools), then set CODECAMPUS_DATABASE_TOOLS_DIR to its bin directory. Prepare an isolated previous release source archive from the previously accepted commit without switching branches or copying local .env files, then use locked npm ci for its server/client. Set CODECAMPUS_PREVIOUS_ENTRY to its absolute server/src/index.js. In PowerShell:

```powershell
$env:CODECAMPUS_TEST_MONGO_PORT = '27985'
$env:CODECAMPUS_TEST_REPLICA_SET = 'phase85'
node server/tests/manual/phase75Postman.js --rehearse-recovery
node scripts/ci/replica.mjs check
```

The hook asserts the owned replica identity, dumps only the generated fixture namespace, restores to its empty distinct namespace and compares ordered complete BSON hashes and index definitions. It starts the current and previous backend on separate disposable ports, compares own released result payloads excluding only the independently validated current server clocks, and checks immutable records and credit ledgers afterward. The fixture and restore DB are dropped in finally, and the synthetic archive is removed after hashing.

The 8.5 dependency remediation repeated this rehearsal with Mongoose 9.13.5 and an isolated previous checkpoint with 9.13.2. The previous backend was used only to verify data compatibility with synthetic fixtures. A known vulnerable previous artifact must satisfy current release security requirements before an actual rollback is authorized.

## Versioned application rollback

Keep the prior approved frontend artifact, backend source/lockfile, Node version, environment setting names/version, SHA256 manifest and database migration compatibility record in restricted storage. Do not reset Git or rewrite history. Trigger rollback for a material security, authorization, result/credit integrity, health or availability regression after an owner-approved deployment. Be especially cautious about active assessments and ambiguous provider credits.

1. Freeze promotion and disable new traffic at ingress. Reconcile the worker and confirm the observed state is compatible with the previous release. Inspect the prior release's schema and index compatibility and [8.3 migration procedure](BACKEND_PERFORMANCE.md). A destructive or incompatible migration requires a separately approved recovery plan, not an automatic DB restore.
2. Keep the approved current DB backed up, stop the candidate process and use the retained previous backend artifact with its locked dependencies and compatible secure environment. Use proven explicit production configuration; do not restore old secrets merely because a release rolls back. Start the previous backend and confirm readiness.
3. Switch the static site to the matching previous frontend artifact atomically with SPA fallbacks and exact HTTPS/API origin, and retain old hashed assets until cached clients expire. Verify checksums before promotion. The same-origin relative build must be served behind TLS, not local HTTP.
4. Smoke-test synthetic sign-in, refresh/logout, public and role-scoped routes, assessment deadline/own result, queue/accounting and readiness. Verify protected response cache policy and no cross-scope access. Resume normal routing only with the owner's approval. If data compatibility is uncertain, keep traffic paused and use the isolated recovery procedure.

The local rehearsal compares candidate and previous software against one restored synthetic database. The previous frontend is built from the accepted 8.4 HEAD and checked via local HTTPS browser with secure cookie refresh, private deep link, and logout. Hosted artifact switching, provider backups and actual recovery time are deferred to 8.6.
