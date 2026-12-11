# LAI Gateway

English | [Simplified Chinese](README.zh-CN.md)

LAI Gateway is an extensible component for MQ-driven multi-agent systems in the LAI project. Add Agent roles, configure their presets and tool permissions, integrate plugin capabilities through DeepSeek Harness (DSH), and return business results constrained by each preset's JSON Schema.

This repository includes **IQE Reviewer 6a**, an independent fix-validation Agent, as a ready-to-configure system preset. Gateway supplies the execution and delivery infrastructure; the preset defines the review responsibilities and report contract.

## What you can configure

| Capability | Configuration |
| --- | --- |
| Agent roles | Bind each receive subscription to one fixed preset and reply destination. |
| Agent Presets | Set modular system instructions, model, reasoning effort, optional tools, and Output schema. |
| Tool access and skills | Choose available tools and reusable instructions for each Agent. |
| Model providers | Connect model APIs and make their catalogs available to presets. |
| Plugin extensions | Integrate additional tools and services through the DSH extension framework. |
| Message contracts | Use protocol adapters for envelopes and per-preset schemas for business response fields. |

```mermaid
flowchart LR
    MQ["MQ task subscriptions"] --> Roles["Agent roles"]
    Roles --> Presets["Agent Presets"]
    Presets --> Agent["DSH Agent execution"]
    Prompt["System instructions and model"] --> Presets
    Tools["Allowed tools and skills"] --> Presets
    Plugins["DSH plugin capabilities"] --> Tools
    Agent --> Report["report_result"]
    Schema["Preset Output Schema"] --> Report
    Report --> Reply["Protocol-specific MQ reply"]
```

Different roles can use different business response fields. The current adapters are `orchestrator_v4`, `orchestrator_v1`, and `raw_json`; supporting another protocol requires an adapter implementation. See the [protocol contract](docs/protocol.md) and [plugin documentation](plugins/orchestrator-interpreter/README.md).

## Built-in IQE Reviewer 6a

Gate 6a reviews remediation from Agent 4a and verification from Agent 5a. It reviews the fix, test results, and evidence; independently assesses regression risk; and approves the fix, requests specific information, or explains the rework needed.

| Decision | Meaning |
| --- | --- |
| `approve` | Evidence supports resolution of the original failure and adequate treatment of regression risk. |
| `needs_info` | Specific evidence or verification is needed for a supported decision. |
| `reject` | Evidence demonstrates an unresolved failure or unacceptable regression. |

Its report requires `verdict`, `reason_code`, `requested_info`, and four checks: `patch_traceability`, `original_failure_resolution`, `regression_coverage`, and `evidence_consistency`. Evidence references are optional. The Reviewer owns review judgment; implementation, verification execution, and workflow routing remain with their respective owners.

The preset is packaged as a [project definition](plugins/orchestrator-interpreter/project-presets/iqe-reviewer-6a.json), including its prompt, 33 optional tools, and dedicated Output schema. Fresh installations load it automatically and inherit the DSH default model. System presets are editable, protected from deletion, and preserve saved user edits across restarts and pulls. Role configuration can reference `project:iqe-reviewer-6a` without hardcoding an instance-local preset ID.

Read the [Reviewer 6a design and report contract](docs/reviewer-6a.md) or explore the [eight Agent evaluation cases](examples/agent-test-cases/README.md).

## Task and result data flow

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

`report_result` is always available to MQ workers, independently of optional task tools. Invalid submissions remain unaccepted; accepted reports cannot be replaced. Final model text is displayed as a Markdown Summary and does not substitute for the structured business report.

Business decisions and delivery status are separate: `reject` and `needs_info` can be successfully executed reports. Gateway persists responses before publishing and acknowledges input after publisher confirmation. Delivery is **at least once**; downstream consumers must deduplicate result message IDs. See [architecture and delivery guarantees](docs/architecture.md).

## Quick start

Requires Node.js >=24.9, the pinned DSH `0.2.2-rc.1`, RabbitMQ for MQ tasks, and a tool-capable model for Agent execution.

```sh
npm install
npm start -- --no-open
```

Open the authenticated **LAI Gateway** launch URL printed by the launcher. The default address is `http://127.0.0.1:3080/`. The first authenticated Dashboard visit opens guided setup; reopen it later from **About -> Open configuration wizard**.

