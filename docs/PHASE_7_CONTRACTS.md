# Phase 7 schema and API contracts

**Milestone 7.5 | Institutional foundation, assessment authoring, simulated participation and results implemented; 7.5 independent final acceptance audit pending**

This is the implementation contract for [PHASE_7_PLAN.md](PHASE_7_PLAN.md). Sections labeled 7.2–7.5 are implemented, with the conditional live capacity-confirmation gate closed. Analytics and frontend sections describe later milestones. Existing Phase 1–6 API contracts continue to apply. [Institution implementation](INSTITUTION_MANAGEMENT.md) · [Assessment management and verification](ASSESSMENT_MANAGEMENT.md) · [Assessment participation](ASSESSMENT_PARTICIPATION.md) · [Assessment results](ASSESSMENT_RESULTS.md).

## 1. Common conventions

MongoDB ObjectIds are serialized as 24-character hex strings in JSON. All timestamps use BSON Date and ISO 8601 UTC output. Accept ISO datetime strings with mandatory UTC offset, rejecting non-finite/invalid dates and unrecognized fields. Integers are safe, nonnegative unless otherwise specified. Required strings trimmed and validated for length; preserve exact source and case stream text. Timestamps default to server time. All documents have _id, createdAt and updatedAt unless an append-only document has createdAt only. A version is a positive integer initially 1, incremented on a successful editable-state mutation; separate private coordination counters do not increment public version. All states are enums. Refs and ownership are server validated.

Reuse schemas for email, ObjectId, source/language, problem statement/limits, pagination, ID key and topic IDs as applicable. Do not change User.college or existing profile DTOs. New optional fields stay absent/null for existing records. Enable explicit index creation using the current initialization conventions and fail safely if indexes are missing. Retain history; no destructive institution, batch, snapshot, submission or result deletion API. Ensure actual BSON size limits on new snapshots; current Express 100 kB JSON bound remains.

## 2. Models and indexes

### Institution (7.2)

| Field | Type / constraints |
| --- | --- |
| name, normalizedName | string 2–120; normalized NFKC, trimmed, collapsed whitespace, lowercased, for search; names can repeat |
| reference | immutable string 3–80, lowercase slug-like ASCII [a-z0-9-], unique stable exact request handle; no guessing grants access |
| aisheCode | optional uppercase string 2–30, admin verified, unique only when present; example C-12345 synthetic |
| description | string <=2,000, default empty |
| status | active or suspended, default active after admin verification |
| verifiedBy, verifiedAt, createdBy, updatedBy | User refs, Date; required server-assigned |
| verificationNote | private admin note 1–500; bounded non-sensitive affiliation rationale, no document upload |
| suspendedAt, suspendedBy | nullable Date/User; update on suspension |
| version, coordination | integer, private coordination for serialized scope mutations |

Indexes: unique {reference:1}; partial unique {aisheCode:1} where type string; {status:1, normalizedName:1, _id:1} for admin listing. Unfiltered browse uses bounded search/page and stable sort, measure before additional indexes. No automatic import of the registration college dataset.

### InstitutionMembership (7.2)

One relationship record for student or coordinator. It neither creates a User nor changes global role.

| Field | Type / constraints |
| --- | --- |
| institutionId, userId, membershipRole | immutable ObjectId refs to Institution/User, enum student/coordinator |
| status | pending/approved/rejected/revoked; student requests pending, coordinator admin assignment approved |
| generation | integer default 0; increment only each new approval, so old roster cannot reactivate |
| requestedAt, approvedAt, rejectedAt, revokedAt | nullable Dates; retain last lifecycle timestamps, audit records store prior transitions |
| approvedBy, decidedBy | nullable admin User refs; current approver/most recent admin decision |
| reason | safe bounded string <=500 for admin decision; admin-only unless explicit student-facing rejection message |
| consentVersion | student self-request server-stamped policy version string; required on student request, absent coordinator |
| version, coordination | integers; write conflicts for relationship access and updates |

Unique {institutionId:1,userId:1,membershipRole:1}; {userId:1,membershipRole:1,status:1,institutionId:1}; {institutionId:1,membershipRole:1,status:1,userId:1}. Student state pending -> approved/rejected, approved -> revoked, rejected/revoked -> approved only after explicit administrator verification and consent still valid. Duplicate student request returns existing membership/status; cannot auto-reapprove. Coordinator approved -> revoked -> approved with new generation. No self-service role change. Cap pending student requests to 5 and approved institutional relationships to 5 per user. Cap approved student memberships per institution to 200; serialize cap checks. Revoking approval removes active permissions and makes associated batch rows effectively inactive; a new approval requires explicit checked batch reassignment. Retain old membership IDs and audit.

### Batch and BatchMembership (7.2)

| Batch field | Type / constraints |
| --- | --- |
| institutionId, createdBy, updatedBy | immutable Institution scope and User actor refs |
| name, normalizedName | string 2–120, unique normalized within institution across archived/active |
| description | <=2,000, default empty |
| department | optional <=80 |
| academicYear | optional string YYYY-YYYY, consecutive years |
| graduationYear | optional int 1900–2100 |
| status, archivedAt, archivedBy | active/archived (initial active), nullable Date/User |
| version | int |

Indexes unique {institutionId:1,normalizedName:1}; {institutionId:1,status:1,normalizedName:1,_id:1}. Archive terminal in v1. Max 20 active batches per institution.

| BatchMembership field | Type / constraints |
| --- | --- |
| institutionId, batchId, studentId, membershipId | immutable refs; membership must be student + same institution/user |
| membershipGeneration | int, approved institution membership generation at assignment; mismatch implies inactive |
| generation | int increments on each explicit assign/reactivate; snapshot this at publication |
| status | active/removed |
| assignedBy, joinedAt, removedBy, removedAt | User ref/date, removal nullable; audit preserves changes |
| version | int |

Unique {batchId:1,studentId:1}; {institutionId:1,studentId:1,status:1,batchId:1}; {institutionId:1,batchId:1,status:1,studentId:1}. Effective active requires live institution, active batch, active student and approved matching membership generation. Counts/list join scope and ignore stale/removed rows. Max 10 active batches per student per institution. Removing active membership is a soft transition; reactivate only with currently valid approval and explicit assignment. Use current membership and batch generations to prevent reapproval/rejoin from reviving withdrawn eligibility for a published event.

