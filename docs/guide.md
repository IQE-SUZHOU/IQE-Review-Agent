# Configuration guide

Run `npm start -- --no-open` to launch the isolated `iqe-reviewer` profile. Use `--port 3083` to select another port. Open the authenticated **LAI Gateway** launch URL. Dashboard is `/`, the configuration wizard is `/setup`, and native DSH is `/dsh/`.

On the first authenticated Dashboard visit in a browser, the wizard opens automatically. This is remembered in local browser storage; subsequent visits keep the wizard hidden from navigation. Open it again from **About -> Open configuration wizard**. Explicit run and configuration deep links are preserved, and **Back to Dashboard** exits setup without saving.

The wizard guides you through the broker, Agent Preset, queues, and final review. It preserves existing entries and blank credentials. Activation checks the existing receive queue; saving as disabled skips connection checks. Shared broker changes affect existing roles. Stale revisions are rejected rather than overwriting newer edits.

Use `--public-url https://gateway.example.com` to advertise a public origin. Keep the URL at the origin root; the launcher mounts DSH automatically. For built-in HTTPS, pass both `--tls-cert` and `--tls-key`. The DSH backend listens only on a private loopback port.

The **LAI Gateway** entry in the DSH sidebar opens the original native tabbed configuration page. The Arco Dashboard and wizard are separate interfaces; settings saved in either use the same backend. Arco pages update automatically while preserving unsaved edits; stale saves are rejected.

## Configure from the command line

Use [`examples/deployment/deployment.yml`](../examples/deployment/deployment.yml) to configure the MQ broker and role-to-queue bindings at startup. The role uses the system-provided IQE Reviewer 6a preset; the deployment file does not redefine its prompt, tools, model, schema or ID. Copy it to an ignored location before adding credentials or editing deployment-specific values:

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


## MQ Transport

Open **Connections -> MQ Connection** in the Arco application.

Configure the shared broker host, port, vhost, username, password, and TLS. Enter the host without a protocol prefix. The default vhost is `ci`. TLS commonly uses port 5671 and system certificate verification.

The plugin consumes existing queues and never creates exchanges, queues, or bindings. The orchestrator or broker administrator owns topology, permissions, and dead-letter policies.

## Agent Presets

Open **Agents -> Agent Presets** in the Arco navigation.

Use **Add preset** above the preset cards, or **Edit** on an existing card. Preset IDs are generated and immutable; display names are editable. The same editor contains **General** (name, description, provider, model, reasoning effort), **System prompt**, **Output**, and **Optional tools** tabs. System prompt groups editable business sections and provides read-only Gateway rules, project-default restoration, and a live assembled preview. Legacy text stays in Custom instructions until edited. See [modular prompts and snapshots](prompt-sections.md). Model catalogs update automatically. Blank provider/model inherits the DSH default. **Save and apply** commits the draft; **Cancel** leaves the saved configuration unchanged.

The preset receives the complete JSON input. Define an Output schema and instruct the model to submit the business object through `report_result`; the plugin creates the result envelope when `orchestrator_v4` or `orchestrator_v1` is selected. The Output tab includes a Review example. See [Output schemas and report submission](output-schema.md) for field rules, sample submissions, and failure behavior. Plain chat JSON is not accepted as a completed report. Model credentials and broker settings are not included in the task input.

## Agent Roles

Open **Agents -> Agent roles** in the Arco navigation.

Use **Add agent role** above the role list. Each role configures one receive queue, one fixed preset, and its reply destination. Different roles must have independent receive queues.

The badge beside each role name reflects the live MQ subscription and refreshes every two seconds. Ready means the broker connection and receive queue subscription are active, not merely that configuration was accepted. Disabled, MQ disabled, Connecting, Reconnecting, Disconnected, and Configuration error indicate other runtime states. Unsaved indicates a draft that has not been applied. Reply publication is confirmed separately when a result is sent. Status polling does not overwrite form edits.

- **Reply queue**: publish directly through the default exchange to this configurable queue.
- **Result data source**: the actual reporting stage, such as `review`, `gate1`, `gate3`, or `triage`; this replaces the previous producer in the outgoing metadata.
- **Advanced**: concurrency, optional role-specific credentials, reply adapter, and exchange/routing key when Reply queue is blank.

