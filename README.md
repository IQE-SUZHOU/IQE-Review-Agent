# IQE Review Agent

A standalone DeepSeek Harness application with one LAI Gateway plugin. Each MQ subscription binds to one fixed Agent Preset. The preset submits its business result through a schema-validated tool, and the plugin constructs and publishes the result message.

Requires Node.js >=24.9, the pinned DSH `0.2.2-rc.1`, RabbitMQ, and a tool-capable model.

## Quick start

```sh
npm install
npm start -- --no-open
```

Open the **LAI Gateway** authenticated launch URL printed by the launcher. The default address is `http://127.0.0.1:3080/`.

- **Dashboard** (`/`): live connection status, active execution count, up to five running tasks with elapsed time and links to Runs, and recent events.
- **Runs** (`/runs`): search task, subtask, message, correlation, session, or idempotency IDs and inspect Summary, Turns, and Response tabs. Summary renders the final task document as Markdown; Turns shows chronological input, assistant replies, and tool activity; Response shows the exact persisted orchestrator JSON and MQ metadata.
- **Configuration wizard** (`/setup`, opened from About): connect a broker, select or create a preset, configure queues, and review before applying.
- **Agents → Agent roles / Agent Presets / Skills** and **Connections -> MQ Connection**: manage existing configuration through shared Arco Design forms and dialogs.
- **Connections -> Model Providers** (`/models`): configure provider endpoints, protocols, write-only API keys, and model catalogs.
- **Debug**: enable **Debug menu** in About to show its navigation entry, then inspect raw messages, errors, results, and acknowledgement events inline.
- **About**: actual package and runtime versions in a left-label/right-value list, plus a browser-local Debug menu switch; last in navigation.
- **DSH** (`/dsh/`): native conversations, workspaces, and sessions.

Use the header appearance button to switch light/dark mode and the button beside About to collapse the desktop sidebar. Both choices persist locally. Dark mode uses the default Arco Design palette. The application reuses the LAI Superagent logo.

The first authenticated Dashboard visit in a browser opens the wizard automatically. Later visits open Dashboard; use About to reopen setup. The wizard is hidden from the navigation menu.

New deployments start with MQ processing disabled. Queue topology and broker permissions must be provisioned by the orchestrator or broker administrator.

See [the examples index](examples/README.md) for deployment overlays, protocol messages, business reports, and remote Agent accuracy evaluation cases.

## Configure from the command line

Use [`examples/deployment/deployment.yml`](examples/deployment/deployment.yml) to configure the MQ broker and role-to-queue bindings at startup. The role uses the system-provided IQE Reviewer 6a preset; the deployment file does not redefine its prompt, tools, model, schema or ID. Copy it to an ignored location before adding credentials or editing deployment-specific values:

```sh
mkdir -p .runtime
cp examples/deployment/deployment.yml .runtime/deployment.yml
# Edit .runtime/deployment.yml for your broker and queues.
REVIEWER_DSH_HOME=.runtime/deployment/dsh npm start -- --patch .runtime/deployment.yml --no-open
```

`REVIEWER_DSH_HOME` selects a separate profile, credentials, and session directory. Use a different workspace/state directory in the YAML for each concurrent deployment. The example starts with MQ, processing, and the role disabled. Configure an existing broker account and command/reply queues plus a tool-capable DSH default model (or a preset provider/model), then set those three `enabled` values to `true` to consume tasks. Configure the system preset's model and Output schema through Agent Presets when needed; the deployment file keeps those settings in the system preset. No queues or bindings are created by LAI Gateway.

To choose the file through a shell environment variable:

```sh
export LAI_CONFIG_FILE="$PWD/.runtime/deployment.yml"
REVIEWER_DSH_HOME=.runtime/deployment/dsh npm start -- --patch "$LAI_CONFIG_FILE" --no-open
```

`LAI_CONFIG_FILE` is a shell variable forwarded to `--patch`, not an automatically read application setting. Supply `--patch` before application arguments such as `--no-open`. Multiple `--patch` files are supported in order; later overlays take precedence over earlier overlays and saved profile settings. The `routes` array replaces the lower-layer role array, so include every role the deployment needs. `preset: project:iqe-reviewer-6a` resolves the system project to its instance-local, randomly generated preset ID at runtime. No `agent-presets` override or project-to-ID binding is needed in the deployment file. The system preset remains editable through Agent Presets. Sections overridden by `--patch` cannot be saved from Web settings while the override is active: edit the private YAML and restart, or remove that override to manage the section through Web settings. Never commit its credentials.

Check the composed configuration without starting the Web server or MQ consumers:

```sh
REVIEWER_DSH_HOME=.runtime/deployment/dsh node scripts/start.mjs --patch .runtime/deployment.yml --dump-config
```

The dump can contain credentials from your private file; keep it local.

## Project presets

Fresh clones and plugin installations include **IQE Reviewer 6a** automatically. Its initial name, instructions, 33 optional tools and Gate 6a-specific Output schema live in [`plugins/orchestrator-interpreter/project-presets/`](plugins/orchestrator-interpreter/project-presets/README.md), not application code. It inherits the DSH default model and contains no credentials or active MQ connection.