### InstitutionalAudit (7.2 onward)

Immutable _id, institutionId, actorId, actorRole, action (bounded enumerated values as each milestone adds operations), resourceType, resourceId, beforeStatus/afterStatus optional enums, beforeVersion/afterVersion optional ints, reason <=500, safe changedFields string array <=20 (field names only), createdAt Date. Index {institutionId:1,createdAt:-1,_id:-1}. Audit change in same transaction as mutation, no duplicate audit for idempotent replay, append-only and no general-purpose audit request body. Institution-wide admin activity can page and project metadata without decision notes. Keep no raw source, test content, credentials, email/password or private learning data in audit. Ongoing retention and storage need monitoring.

The `User.assessmentCoordination` optional private counter is introduced in 7.2 to serialize cross-institution membership cap checks; 7.4 will reuse it for attempt coordination. Existing accounts receive it only when participating in a coordinated membership mutation. Effective batch membership uses the original approval generation. Stored removal and lifecycle timestamps are retained for later history, including the last removal date after rejoining. Audit action names are enumerated in `institutionPolicy.js`.

### Assessment (7.3)

| Field | Type / constraints |
| --- | --- |
| institutionId, createdBy, updatedBy | immutable Institution scope, User refs |
| title, description, instructions | 2–120, <=2,000, <=4,000 respectively; draft may omit title until publication, draft list uses Untitled assessment |
| type | timed-assessment/private-contest (default timed-assessment) |
| status | draft/published/cancelled/archived (draft default) |
| startAt, endAt, durationMinutes | nullable until publication; explicit offset dates; start >= server publication time, end > start, duration 5–180, window <=12 h, duration <= window |
| eligibility | strict subdocument {policy:institution/batches/students, batchIds:ObjectId[], studentIds:ObjectId[]}; corresponding unique array only, caps 10 batches/20 students |
| draftProblems | ordered {problemId:ObjectId,points:int 1–1000}[], max 5, default []; draft only |
| problems | immutable after publication array of {problemId,snapshotId,revision,order,points,caseCount,sampleCount,title,difficulty,topics}; order 1-based, 1–5 unique IDs; compact frozen title/metadata keeps historical summary and analytics available even if statement snapshot becomes unavailable; staff only until attempt |
| maximumScore, problemCount, eligibleCount | derived server values frozen at publication, int max 5,000/5/20 |
| languages | exactly [java], default [java] |
| participationLimit, submissionsPerProblem, sampleRunsPerProblem | integer 1–20 default 1; 1–3 default 1; 0–2 default 0 |
| scoringPolicy | full-problem-v1 |
| gradingMode | simulated/output-based-practice/verified, default simulated; gate verifies supported provider and environment |
| resultVisibility, leaderboardVisibility | after-close/manual-release; hidden/after-close/after-release; timed default manual-release + after-release, contest default after-close + after-close |
| budget | frozen {provider,windowKey,windowEnd,totalHeldAtPublication,perStudentWorstCredits,policyVersion,capacityConfirmationId?,configurationFingerprint}; private server-side fields, sanitized capacity summary for authorized staff |
| version, publishedVersion | draft/state version and immutable version captured at publish; nullable until published |
| publishedAt/By, cancelledAt/By, archivedAt/By | nullable date/ref pairs; cancel/archive reason <=500 |
| resultState, finalizedAt/By, releasedAt/By | pending/finalized (pending default); nullable date/ref pairs; automatic release derived for after-close, explicit release only manual policy or after-release leaderboard |

Index {institutionId:1,status:1,startAt:1,_id:1} for scoped list and upcoming; {institutionId:1,status:1,endAt:1,_id:1} for closure/open cap/trends. Assessment roster lookup handles discovery, avoiding overlapping multikey eligibility indexes. Title search literal filtered by institution. For history across states use bounded query plus stable ordering; examine explain before adding further indexes. Published authoring fields immutable by service and conditional state/version filters. Duplicate assessment titles valid across events.

### AssessmentProblemSnapshot (7.3)

Immutable _id, problemId (ObjectId), revision, statementVersion, testCaseVersion (all same parent revision), problemNumber, title, slug, difficulty, topics (existing enum/caps), description, constraints, inputFormat, outputFormat, starterCode.java, timeLimitMs, memoryLimitMb, judgeMode:stdio, languages:[java], sampleCases [{caseId, order, input, expectedOutput, explanation}], hiddenCases [{caseId, order, input, expectedOutput}], caseCount, digest, createdAt. Reuse existing published Problem/TestCase field bounds, verify no duplicate case order, at least one sample and one hidden. Case count <= configured submissionCases and 20, per stream <= configured byte limit, total BSON <=1.5 MiB. Both case arrays private by default; use explicit sample projection for permitted workspace and private suite projection for judge. Digest SHA-256 of canonical stable ordering of captured fields including cases, private. Unique {problemId:1,revision:1}. No update/delete route. Snapshot stores reference time/memory metadata; no false provider enforcement. Do not return hidden case IDs, counts broken down by hidden case, hidden diagnostics or digest to student.

### AssessmentRoster (7.3)

Separate rows avoid a mutable participant array and support discovery/credit lookup. _id, immutable institutionId/assessmentId/studentId/membershipId, membershipGeneration, publishedVersion, displayName (2–100 from User at publication), eligibilityPolicy, qualifyingBatches [{batchId,batchMembershipId,generation}] (<=10, empty for institution/explicit), analyticsBatchIds (<=10 distinct active batch IDs at publication regardless of eligibility policy), frozenAt, budgetKey, holdInitial (positive integer), holdRemaining (nonnegative int, private), holdReleasedAt nullable Date, withdrawnAt nullable Date, withdrawalReason enum membership-revoked/batch-no-longer-eligible/inactive-account/institution-suspended/event-cancelled, updatedAt. Frozen identities and analytics tags, mutable hold/withdrawal only; roster row withdrawal is terminal for starts. Current batch/approval changes before start mark matching open roster rows withdrawn if no frozen valid relationship remains, with max bounded events. Do not retroactively alter past denominators after end or started eligibility after batch removal.

Unique {assessmentId:1,studentId:1}; {studentId:1,assessmentId:1}; {institutionId:1,studentId:1,assessmentId:1}; partial {budgetKey:1,holdReleasedAt:1,assessmentId:1} where holdRemaining >0 (lazy cleanup of current/future/expired holds in bounded batches). Roster list <=20 rows. Budget windows and hold counters are private. Sum holdInitial for publication equals total held. Ensure holdRemaining never negative; lookup with exact budget key and conditional sufficient hold.

