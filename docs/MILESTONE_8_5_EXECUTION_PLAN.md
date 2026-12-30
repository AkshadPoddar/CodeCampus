# Milestone 8.5 execution plan

Owner-authorized December 30, 2026. Entry branch feature/phase-8-production-readiness, clean HEAD 5032557. Prior independent acceptance commits b537198 (8.2), 9fb7725 (8.3), 5032557 (8.4). Full git tree, documents and history fingerprints in ignored .cache/phase85. The owner approved local implementation and verification only.

## Checkpoint A — baseline and gaps

Sources: Phase 8 plan §8.5 and Phase 8 contracts §Configuration, deployment and operations (three bullets); applicable Security and privacy controls. Requirements below are source descriptions rather than new contract IDs.

| Source / requirement | Initial status, evidence and gap | Impact / severity | Correction and verification |
|---|---|---|---|
| Configuration first bullet: Node 24, locked npm ci | Both package engines and lockfiles present; no shared runtime pin or workflow | Inconsistent release runtime / medium | .node-version, locked install CI |
| Configuration first bullet: separate environments and keys | env.js validates independent keys and production TLS/origin; index.js loads local dotenv even for explicit test/production | Accidental dev secret fallback / high | Isolate dotenv to development; synthetic entry process checks |
| Configuration first bullet: CI suites, replica, lint/build, Postman; plan §8.5 Newman and reports | Existing local scripts, no .github workflows; integration suites skip if local port absent | Missing reproducible verification / high | Linux disposable replica, full tests, six Newman workflows, reports, SHA-pinned actions |
| Configuration first bullet: env matrix, HTTPS, SPA, proxy, no secret VITE vars | env examples and security controls exist; release Vite URL enforced; arbitrary VITE variables exposed by default | Secret injection and routing risk / high | Restrict Vite public configuration, document deploy contract and browser test |
| Configuration second bullet: health, index/worker startup and termination | Liveness/readiness routes; readiness reflects connection only; lazy explicit indexes; shutdown may race initial connection | Requests before required indexes, shutdown race / high | Gate runtime readiness on provisioning, await startup, bound close; real process verification |
| Configuration second bullet: recovery, logs, monitoring | Persistent worker uses fenced leases, abort, credit settlement, sanitized logs; no operational guide for queue age/quota/failure/resource monitors | Delayed incident detection / medium | Preserve worker and test existing recovery; sanitized operational diagnostics and runbook |
| Configuration second bullet: backup restore and rollback | Backend index migration guide exists; no isolated restore or version rollback rehearsal | Recovery uncertainty / high | Synthetic data rehearsal and versioned release procedure |
| Configuration third bullet: disabled demo, mock test only, quota | Existing validated judge configuration and provider gate; no CI isolation | Accidental real calls / high | Explicit synthetic environment, mock-only tests, disabled production template |
| Security and privacy: secret scanning, dependency advisory, least privilege | Prior independently accepted controls, no CI policy | Release risk / high | Scan release, lockfile advisory checks, private injection, least privilege and budget instructions |

All corrections can proceed locally. Provider/domain, budget, ingress, production DB TLS trust, backup entitlement and actual hosted smoke checks require 8.6 approval. Actual GitHub workflow execution requires owner-approved push; local validation will be reported independently. No containerized application or external services are justified. CI may use a disposable MongoDB container for test isolation only.

## Execution order

- A: baseline inventory and requirement extraction (this document).
- B: production configuration and portable deployment settings.
- C: CI, synthetic database and report/release artifact preparation.
- D: lifecycle, monitoring, backup and rollback preparation.
- E: actual local regression and operational verification.
- F: runbook, traceability, evidence manifest and cleanup.

Checkpoint recovery: inspect git status and .cache/phase85/checkpoints.md, initial-tree.txt, logs and final manifest. Never access existing Atlas or JDoodle. Task-owned database uses loopback 27985; PID recorded in ignored evidence. Stop only the recorded process after checking its identity. No Git write operations.
