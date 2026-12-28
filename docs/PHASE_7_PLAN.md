# Phase 7 — Coding contests, timed assessments and coordinator dashboard

**Milestone 7.1 approved for Milestone 7.2 | December 23, 2026**

Phase 7 adds institution-scoped timed assessments and private contests to the existing MERN application. The [schema and API contracts](PHASE_7_CONTRACTS.md) guide the approved institutional foundation. Milestones 7.2–7.4 are audited and committed. Milestone 7.5 implements scoring, results, finalization and rankings pending independent acceptance audit. Institutional analytics and frontend integration remain planned pending milestone approval. [Institution management](INSTITUTION_MANAGEMENT.md) · [Assessment management](ASSESSMENT_MANAGEMENT.md) · [Assessment participation](ASSESSMENT_PARTICIPATION.md) · [Assessment results](ASSESSMENT_RESULTS.md)

## 1. Repository inspection and baseline

Starting branch: feature/phase-7-contests-and-coordinator, HEAD 5eff71f (Phase 6 merge), clean worktree. The existing README, AGENTS.md, project specification, architecture, database and API specifications, progress, analytics methodology, Phase 6 plan/contracts, revision engine/reviews, placement tracks, daily planner, UI methodology and final audit inform this design. The frontend roadmap marks Phase 6 Available and Phase 7 Planned. No existing Phase 7 production models, routes or pages were found.

| Actual repository component | Finding and reuse |
| --- | --- |
| server/src/app.js, index.js, config, middleware, routes, validators, controllers | Express 5, Mongoose 9, Zod 4, JWT, strict request objects, shared JSON envelopes and 100 kB body limit. Preserve HTTP/startup separation, no-store, cookie rotation, trusted-origin checks and sanitized errors. Authentication reloads current active user and role on protected requests. |
| User, auth service, registration, CollegePicker, collegeDirectory, directory builder | Global student/coordinator/admin roles. Public registration creates students. Privileged provisioning is a local script. The bundled AISHE snapshot has 71,465 institutions, with code/name/location; selecting a suggestion or typing free text submits only optional User.college name. No verified college relationship is saved. |
| Dashboard routes, DashboardPage, AppLayout | Coordinator has a role-protected profile/dashboard. There is no institutional assignment or student roster. Admin manages global problems, judge usage and placement tracks. |
| Problem, TestCase, problem and case services | Stable problem number/slug, published Java stdio problems, private parent revision incremented by draft content/case and lifecycle edits. Transactions coordinate parent and case writes. Cases have unique problem/order; public detail projects samples. Published problems can later be unpublished and edited; past versions are not separately retained. |
| Execution, JudgeGate, JudgeUsage, judge queue/read/budget/verdicts, judge.worker.js | Runs/submissions share a model. Transaction gate serializes quota and capacity. Private per-job case snapshots, persistent queue, unique user/operation/request key, usage buckets, credit reservation, uncertainty and fenced worker leases already exist. Terminal jobs remove snapshots; official submission source is private. |
| providers.js, config/judge.js, JUDGE_SETUP.md | Java 17 pinned index 4, one JDoodle REST call per case; mixed output/diagnostics with no reliable termination evidence. Time/memory metadata is not reliably enforced by provider. Mock never compiles code, and production rejects mock config. |
| constants/analyticsPolicy.js, analytics queries/scoring, judge/read.js | Official JDoodle submissions with eligible terminal outcomes or full comparison/match support practice progress and separate verified credit. The Phase 5 weakness/readiness policy uses evidence thresholds. Several judge history/progress queries have independent predicates, so all consumers require context isolation. |
| Phase 6 models and revision, track, planning services | Post-verdict schedule initialization and reconciliation; revision review linking; versioned immutable track enrollment curriculum; preferences, daily windows, transactional plan refresh. Central completion queries drive tracks, scheduler and daily goals. Conceptual reviews remain independent. |
| App.jsx, ProtectedRoute, AuthProvider, Axios, CodingWorkspace, ProblemContent, MonacoEditor, useCodeDraft, executionPolling, phase6/analytics components | Reuse current green theme, role routes, account-keyed outlet, abortable requests, statement/editor, local user/problem/revision drafts, controlled polling, forms and charts. |
| Package manifests, tests, Postman exports, manual runners | Node 24 ES modules, Vitest/Supertest, Node frontend tests with Vite SSR rendering, 179 Postman requests incl. all 25 Phase 6 routes. Isolated suites connect to a writable loopback replica-set primary specified by CODECAMPUS_TEST_MONGO_PORT and create/drop unique database names. Newman and Playwright/Edge runtime runners are already available. |