### AssessmentAttempt (7.4)

| Field | Type / constraints |
| --- | --- |
| assessmentId, institutionId, studentId, rosterId, assessmentVersion | immutable refs + published version |
| status | in-progress/submitted/expired/cancelled |
| startedAt, deadlineAt, finishedAt | immutable authoritative start/deadline, nullable terminal finishedAt |
| gradingMode | copied immutable assessment mode |
| closureReason | nullable enum manual-finish/deadline/membership-revoked/event-cancelled/inactive-account |
| version | int internal CAS/coordination |
| admissions | bounded per-problem [{snapshotId,submissions:int,sampleRuns:int}], initially zero, counts successful admissions only; never store growing execution ID array |

One unique {assessmentId:1,studentId:1}; {studentId:1,status:1,deadlineAt:1,_id:1} for active attempt detection; {assessmentId:1,status:1,studentId:1} for results; {institutionId:1,studentId:1,status:1,deadlineAt:1} for revocation. RosterId is immutable eligibility snapshot reference. Current status computed using attempt deadline and assessment cancel time. Cancelled event overrides rank eligibility even for participants who finished earlier. For expired attempt use deadline time if expiration precedes cancellation. Add optional private User.assessmentCoordination integer (default absent) to serialize concurrent starts and per-user membership caps; no public DTO change.

### Execution extensions (7.4)

Existing model remains authoritative for admitted jobs. Add optional immutable assessmentContext subdocument (default absent) {institutionId, assessmentId, assessmentVersion, attemptId, rosterId, snapshotId, receivedAt, admittedAt, gradingMode, eligibleAtAdmission:true}. IDs are server resolved, receivedAt from server at validated arrival, admittedAt in guarded transaction, both <= each other and strictly before deadline. Job's problemId, revision, userId, language and case suite must match. Temporarily persist private hold-origin fields for accounting where needed; terminal accounting clears them. Reuse operation/type (submission/sample-run), provider, unique user/operation/idempotencyKey, fingerprint, cases, counts, verdict, failure reason, timestamps, quotaCode. For assessment submissions countsForProgress false; gradingMethod and counts retain actual evidence, do not use practice flag to infer verification. Jobs persist source privately for owner only, temporary sample runs expire according to existing TTL.

Add partial compound index {'assessmentContext.attemptId':1,type:1,'assessmentContext.snapshotId':1,'assessmentContext.receivedAt':1,_id:1} and {'assessmentContext.assessmentId':1,type:1,status:1,'assessmentContext.attemptId':1} where assessmentContext.attemptId/assessmentId respectively exists. Used for per-problem admissions/history, pending settlement and result aggregation. Existing indexes serve queue and ordinary history; test explain with additional null/absent context predicate. Extend existing JudgeUsage reserved accounting to include unallocated event holds; no duplicate judge ledger. A separate result document is justified to freeze final scores, ranks and evidence after closure.

### CapacityConfirmation (7.3, only for separately authorized output-based pilot)

Private admin-attested server record: _id, institutionId, provider:jdoodle, budgetKey, confirmedDailyLimit (positive, <= local configured max), confirmedConcurrent (<= configured max), confirmedRatePerMinute (positive int), confirmedAt, expiresAt (<= end of budget window), adminId, opaque configurationFingerprint, reason <=500. Unique {institutionId:1,budgetKey:1} and current active gate in server config default disabled. Never store provider credentials or rely on a caller-supplied current balance. Fresh observed usage from existing worker ledger must be <=5 minutes old, event plus drain must finish before confirmation expiry, no unresolved external entitlement/rate blocker, and provider/window/config must match. A confirmation is not a reservation; publication reserves actual hold and rechecks. All shared calls must obey the lower of the confirmed and configured account caps, with provider-wide call-rate/concurrency enforced under JudgeGate. If multiple confirmations coexist, enforce the minimum account-level confirmed caps for the window. Live publication blocked without separately approved configuration enablement, confirmation, dispatch safeguards and capacity. Demo requires no confirmation.

### AssessmentResult (7.5)

Immutable final row per attempt, written only after closure/cancellation and submission settlement.

| Field | Type / constraints |
| --- | --- |
| institutionId, assessmentId, assessmentVersion, attemptId, studentId, rosterId | immutable refs/version |
| displayName, gradingMode, scoringVersion | roster name, immutable mode, full-problem-v1 |
| attemptStatus, startedAt, deadlineAt, finishedAt | frozen terminal status and timestamps |
| evidenceStatus | assessable/incomplete/no-evidence/cancelled (simulated remains grading mode); no pending final result |
| knownPoints, maximumScore | ints >=0, maximum 1–5,000 |
| totalScore, percentage | totalScore=knownPoints only if assessable, else null; percentage rounded 2 decimals for display only, use raw points/maximum in comparisons |
| solvedCount, attemptedCount, admittedCount, infrastructureFailureCount | derived bounded integers |
| problems | <=5 ordered rows {problemId,snapshotId,title,revision,points,earnedPoints,attempted,admittedCount,eligibleCount,infrastructureFailureCount,evidenceStatus,firstAcceptedExecutionId?,firstAcceptedReceivedAt?,permittedVerdict?}; titles shown only to attempt owner/staff after appropriate release |
| elapsedMs, rank | nullable int; zero-score rankable uses null elapsed, incomplete/no-evidence/cancelled rank null |
| finalizedAt, createdAt | authoritative Dates, no result updates |

Unique {attemptId:1}; unique {assessmentId:1,studentId:1}; {assessmentId:1,evidenceStatus:1,rank:1,_id:1} for stable filed leaderboard pagination. Compute ranks before storage and store exact shared ranks. Assessment resultState/finalizedAt/explicit releasedAt are authoritative release metadata; rows contain no independently mutable release flag. Provisional results use the same DTO shape, computed on demand with finalizedAt null and resultStatus provisional; pending rows are evidenceStatus pending and rank null. Release only after finalization. Archive retains rows forever pending future retention policy. Store no source/hidden case input/output/diagnostics in result.

## 3. Invariants and transaction sequencing