Choose `orchestrator_v4` for the current orchestrator develop contract (required v4 headers and unchanged two-part body); existing roles must switch explicitly. See [v4 metadata and reply fields](protocol.md#orchestrator-v4-develop). Choose `orchestrator_v1` for the `{orchestrator, agent}` contract, or `raw_json` for unchanged JSON responses. Debug mode only relaxes extra incoming envelope fields; required identity and TTL metadata remain validated.

Direct queue consumers must read AMQP `x-ci-status` for v4 or `status` for v1 execution status. This is deliberately different from the reviewed document's status-bearing exchange routing. See [the protocol](protocol.md) for the exact contract.

## Debug, About, and runtime data

Debug is an inline page with raw message data and formatted events. About is last in navigation and reads the actual package version.

Runtime profiles, credentials, sessions, workspaces, results, and audits are stored under ignored `.runtime/`. `REVIEWER_DSH_HOME` overrides the DSH home. Settings updates use revision checks; blank secret inputs preserve existing credentials. Do not share a state directory between processes.

## Runs and conversation history

Open **Runs** (`/runs`) in the Arco application. Search task IDs, subtask IDs, step IDs, message IDs, correlation IDs, idempotency keys, session IDs, role names, or preset IDs. Select an execution to see its identifiers and four rounded tabs: **Prompt** shows the immutable instruction/schema/tool snapshot and first request assembly; **Summary** renders the final task Markdown document, **Response** shows the exact persisted orchestrator JSON and MQ metadata, and **Turns** shows its chronological conversation: input, assistant replies, and expandable tool arguments/results. Turns are grouped into collapsible sections with their real end status and visible event count. The first turn and active turn open by default; manual expansion choices survive live refresh. Each event shows a compact preview and timestamp; expand it to read the complete message or formatted JSON. No DAG is used.

The list and newest history refresh automatically. Use **Load earlier messages** for older pages. A selected run has a shareable `/runs?run=<run-id>` URL; authentication is still required. History is read passively through the DSH session controller and never resumes a model. A missing or removed session is reported explicitly.

Runs are retained in the configured state directory alongside results. Changing that directory selects a different run index. Completed historical results are indexed on the first upgrade without replaying commands; unavailable historical preset/queue metadata is not invented, and their timestamps reflect result persistence. Newly received commands record a run before execution, including interrupted attempts. Duplicate deliveries reuse the original saved session instead of creating a new execution. Expired commands that never execute have no session.

Run status describes execution, not confirmed MQ delivery. Publisher confirmation and input ACK events remain in Debug. About is pinned to the navigation footer, including collapsed and mobile navigation. The desktop sidebar collapse button sits beside About; when collapsed it remains below the About icon.

## Skills

Open **Agents -> Skills**. The Managed skills section owns instance-local definitions: a unique lowercase kebab-case name, routing description, Markdown instructions, enable switch, and model/user invocation controls. Use **Add skill**, then **Save skill**; edit an existing row to change its instructions. Names are fixed after creation. Disabling or removing a managed entry unregisters it without deleting files. Instructions already loaded into a conversation remain in its history.

The available DSH catalog is read-only and shows source, provider, invocation controls, and full instruction previews for the launcher workspace and a temporary idle Agent scope. Project-specific session directories may discover additional skills. Managed entries cannot overwrite an existing skill from another provider. Discovery failures are displayed and discovery retries automatically.

For MQ use, open **Agents -> Agent Presets -> Edit -> Optional tools** and allow `skill`. The mandatory `report_result` tool remains independent. Skills are instructions, not executable tool grants, and managed Markdown bodies have no implicit filesystem resource directory.

Saving uses the revision captured when the editor opens. Concurrent edits return a conflict instead of replacing newer settings. Preset edits and the configuration wizard preserve managed skill definitions. Runtime definitions are stored in the ignored profile; never commit credentials or private instructions.

## Model Providers

Open **Connections -> Model Providers** (`/models`). Use **Add provider** to select an installed provider or create a custom API route. Custom routes require a unique lowercase hyphenated ID, HTTP(S) endpoint, protocol, and explicit model IDs. Existing provider IDs remain unchanged. Installed provider catalogs can be inherited; optional model names, token capacities, and image input can also be configured. **Discover models** interrogates the endpoint or its DSH catalog without running inference.

The built-in DeepSeek provider uses the Messages API, with `https://api.deepseek.com/anthropic` as its official endpoint. Configure a separate custom provider for an OpenAI-compatible DeepSeek gateway. Other installed providers retain their native authentication and protocol defaults unless explicitly changed.

API keys are write-only, stored through DSH credentials rather than in the profile or browser storage. A blank field preserves existing authentication. A supplied key gets a dedicated reference for the edited provider, leaving shared environment references unchanged. If saving settings fails, the new credential reference is cleaned up. Source headers and advanced per-model capabilities are retained when editing the supported form fields. Nonempty model-overrides configurations require keeping their catalog or editing the overrides through DSH.

Editors capture the provider namespace revision. A conflict requires closing and reopening the editor rather than overwriting newer settings. Provider edits use the public DSH settings API and take effect live. In an Agent Preset, refresh the model catalog to select newly configured providers and models. The application does not change the deployment default model automatically.

## Repository project presets

IQE Reviewer 6a is provided by the plugin's `project-presets/iqe-reviewer-6a.json`. It appears automatically in new profiles and plugin installations with DSH default model inheritance, the existing 33 optional tools, and the Gate 6a-specific Output schema. Project presets can be edited but cannot be removed; ordinary presets keep their existing removal behavior. A random preset ID and protected project binding are persisted once. Existing same-name presets are adopted unchanged, and later pulls do not overwrite local edits. No broker credentials or enabled MQ roles are seeded. See [project definition files](../plugins/orchestrator-interpreter/project-presets/README.md).

Deployment roles may set `preset: "project:iqe-reviewer-6a"` to use the system preset. The reference is resolved to its actual ID before execution; no prompt, tools, Output schema or generated ID belongs in `deployment.yml`. The system project remains editable in Agent Presets because the deployment overlay does not replace that section. Unknown project references fail rather than selecting another preset.

## Appearance and automatic updates

Use the header appearance button for light/dark mode and the button beside About to collapse the desktop sidebar. Both choices persist in this browser. About stays pinned to the navigation footer on desktop and mobile. The shell uses Arco Design and the LAI Superagent logo.

Runtime views update every two to four seconds; configuration lists and catalogs update every five seconds. The green auto-refresh indicator breathes while automatic updates are enabled. Role and preset configuration polling pauses during editing, and unsaved MQ settings retain their original revision.
