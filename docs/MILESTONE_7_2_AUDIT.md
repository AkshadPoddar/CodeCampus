# Milestone 7.2 — Final acceptance audit

**Audit date:** December 24, 2026
**Branch:** feature/phase-7-contests-and-coordinator
**Starting HEAD:** 0faa2b2 (Milestone 7.1 planning commit)
**Implementation acceptance:** PASS. Manual Postman Desktop authentication and manual environment cleanup remain open follow-ups.

## Scope and evidence

Reviewed the approved [Phase 7 plan](PHASE_7_PLAN.md), [contracts](PHASE_7_CONTRACTS.md), [institution implementation guide](INSTITUTION_MANAGEMENT.md), project specification, API and schema documentation, application changes, new backend services/models/validators/controllers/routes, tests, runner and Postman exports. Compared the worktree with HEAD, including untracked implementation files. The final audit reused the successful implementation verification and the user's confirmed results. Fresh audit checks consisted of source and test review, Git/diff inspection, a redacted credential-pattern scan, Postman variable/export inspection and local process/artifact inspection. No regression suite or execution provider request was repeated, no database connection was made during the audit, and no implementation code was changed.

The prior verification used MongoDB Community 8.0.38 on a disposable writable loopback replica-set primary. The automated runner creates its own uniquely named database, synthetic accounts and ephemeral credentials, disables judging, verifies invariants, and drops only its generated database during cleanup. The previous implementation verification recorded cleanup of its own temporary primary and data directory. The separate manual test environment observed on December 24 is addressed below.

## Acceptance checklist

All statuses are for the approved Milestone 7.2 backend scope. PASS means the reviewed implementation and available verification evidence satisfy the criterion. BLOCKED identifies a check or follow-up that cannot be established with the available evidence.

| Approved acceptance criterion | Status | Evidence |
| --- | --- | --- |
| Approved institutional models implemented | PASS | Five collections, shared membership model, optional private User coordination field and explicit collection/index initialization. |
| Institution management APIs work | PASS | Stable reference, confirmed optional AISHE code, admin create/list/detail/update/suspend/restore, normalized search, bounded pagination and version guards. |
| Coordinator assignment and revocation work | PASS | Admin-only target role validation, approved/revoked lifecycle, duplicate assignment replay and generation-checked reapproval. |
| Approved student membership operations work | PASS | Self-request with policy consent marker, pending/approved/rejected/revoked lifecycle, admin-only decisions, preserved relationship identity and generations. |
| Batch management works | PASS | Scoped create/list/detail/update/archive, normalized-name uniqueness, filters and terminal archive. |
| Student assignment works | PASS | Approved active student and batch checks, scoped roster, soft removal and explicit rejoin. |
| Duplicate memberships prevented | PASS | Unique reference and relationship indexes, transaction serialization, idempotent replay, direct duplicate-key test. |
| Concurrent operations preserve consistency | PASS | Concurrent duplicate requests/assignments, cross-institution account cap, 200-student and batch limits, revocation/assignment race and audit rollback tests. |
| Cross-institution access prevented | PASS | Scope on parent and child queries, verified assignment and membership generation, foreign and unapproved resources yield generic errors. Lists/counts use the same scope. |
| Revoked coordinator access rejected | PASS | Authentication reloads current user and scoped reads/writes check live approved assignment, including existing-token revocation tests. |
| Sensitive information protected | PASS | Explicit role-specific DTOs, private notes excluded from coordinator/student/audit projections, no-store and strict validation. Fixture/export scan findings documented below. |
| Existing Phases 1–6 remain functional | PASS | 502 prior backend tests within 540 total, 101 frontend tests, and Phase 6 Newman regression. |
| Required backend tests pass | PASS | 540/540 across 27 files. |
| Required isolated MongoDB integration tests pass | PASS | 148/148 included in full run, including 18 new institutional integration cases. |
| Postman collection validation passes | PASS | 247 requests, including all 23 Milestone 7.2 routes and existing Phase 6 routes. |
| Required isolated API verification passes | PASS | 68/68 Newman requests, 331/331 assertions, 68/68 test scripts, 73/73 pre-request scripts, zero failures or pending. |
| Documentation updated | PASS | Implementation, index inventory, permission matrix, API examples, exact manual Postman sequence, audit and progress. |
| Frontend source changes absent | PASS | No client source or package changes in the worktree; existing frontend suite, lint and production build passed. |
| No live JDoodle credits consumed | PASS | Institutional runner disables judging; zero Execution and JudgeUsage rows; existing regression uses simulated/injected providers. |
| No unauthorized development Atlas modifications | PASS | Automated verification used only the disposable loopback primary; audit made no database connection or mutation. |