- Authorization reads for mutations occur inside the same replica-set transaction as writes. Use a small write on the Institution coordination counter to serialize membership/batch/assessment decisions, and conditional current version/status/generation guards. User coordination writes serialize cross-institution caps and active attempt start. Re-read relevant User active/role, coordinator assignment and institution status after coordination; never trust cached claims.
- Any transaction touching usage or job admission/settlement acquires the existing JudgeGate queue document first. Then Institution (ascending ID if multiple), User (ascending ID), membership/batches, assessments, roster/attempt, Problem parent coordination records (ascending ID) as needed; deterministic ordering among multiple documents. Existing problem mutation also writes its parent before cases. Worker and ordinary practice keep gate-first ordering. Extend 7.2 revocation/suspension services when 7.3/7.4 introduce holds/attempts so no inverse lock ordering or transactions nested inside a gate transaction.
- Roster construction and problem capture use that transaction, with strict byte/case bounds and sequential MongoDB operations. Snapshot upsert by unique key, verify existing digest, handle duplicate and transient write conflicts by safe re-read/retry. No external requests in a transaction. Keep published revision and snapshot identity immutable.
- Start writes user + assessment/roster under coordination before checking effective active attempt; check deadlines and event cancellation under the gate for other attempts without acquiring their institution locks, then expire/release stale attempts through their own lazy recovery transactions. Enforce unique attempt index. Status replay is owner-scoped. Admitting execution and incrementing problem counts/transferring hold happen in one gate + attempt transaction. Same key returns job before changes if fingerprint agrees; different attempt/action/source conflicts. Capture server clock at guarded admission. Finish/cancel/revoke contend with admissions so no job can enter after terminal transition. Scope revocation immediately changes authority and effective status; materialize cancellation/expiry and unallocated hold release lazily using bounded recovery. Never release another window or double-refund active job reservations; settle unused credits per terminal state.
- Institution suspension transaction cancels its at most ten future/open events, all subsequent workspace reads/admissions fail immediately, and lazy cleanup processes roster holds/attempt expiry/cancellation. For student revocation, mark open roster withdrawal and cancel any still-active attempt with the recorded timestamp in transaction. Archive draft/closed-finalized only. Batch archive/removal updates prestart roster withdrawal for open events, requiring at least one valid frozen membership; started attempts unaffected if institutional approval remains.
- Finalization uses gate/assessment coordination, settles expired pending jobs via reused accounting code, computes consistent facts after all relevant jobs terminal, derives status/score/rank, writes <=20 immutable results and assessment finalized metadata in same transaction. Retry finalization returns frozen data, no score recalculation after commit. Release metadata updated once and audited. No manual score or deadline override. Read aggregations use scoped consistent snapshots for combined facts, majority reads and bounded projections; avoid unbounded in-memory histories. Record and test rollback, write conflict, duplicate key, lost-response replay and recovery.

## 4. Institutional permission matrix

Wrong global role -> 403; unrelated or foreign resource -> generic 404. Revoked users cannot use prior IDs. All paths with institutionId scope resource lookups by same ID. Admin has explicitly authorized oversight routes, coordinator never acquires global admin or password privileges.

| Operation | Administrator | Coordinator | Student |
| --- | --- | --- | --- |
| Verify/create/status institution | global explicit admin route | no | view own memberships |
| Assign/revoke coordinator; review student request | admin only | view own assignment | request and view own status |
| List institution student accounts | approved/request relationship list, necessary admin email for verification | current approved active institution members only, display name + minimal labels | no |
| Create/edit/archive batch; assign/remove student | oversight view, no coordinator write route | current assigned active institution; validate target student approval | view own active batch membership |
| Draft/edit/publish assessment | oversight list/detail, verify capacity only | current assigned active institution | no |
| Cancel/archive/finalize/release | explicit scoped admin oversight operation | current assignment | no |
| Discover and read event metadata | oversight | assigned institution | frozen roster only, even if withdrawn safe metadata |
| Start/resume/workspace/execute/finish | no impersonation | no impersonation | owned attempt + live membership/eligibility, time state; terminal summary own |
| Read source / cases | no assessment source or hidden cases via Phase 7 | no | only own submission source and permitted active sample cases; no hidden |
| Participant/result/leaderboard | scoped oversight read | current assignment, incl historical event roster | own permitted result; eligible current-member leaderboard after release gates |
| Analytics / audit | institution activity/metadata, results and audit | own current institution/batch and approved student summaries | own existing private practice, results and memberships |

## 5. REST conventions and response DTOs

Prefix all routes /api/v1. Under it define A = /admin/institutions/:institutionId and C = /coordinator/institutions/:institutionId. These are documentation shortcuts only; exact paths expand as shown in each table. Student routes start /student. JSON success uses existing {success:true,message:string,data:...}; failure {success:false,message,code?,errors?:[{field,message}],retryAt?,credits?}. Always no-store. Strict Zod params, bodies and query objects reject extras. IDs, score, role, actors, membership approval evidence, times, rank, status/ownership derived by server except authorized status transition/authoring fields as specified. For GET lists, page and limit are optional positive decimal strings (default 1/20, max 1000/25), response data {items:DTO[],pagination:{page,limit,totalItems,totalPages,hasNextPage,hasPreviousPage}}; total exact within permitted scope. Detail data named by resource. Search literal escaped, min2/max100; blank omitted. 201 create, 200 reads/replays/mutations; 202 newly admitted asynchronous job, 200 identical replay. Error codes below.

DTO fields (all IDs strings, dates ISO, nullable where specified):

