# Configuration guide

Run `npm start -- --no-open` to launch the isolated `iqe-reviewer` profile. Use `--port 3083` to select another port. Open the authenticated **LAI Gateway** launch URL. Dashboard is `/`, the configuration wizard is `/setup`, and native DSH is `/dsh/`.

The wizard guides you through the broker, Agent Preset, queues, and final review. It preserves existing entries and blank credentials. Activation checks the existing receive queue; saving as disabled skips connection checks. Shared broker changes affect existing roles. Stale revisions are rejected rather than overwriting newer edits.

Use `--public-url https://gateway.example.com` to advertise a public origin. Keep the URL at the origin root; the launcher mounts DSH automatically. For built-in HTTPS, pass both `--tls-cert` and `--tls-key`. The DSH backend listens only on a private loopback port.

The **LAI Gateway** entry in the DSH sidebar opens the original native tabbed configuration page. The Arco Dashboard and wizard are separate interfaces; settings saved in either use the same backend. Reload a section to pick up changes from the other interface; stale saves are rejected.

## MQ Transport

Configure the shared broker host, port, vhost, username, password, and TLS. Enter the host without a protocol prefix. The default vhost is `ci`. TLS commonly uses port 5671 and system certificate verification.

The plugin consumes existing queues and never creates exchanges, queues, or bindings. The orchestrator or broker administrator owns topology, permissions, and dead-letter policies.

## Agent Presets

Use **Add preset** above the preset list. Create a preset with an automatically generated, immutable ID and editable display name. Use **Configure model** to choose the provider, model, and reasoning effort in one dialog. Refresh the upstream model list there; Cancel leaves the preset draft unchanged, while Use selection updates it until Save and apply. Configure the prompt and select allowed tools in the grouped dialog. Blank provider/model inherits the deployment default.

The preset receives the complete JSON input. Define an Output schema and instruct the model to submit the business object through `report_result`; the plugin creates the result envelope when `orchestrator_v1` is selected. The schema dialog includes a Review example. See [Output schemas and report submission](output-schema.md) for field rules, sample submissions, and failure behavior. Plain chat JSON is not accepted as a completed report. Model credentials and broker settings are not included in the task input.

## Agent Roles

Use **Add agent role** above the role list. Each role configures one receive queue, one fixed preset, and its reply destination. Different roles must have independent receive queues.

The badge beside each role name reflects the live MQ subscription and refreshes every two seconds. Ready means the broker connection and receive queue subscription are active, not merely that configuration was accepted. Disabled, MQ disabled, Connecting, Reconnecting, Disconnected, and Configuration error indicate other runtime states. Unsaved indicates a draft that has not been applied. Reply publication is confirmed separately when a result is sent. Status polling does not overwrite form edits.

- **Reply queue**: publish directly through the default exchange to this configurable queue.
- **Result data source**: the actual reporting stage, such as `review`, `gate1`, `gate3`, or `triage`; this replaces the previous producer in the outgoing metadata.
- **Advanced**: concurrency, optional role-specific credentials, reply adapter, and exchange/routing key when Reply queue is blank.

Choose `orchestrator_v1` for the `{orchestrator, agent}` contract, or `raw_json` for unchanged JSON responses. Debug mode only relaxes extra incoming envelope fields; required identity and TTL metadata remain validated.

Direct queue consumers must read the AMQP `status` header for execution status. This is deliberately different from the reviewed document's status-bearing exchange routing. See [the protocol](protocol.md) for the exact contract.

## Debug, About, and runtime data

Debug is an inline page with raw message data and formatted events. About is last in navigation and reads the actual package version.

Runtime profiles, credentials, sessions, workspaces, results, and audits are stored under ignored `.runtime/`. `REVIEWER_DSH_HOME` overrides the DSH home. Settings updates use revision checks; blank secret inputs preserve existing credentials. Do not share a state directory between processes.