Current verification is recorded in [PROGRESS.md](PROGRESS.md#milestone-71--phase-7-planning-and-baseline). Prior runtime, browser and Newman evidence is in the [Phase 6 final audit](PHASE_6_AUDIT.md). Neither document establishes current live provider reliability or Atlas access.

## 2. Proposed architecture and institutional ownership

Retain one Express application, one MongoDB deployment and the existing judge worker/provider. Add focused institution/membership, batch, assessment authoring/eligibility, attempt/admission, result and coordinator analytics services. Thin controllers handle HTTP and use existing ApiError, ApiResponse, asyncHandler and validation. Extract testable pure time, capacity, scoring and analytics policies. No paid APIs, Redis, Kafka, external queue, separate backend, scheduling service or microservice.

```mermaid
flowchart TD
  A[Admin approves institution and assignments] --> M[Approved memberships]
  M --> B[Coordinator manages batches]
  B --> P[Publish frozen eligible roster]
  L[Published problem revisions] --> S[Immutable snapshots]
  S --> P
  C[Coordinator assessment draft] --> P
  P --> T[Student timed attempt]
  T --> Q[Atomic admission and credit reservation]
  Q --> W[Existing judge queue and worker]
  W --> R[Evidence-qualified result]
  R --> F[Finalize and release]
  F --> D[Institution-scoped analytics]
```

- Institution uses immutable MongoDB ID for access and unique platform reference for exact membership requests. Optional admin-confirmed AISHE code is unique when present. Names can change. Administrator verifies affiliation outside the platform and explicitly creates an approved organization. Registration and legacy profile fields require no migration.
- A shared InstitutionMembership collection covers student membership and coordinator assignment, with role, approval state, approval generation, approver and timestamps. Global role and active account must also agree. Multiple institutions and multiple active batches within an institution are supported. An assigned coordinator may manage all authorized resources in that active institution, including another assigned coordinator's assessments.
- Student requests membership using the exact reference provided by the institution, with a notice explaining coordinator access to limited practice and assessment summaries. Administrator verifies and approves/rejects. Admin assigns an existing active coordinator account by exact email; coordinator cannot search unrelated users. No automatic college-name or email-domain eligibility.
- Batches have active/archived state. Assign only current approved active students scoped to the institution. Membership removal and archive preserve history; explicit reactivation revalidates approval. Archiving prevents future enrollment and new publication from that batch.
- Revoking student approval cancels still-active attempts and prohibits starts; submitted/expired/finalized history stays accessible to its owner under release policy. Reapproval increments generation and does not revive old roster eligibility. Batch removal after start preserves an already authorized attempt while institutional approval is current. Institution suspension cancels its bounded future/open events and blocks scoped access. Closed history survives suspension; restoration cannot reopen cancelled events.
- Append-only audit records capture actors, resource IDs, action, timestamps, safe changed fields and bounded reasons for approvals, assignment/revocation, batches, suspension, event lifecycle, capacity confirmation, finalization and release. Avoid credentials, cases, source code and private notes.

See the [permission matrix and model definitions](PHASE_7_CONTRACTS.md) for ownership, indexes and concurrency.

## 3. Shared assessment domain and authoring

Types are timed-assessment and private-contest. Drafts can be incomplete. Publication validates schedule, instructions, frozen eligibility, ordered published Java problems, limits, mode, capacity and scoring in one version-checked transaction. Published critical configuration and maximum points are immutable. Corrections require a new draft and, where appropriate, cancellation. The service derives time availability using UTC instants and an injected server clock in tests.

| Stored state | Valid next state | Effective availability |
| --- | --- | --- |
| draft | update, published, archived | hidden |
| published | cancelled before end; archived after end and finalization | upcoming if now < start, available if start <= now < end, closed if now >= end |
| cancelled | archived after settlement/finalization | history only, no starts |
| archived | terminal | historical access only |

No scheduled writes for upcoming/available/closed. Cancellation prevents new admission and cancels active attempts. Previously admitted jobs may settle accounting; cancelled event results remain visible to authorized users as unranked/cancelled. Already closed and finalized scores are immutable. Record transition actor/time/reason. A draft archive never becomes student-visible.

### Initial configurable bounds

These are app hard caps for review. Effective execution capacity is often much smaller.

| Configuration | Proposed v1 bound |
| --- | --- |
| Institution/batch name, title | 2–120 chars |
| Description, instructions | 0–2,000 / 0–4,000 chars; nonempty instructions at publication |
| Availability and duration | up to 12 hours; 5–180 minutes, duration <= availability window, start >= server publication time, end > start |
| Problems and points | 1–5 distinct published Java stdio problems, 1–1,000 integer points each, total <= 5,000 |
| Eligibility | institution, union of 1–10 batches, or explicit 1–20 approved students |
| Participants / attempts | 1–20 roster cap, reject entire publication if exceeded; one attempt per student/event and one active attempt per student globally |
| Runs and submissions | 1–3 admitted submissions per problem (default 1), 0–2 single-sample runs per problem (default 0); custom runs disabled in assessment |
| Snapshot | at most 1.5 MiB BSON per problem revision, actual judge byte/case limits also apply |
| Institutional group sizes | max 200 approved students per institution, 20 active batches per institution, 10 active batch memberships per student/institution, 5 approved institutions per student/coordinator, 10 future/open published assessments per institution |
| Lists and analytics | page 1–1,000; 1–25 items (default 20); literal search 2–100 chars; trend/report window <=90 days |

### Problem snapshots

Capture the exact published problem revision and its ordered sample/hidden suite, topics/difficulty, limits, Java starter, statement and samples. Reuse one immutable AssessmentProblemSnapshot for (problemId, revision) across events. Existing parent revision covers both statement/case edits; store it as statementVersion and testCaseVersion. Compute canonical digest over content/cases. In publication transaction, write the Problem coordination counter in ID order before reading cases, preserving revision and conflicting with edits/unpublication. Check existing snapshot digest on reuse. Validate both case visibilities, supported language, byte/case limits, BSON size and estimated execution cost.

Assessment embeds only ordered snapshot IDs, problem IDs/revisions and weights; one retained full copy per used revision. Hidden cases/private digest remain select:false and protected by explicit projections. Job-specific snapshot is still short-lived and deleted on terminal verdict by existing worker. Editing/archiving library problems after publication cannot change an event. If a snapshot is missing/corrupt, fail admission safely, mark infrastructure incident and cancel before closure if fair assessment is impossible. Never substitute another revision. Current published library content is accessible outside the assessment, so withholding the selected problem list until start protects the private event without guaranteeing novel questions. Use original administrator-authored problems and describe company-style mock names as practice without endorsement.

## 4. Eligibility, participation and timer

Freeze a small roster at publication from approved active student accounts with matching institution, membership generation, qualifying batch IDs/membership generations and display name. Also freeze active batch tags for historical analytics, including institution-wide and explicit-student events. Deduplicate across batches. Reject if roster exceeds limit or is empty. Newly added members are eligible for future events. Only that roster can discover the event. At start check current institution, student role/activity, same approval generation, and for batch selection at least one still-active qualifying frozen batch membership with the same generation. Withdrawal before start is terminal for that roster row. No pre-start payload returns problem identifiers, titles, statements or cases. Ineligible former roster members see bounded history/status. No self-enrollment into an assessment.

Create/retrieve one attempt by unique (assessmentId, studentId) in a transaction, also coordinate on User to prevent simultaneous starts across events. Verify publication, server time, current eligibility, capacity hold and worker mode. A concurrent/replayed start returns existing attempt without changing deadline or slot.

```text
startedAt = authoritative server admission time
deadlineAt = min(startedAt + durationMinutes * 60000, endAt)
active = status is in-progress AND now < deadlineAt
```

| Attempt state | Transition |
| --- | --- |
| in-progress | finish -> submitted; now >= deadline -> effectively expired; assessment cancel or membership revoked while active -> cancelled |
| submitted | terminal, admitted jobs may settle |
| expired | terminal, admitted jobs may settle |
| cancelled | terminal, admitted jobs settle for accounting; no ranked score |

Start inclusive and deadline/end exclusive. At exact deadline, new workspace content/run/submit is denied and finish yields expired. Return summary, authorized polling of previously admitted jobs and released result after deadline. Lazily materialize expiry on mutation/finalization. Record manual finish time, deadline on expiration, cancellation time on cancellation. Finish and start replays preserve state. If a new request and finish contend, only the committed order governs admission.

Example: window 10:00–13:00 IST (04:30–07:30 UTC), duration 90 minutes. A 10:00 start ends 11:30; 11:45 ends 13:00. Admission at 12:59:59.999 can be valid, 13:00:00.000 cannot. Store UTC BSON dates, require explicit offset on date inputs, display Asia/Kolkata by default and test timezone/DST conversion. Return serverTime/deadlineAt in timed responses. Browser countdown uses a server time anchor plus monotonic elapsed browser time, synchronizes on resume/visibility or status fetch, disables controls locally at zero; server always enforces the boundary. Refreshing, clock changes and tabs never alter the deadline.

## 5. Execution and capacity safeguards

The actual configuration fixes application JDoodle daily cap at 20, defaults to 10 per student, one running job, one active job/user, ten queued jobs, 20-second request timeout, 180-second job timeout, ten cases/full submission, three samples/ordinary run, 1.5-second worker polling. Config allows up to two running jobs, 50 pending and 20 cases. budget.js uses JDoodle window reset 23:55 UTC (05:25 next day IST), a five-second guard plus request timeout and periodic observed usage. These are local repository policies, and provider entitlement/rate/credits/terms must be checked before a live pilot. A usage observation is a point-in-time account total; it cannot guarantee availability.

| Grading mode | Activation | Result meaning |
| --- | --- | --- |
| simulated | existing mock, development/test only; explicitly labeled | synthetic demonstration; any mock accepted result remains simulated |
| output-based-practice | disabled by default; only explicitly authorized admin-confirmed small JDoodle pilot meeting all checks | output-based timed practice score and practice leaderboard |
| verified | reject publication with current provider | reserved for independently verified successful execution/limits |

Recommended Phase 7 acceptance is simulated end-to-end readiness, with safe live activation rejection. Real output-based pilot activation requires separate approval plus confirmed entitlement and execution constraints; current adapter cannot return verified competitive evidence. No new provider integration.

### Capacity math and reservations

Worst-case participant credits = sum across problems of (configured submission limit × full suite cases + sample run limit × 1). Multiply by frozen participant count. A single sample run selects one sample. No expected fail-fast or assumed dropouts.

| Example | Calculation | Constraint |
| --- | --- | --- |
| 3 problems × 7 cases, one submission each, 30 students | 3 × 7 × 30 = 630 credits, 21/student | Fails local 20 shared and 10/user even for one full student |
| Same, two submissions + one sample each | 3 × (14 + 1) × 30 = 1,350 | Reject |
| 2 demo students, one 2-case problem, two submissions + one sample | (2 × 2 + 1) × 2 = 10 | Nominally fits local caps if queue and budget permit |
| Two pilot students, one 7-case problem, one submission + one sample | 8 × 2 = 16 | Needs >=8/user and >=16 shared/observed credits; still only timed output-based practice |

Evaluate actual provider credits and observation age, global/user consumed/uncertain/reserved totals, case/input/output/source bounds, provider/mode availability, per-job worst-case service time (cases × request timeout + five-second processing guard < job timeout), concurrent/pending/active capacity and queue drain. Include worst simultaneous first-job burst from the frozen roster and existing queued/running work. Require current queued + roster size <= configured pending cap and one active job per user. For maximum event-job cost S and W available worker slots, conservatively estimate waiting for all other participants as ceil((roster size - 1)/W) × S, plus all existing queued job bounds and running remaining lease bounds (sum, even with multiple workers). Require estimated wait < configured queue deadline allowance, service < lease allowance, and allow drain after end before provider reset guard. Also bound total worst-case workload for all configured admissions against the event duration plus drain. Re-evaluate actual queue workload at start and each admission because other practice traffic can arrive. Reject when a reasonable bound cannot be established. Preview reports blockers. No promised throughput: 16 sequential worst-case calls at 20 seconds take 320 seconds plus overhead, and provider outages or unrelated queue traffic still matter.

Reserve full event envelope at publication in one existing judge-gate transaction against shared and per-user JudgeUsage.reserved, with per-roster unallocated holds. Require event and worst drain inside one budget window (current observed window for live; future scheduled mock windows may be reserved with simulated quotas). Live draft stays draft if future window usage cannot be verified. Reserve all eligible students or roll back. Ordinary practice uses only available unheld balance. At start recheck hold and actual mode/worker/availability. At admission atomically transfer required units from roster hold to job reservation, enforcing rate bucket, queue limit, user-active limit, limits per problem and current provider block/credit floor. Avoid double reservation; actual provider calls use existing reserved -> uncertain -> consumed accounting. For a separately authorized live pilot, apply the lower of the administrator-confirmed provider entitlement and local configured limits across every call path (including ordinary practice/smoke), and enforce provider-wide confirmed call-rate/concurrency in the gate before dispatch. Include dispatch throttling wait in capacity estimates. If current adapter/ledger cannot safely enforce the confirmed rate or distinguish other usage, the live gate remains disabled.

Rate/queue/quota rejection before admission consumes no graded slot. Accepted jobs consume one bounded slot even if infrastructure subsequently fails; transfer unused reservation back into still-open valid roster hold or release it on closure. Never retry uncertain provider calls automatically or increase submission count. Release remaining unallocated holds for finish/expiry/ineligibility/cancel/closure, idempotently through lazy bounded recovery at existing queue/admission/publication/finish/finalization entry points and worker ticks. Window-keyed accounting is independent across resets. Preserve outstanding job and uncertain credits until settled. If external usage/config changes, stop new admissions/starts when unsafe and settle jobs without silently switching mode/provider. Admin cannot override failed safety checks. This approach retains one persistent queue and requires no scheduler or new infrastructure.

### Admission and existing evidence isolation

Reuse Execution, its existing unique user/operation/idempotency key, snapshot, provider, rate/credit code, queue and leases. Add optional immutable assessment context. Only dedicated assessment endpoints construct context; ordinary strict bodies reject context fields. Fingerprint includes attempt, assessment version, snapshot, action and canonical payload. Require both server-recorded validated request arrival time and guarded transaction admission time before deadline/finish/cancel; a delayed request that misses admission is rejected. A commit acknowledgement may arrive later for an admission linearized before deadline. After closure an identical-key replay returns original permitted job status without new admission; changed context/payload conflicts. Only previously admitted jobs can finish after deadline. Queue/lease expiry, timeout/unusable provider response or quota failure are infrastructure outcomes. Use existing fenced expiry settlement, even when finalization finds jobs whose worker is down. Return pending/provisional until all relevant accepted submissions settle.

Initial policy keeps assessment submissions independent of ordinary practice progress/history, Phase 5 analytics and Phase 6 scheduling, official review evidence, tracks and daily goals. Assessment success never earns another practice completion. Reuse central full-match/verified eligibility predicates with assessment context and mode guards. Add a common ordinary-practice match accepting missing/null context for legacy records to all official execution consumers, including judge progress/history/detail and Phase 6 eligibility. Disable revision hook for assessment jobs and distinguish verification from countsForProgress in assessment DTO. Test ordinary bypass, simulated and live output-based isolation, unchanged first-completion facts and plan progress. Ordinary practice endpoints remain accessible.

## 6. Scoring, rankings and releases

Full-problem-v1 awards configured integer points once per eligible solved problem. Use earliest eligible accepted receipt per problem ordered by receipt then execution ID. Same attempt/version/snapshot, valid admission, terminal evidence and matching grading mode required. Live output-based requires full compared/executed/matched suite with no failure; verified requires independent successful execution of every required case (unavailable now). Mock results remain simulated. Eligible incorrect/program outcomes award zero, no penalties or partial scoring. Sample/custom runs, pending/cancelled/ineligible, quota, infrastructure and legacy unverified records cannot award points. Count attempted problems with academically eligible terminal submissions; disclose admitted/infrastructure counts separately.

For weights 100, 150, 200, A and C solved = 300/450 = 66.67%; repeating accepted A adds zero. A B-only infrastructure error yields known earned points but incomplete evidence and no rank or average inclusion. An on-time later eligible acceptance for B resolves that uncertainty; a wrong answer does not establish what the failed attempt would have scored. A nonparticipant/no academic submissions is unassessed; an eligible wrong-answer-only participant has observed zero.

Rankable results order by total score desc, then elapsed time asc = latest receipt among first counted solves minus own start. Zero score uses null elapsed and ties with other rankable zeros. No provider runtime or unsuccessful-attempt penalty. Stable internal ID order follows the public tie keys; rank uses competition ranking (1,1,3). Late starts compare individual elapsed time. Pending provisional results may change; unresolved rows unranked. Cancelled event/attempt rows preserve historical participation and verdict references, have no awarded points or rank, and have null total score.

| Student | Score | Elapsed | Rank |
| --- | ---: | ---: | ---: |
| A | 300 | 20 min | 1 |
| B | 300 | 20 min | 1 |
| C | 300 | 30 min | 3 |
| D | 150 | 12 min | 4 |
| E | 0 | null | 5 |
| F | 100 observed, incomplete evidence | null | — |

Scoped staff read provisional results on demand from a bounded consistent snapshot. After end/cancellation and terminal settlement, authorized explicit finalize writes an immutable AssessmentResult per attempt plus assessment finalizedAt in one transaction. Materialize expiry, resolve expired queue/lease accounting via normal gate, reject finalize while pending. Cancelled results unranked; no result rows for nonparticipants. Historical scores and roster persist on archive. Repeated finalize/release is idempotent.

Student result policy after-close (visible after finalization) or manual-release (explicit release after finalization). Leaderboard hidden, after-close, or after-release; must respect result policy as well. Default manual-release/after-release for timed tests, after-close for contests. No live student provisional board in v1. Current approved membership and frozen roster plus eligible completed attempt are required for leaderboard; historical own result survives revocation under original release policy. Board exposes snapshot display name, score, rank, solved count, elapsed, mode/classification and pagination, without email/contact/source. Rank before pagination and preserve shared ranks.

## 7. Coordinator analytics methodology

Scope to current approved active student accounts in selected institution/batch, deduplicated across overlapping batches. Coordinator can read historical participants only through authorized assessment records. Reuse Phase 5 practice aggregation/scoring (problemFactsPipeline, assessTopic, calculateReadiness), sharing pure grouping logic where appropriate and preserving exact student policy. Read bounded cohorts (max 200) in chunks, shared published catalog, project compact grouped facts, no per-student HTTP calls/N+1 and no disk-spilling reliance. Return sample sizes, methodology version and unavailable metrics if resource/time limits prevent exact calculation.

| Metric | Definition |
| --- | --- |
| Approved/active students | unique current approved active accounts; active = >=1 academically eligible nonsimulated practice or assessment submission in last 30 Kolkata calendar dates including today (practice creation / assessment receipt date); inactive = approved minus active |
| Batches/events | active batch count/membership count; upcoming and closed noncancelled conducted events in window; cancellation count separate |
| Participation | started / frozen eligible roster, report later withdrawals, no denominator shrinkage |
| Completion | (submitted + expired noncancelled attempts) / starts; report explicitly submitted and expired separately |
| Score | average finalized rankable percentage per attempt, same mode/policy version, normalize by each maximum; bins [0,25), [25,50), [50,75), [75,100]. Show assessed/unassessed, incomplete, pending, cancelled counts and separate demo/live series |
| Topic practice | existing Phase 5 per-student assessment (3 distinct problems + 5 eligible submissions, high confidence 10/20); count bands and unassessed, weak share among assessed. Multi-topic problems count in each tag, report overlap |
| Difficulty | mean student coverage percentages where catalog denominator exists; if displaying accuracy, pooled successes/attempts; unique completion counts |
| Assessment topics | immutable tags, observed earned/possible points for academically assessable rows per mode, explicitly missing/affected rows |
| Readiness | exact Phase 5 policy, >=10 submissions, >=5 distinct problems, >=2 assessed foundational/intermediate topics plus component requirements. Band distribution, confidence, insufficient-data, no hiring prediction |
| Individual | display name, approved batches, practice solves/verified distinction, topic/difficulty/recent activity, readiness, institutional assessment history, primary track aggregate progress only. No source, revision notes, preferences, credentials, contact details or raw diagnostics |

Example: roster 12, starts 9, 6 finish, 2 expire, 1 cancelled -> participation 75%, completion 8/9 = 88.89%, manual completion 6/9. Four final rankable percentages 80/60/50/0 average 47.5%; classify five other attempts separately. For a topic, 3 weak, 2 strong and 7 insufficient/not started means 60% weak among assessed and 5/12 evidence coverage. Null for zero-denominator metrics, zeros for counts. Suppress comparative aggregates below 3 assessed students while showing counts and authorized individual detail. Batch comparisons can overlap; never sum batch populations for institution total. Admin oversees status/counts/event activity and explicitly scoped result/management endpoints, no institutional league table.

The reused Phase 5 topic score weights practice accuracy 40%, catalog coverage 25%, first-attempt success rate 20%, recent accuracy 15%, renormalized over present components with measured zero preserved. Readiness weighs topic competency 30%, practice accuracy 25%, difficulty progress 20%, 30-day consistency 15%, breadth 10%. Use existing confidence, band and safe display rounding policies. Current topic tags apply to practice evidence, frozen tags to assessment evidence. For detailed formulas consult [ANALYTICS_METHODOLOGY.md](ANALYTICS_METHODOLOGY.md).

## 8. Frontend routes and UX (7.7)

| Role | Planned routes |
| --- | --- |
| Student | /student/institutions, /student/assessments, /student/assessments/:assessmentId, /student/assessment-attempts/:attemptId, /student/assessment-attempts/:attemptId/result, /student/assessments/:assessmentId/leaderboard |
| Coordinator | existing /coordinator/dashboard with institution selector; /coordinator/institutions/:institutionId/batches and /batches/:batchId, /assessments, /assessments/new, /assessments/:assessmentId/edit, /assessments/:assessmentId/results, /students, /students/:studentId under same institution prefix |
| Admin | /admin/institutions, /admin/institutions/:institutionId, /admin/institutions/:institutionId/assessments/:assessmentId/results |

Lazy protected routes, dark green theme, responsive existing layout, form/status components and Recharts. Student cards show type, mode, availability, eligibility, duration, problem count, maximum and result/start/resume state. Detail shows rules/instructions/limits before content unlock. Workspace reuses Monaco, statement and sample renderer, problem navigation, language, run/submit/status and completion indicators, countdown and finish confirmation (pending jobs notice, focus restore). Key draft by student/assessment/attempt/snapshot/revision/language, flush on refresh/navigation, clear in-memory state and persisted assessment draft on sign-out/terminal attempt; existing practice draft behavior unchanged. Cancel stale requests on account switch. Poll pending jobs using existing backoff; staff provisional result refresh at most once per 15 seconds while visible. Countdown is local.

Coordinator batch, assessment and student management forms include search/page, version conflict handling, capacity preview, ordered problem/points selection, schedule input and confirmation for cancel/archive/release. Results and charts show evidence/sample sizes/provisional state. Admin manages institution status, coordinator assignments, membership requests and activity. Loading, empty, partial errors/restore, disabled/retry states, keyboard controls, labeled forms, accessible dialogs, 320–1440 px layouts (test 320, 375, 768, 1024, 1440). No invasive proctoring, surveillance or automated plagiarism accusations.

## 9. Security, transaction and performance strategy

| Threat | Control |
| --- | --- |
| Global role/college string escalation | Live user role and active account, active institution and approved scoped relationship, server-derived actors, admin-only verification, no client-supplied ownership or grading fields |
| IDOR/account enumeration | Scope all lookups by institution or authenticated owner, generic 404 for unrelated resources, 403 for wrong role, current authorization on every request, scoped result history exception |
| Revocation races/double starts | Transaction coordination writes, unique indexes, versions and fixed document order in contracts; read snapshot and live scope checks; no reopen |
| Injection, oversize, abuse | Strict Zod and ObjectIds, literal escaped search, byte/list caps, per-account limits, existing JSON error envelope, no-store, Helmet/CORS, React text rendering, refresh safeguards |
| Timer/replay manipulation | Server receipt/admission and deadline checks, immutable attempt start/deadline, key/context fingerprint, conditional state and idempotent finish |
| Provider failure, quota overspend | Shared gate, holds and reservations, fenced lease, uncertainty retained, mode/capacity checks, no extra automatic scored retries |
| Hidden content and privacy | Immutable private cases, sample-only allowlists, hidden diagnostic suppression, no staff source/notes, audit safe metadata, private IDs redacted on board |
| Score forgery and leakage | Mode/snapshot/attempt evidence, read-only derived score, immutable result, release and leaderboard gates, verified/mock isolation |

Use majority writes/snapshot transactions with sequential operations in each session. No provider call inside retryable transaction. Bound cohort, roster, result and snapshot size; use indexes in contracts and explain targeted queries at realistic fixture sizes. Separate immutable snapshots, rows and audit events avoid unbounded arrays. Keep historical evidence, submissions and audit; temporary runs retain 24h TTL. Monitor storage/indexes, connection/request limits, hosting CPU/memory and actual provider plan. App caps allow at most 300 permanent jobs and 200 temporary runs per event (20 × 5 × 3 or × 2), before much tighter budget/queue limits. Exact analytics lifetime history growth and group costs need measurement. No guaranteed zero hosting cost or unlimited scale.

## 10. Milestone dependencies and acceptance criteria

Each milestone starts with approved plan/contracts and branch/status/diff check. Update relevant docs/Postman, tests, actual evidence and manual verification, security and limits, changed files and suggested commit. Stop for explicit approval before next. No frontend implementation before 7.7; no Phase 8.

| Milestone | Depends on / deliverable | Acceptance gate |
| --- | --- | --- |
| 7.1 Planning | Phase 6 merged baseline, this plan/contracts/progress | Complete fresh baseline isolated tests, frontend/lint/build/Postman export; all architectural decisions/risks presented, no production code |
| 7.2 Institution/batch/student | approved 7.1; models, membership/assignment, audit, authorization | create/approve/revoke, batch CRUD/archive/search, duplicate/race protection, invalid/cross-scope and revoked role denial, history retained, scoped projection and integration HTTP tests; Postman Institution Management, Coordinator Assignment, Batch Management, Student Membership and Security and Negative Tests |
| 7.3 Assessment authoring | 7.2 scope/epochs; draft, lifecycle, snapshots, roster and holds | invalid configs and dates, duplicate/unavailable problems, available published snapshot atomic vs concurrent edit, immutable content, capacity/mode rejection and concurrent reserve/cancel/archive/rollback, scoped authoring; Assessment Management folder |
| 7.4 Attempt/execution | 7.3 and existing judge | early/late/eligible/ineligible start, concurrent replay and finish, exact deadline/late start/expiry, wrong owner/problem/language, queue/credit/rate exhaustion, provider failure/lease expiry, pending after deadline, no bypass/leak/mode or practice contamination; Assessment Discovery, Participation, Execution folders |
| 7.5 Results/ranking | 7.4 evidence | deterministic full points/max and dedup, wrong/infra/quota/mock evidence, tie/paging, provisional and failure classification, finalization/release replay/history/visibility/foreign rejection; Assessment Results, Leaderboards folders |
| 7.6 Analytics | 7.2 scope + 7.5 facts | empty/sparse metrics, frozen denominators, group overlap, evidence counts/mode separation, exact readiness/topics, authorized student filtering, query explain/bounds and privacy; Coordinator Analytics folder |
| 7.7 Frontend | prior APIs | role routes/nav, forms and eligibility, countdown/resume/expiry, problem/editor/drafts, job states/finish dialog, result/board release, analytics, empty/loading/error, account switch, keyboard/mobile, production browser tests and build |
| 7.8 Final audit | approved 7.7 | all backend/database/frontend/lint/build/Postman plus Newman and browser at five widths, Phase 1–6 regression including Monaco, timer/rank/quota/isolation/security/query tests, accurate documentation and final acceptance/Git handoff with zero live credits |

Test pure policy independently with controllable clock, exact UTC boundaries, late start, DST offset and browser clock differences. Reuse Vitest/Supertest, real local primary and stubbed provider for acceptance, concurrency, failure and retry tests. Verify legacy records missing assessment context and unchanged practice/revision/track/daily facts. Use synthetic fixtures, isolated databases, explicit safe guards, no live Judge credentials. Frontend tests follow Windows-compatible Vite SSR conventions; sequence test/build/dev to avoid optimizer cache contention. Read [Phase 6 isolated setup and runtime runners](PHASE_6_AUDIT.md#reproduce-the-audit).

Baseline and applicable milestone commands:

```powershell
npm.cmd --prefix server test
npm.cmd --prefix client test
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
node scripts/validate-postman.mjs
```

Set CODECAMPUS_TEST_MONGO_PORT to fresh loopback primary, require hello setName/isWritablePrimary, verify only system DBs remain after tests, stop owned mongod and remove only its generated data directory. Retry suite contention using npm.cmd --prefix server test -- --maxWorkers=1 with identical assertions/timeouts, reporting both runs. Validate starter dataset only if changed. Postman follows existing environment/auth, blank fixture IDs/tokens, assertions for schema/status, role, lifecycle, ownership, pagination, scoring, visibility, deadline and privacy. Add corresponding synthetic Newman/browser runners as useful. No Postman Phase 7 requests until matching routes exist. Record manual/credential-dependent gaps separately.

## 11. Architecture decisions for milestone review

1. Manual institutional verification and explicit membership requests, administrator-approved assignment, multiple institutions/batches, assigned coordinators institution-wide scoped management and summary access.
2. Frozen roster and immutable snapshots, one attempt per event/one active globally, live approval generation at start, batch removal preserves a valid started attempt, revocation/suspension cancels active access, own released history retained.
3. Java-only, application bounds in section 3, single-sample run limits, no custom assessment runs, previously public library content may be known.
4. Full-event reservation at publication, transfer to jobs, lazy release and one provider window. Demo-first; output-based pilot default disabled and separately authorized with verified capacity; verified contest gate closed with current adapter.
5. Half-open server deadlines, both receipt/admission before deadline, pending admitted jobs settle by existing leases, no automatic extra graded attempts for uncertain failures.
6. Full points, evidence-specific labels, no wrong-answer penalty/partial points, elapsed shared rank, incomplete/no-evidence/cancelled unranked, finalize after closure/settlement, after-close or manual release, no live student provisional board.
7. Assessment evidence independent of practice/revision/track/planning, evidence-aware coordinator metrics, approved primary track summary only and no hiring predictions.

Known limitations include current provider entitlement and external usage, inability to attest competitive execution, queue latency, publicly browsable practice content, actual database/hosting capacity, manual affiliation accuracy, retention growth, and formal production security/load testing. Development Atlas and live provider usage remain user-controlled. The user authorized the institutional foundation in Milestone 7.2. Review and approve each subsequent milestone before implementation. The final acceptance of a simulated assessment does not confer production contest readiness.