| DTO | JSON projection |
| --- | --- |
| Institution | id,reference,name,aisheCode?,description,status,version,verifiedAt,createdAt,updatedAt; admin additionally verifiedBy, verificationNote,suspendedAt |
| Relationship | id,institution:{id,reference,name,status},userId (self/admin),displayName,membershipRole,status,generation,requestedAt,approvedAt,revokedAt,version; admin email + safe decision reason, own student safe decision message; no private account metadata |
| Batch | id,institutionId,name,description,department?,academicYear?,graduationYear?,status,studentCount,version,createdAt,updatedAt |
| BatchStudent | studentId,displayName,batchMembershipId,status,joinedAt,removedAt,version; status effective active/removed, no email |
| StudentSummary | studentId,displayName,batches:[{id,name}],membershipStatus, approvedAt; analytics extension below |
| AssessmentCard | id,institutionId,title,type,status,availability,description,startAt,endAt,durationMinutes,problemCount,maximumScore,gradingMode,resultVisibility,leaderboardVisibility,resultStatus,serverTime; student adds eligibility:{eligible,reason?},attempt:{id,status,deadlineAt}? |
| AssessmentDetail (student) | Card + instructions,languages,submissionsPerProblem,sampleRunsPerProblem,scoringPolicy,release availability; no problem refs before start |
| AssessmentStaff | Card + draftProblems or frozen ordered problem summaries {problemId,snapshotId,revision,order,points,title,caseCount}, eligibility config, participationLimit,eligibleCount,version,publishedVersion,createdBy,publishedAt,cancelledAt,archivedAt,capacity summary, finalizedAt,releasedAt; no private snapshots |
| Attempt | id,assessmentId,title,assessmentVersion,status,startedAt,deadlineAt,finishedAt,serverTime,gradingMode,remainingMs (derived >=0),resultStatus; only active authorized workspace response includes problems:[{problemId,snapshotId,revision,order,title,points,submissionsRemaining,sampleRunsRemaining,jobStatus?,completionIndicator}] |
| AssessmentProblem | problemId,snapshotId,revision,order,title,description,difficulty,topics,constraints,inputFormat,outputFormat,starterCode:{java},sampleTestCases:[{id,order,input,expectedOutput,explanation}],timeLimitMs,memoryLimitMb,points,languages,submission/run limits remaining,serverTime,deadlineAt; no hidden fields |
| AssessmentJob | id,attemptId,assessmentId,problemId,snapshotId,revision,type,status,verdict,gradingMode,gradingMethod,executionVerification,simulated,receivedAt,admittedAt,completedAt,serverTime,deadlineAt,publicMessage; allowlisted aggregate completion indicator, sample output only for own single sample run, owner source on submission detail only; no hidden diagnostics/hidden individual results |
| Result | assessmentId,attemptId,title,attemptStatus,resultStatus,evidenceStatus,gradingMode,scoringVersion,maximumScore,knownPoints,totalScore,percentage,solvedCount,attemptedCount,admittedCount,infrastructureFailureCount,startedAt,deadlineAt,finishedAt,elapsedMs,rank (null if board visibility disallows),problems (per above safe rows),finalizedAt,releasedAt,serverTime. No other participant IDs in student DTO |
| BoardRow | displayName,rank,totalScore,maximumScore,percentage,solvedCount,elapsedMs,gradingMode,evidenceStatus,isSelf (student-relative), resultStatus; no email/student ID exposed to students |
| Participant | studentId,displayName,eligibilityStatus/withdrawnAt,attemptId?,attemptStatus?; staff only |

Assessment cards may show draft fields nullable to staff; student cards never draft. Student attempt summary after terminal state omits problem list until released result. Job polling rechecks owned attempt/context; after outcome/withdrawal returns safe aggregate job state without source or sample case content until permitted result, no new statement access. A normal practice endpoint cannot read an assessment job even by ID. Board rows only rankable, omitted incomplete/cancelled rows counted in board metadata. Staff can read scoped provisional rank/result rows including unranked.

### Institution membership and batch management (7.2)

All admin mutations audit. Admin creates approved active institution with verified rationale; patch name/description/status/aisheCode/verificationNote only with version, reference immutable. Coordinator GET institutions lists assigned active institutions only. Admin can see suspended history. Coordinator students list only current approved active accounts.

| Method and exact path | Body / query beyond common paging | Response data and status |
| --- | --- | --- |
| GET /admin/institutions | status?,search? | Institution list 200 |
| POST /admin/institutions | {name,reference,aisheCode?,description?,verificationNote} | {institution} 201 |
| GET A | none | {institution} 200 |
| PATCH A | {version,name?,description?,aisheCode?:string/null,status?,verificationNote?,reason?} at least one change; status suspension reason required | {institution} 200 |
| GET A/coordinators | status:approved/revoked optional,search? | Relationship list 200 |
| POST A/coordinators | {email,reason} (exact existing active coordinator email) | {assignment} 201, same approved replay 200 |
| PATCH A/coordinators/:coordinatorId | {version,status:approved/revoked,reason} (coordinatorId = userId) | {assignment} 200 |
| GET A/memberships | status?,search? (admin only), student relationships | Relationship list 200 |
| PATCH A/memberships/:membershipId | {version,status:approved/rejected/revoked,reason} | {membership} 200 |
| GET A/audit | action?, from?,to? (<=90 days) | audit metadata list 200 |
| GET /coordinator/institutions | search? | Institution list 200 |
| GET /student/institutions | status? | own Relationship list with batches summary 200 |
| POST /student/institutions/membership-requests | {reference} consent notice policy server version | {membership} 201 new or 200 existing |
| GET /student/institutions/:institutionId/batches | none,paging | own effective active Batch list 200 |
| GET C/batches | status?,search?,department?,graduationYear? | Batch list with studentCount 200 |
| POST C/batches | {name,description?,department?,academicYear?,graduationYear?} | {batch} 201 |
| GET C/batches/:batchId | none | {batch} 200 |
| PATCH C/batches/:batchId | {version,name?,description?,department?:string/null,academicYear?:string/null,graduationYear?:int/null,status?:archived,reason?}; >=1 changed field, archive reason required | {batch} 200 |
| GET C/students | batchId?,search? | StudentSummary list 200 |
| GET C/batches/:batchId/students | status?:active/removed,search? | BatchStudent list 200 |
| POST C/batches/:batchId/students | {studentId} | {membership:BatchStudent} 201 new or 200 existing/reactivated |
| PATCH C/batches/:batchId/students/:studentId | {version,status:removed} | {membership} 200 |
| GET A/activity | from?,to? (<=90 days) | {approvedStudentCount,coordinatorCount,activeBatchCount,assessmentCounts,serverTime} 200; assessment fields added in 7.3 |

Student requests and exact reference responses use generic institution not found for invalid/suspended references. Rejected/revoked rows preserved. Coordinator assignment creates a relationship only for existing role; duplicate replay does not change generation. Reactivation requires PATCH admin approval. Student approved active status counts rechecked in batch transaction. Search administrator relationship members may match email for verification; coordinator search only display name.

