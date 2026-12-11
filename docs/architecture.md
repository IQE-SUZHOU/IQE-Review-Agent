# Architecture and delivery guarantees

For `orchestrator_v4`, the processor validates AMQP header identity and TTL separately from the unchanged two-part model input. It constructs result echoes and v4 control headers, commits that complete outbound message before publishing, and replays it unchanged after redelivery or restart. The adapter uses a distinct durable cache namespace from v1. See [the wire contract](protocol.md#orchestrator-v4-develop).


```mermaid
sequenceDiagram
    participant O as Orchestrator
    participant Q as MQ
    participant G as LAI Gateway
    participant A as Agent
    participant R as report_result
    O->>Q: Publish task
    Q->>G: Deliver task
    G->>G: Validate protocol, identity and TTL
    alt Saved response exists
        Note over G: Reuse persisted response
    else New execution
        Note over G,A: Role, preset, tools and plugins
        G->>A: Execute with complete task JSON
        loop Until accepted or execution ends
            A->>R: Submit business JSON
            R->>R: Validate Output Schema
            alt Invalid report
                R-->>A: accepted:false and errors
            else Valid report
                R-->>A: accepted:true
            end
        end
        Note over A: Final Markdown Summary
        A-->>G: Accepted business report
        G->>G: Build and persist protocol response
    end
    G->>Q: Publish JSON reply
    alt Confirmed without a mandatory return
        Q-->>G: Publisher confirmation
        G->>Q: ACK input
        Q-->>O: Deliver reply
    else Publication fails or is returned
        Note over Q,G: Input remains unacknowledged for redelivery
    end
```

## DSH integration

Workers use public `sessionController.create/resolveAgent`, `workspaceRegistry.create`, `agent.followup/whenIdle/cancel`, and Session events. Each execution receives a UUID Session ID, separate workspace, and independent model history visible in DSH. Allowed tools and task instructions are configured per preset. Worker messages contain the complete command envelope and business data, without broker credentials. A scoped report_result tool collects the validated business report; final assistant text is not interpreted as a result.

The repository separates applications, plugins, configuration, scripts, documentation, and tests following LAI-Trial. The Arco Design frontend lives in `app/gateway-web`: `src/layout` owns the fixed shell and navigation, `src/router` owns route definitions and history navigation, and `src/pages` contains page content. Shared form, dialog, and status components live in `src/components`. The navbar and sidebar remain fixed while the content viewport scrolls. The retired `app/reviewer-web` directory is removed. The original DSH-native configuration page is shipped in the plugin client and remains separate from Arco, sharing the same settings APIs. `scripts/start.mjs` creates a project-specific profile without changing LAI-Trial settings. Official package versions follow `config/dsh-baseline.json`.

## Processing and persistence

Topology belongs to the orchestrator or broker administrator. The consumer only checks and consumes an existing command queue. The publisher uses the configured reply queue through the default exchange, or the exchange and routing key when no queue is set. The plugin never declares exchanges, creates queues, or binds queues.

A single authenticated connection provides separate consumer and confirm-publisher channels. `concurrency` controls prefetch and the number of unacknowledged workers. Connection/channel failures, broker cancellation, and publishing failures stop the current connection cycle, cancel active workers, and trigger reconnection.

SQLite WAL with FULL synchronous commits the result and audit record in one transaction before publication. Results are persistent and mandatory, with broker confirmation required before ACK. Unroutable results receive `basic.return` and leave commands unacknowledged. Duplicate commands republish cached results with the same result message ID, without another model execution. Concurrent duplicate keys are serialized within one process.

Delivery is **at least once**. A crash after model completion but before database commit can cause a new worker on redelivery. A crash after result confirmation but before input ACK can produce duplicate results; downstream consumers must deduplicate message IDs. Local databases do not provide cross-replica idempotency.

Command TTL starts at `orchestrator.produced_at`. The execution deadline is the smaller of remaining TTL and configured worker timeout. Cancellation waits for the worker to become idle. Connection loss or configuration reload leaves interrupted commands available for redelivery. Previously committed results are republished even if the original command TTL has since elapsed.

## Configuration and scope

The launcher serves the Gateway Dashboard at `/` and proxies native DSH HTTP and WebSocket traffic under `/dsh/` to a private loopback port. The advertised public origin, authentication cookies, Host, and Origin are preserved; installed framework code is unchanged. Its API uses DSH authentication and Host/Origin checks, with an additional custom header for writes. Settings updates use revisions to reject stale edits. Blank secret inputs preserve existing credentials. Debug retains raw messages and delivery metadata; settings responses redact configured credentials.

Evidence inspection uses the tools allowed by the selected preset and available in its deployment. Review quality requires evaluation against a labeled dataset with the selected real model; deterministic fixtures validate execution behavior. Distributed locks, audit retention policies, and automated DLQ replay are not implemented.

## Report acceptance boundary

A Preset owns its Output schema. Settings updates compile it before mutation. Each worker receives an independent ResultReport collector and a scoped report_result tool with that schema as its parameters. Invalid submissions expose validation errors and do not change the collector. A valid submission is copied and cannot be replaced with different data. The processor receives only an accepted report, constructs the envelope, stores it durably, and publishes it. Ending the turn without an accepted report is an execution failure. See [the schema guide](output-schema.md).

## Guided setup

The wizard validates all settings and captured revisions before writing. When activation is requested, it tests the broker connection and checks the existing receive queue without declaring topology. It applies presets, transport, then processing configuration. On failure, it restores only revisions still owned by that setup request, preserving concurrent changes. Role and preset editors also submit the revision captured when opened.

The connection test is temporary and never consumes messages. Shared broker changes affect existing roles. Saving a disabled role allows configuration before broker topology is ready.

## MQ run tracing

A durable run row records the role, preset, receive queue, command identifiers, and assigned session before execution. Result persistence and final execution status commit in the same SQLite transaction. Interrupted executions remain searchable; stale running rows are marked interrupted when the single processor owner starts. Cached redeliveries retain the original session link.

Authenticated, read-only `/gateway-api/runs` and `/gateway-api/run-history` endpoints expose bounded search and passive DSH event pages. The history endpoint resolves only indexed run sessions and does not activate an agent. The Arco Runs page renders messages chronologically with expandable tool details; there is no graph or routing matcher.

## Repository layout


```text
app/gateway-web/                      Arco Design dashboard and guided setup
plugins/orchestrator-interpreter/     Single installable plugin
  src/transport/                     AMQP connections and reliable delivery
  src/presets/                       Model, prompt, tools and Output schema
  src/shared/                        Authentication, settings and diagnostics
  src/report.ts                      Report validation and accepted-result state
config/                              Pinned DSH baseline
scripts/                             Isolated profile launcher and migration
tests/integration/                   Migration and real MQ/DSH fixtures
examples/                            Deployment, protocols, reports and Agent evaluation cases
docs/                                Setup, schemas, protocol and testing
.runtime/                            Ignored local profiles and runtime artifacts
```

Internal modules are not separately installed plugins. The launcher backs up and migrates legacy profile configuration. Preset IDs are generated and immutable in the editor; display names remain editable. Credentials and runtime files are excluded from Git.