### Additional follow-ups

| Check | Status | Finding |
| --- | --- | --- |
| Postman Desktop manual authentication | BLOCKED | Earlier authentication failures reported by user; exact cause and status/error details remain unconfirmed. Automated isolated authentication and API verification passed. |
| Windows frontend regression after cache contention | PASS | User confirmed cache clearance and successful sequential frontend run, 101/101. |
| Repository artifact and secret hygiene | PASS | Intended implementation changes only, ignored local temporary data/build/dependencies/config, blank exported secret fields and fixture IDs; one pre-existing line-ending-only working-tree status preserved. |
| Manual replica-set and backend environment cleanup | BLOCKED | Separate manual processes and ignored database directory observed still present; confirm ownership and follow safe cleanup procedure below. |

**Acceptance conclusion:** all 20 mandatory implementation criteria PASS, zero FAIL. Neither the unconfirmed Desktop authentication failure nor outstanding cleanup of the separate manual session invalidates the passing isolated automated API evidence. Manual sign-off and cleanup are outstanding; this is not a deployment or production database sign-off. Milestones 7.3–7.8 remain pending explicit approval.

## Security and database review

- All 23 new endpoints (11 admin, 9 coordinator, 3 student) mount shared Bearer authentication, role authorization, strict Zod parameter/query/body schemas, no-store and account limits. JWT authentication verifies the token and reloads the active account. Services re-read role/account and current institutional authority inside a snapshot. Ordinary profile college text grants no relationship.
- Institution scope is enforced by active institution/approved coordinator or student membership checks, scoped parent-child IDs and explicit response projections. Current-generation batch membership additionally validates the matching approval, student and batch. The coordinator's historical batch membership list retains safe historical identity/status while the active student list and counts exclude ineligible rows. Revocation blocks subsequent requests; a read already observing a pre-revocation snapshot may complete consistently.
- Institution coordination writes serialize concurrent scoped changes. Target User coordination serializes the approved/pending institution caps across institutions. The audited limits are five approved institutions per account, five pending student requests, 200 approved students per institution, 20 active batches and ten active batches per student per institution. Conditional version guards and duplicate keys prevent stale/conflicting updates. Archived batches reject mutation. Approval generation changes require explicit batch reassignment.
- MongoDB unique indexes cover reference, partial string AISHE code, institution/user/role, institution/normalized batch name and batch/student. Compound indexes support institution/role/status, user/role/status, batch/student/status and audit date lookup. Prior isolated tests measured representative indexed lookups, each returning one fixture record with one document examined, and verified duplicate insertion rejection. Queries use bounded pages, projections and four-second aggregation limits. Production history/storage and query performance remain to be measured.
- Audit records are created in the same transaction as the corresponding change, with actor, resource, action, versions and bounded metadata. Identical assignment/request replays avoid duplicate audit events. Injected audit insert failure rolled back a batch mutation. Audit API returns safe metadata and excludes the private reason. No public audit edit or delete route exists.
- The institution status change and batch lifecycle preserve historical records; later assessment-specific cancellation/hold logic belongs to future milestones. The existing in-process account limit and administrator-controlled verification of real affiliation remain operational considerations.

## Verified results

These figures reconcile the observed prior implementation runs with the user's final verification confirmation. They are not new test executions during this audit.