The 7.2 implementation returns current approved-account and stored active-batch counts in the administrator activity response even when an institution is suspended; access for its coordinators and students is blocked. The accepted activity date range is reserved for later assessment-period metrics. Audit defaults to the latest 90 days; when one bound is supplied, the other is derived 90 days away. Date queries use an inclusive lower and exclusive upper bound. The audit projection excludes private reasons. A student requesting membership receives the server-stamped consent policy version internally; the student response exposes only safe membership status and a generic rejection message. Scope mismatches for batch assignment return a generic 404, including unknown and unapproved students.

### Assessment authoring and capacity (7.3)

DraftBody strict shape with optional title, description, instructions, type, eligibility, startAt, endAt, durationMinutes, problems [{problemId,points}], languages [java], participationLimit, submissionsPerProblem, sampleRunsPerProblem, gradingMode, scoringPolicy, resultVisibility, leaderboardVisibility. Empty draft supported. Nullable dates/duration permitted on draft patch to clear. Validate bounds and unique refs even in draft; publish checks full configuration, current refs, roster and capacity. Only explicitly supported enum values. Draft institution derives from C path and cannot change.

CapacityPreview safe staff data {canPublish,configurationErrors:[{field,message}],capacity:{gradingMode,provider,eligibleCount,perStudentWorstCredits,totalRequiredCredits,applicationAvailable,providerRemaining:null|int,providerCheckedAt:null|date,minimumStudentAvailable,queued,running,maxPending,maxConcurrent,estimatedWorstWaitMs,estimatedWorstServiceMs,resetAt,blockers:string[]},serverTime}. No secret/account IDs. Preview makes no hold; publish re-evaluates under gate. Live output-based preview fails unless confirmed. No provider execute call to estimate capacity.

| Method/path | Input | Response |
| --- | --- | --- |
| GET C/assessments | status?,type?,availability?,search?,from?,to? | AssessmentStaff list 200 |
| POST C/assessments | DraftBody | {assessment} 201 |
| GET C/assessments/:assessmentId | none | {assessment} 200 |
| PATCH C/assessments/:assessmentId | {version,...DraftBody}, >=1 editable field | {assessment} 200 |
| GET C/assessments/:assessmentId/capacity | none, draft only | CapacityPreview 200 |
| POST C/assessments/:assessmentId/publish | {version} | {assessment} 200, atomic freeze/reserve |
| POST C/assessments/:assessmentId/cancel | {version,reason} | {assessment} 200 |
| POST C/assessments/:assessmentId/archive | {version,reason} | {assessment} 200 |
| GET A/assessments | same filters as C | AssessmentStaff list 200 |
| GET A/assessments/:assessmentId | none | {assessment} 200 |
| POST A/assessments/:assessmentId/cancel | {version,reason} | {assessment} 200 |
| POST A/assessments/:assessmentId/archive | {version,reason} | {assessment} 200 |
| POST A/capacity-confirmations | {confirmedDailyLimit,confirmedConcurrent,confirmedRatePerMinute,expiresAt,reason} | {confirmation:{id,provider,confirmedDailyLimit,confirmedConcurrent,confirmedRatePerMinute,confirmedAt,expiresAt}} 201 or 200 update/replay, only if separately approved live gate enabled |

Date filtering uses startAt for staff list, interval from inclusive to exclusive, <=90 days when both supplied. Availability filter derived from serverTime; status and availability must be compatible. Cancel before end only. Archive published requires closed/finalized (7.3–7.4 archive draft only until finalization exists), cancelled requires finalization as soon as 7.5 lands. Identical replay of completed transition returns current record; stale version on different request 409.

Example draft (synthetic IDs, points and schedule):

```json
{
  "title": "Weekly practice challenge",
  "type": "private-contest",
  "description": "Timed Java practice",
  "instructions": "Submit your Java program using standard input and output.",
  "eligibility": {"policy": "batches", "batchIds": ["000000000000000000000011"]},
  "startAt": "2026-12-24T10:00:00+05:30",
  "endAt": "2026-12-24T13:00:00+05:30",
  "durationMinutes": 90,
  "problems": [{"problemId": "000000000000000000000021", "points": 100}],
  "languages": ["java"],
  "participationLimit": 2,
  "submissionsPerProblem": 1,
  "sampleRunsPerProblem": 0,
  "gradingMode": "simulated",
  "scoringPolicy": "full-problem-v1",
  "resultVisibility": "after-close",
  "leaderboardVisibility": "after-close"
}
```

This illustrates schema only. Publication needs valid fixture IDs, actual bounded roster, worker/mode, time and capacity.

### Student discovery, attempts and execution (7.4)

Student scope derives from authenticated user and roster. For starts and workspace, require current valid approval and active event. Start and finish have empty strict object body, naturally idempotent by attempt uniqueness and terminal state. POST run/submit requires existing Idempotency-Key validation (8–128 allowed ASCII alnum/dot/underscore/hyphen). Submission source nonblank, bounded configured UTF-8 bytes, Java only. Run supports one snapshot sampleCaseId. Job list/detail returns safe execution DTO projection, no source in list.

| Method/path | Input | Response |
| --- | --- | --- |
| GET /student/assessments | availability?:upcoming/available/ongoing/completed/cancelled/closed, type?,institutionId? (own only), page/limit | Card list, own attempt metadata, serverTime 200 |
| GET /student/assessments/:assessmentId | none | {assessment:AssessmentDetail,serverTime} 200 |
| POST /student/assessments/:assessmentId/start | {} | {attempt,serverTime} 201 new, 200 owned existing |
| GET /student/assessment-attempts/:attemptId | none | {attempt,serverTime} 200 |
| GET /student/assessment-attempts/:attemptId/problems/:problemId | none | {problem:AssessmentProblem,serverTime,deadlineAt} 200 active only |
| POST /student/assessment-attempts/:attemptId/run | {problemId,language:java,sourceCode,sampleCaseId}, header key | {job:AssessmentJob,serverTime,deadlineAt} 202 or 200 replay |
| POST /student/assessment-attempts/:attemptId/submit | {problemId,language:java,sourceCode}, header key | same as run |
| GET /student/assessment-attempts/:attemptId/executions | type?:submission/sample-run,problemId?,page/limit | AssessmentJob list 200, own only |
| GET /student/assessment-attempts/:attemptId/executions/:executionId | none | {job:AssessmentJob,serverTime,deadlineAt} 200 |
| POST /student/assessment-attempts/:attemptId/finish | {} | {attempt,serverTime,pendingSubmissionCount} 200 (effective terminal state) |
| GET C/assessments/:assessmentId/participants | status?:not-started/in-progress/submitted/expired/cancelled/withdrawn | Participant list 200 |
| GET A/assessments/:assessmentId/participants | same | Participant list 200 |