Agent Presets displays responsive cards with model, required report field and optional tool counts. Its editor uses General, System prompt, Output and Optional tools tabs; schema and tool editing stay inside the same dialog, and Save and apply commits the draft together. System projects have a badge and protected removal. Project presets remain editable but cannot be deleted. First startup generates a random ID or adopts an existing same-name preset; subsequent starts and pulls preserve user edits. See the folder README for adding project definitions.

## Message flow

```text
Configured receive queue
  -> envelope validation, idempotency and TTL checks
  -> independent DSH worker with the complete JSON input
  -> report_result tool validates the preset's Output schema
  -> plugin constructs result metadata
  -> durable SQLite result and audit
  -> configured reply destination with publisher confirmation
  -> input ACK
```

Model chat text is not a submitted result. A missing or invalid report cannot become a successful business result. Duplicate messages reuse the saved result without another model execution.

## Define the result fields

Open **Agent Presets -> Define output schema**. Define a JSON Schema for the business object, or select **Load Review example**, then **Use schema** and **Save and apply**.

The schema controls required fields, types, enums, additional properties, and conditional rules. Each preset can define different fields. The mandatory `report_result` tool is automatically available to MQ workers, independently of optional allowed tools. Validation errors are returned to the model for correction; an accepted report cannot be replaced.

See [Output schemas and report submission](docs/output-schema.md) for a complete example.

## Envelope and reply destination

Use `orchestrator_v4` for the current orchestrator develop contract. Required task, TTL and execution metadata travel in AMQP headers (`x-ci-schema: v4`); the complete body reaches the preset unchanged. Replies use `x-ci-status` and code-generated identity echoes. Select this Reply format explicitly for existing roles; new roles default to v4. See [the v4 protocol](docs/protocol.md#orchestrator-v4-develop) for required headers and error handling.

The existing `orchestrator_v1` adapter accepts and returns two sections:

```json
{
  "orchestrator": {},
  "agent": {}
}
```

These empty objects illustrate the structure only; real metadata is required. The model submits only the business object for `agent`. Code generates the result message ID, timestamp, result type, and configured Result data source; task/subtask/step/attempt/idempotency fields are preserved and command TTL is omitted. The `raw_json` adapter publishes the validated business report without the envelope.

Set **Reply queue** per role to publish directly through the default exchange (`""`), with the queue name as routing key. If blank, the exchange and routing key under Advanced are used exactly as configured. The account must have permission for the selected destination. For direct queue delivery, execution status is carried in AMQP `headers["x-ci-status"]` for v4 or `headers.status` for v1, not in the business JSON.

The reviewed interface document specifies status-bearing exchange routing instead; the direct-queue integration deliberately differs at the transport layer. See [the protocol](docs/protocol.md) before connecting a consumer.

## Project structure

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
examples/                            Command and result JSON examples
docs/                                Setup, schemas, protocol and testing
.runtime/                            Ignored local profiles and runtime artifacts
```

Internal modules are not separately installed plugins. The launcher backs up and migrates legacy profile configuration. Preset IDs are generated and immutable in the editor; display names remain editable. Credentials and runtime files are excluded from Git.

## Install as a plugin

Build from the repository root, then run `npm pack` in `plugins/orchestrator-interpreter`. Add `@lai/orchestrator-interpreter` to the target profile's dependencies and `dsh.profile.bundles`, after the official base and Web bundles. The package provides backend services, authenticated APIs, and the native DSH configuration page. The project launcher additionally supplies the separate Arco Dashboard and `/dsh/` proxy.

Delivery is at least once. Consumers must deduplicate result message IDs. Use one process per state directory; distributed locking is not implemented.

## Validation and documentation

```sh
npm run check
npm run test:integration
```

Real MQ tests are opt-in and use isolated test queues and a local deterministic model, without consuming production model quota. See [testing](docs/testing.md) for the environment variables and setup.

- [Configuration guide](docs/guide.md)
- [Output schemas and report submission](docs/output-schema.md)
- [Orchestrator v1 protocol](docs/protocol.md)
- [Architecture and delivery guarantees](docs/architecture.md)
- [Development and Git rules](AGENTS.md)
- [Changelog](CHANGELOG.md)
- [Reviewed interface contract](https://tcn281zp606c.feishu.cn/wiki/Saw6wTiDdijWBvkmupkcN2T8nMh)

The DSH sidebar includes the original native **LAI Gateway** configuration page. It is separate from the Arco Dashboard and configuration wizard, and both interfaces share authenticated settings APIs. The native client is shipped in the plugin; `app/reviewer-web` remains removed.

## Skills

Open **Agents -> Skills** to create, edit, enable, or remove managed Markdown skills and browse the live DSH catalog. Managed definitions persist with the authenticated, revisioned Agent Preset settings. Built-in and filesystem definitions are read-only in this page; their source files are preserved.

Enable the `skill` tool in an Agent Preset's allowed tools so its MQ workers can discover and load model-invocable skills. Creating a skill does not grant tools automatically. See [the configuration guide](docs/guide.md#skills).

Pages update automatically: runtime views poll every two to four seconds, and configuration lists and catalogs every five seconds. Role and preset configuration polling pauses during editing; unsaved MQ settings retain their original revision for stale-write protection.