| Verification | Passed | Failed | Skipped/pending |
| --- | ---: | ---: | ---: |
| Institutional policy and integration tests | 38 (20 unit, 18 real isolated integration) | 0 | 0 |
| Full backend regression, 27 test files | 540 | 0 | 0 |
| Isolated integration subset included in full backend run | 148 | 0 | 0 |
| Automated Milestone 7.2 Postman/Newman requests | 68 | 0 | 0 |
| Automated Milestone 7.2 Postman assertions | 331 | 0 | 0 |
| Milestone 7.2 test scripts | 68 | 0 | 0 |
| Milestone 7.2 pre-request scripts | 73 | 0 | 0 |
| Postman export validation | 247 requests | 0 | 0 |
| Phase 6 Newman regression (previous implementation run) | 73 requests / 267 assertions | 0 | 0 |
| Frontend regression (user-confirmed sequential rerun) | 101 | 0 | 0 |
| Frontend lint | success | 0 | 0 |
| Frontend production build | success | 0 | 0 |

Database state asserted by the automated runner was two institutions, four approved relationships, three batches (one archived), two batch memberships, 23 audit events, zero executions and zero judge usage records. It also checked the rejoined batch row's generation and institutional approval generation. The prior Phase 6 Newman regression retained four schedules, two reviews, one enrollment, one plan and unchanged execution history with zero judge usage rows.

### Manual Postman Desktop authentication and Windows Vite cache

The user reported earlier authentication failures during Postman Desktop verification. The precise request/response details and root cause have not been established. No explanation involving an incorrect credential, expired token, environment or server configuration is asserted. The isolated Newman runner used actual HTTP logins with synthetic credentials, captured role-specific tokens and passed every assertion. Manual Desktop sign-off remains independent of that automated result.

The user also reported a Windows Vite cache EPERM error during frontend verification. After clearing the Vite cache and running the tests sequentially with `--test-concurrency=1`, all 101 tests passed. This is user-confirmed later evidence. The exact filesystem/locking cause has not been established. Test assertions and frontend functionality were unchanged. Reproduce the sequential command from the client directory if needed:

```powershell
Push-Location client
try { node --test --test-concurrency=1 tests/*.test.js } finally { Pop-Location }
```

The previously observed Monaco bundle-size warning and Newman DEP0176 deprecation warning are recorded in [PROGRESS.md](PROGRESS.md). No source or Vite configuration change was required by this audit.

## Git and artifact review