Example valid start result (workspace problem refs only visible after successful start):

```json
{
  "success": true,
  "message": "Assessment started",
  "data": {
    "serverTime": "2026-12-24T06:15:00.000Z",
    "attempt": {
      "id": "000000000000000000000031",
      "assessmentId": "000000000000000000000041",
      "title": "Weekly practice challenge",
      "assessmentVersion": 2,
      "status": "in-progress",
      "startedAt": "2026-12-24T06:15:00.000Z",
      "deadlineAt": "2026-12-24T07:30:00.000Z",
      "finishedAt": null,
      "serverTime": "2026-12-24T06:15:00.000Z",
      "remainingMs": 4500000,
      "gradingMode": "simulated",
      "resultStatus": "pending",
      "problems": [
        {"problemId":"000000000000000000000021","snapshotId":"000000000000000000000051","revision":4,"order":1,"title":"Example","points":100,"submissionsRemaining":1,"sampleRunsRemaining":0,"completionIndicator":"unattempted"}
      ]
    }
  }
}
```

## 6. Execution evidence and results (7.5)

Require stored official submission type/operation and assessment context matching owner/attempt/assessment version/snapshot/revision/provider/gradingMode, valid admission/received time, terminal completed result with dated completion and no failure/quota. Full-suite eligibility must match frozen case count.

| Evidence | Eligible solve |
| --- | --- |
| simulated | provider mock, demo mode, all required cases executed and accepted with independently simulated success evidence from fixture; label simulated even if verdict accepted, never countsForProgress |
| output-based-practice | provider JDoodle, verdict accepted_output_based, gradingMethod output_based, executedCases==comparedCases==matchedCases==totalCases==frozen case count >0, failureReason/quotaCode absent. Independently verified accepted could also satisfy a future stronger evidence policy only if versioned/approved; v1 mode pinned to present adapter |
| verified | disabled current provider; future gate requires all independently verified successful cases (passedCases==verifiedCases==executedCases==totalCases==frozen count >0), verified_execution and genuine provider attestations |
| Wrong answer/program failure | eligible academic terminal outcome if mode-valid current central policy; output-based wrong_answer_output_based requires full evaluated/compared suite with fewer matched cases, and inferred compiler/runtime or output-limit verdict requires executedCases >0. Simulated fixture terminal wrong_answer, compilation/runtime/time/memory/output-limit outcomes remain simulated; verified future needs actual provider attestations. Zero points, actual attempted problem |
| pending/failed/quota/cancelled/legacy unverified | no points, incomplete if unresolved infrastructure affects unsolved problem; pending unresolved until terminal |

Derive provisional/final results as in plan. Do not infer verification from mock accepted, mixed JDoodle output, reported metrics or countsForProgress. Store knownPoints and nullable totalScore/percentage for incomplete/no-evidence/cancelled. Cancelled rows have zero awarded/known points and null totalScore while retaining historical verdicts. Rankable final rows only, competition rank and stable ID order. Scores not exposed before release. For visible own result with hidden leaderboard return rank null. For provisional staff view, pending rows show known points, no final score or rank. Student resultStatus pending/provisional/finalized/unreleased indicates availability, never reveal scores when unreleased. A result before release returns 200 status object {resultStatus,available:false,serverTime} without score; result becomes {resultStatus:"finalized",available:true,result,serverTime}. Leaderboard access blocked with 409 results_unreleased or 403 leaderboard_hidden, generic 404 for unrelated event. Cancelled event returns finalized cancelled result when permitted, no ranked board rows.

| Method/path | Input | Response |
| --- | --- | --- |
| GET C/assessments/:assessmentId/results | page/limit,evidenceStatus?,attemptStatus? | {items:Result+studentId+displayName,pagination,resultStatus,pendingSubmissionCount,serverTime} 200 |
| GET A/assessments/:assessmentId/results | same | same 200 |
| POST C/assessments/:assessmentId/finalize | {version} | {resultStatus,finalizedAt,resultCount,version} 200 |
| POST A/assessments/:assessmentId/finalize | same | same 200 |
| POST C/assessments/:assessmentId/release-results | {version} | {resultStatus,releasedAt,version} 200 |
| POST A/assessments/:assessmentId/release-results | same | same 200 |
| GET C/assessments/:assessmentId/leaderboard | page/limit | {items:BoardRow+studentId,pagination,resultStatus,excludedCounts,serverTime} 200 provisional/final staff |
| GET A/assessments/:assessmentId/leaderboard | same | same 200 |
| GET /student/assessment-attempts/:attemptId/result | none | gated own result as above 200 |
| GET /student/assessments/:assessmentId/leaderboard | page/limit | {items:BoardRow,pagination,resultStatus,excludedCounts,selfPosition:nullable BoardRow,serverTime} 200 only after gates |

Finalization denied 409 for open event, unresolved pending jobs, invalid state, corrupt snapshot/evidence. After mode-safe settlement, incomplete/cancelled status is finalized with explicit evidence, not a fabricated grade. Repeated finalize/release returns original metadata and does not increment version/audit again. Order results by rank asc null last then studentId/attemptId; filter/query after deriving ranks. Staff provisional board status can change between pages. Final board stable; selfPosition from same result/rank policy even if outside requested page.

## 7. Coordinator analytics (7.6)

Use C institution route prefix; optional batchId must be active within C, validate scope. from/to inclusive/exclusive UTC date strings maximum 90 days (default latest 30 days), use event endAt for conducted/participation/score summaries and report asOf timestamp; upcoming count based on now. Practice metrics lifetime unless explicitly recent (30 days). Mode filter optional enum for assessments only; if absent return separate mode buckets. Cohort bounded to 200 authorized active members, no cross-institution account lookup. Return methodologyVersion (phase7-v1 plus phase5 version), asOf, scope:{institutionId,batchId?}, cohortCount, exact denominators and null for undefined ratios. No use of unassessed as weak, suppress comparative aggregates with <3 assessed as documented.

