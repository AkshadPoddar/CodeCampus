# Phase 7 frontend integration (Milestone 7.7)

The Phase 7 React pages use existing authentication, the protected Axios client, backend routes, green CodeCampus theme, native confirmation dialogs, problem statement components and Monaco Java editor. See [implementation verification](MILESTONE_7_7_AUDIT.md), [approved contracts](PHASE_7_CONTRACTS.md) and [approved plan](PHASE_7_PLAN.md).

## Routes

| Role | Frontend route | Purpose |
| --- | --- | --- |
| Student | `/student/institutions` | Request membership, relationship status, own batches |
| Student | `/student/assessments` | Discovery, availability, type and institution filters |
| Student | `/student/assessments/:assessmentId` | Instructions, eligibility, attempt and release status |
| Student | `/student/assessment-attempts/:attemptId` | Timed Java workspace and execution history |
| Student | `/student/assessment-attempts/:attemptId/result` | Own result and release state |
| Student | `/student/assessments/:assessmentId/leaderboard` | Released, paged ranks |
| Coordinator | `/coordinator/dashboard` | Assigned institution selector and analytics |
| Coordinator | `/coordinator/institutions/:institutionId/batches` | Batch list and creation |
| Coordinator | `/coordinator/institutions/:institutionId/batches/:batchId` | Edit, archive, assign/remove approved students |
| Coordinator | `/coordinator/institutions/:institutionId/students` | Approved student list |
| Coordinator | `/coordinator/institutions/:institutionId/students/:studentId` | Individual analytics |
| Coordinator | `/coordinator/institutions/:institutionId/assessments` | Assessment list and filters |
| Coordinator | `/coordinator/institutions/:institutionId/assessments/new` | Draft creation |
| Coordinator | `/coordinator/institutions/:institutionId/assessments/:assessmentId/edit` | Versioned draft editor, capacity and published details |
| Coordinator | `/coordinator/institutions/:institutionId/assessments/:assessmentId/results` | Participants, provisional/final results and leaderboard |
| Admin | `/admin/institutions` | Institution list and creation |
| Admin | `/admin/institutions/:institutionId` | Institution updates, assignments, memberships, activity, assessments |
| Admin | `/admin/institutions/:institutionId/assessments/:assessmentId/results` | Administrative result and lifecycle oversight |

## Student workflow

1. Sign in as a student and open Institutions. Request membership using an institution reference. The administrator approves the request. Open My batches to inspect effective batch membership.
2. Open Assessments, select institutional and availability filters, and review the instructions and grading mode. A frozen eligible student can start within the scheduled window. An owned in-progress attempt can be resumed.
3. The workspace displays the server-anchored countdown and effective deadline in IST. Java is the only approved language. Each problem has separate local draft content, sample selection, server-provided execution limits and a completion indicator. Ctrl+Enter runs one selected sample, and Ctrl+Shift+Enter submits an official assessment solution.
4. The attempt's own execution history shows the server job status and permitted verdict feedback. Sample output is available only for an authorized active workspace. Submission feedback never includes hidden test cases.
5. Finish with the confirmation dialog. At the effective deadline, new admissions and workspace content become unavailable. Results remain gated by the backend's finalization and release policy. Released own results remain historically accessible according to the backend's ownership rules; leaderboard access has a separate current eligibility gate.

Drafts use the key prefix `codecampus:assessment-draft:` with userId, assessmentId, attemptId, snapshotId, revision and Java. Storage errors are reported to the student. Logout, an account switch and observed terminal attempt state clear the relevant assessment drafts. The practice editor uses its existing independent namespace.

## Coordinator workflow

Choose an assigned institution on Dashboard. Open Batches to create, edit, archive and manage memberships of approved students. Students lists current approved institutional students and links to individual analytics. Assignment and institution status remain enforced by server authorization.

In Assessments, create or edit a draft with schedule, duration, instructions, eligible cohort, Java problem references in order, points, limits, result visibility and leaderboard policy. All schedule entry uses Asia/Kolkata (IST), serialized as UTC instants with an explicit offset. Save the current version, check its configuration and capacity, then confirm publication. The existing server gate permits simulated publication in test/development with the configured mock worker. Published problem references and roster are immutable. Result monitoring offers participants, provisional/final evidence and leaderboard views; explicit finalize/release and versioned cancel/archive controls use existing lifecycle APIs. Provisional reads refresh at a controlled 15-second interval while visible.

The published catalog's existing GET /problems response now supplies the coordinator's stable problem reference for draft authoring. Student published catalog and problem/test-case access policies retain their existing fields and permissions.

### Analytics

Dashboard views use the seven approved endpoints under `/coordinator/institutions/:institutionId`:

