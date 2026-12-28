# CodeCampus threat model

Milestone 8.2, December 28, 2026. Scope is the local CodeCampus application and approved synthetic verification. This is a qualitative threat model and control review informed by [OWASP Top 10:2025](https://top10.owasp.org/), [API Security Top 10:2023](https://api-security.owasp.org/editions/2023/en/0x11-t10/) and applicable [ASVS](https://owasp.org/www-project-application-security-verification-standard/) controls. It does not represent external penetration testing or certification.

## Assets and boundaries

| Asset | Authorized parties and boundary |
| --- | --- |
| Password hashes, refresh fingerprints, JWT signing keys | Server and private database/env only; access token issued to owning browser |
| Student profile, practice submissions, code drafts and plans | Owner plus explicitly authorized staff projections; local storage scoped by user/context |
| Institution, batch membership, audit records | Current authorized administrator or assigned coordinator with applicable scope, limited student own records |
| Problem statements, samples and hidden case answers | Public authenticated practice catalog/sample projection; hidden inputs/outputs restricted to approved authoring and worker |
| Assessment snapshot, roster, attempts, result/scoring facts | Frozen eligibility, attempt owner, approved staff scope and release policy; no student mutation of scoring |
| Judge credentials, queue, reserved/consumed/uncertain credits | Server/worker and limited admin usage view; fixed external adapter |
| Analytics metrics and personal/submission evidence | Private student scope, coordinator current scope, historical approved results and suppression |
| Deployment secrets and backups | Approved operator/hosting/DB secret boundary |

```mermaid
flowchart LR
  B[Browser and scoped local drafts] -->|HTTPS exact CORS and JWT/cookie| P[Trusted ingress or TLS listener]
  P --> A[Express validation and authorization]
  A -->|TLS and least privilege| D[(MongoDB replica set)]
  W[Persistent worker] -->|Fenced queue and private snapshots| D
  W -->|Fixed HTTPS adapter| J[JDoodle]
  S[Private host secrets] --> A
  S --> W
```

Provider responses and browser inputs are untrusted. Institution membership is a server-owned relationship independent of profile college text. Database rows are treated as potentially inconsistent for critical scoring and analytics; reject rather than repair contradictory evidence silently. The browser origin and same-site cookie topology are separate from object authorization.

## Threats and residual risk

| Threat | Existing / 8.2 controls | Residual risk and planned gate |
| --- | --- | --- |
| Credential stuffing, session replay, account access | bcrypt, generic login errors, IP limits, explicit JWT type/issuer/audience/algorithm, hashed rotated refresh families, current active account and role validation | Duplicate-registration status disclosure and short-lived issued access token after logout are approved behavior. Distributed attacks, device compromise, optional stronger auth need separate assessment. |
| Privilege escalation and BOLA | Strict role/ownership/scope checks, current membership generations, explicit fields, frozen facts and lifecycle gates | Continue authorization matrix and adversarial tests at final release, validate actual hosted topology. |
| Injection and browser scripts | Zod strict validation, explicit queries and literal escaping, bounded request, React escaped text, production-preview CSP compatibility | Host must enforce candidate CSP and other frontend headers; browser extensions, compromised dependency or shared device outside app control. |
| CSRF, CORS, proxy spoofing and cleartext | Trusted exact Origin for cookie mutations, HttpOnly Secure SameSite Lax, explicit HTTPS production origin/transport, exact immediate proxy IP and untrusted header removal | Ingress must sanitize forwarding headers and restrict backend access; same-site and actual browser cookies require hosted verification. |
| Hidden case/source leakage | DTOs, ownership, private snapshots, official result aggregation, sanitized errors/logs | Authorized admins and hosting/DB access remain sensitive; secret scanning and backup ACL before release. |
| Quota abuse and resource exhaustion | Auth/account limits, bounded request and query shapes, durable judge quota/rate/queue gates and leases | General limiter is process-local. Public abuse resistance and performance on actual host require 8.3/8.5–8.6. Live grading disabled until approved. |
| Assessment manipulation | Immutable snapshot/roster, current eligibility, server clock, idempotency, CAS/transactions, credit holds, result closure/release guards | No unrestricted live provider or capacity claim; benchmark contention and verify deployment recovery. |
| Analytics differencing and personal disclosure | Scope-leading filtering, suppression and complementary suppression, safe DTO, evidence consistency, grading mode separation | Only documented fixed-snapshot paths covered; temporal/external knowledge and authorized detail remain limitations. |
| Supply-chain compromise | Lockfiles, registry advisories, controlled updates, no unnecessary dependency | Monitor new advisories, CI/reproducibility later; audit result cannot guarantee supply-chain integrity. |
| Insecure configuration and secret exposure | Production HTTPS and validated TLS DB, independent keys, no mock, private env, sanitized logs, ignored real config, no-store API | Actual DB account/network, production secret injection, DNS/cert, backups/restore, continuous worker and logs awaiting 8.5–8.8. |

## Deployment obligations

Use distinct production data and credentials, verify least privilege, actual TLS and restricted ingress, frontend CSP and same-site cookie refresh, approved proxy topology with source address and scheme tests, health/readiness, single persistent worker, queue and quota recovery, cost limits, operational logging, backup/restore and rollback. Only after these and the final independent audit pass can a production release be recommended. See [security configuration](SECURITY.md) and [Phase 8 plan](PHASE_8_PLAN.md).