| Method/path | Query | Response data (all 200) |
| --- | --- | --- |
| GET C/dashboard/overview | batchId?,from?,to? | base metadata, approvedStudents,activeStudents,inactiveStudents,activeBatches,upcomingAssessments,conductedAssessments,cancelledAssessments, participation/completion/score summaries by mode, insufficientAssessmentEvidenceCount, readinessDistribution |
| GET C/analytics/topics | batchId? | base + items [{topic,assessedCount,unassessedCount,statusCounts,weakShare,assessmentCoverage,pooledPracticeAccuracy,evidenceRequirements,suppressed}] (topic catalog bounded) |
| GET C/analytics/difficulty | batchId? | base + items [{difficulty,uniqueCompletions,verifiedCompletions,meanCoverage,pooledAccuracy,assessedCount,unassessedCount}] |
| GET C/analytics/readiness | batchId? | base + {distribution:[{band,count}],assessedCount,unassessedCount,confidenceCounts,disclaimer} |
| GET C/analytics/assessments | batchId?,from?,to?,gradingMode?,page/limit | base and assessment list [{assessmentId,title,gradingMode,maximumScore,eligibleCount,withdrawnCount,startedCount,submittedCount,expiredCount,cancelledCount,participationRate,completionRate,rankableCount,unassessedCount,incompleteCount,pendingCount,meanPercentage,scoreBins,topicPerformance:[{topic,earnedPoints,assessablePoints,affectedRows,percentage}]}], pagination, mode totals |
| GET C/students/:studentId/analytics | from?,to? | StudentSummary, practice {completedProblems,verifiedSolved,outputBasedSolved,difficulty,topics,readiness,recentActivitySummary}, institutionalAssessments summary counts/latest 5 results grouped mode, nullable primaryTrack:{title,requiredCompleted,requiredTotal,progressPercentage}, asOf, methodologyVersion |
| GET C/analytics/batches | from?,to?,page/limit | batch summaries [{batchId,name,approvedStudents,activeStudents,readinessDistribution,participationByMode,scoreByMode,assessedCounts}], pagination and overlap notice |

Batch practice cohort is current effective membership. For assessment metrics using batch filter, use frozen analyticsBatchIds at publication, deduplicate each row for selection; denominator = exact count of frozen roster rows carrying selected batch tag. Preserve distinct eligibility and analytics tags in roster, max 10 each. Current unrelated batch membership must not rewrite prior participation. Group across events by sum starts/sum eligible and sum submitted+expired/sum starts, counts of assessed/unassessed, average percentages only same mode and scoringVersion. scoreBins array four fixed ranges with counts, topic denominator uses awarded/possible points among academically assessable rows only. Historical roster display names remain snapshots; current student summary permitted only with current approved membership. API returns null/suppressed or explicit failure if aggregation cannot complete accurately within limits, never silently truncated statistics. Admin activity/results use same scoped facts; no admin access to private code/notes.

## 8. Error codes, validation and rate limits

Existing shared error handler and failure shape are retained. Add explicit publicCode on ApiError where needed, field errors per Zod/validation. Only expose safe 503 messages (extend current allowlisted judge-disabled handling if required), never infrastructure details or hidden cases. Retry-After for retryable throttle/queue/reset.

| HTTP | Code/examples | Condition |
| --- | --- | --- |
| 400 | validation_failed | invalid ID, date, duplicate refs, unknown field, unsupported language, missing/invalid key, wrong enum, invalid filter/search/size |
| 401 | existing auth | no/invalid credentials or inactive account |
| 403 | existing wrong role, membership_required, leaderboard_hidden | wrong global role, own known relationship no longer approved, hidden board |
| 404 | resource_not_found | unrelated institution/batch/event, foreign attempt/execution, unavailable institution reference, problem not assigned |
| 409 | version_conflict, invalid_transition, duplicate_reference, membership_conflict, eligibility_changed, assessment_not_started, assessment_closed, attempt_expired, attempt_finished, attempt_cancelled, active_attempt, publication_invalid, capacity_unavailable, grading_mode_unavailable, idempotency_conflict, submission_limit, sample_run_limit, active_execution, results_pending, results_unreleased | state conflicts/unsafe config; publication invalid includes safe field errors |
| 413 | execution_size / body limit | source/stdin or JSON over allowed bytes |
| 429 | execution_queue_full, execution_rate_limit, global_daily_credits, user_daily_credits, provider_quota, budget_reset or generic rate limit | retryable throttling/capacity rejection; never creates wrong answer |
| 503 | judge_disabled, assessment_content_unavailable, analytics_unavailable or database unavailable | provider/db/worker issue or unsafe snapshot, safe error and incident classification |

Example boundary rejection: {"success":false,"message":"The assessment deadline has passed.","code":"attempt_expired"}. Publication failures return field paths without case contents. Duplicate relationship/name indexes mapped to generic conflict. Use existing accountRateLimit with separate bounded reads 60/min/account, management writes 15/min/account, start/finish 10/min/account; existing persistent per-user run/submit rate buckets shared with practice and quota. Account middleware is per-process; database enforcement of admission/rate/holds is authoritative across processes with consistent config. Exact values may be lowered by configuration. Existing auth refresh-cookie CSRF/origin safeguards remain. Strict scope for GET responses; no raw Mongo docs, raw provider errors, hidden-test hints, private digests, passwordHash, JWTs, session IDs, notes or source exposed to staff.

## 9. Verification and compatibility

Build Phase 7 Postman folders milestone by milestone using existing login token/environment convention (baseUrl includes no API prefix), fixture IDs blank, synthetic accounts. Add positive and negative assertions for each route family and all role/scope/state combinations, invalid fields/IDs, time, duplicate prevention, release, ranking, pages and privacy. Validate export and run Newman using isolated writable primary, mock/injected adapter only. Use controlled-clock unit/integration tests for exact boundaries and receipt-vs-finish race, simultaneous starts/hold transfers, cross-scope/role revocations, unpublished/problem mutation, expired worker lease resolution, older ordinary records, grading separation, score bounds/ties, sample/hidden/privacy, student account switch and no Phase 5/6 completion contamination. Verify real transaction rollback and duplicate replay. Preserve existing Windows client test harness and sequential browser runners. See [plan acceptance gates](PHASE_7_PLAN.md#10-milestone-dependencies-and-acceptance-criteria) and [Phase 6 audit reproduction](PHASE_6_AUDIT.md#reproduce-the-audit).

The user authorized Milestone 7.5 implementation. Final acceptance review and future production implementation require explicit milestone-specific approval.