- `/dashboard/overview`
- `/analytics/topics`
- `/analytics/difficulty`
- `/analytics/readiness`
- `/analytics/assessments`
- `/analytics/batches`
- `/students/:studentId/analytics`

The UI displays server methodology, as-of time and cohort counts, relevant batch/date/mode filters, mode-separated assessment evidence, readiness distribution and accessible tables. The existing chart component draws the server readiness counts. Missing metrics show insufficient evidence, privacy-suppressed measures show suppression, and measured zeros remain zero. The frontend does not derive accuracy, score, rank, or suppressed values. Historical cohort tags and current practice cohort semantics are maintained by the backend. Batch overlap is explicitly identified.

## Administrator workflow

Open Institutions to create or edit verified institutional records, suspend/reactivate institutions, assign/revoke coordinators, approve/reject/revoke student relationships, inspect institutional activity and review assessments. Administrative assessment oversight includes participants, result records and permitted versioned lifecycle actions. Coordinator-only authoring remains behind coordinator routes. Existing problem, test-case, judge-usage and placement-track administration are retained.

## Verification and safe reproduction

Use Node 24, existing installed dependencies and the repository's existing cached Playwright and MongoDB infrastructure. For this milestone, the browser runner uses a disposable writable single-node replica named `phase77qa` bound to `127.0.0.1:27977` with a new milestone-owned data directory. It generates a uniquely named database, starts its own local Express API (5097) and Vite production preview (5197), uses synthetic accounts and an injected mock execution provider, and drops precisely its own database in its cleanup. Environment configuration is supplied programmatically to avoid changing real environment files.

```powershell
# From the repository root, with the isolated writable primary already running.
$env:CODECAMPUS_TEST_MONGO_PORT = '27977'
node client/tests/manual/phase7Browser.js
npm.cmd --prefix server test -- --maxWorkers=1
node scripts/validate-postman.mjs
Push-Location client
node --test --test-concurrency=1 tests/*.test.js
Pop-Location
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
```

Use only the dedicated replica-set instance and its generated database. Confirm the set name, bind address, writable primary, listener PID, exact process executable and owned data directory before shutdown. After the runner drops its database, check the database list; only admin/config/local should remain on that dedicated instance. Stop only its recorded process, verify the listener is gone, then remove only the verified exact owned data directory after confirming it is a direct child of the workspace cache and contains no reparse points. Keep the ignored browser screenshots and verification JSON as evidence. Never delete Atlas databases, unrelated local databases, the shared cache or actual environment files.

Live assessment grading requires separate approval. The Phase 7.7 implementation verification is distinct from the independent acceptance audit and the later full Phase 7.8 matrix.

## Focused remediation behavior (December 28, 2026)

Protected scoped resource reads reconcile when the visible tab gains focus, reconnects or becomes visible and every 15 seconds while visible. A request is single-flight; navigation/scope changes abort the old request and its response cannot populate the new scope. Definitive 401/403/404 clears protected data and stops automatic reconciliation for that resource. A temporary read failure clears displayed data and offers retry. The coordinator institution gate remains authoritative during editing, and the draft editor retains its unsaved form without periodically replacing its saved version. Historical student-owned result access still follows its separate backend ownership rules.

Administrator membership actions now expose the existing approved reapproval transition for both rejected and revoked students through the same confirmation and mutation path. Pending approval/rejection and approved revocation remain available as appropriate.

A temporary authentication refresh network or server failure leaves account-scoped assessment drafts recoverable after successful authentication. Explicit logout, definitive authentication rejection and switching accounts apply draft cleanup. Discovery, detail and result status observations clear only the matching attempt's drafts when the backend confirms submission, expiry or cancellation, alongside workspace cleanup. Practice drafts remain independent.

Staff result monitoring refreshes assessment metadata and current server time alongside its selected tab. Lifecycle confirmation uses current status/version and can reload after a conflict. The staff detail clock uses the same server-controlled clock seam as the existing attempt/result services. The production default remains real server time.

See [focused final re-audit](MILESTONE_7_7_AUDIT.md#focused-remediation-and-final-re-audit--december-28-2026) for the 47 fresh browser checks and the acceptance matrix.

## Published configuration lifecycle synchronization (Milestone 7.8)

A published read-only assessment configuration uses the protected metadata resource with the existing 15-second visible reconciliation and focus/reconnect/visibility triggers. Authoritative server time and version update lifecycle controls and invalidate obsolete confirmations. A closed or cancelled, unfinalized published assessment also reads the bounded results summary to enable Finalize only after the server reports zero pending submissions. Draft editing keeps its saved version and unsaved fields protected from periodic replacement; existing version conflict recovery and the coordinator scope gate remain in effect. Result monitoring continues its existing reconciliation. See the [final Phase 7 audit](MILESTONE_7_8_AUDIT.md) for before/after browser evidence and final acceptance.