Before the audit documentation edits, the worktree had 13 modified files with content diffs and 19 untracked milestone files, matching the [implementation file inventory](INSTITUTION_MANAGEMENT.md#milestone-file-inventory). The pre-existing modified status of server/tests/manual/phase6Postman.js has no content diff against HEAD (Git reports a line-ending normalization warning); it is preserved. The only changed existing production code was the app route mounting and optional User field. The rest of the production implementation is in the new institutional files. No change to client source, package manifests, lockfiles or previous judge/learning algorithms was identified. No 7.3 production feature files were present.

A targeted scan of all 32 changed/new milestone files found zero matches for credential-bearing MongoDB URIs, private-key markers, literal JWTs, common provider/token key patterns or literal JWT/JDoodle secret assignments. All 11 credential/secret environment-export fields were blank, all phase72 fixture variables were blank, and the 68 new requests referenced Bearer tokens through variables. This is a targeted content scan and projection/test review. Existing real .env files were not read or modified. Only .env.example files are tracked. The local .cache, server/.env, client/dist, dependencies and Vite cache are ignored by Git. No staged generated database, dependency, secret or build artifacts were identified. Git whitespace validation passed; existing line-ending warnings for the plan/contracts and runner remain.

## Safe manual environment cleanup

Read-only local inspection on December 24 found:

| Observation | Details |
| --- | --- |
| MongoDB listener | 127.0.0.1:27972, mongod PID 13532, existing cached MongoDB binary |
| Backend listener | 0.0.0.0:5099, Node PID 27836, with connections to 127.0.0.1:27972 |
| Ignored candidate manual test data directory | .cache/phase72-mongo-f9b5ad56987844b7a57e9e040a0797f9 (MongoDB data files present) |

The observations are consistent with the documented manual setup. Access to process command-line metadata was denied, so the audit could not independently verify the running mongod's exact dbpath or all databases residing in it. No database was queried, terminated or deleted. The automated verification-owned directory from December 23 had already been removed according to its verification record. The manual backend is listening on all local interfaces, so stop it when manual testing is finished.

1. In the original temporary backend terminal, verify that it is the manual test API using the intended disposable loopback connection. Press Ctrl+C to stop it. Verify the listener on port 5099 is gone.
2. In the original disposable mongod terminal, verify that the startup `--bind_ip`, `--port`, `--replSet` and `--dbpath` were the manual test configuration and that the directory contains only disposable data. Stop only this mongod with Ctrl+C. Verify port 27972 is no longer listening. The observed PIDs may change, so use the current terminal/process identity rather than stale PID values.

```powershell
netstat -ano -p tcp | Select-String ':5099\s|:27972\s'
Get-Process -Name mongod -ErrorAction SilentlyContinue | Select-Object Id, Path, StartTime
```

3. After verifying ownership and that the process has stopped, remove only the one generated test-data directory that matches the original `--dbpath`. The observed candidate path is shown below for identification. Use this exact path only if confirmed as the disposable manual directory; otherwise substitute the confirmed path. The guard requires it to be a direct child of the workspace .cache directory with the expected uniquely generated milestone name. Inspect the resolved path and confirm there are no unrelated databases or linked directories before executing the final removal command.

```powershell
# Run from the CodeCampus repository root, after step 2.
$phase72CacheRoot = (Resolve-Path -LiteralPath '.cache').Path
$phase72Candidate = '.cache\phase72-mongo-f9b5ad56987844b7a57e9e040a0797f9'
$phase72Target = (Resolve-Path -LiteralPath $phase72Candidate).Path
$phase72Item = Get-Item -LiteralPath $phase72Target -Force
if ((Split-Path -Parent $phase72Target) -ne $phase72CacheRoot -or
    $phase72Item.Name -notmatch '^phase72-mongo-[0-9a-f]{32}$' -or
    ($phase72Item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
    throw 'Cleanup target is not a confirmed generated Milestone 7.2 directory.'
}
if (netstat -ano -p tcp | Select-String ':27972\s.*LISTENING') {
    throw 'Disposable MongoDB listener is still running.'
}
Get-Item -LiteralPath $phase72Target
# Only after confirming the displayed target and exclusive disposable ownership:
Remove-Item -LiteralPath $phase72Target -Recurse -Force
```

4. Close the dedicated temporary backend/provisioning PowerShell terminal to discard its temporary environment overrides, including MONGODB_URI, NODE_ENV, PORT, CORS_ORIGIN, JUDGE_ENABLED, JUDGE_PROVIDER, JUDGE_WORKER_ENABLED, JWT_ACCESS_SECRET and JWT_REFRESH_SECRET. If retaining that terminal, restore the previous values or remove only overrides created for this session. Clear CODECAMPUS_TEST_MONGO_PORT in the dedicated test terminal if it was set for the temporary primary. Keep the existing server/.env intact. Clear the synthetic passwords, tokens, fixture IDs and isolated-mode marker from the local Postman test environment.

If the database process ownership, dbpath or exclusive disposable data cannot be confirmed, retain the directory. Never run dropDatabase or recursive deletion on the development Atlas cluster, the entire .cache directory, an unrelated local replica set, or any shared database.

## Handoff

Milestone 7.2 passes the approved institutional acceptance gates. Remaining manual items are Desktop sign-off and safe cleanup of the observed manual environment. No implementation changes or Git commit/push/merge were made by the final audit. Review this report before authorizing Milestone 7.3.
