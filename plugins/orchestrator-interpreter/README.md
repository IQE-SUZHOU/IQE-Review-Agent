# LAI Gateway

`@lai/orchestrator-interpreter` is the single installable plugin. Transport, Agent Presets, shared configuration, and message processing are internal modules.

```text
Receive queue -> fixed preset -> report_result -> schema validation
  -> result envelope -> durable storage -> reply destination -> confirmed input ACK
```

The project launcher serves an Arco Design Dashboard, configuration wizard, Agent Presets, Agent Roles, Connections, Debug, and About. Native DSH is available at `/dsh/`. The installable plugin provides backend services, authenticated APIs, and its native DSH configuration page in `client/index.js`. The separate Arco frontend lives in `app/gateway-web`. Each role binds one receive queue to one preset and one reply destination. Model, prompt, optional tools, and Output schema are configured per preset. Agent selection never depends on message content, mode, regular expressions, or field mappings.

## Project presets

The packaged [`project-presets/`](project-presets/README.md) folder supplies IQE Reviewer 6a on fresh installations. Definitions are JSON files; project names, prompts, tools and schemas are not hardcoded in the loader. Initial IDs are random. Existing matching presets are adopted without overwriting their contents. Persistent project bindings preserve edits and prevent deletion through either UI, the settings API, or guided setup. Credentials, roles and broker activation remain instance-local. A role can use `preset: "project:iqe-reviewer-6a"` to reference the system project without duplicating its definition or instance-local ID.

## Report submission

Preset instructions can use modular `promptSections`, assembled with read-only Gateway rules and schema-derived output guidance. Existing `prompt` strings are preserved as Custom instructions. Both configuration interfaces expose sections and preview; Runs retains an immutable per-execution snapshot. See [modular prompts](../../docs/prompt-sections.md).

MQ workers submit their final business object through `report_result`. Its parameters describe the preset's Output schema. Invalid submissions return validation errors for correction. Only accepted reports are returned to the processor; plain assistant text is never parsed as a successful result. Accepted reports are immutable.

Use **Agents -> Agent Presets -> Edit -> Output** to edit JSON Schema. **Load Review example** provides verdict, reason code, requested information, and checks with conditional rules. Other presets can define different business fields. The mandatory report tool is automatically available even when no optional task tools are selected.

The tool is installed for MQ worker execution. Selecting the same preset in an ordinary chat does not itself create a report collector or publish a message.

## Result envelopes and delivery

`orchestrator_v4` implements the current orchestrator develop wire contract: task metadata arrives in required AMQP headers with `x-ci-schema: v4`; the complete two-part body reaches the preset unchanged. Code generates result echoes and `x-ci-status` / error headers, retaining direct queue delivery and immutable durable replay. New roles default to v4; explicitly select it for existing orchestrator roles. See [the v4 protocol](../../docs/protocol.md#orchestrator-v4-develop).

The existing `orchestrator_v1` accepts and returns `{orchestrator, agent}`. The preset receives the entire input JSON. The plugin places the accepted report in `agent`, creates the message ID and timestamp, sets the configured Result data source, preserves task context, and omits command TTL. `raw_json` publishes the accepted report object without this wrapper.

Set **Reply queue** to publish through the default exchange (`""`) using that queue name as the routing key. Leave it blank to use Advanced exchange/routing settings. Direct queue consumers must read execution status from AMQP `headers["x-ci-status"]` for v4 or `headers.status` for v1. This differs from the reviewed contract's status-bearing result routing key.

Results are committed to SQLite before persistent, mandatory publishing. The broker must confirm delivery without a mandatory return before the input is acknowledged. Duplicate messages reuse saved results. Broker topology belongs to the orchestrator or administrator.

## Configuration and documentation

Settings and Debug endpoints use DSH local authentication. Configuration revisions prevent stale updates; blank secret fields preserve stored credentials. Legacy profile configuration is migrated with a backup. Runtime data remains outside the package.

- [Configuration guide](../../docs/guide.md)
- [Output schema guide](../../docs/output-schema.md)
- [Protocol](../../docs/protocol.md)
- [Delivery guarantees](../../docs/architecture.md)
- [Testing](../../docs/testing.md)

The DSH sidebar includes the original native **LAI Gateway** configuration page. It is separate from the Arco Dashboard and configuration wizard, and both interfaces share authenticated settings APIs. The native client is shipped in the plugin; `app/reviewer-web` remains removed.

The Arco **Runs** page links persisted MQ task identifiers to DSH sessions. Its **Summary** tab renders the final model document after the task ends as Markdown, including tables, lists, and code blocks. It excludes earlier turns, reasoning, and tool calls; it never substitutes for an accepted `report_result`. **Turns** displays read-only conversation history grouped by real DSH turns, with collapsible status/count headers and compact event previews. **Response** reads the exact persisted orchestrator JSON for this execution, with separate MQ metadata; persistence does not imply confirmed delivery. Raw HTML and automatic remote image loading are disabled in Markdown. Missing model text or responses are shown explicitly rather than synthesized. The authenticated `/gateway-api/run-history` response includes a nullable `response` outbound record, even for expired runs without sessions. Execution traces survive restarts, and cached result replay keeps the original session link. Existing result links are indexed during the additive database upgrade.

## Managed skills

**Agents -> Skills** manages instance-local Markdown definitions and previews the DSH registry. Internal `src/presets/skills.ts` uses public `skills.register/list/get` APIs and releases owned registrations on disable, removal, or disposal. Definitions are persisted in the `agent-presets` settings document alongside presets, with revision protection and provider-name collision checks. No installed framework or external skill files are edited.

MQ presets must explicitly allow the `skill` tool. Catalog and content reads are authenticated at `/presets-api/skills` and `/presets-api/skill?name=<name>`. Registry discovery uses an idle standard Agent scope in the launcher workspace without creating a conversation or calling a model; model execution uses the worker's own workspace context.

## Provider settings

The Arco **Connections -> Model Providers** page uses `src/shared/model-providers.ts` to expose authenticated provider directory, edit, and discovery APIs. DSH owns provider validation and live updates. API keys are stored separately through public credential APIs and never returned by these endpoints; blank inputs preserve existing authentication. The editor preserves unrelated provider fields and uses namespace revisions to reject stale writes.

- `GET /gateway-api/model-providers`: provider form metadata and credential presence.
- `POST /gateway-api/model-provider`: configure an installed provider or add a custom pi-ai route.
- `POST /gateway-api/model-provider/discover`: interrogate draft model metadata without inference.

The Arco Dashboard polls the authenticated dashboard API every four seconds and shows the persisted running-task count plus up to five active executions. Completed, failed and interrupted records remain in Runs history. Selecting an active task opens its existing read-only session history without resuming the Agent.

Pages update automatically: runtime views poll every two to four seconds, and configuration lists and catalogs every five seconds. Role and preset configuration polling pauses during editing; unsaved MQ settings retain their original revision for stale-write protection.

## Install in an existing DSH profile


Build from the repository root, then run `npm pack` in `plugins/orchestrator-interpreter`. Add `@lai/orchestrator-interpreter` to the target profile's dependencies and `dsh.profile.bundles`, after the official base and Web bundles. The package provides backend services, authenticated APIs, and the native DSH configuration page. The project launcher additionally supplies the separate Arco Dashboard and `/dsh/` proxy.

Delivery is at least once. Consumers must deduplicate result message IDs. Use one process per state directory; distributed locking is not implemented.