1. Configure a model under **Connections -> Model Providers**, or use the DSH default.
2. Configure an existing broker under **Connections -> MQ Connection**.
3. Review **IQE Reviewer 6a** under **Agents -> Agent Presets**, or create another preset.
4. Add a role with its existing receive queue, fixed preset, reply destination, and reply adapter.
5. Enable MQ subscriptions, processing, and the role when configuration is ready.

New deployments start with MQ processing disabled. The orchestrator or broker administrator provisions queues, bindings, and permissions. See the [configuration guide](docs/guide.md).

## Configure from the command line

The [deployment example](examples/deployment/deployment.yml) references the built-in Reviewer 6a preset. Copy it to an ignored private file and edit your broker, queue, and activation settings:

```sh
mkdir -p .runtime
cp examples/deployment/deployment.yml .runtime/deployment.yml
REVIEWER_DSH_HOME=.runtime/deployment/dsh npm start -- --patch .runtime/deployment.yml --no-open
```

You can pass the path through a shell variable:

```sh
export LAI_CONFIG_FILE="$PWD/.runtime/deployment.yml"
REVIEWER_DSH_HOME=.runtime/deployment/dsh npm start -- --patch "$LAI_CONFIG_FILE" --no-open
```

`LAI_CONFIG_FILE` is forwarded explicitly to `--patch`. The sample keeps MQ, processing, and the role disabled. `REVIEWER_DSH_HOME` selects an isolated DSH profile; credentials and runtime data stay under ignored `.runtime/`. Sections overridden by `--patch` are managed through the overlay file while it is active.

See [startup overlays, precedence, activation, and configuration inspection](docs/guide.md#configure-from-the-command-line) for the complete procedure.

## Web workspace

| Page | Purpose |
| --- | --- |
| **Dashboard** (`/`) | Connection readiness, active execution count, running tasks, and recent events. |
| **Runs** (`/runs`) | Search executions; inspect the final Markdown **Summary**, chronological **Turns**, persisted JSON **Response**, and the captured **Prompt** version. |
| **Agents -> Agent roles** | Fixed queue-to-preset bindings and live MQ subscription status. |
| **Agents -> Agent Presets** | Cards and an editor with **General**, **System prompt**, **Output**, and **Optional tools** tabs. |
| **Agents -> Skills** | Manage reusable instructions and browse the DSH skill catalog. |
| **Connections** | Configure **MQ Connection** and **Model Providers**. |
| **Debug** | Raw messages, execution errors, publisher confirmations, and input acknowledgements. Enable its menu in About. |
| **About** | Actual package/runtime versions and a manual guided-setup entry. |
| **DSH** (`/dsh/`) | Native conversations, sessions, workspaces, and plugin configuration. |

Pages update automatically, with paused configuration polling while editing roles and presets. Runs history is read passively without resuming Agents. The native DSH LAI Gateway configuration page and the Arco workspace share authenticated, revision-protected settings APIs. See [UI configuration and runtime behavior](docs/guide.md).

## Documentation and examples

| Topic | Reference |
| --- | --- |
| Reviewer scope, checks, and decisions | [IQE Reviewer 6a](docs/reviewer-6a.md) |
| Web configuration and startup overlays | [Configuration guide](docs/guide.md) |
| Prompt sections, preview, and task version snapshots | [Modular prompts](docs/prompt-sections.md) |
| Required fields and report acceptance | [Output schemas](docs/output-schema.md) |
| MQ headers, envelopes, and reply destinations | [Protocol](docs/protocol.md) |
| Persistence, redelivery, and repository layout | [Architecture](docs/architecture.md) |
| Install the plugin in another DSH profile | [Plugin installation](plugins/orchestrator-interpreter/README.md#install-in-an-existing-dsh-profile) |
| Add packaged project presets | [Project preset definitions](plugins/orchestrator-interpreter/project-presets/README.md) |
| Deployment, protocol, report, and evaluation fixtures | [Examples index](examples/README.md) |
| Automated and broker-backed checks | [Testing](docs/testing.md) |

## Development

The repository ships one plugin, `@lai/orchestrator-interpreter`, and the Arco Web application. MQ transport, presets, and shared settings are internal plugin modules. The application, plugin, and Web workspace versions stay synchronized.

```sh
npm run typecheck
npm test
npm run test:integration
```

Real MQ tests are opt-in and use isolated queues. Follow [testing instructions](docs/testing.md), [project rules](AGENTS.md), and the [changelog](CHANGELOG.md). Keep credentials, launch tokens, databases, and generated output out of Git.
