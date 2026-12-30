# Operations runbook

## First start and ongoing health

Use the portable configuration in [production configuration](PRODUCTION_CONFIGURATION.md). Start the single backend process with npm start and an explicit production environment. Each start logs the HTTP listener, attempts the bounded database connection, provisions declared collections and indexes additively and starts the judge worker if the provider and worker are enabled. Treat ready as the gate for routing traffic. Index provisioning does not drop or synchronize indexes. Review the [8.3 index migration and rollback instructions](BACKEND_PERFORMANCE.md) before any intentional index change.

An HTTP listener bind failure is fatal. The process reports the bind error, prevents further startup, cleans up any acquired resources and exits nonzero. Resolve the conflicting port or listener error before restarting. Only a successful listening event can begin database and worker initialization.

| Check | Expected | Operator response |
| --- | --- | --- |
| GET /api/v1/health | 200, CodeCampus API is running | If unavailable, check process/port and restart events. |
| GET /api/v1/health/ready | 200, Database is ready | 503 while connecting, before index provisioning or after disconnection. Route no traffic to an unready process. Check DB credentials privately, DNS, network, TLS and index privilege. Initial failure requires correction and restart; established connections reconnect through the driver. |
| Admin judge usage | GET /api/v1/admin/judge/usage with administrator authentication | Check queued, running, reserved, consumed, uncertain, remaining, provider reporting and last reconciliation. Initial demo has a disabled provider and should admit no jobs. |
| Judge service | Worker-started/disabled, execution finished, polling and reconciliation messages | Unexpected polling failure, infrastructure error or expired lease requires queue and quota review. No raw provider diagnostics are necessary. |
| API error rate | Sanitized 5xx/503 event counts and provider HTTP metrics | Investigate repeated 503 or unexpected 500. Match time windows with readiness, DB connectivity, release SHA and process restart counts. |
| Resource usage | Hosting CPU, memory/RSS, disk, connections, response latency and database capacity | Compare measured workload with selected provider resources and review persistent saturation, restart loops and cost. |

Queue age is an operational indicator. With the approved read-only database operator principal and private connection, run a bounded query using the existing active-queue index in mongosh:

```javascript
for (const provider of ['mock', 'jdoodle']) {
  const oldest = db.executions.find({status: 'queued', provider}, {_id: 0, createdAt: 1})
    .sort({createdAt: 1, _id: 1}).limit(1).maxTimeMS(5000).toArray()[0];
  printjson({provider, oldestQueueAgeMs: oldest ? Math.max(0, Date.now() - oldest.createdAt.getTime()) : null});
}
```

The query emits no student, source, job ID or assessment details. Use the admin usage route for queue counts and the sanitized worker verdict/failure logs for incident counts. The existing queue timeout, job timeout, capacity and quota controls remain authoritative. Investigate queue age approaching configured job/queue deadlines, uncertain credits that do not reconcile, and consecutive readiness failures. Compare memory, CPU, DB network and restart metrics with provider caps. Proposed initial alerts are three consecutive one-minute readiness failures, sustained queue or credit pressure, repeated infrastructure failures and cost at 50%, 80% and 100% of the authorized monthly budget. Final intervals, thresholds, notification recipient and provider dashboard configuration need owner agreement in 8.6. No external telemetry service is required.

## Shutdown, recovery and escalation

1. Remove the instance from ingress routing. Allow existing requests to settle and send SIGTERM (SIGINT for a development terminal). The runtime marks readiness unavailable, closes HTTP admission and waits for startup and worker settlement before disconnecting. The process has a ten-second shutdown deadline. Set the host stop grace period above that deadline.
2. A stopped or forcibly terminated worker may leave a queued execution, an unfinished lease or an uncertain dispatched credit. Existing persistent queue transactions and lease fencing recover expired work and settle credits conservatively. Resuming the same provider/configuration preserves job ownership and admission facts. Never manually reset a ledger, replay an uncertain request or alter attempt deadlines.
3. When judge is disabled, ordinary API availability remains independent. To disable an enabled provider during an incident, first stop new student admissions and allow or explicitly reconcile outstanding jobs/holds under the old configuration. Disable judging only with the operator's approval of the resulting degraded experience. Preserve past submissions and assessment facts.
4. On restart, check liveness then readiness and index provisioning. Review queue age, running/queued, reserved/uncertain and provider quota before re-enabling traffic. Verify synthetic student login/refresh/logout and role-scoped reads. If an assessment is active, verify persisted start/deadline/roster and attempt history before reopening.
5. If a release causes persistent failures, follow [backup and rollback](BACKUP_AND_RECOVERY.md). Keep the prior frontend and backend version paired with the compatible environment and database state.

## Safe diagnostics

Examples of expected sanitized messages include `[database] Initial connection failed. Correct the configuration and restart the server.`, `[judge] Queue unavailable. Polling will resume.`, and `[api] Shutdown complete.` Configuration validation names fields without values. Runtime errors omit raw DB/provider exceptions in production. Logs are access-controlled and retained for an agreed interval; do not collect full HTTP bodies, Authorization headers, cookies, raw source, private assessment facts or raw DB connection strings. Report timestamp, release SHA, health statuses, aggregate symptoms and sanitized log messages. Any suspected exposure requires restricting access, privately rotating affected credentials and reviewing owner-approved recovery steps.

Before enabling a live provider, confirm entitlement, credit allocation, per-user limits, abuse controls, provider configuration and allowed grading mode. The existing adapter's output-based practice and verified-outcome separation is mandatory. No competitive verified live grading is approved. No external resources, live executions or hosted monitoring have been provisioned under 8.5.
