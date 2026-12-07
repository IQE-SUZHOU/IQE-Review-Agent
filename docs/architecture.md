# Architecture and delivery guarantees

```text
Input RabbitMQ broker
  → prefetch / schema / idempotency / TTL
  → independent DSH Session and workspace
  → report_result submission and per-Preset Output schema validation
  → code-generated orchestrator envelope
  → SQLite transaction: result and evidence audit
  → output RabbitMQ broker: mandatory publish and publisher confirm
  → ACK input delivery
```

## DSH integration

Workers use public `sessionController.create/resolveAgent`, `workspaceRegistry.create`, `agent.followup/whenIdle/cancel`, and Session events. Each execution receives a UUID Session ID, separate workspace, and independent model history visible in DSH. Allowed tools and task instructions are configured per preset. Worker messages contain the complete command envelope and business data, without broker credentials. A scoped report_result tool collects the validated business report; final assistant text is not interpreted as a result.

The repository separates applications, plugins, configuration, scripts, documentation, and tests following LAI-Trial. The build copies the native client module from `app/reviewer-web` into the plugin's `lib/` directory for standalone distribution. `scripts/start.mjs` creates a project-specific profile without changing LAI-Trial settings. Official package versions follow `config/dsh-baseline.json`.

## Processing and persistence

Topology belongs to the orchestrator or broker administrator. The consumer only checks and consumes an existing command queue. The publisher uses the configured reply queue through the default exchange, or the exchange and routing key when no queue is set. The plugin never declares exchanges, creates queues, or binds queues.

A single authenticated connection provides separate consumer and confirm-publisher channels. `concurrency` controls prefetch and the number of unacknowledged workers. Connection/channel failures, broker cancellation, and publishing failures stop the current connection cycle, cancel active workers, and trigger reconnection.

SQLite WAL with FULL synchronous commits the result and audit record in one transaction before publication. Results are persistent and mandatory, with broker confirmation required before ACK. Unroutable results receive `basic.return` and leave commands unacknowledged. Duplicate commands republish cached results with the same result message ID, without another model execution. Concurrent duplicate keys are serialized within one process.

Delivery is **at least once**. A crash after model completion but before database commit can cause a new worker on redelivery. A crash after result confirmation but before input ACK can produce duplicate results; downstream consumers must deduplicate message IDs. Local databases do not provide cross-replica idempotency.

Command TTL starts at `orchestrator.produced_at`. The execution deadline is the smaller of remaining TTL and configured worker timeout. Cancellation waits for the worker to become idle. Connection loss or configuration reload leaves interrupted commands available for redelivery. Previously committed results are republished even if the original command TTL has since elapsed.

## Configuration and scope

The English configuration panel opens from **LAI Message Processor** in the DSH home sidebar. Its API uses DSH authentication and Host/Origin checks, with an additional custom header for writes. Settings updates use revisions to reject stale edits. Blank secret inputs preserve existing credentials. Debug retains raw messages and delivery metadata; settings responses redact configured credentials.

This initial release reviews inline evidence only. Review quality requires evaluation against a golden dataset with the selected real model; deterministic fixtures validate execution behavior. External evidence adapters, distributed locks, audit retention policies, and automated DLQ replay are outside this release.

## Report acceptance boundary

A Preset owns its Output schema. Settings updates compile it before mutation. Each worker receives an independent ResultReport collector and a scoped report_result tool with that schema as its parameters. Invalid submissions expose validation errors and do not change the collector. A valid submission is copied and cannot be replaced with different data. The processor receives only an accepted report, constructs the envelope, stores it durably, and publishes it. Ending the turn without an accepted report is an execution failure. See [the schema guide](output-schema.md).
