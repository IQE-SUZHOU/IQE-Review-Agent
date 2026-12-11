# Changelog

## 0.10.5 - 2026-12-11

- Automatically migrate the unchanged legacy Reviewer 6a prompt to modular sections while preserving customized prompts and all other preset settings.

- Add modular preset prompt sections, authenticated assembly previews, project-default restoration, and immutable per-run prompt/schema/tool snapshots. Update packaged Reviewer 6a defaults while preserving saved legacy prompts.

- Add a Simplified Chinese README with localized diagrams and links between both language versions.

- Present task and result exchange as a participant sequence diagram in the README and architecture guide.

- Reorganize the README around LAI Gateway and the built-in IQE Reviewer 6a, add capability and task-flow diagrams, and consolidate configuration, Reviewer design, and plugin installation guides.
- Remove horizontal scrollbars from the sidebar navigation and footer menu, including the collapsed icon rail.

- Use rounded pill tabs for Summary, Turns, and Response inside Runs details.

- Split Runs details into Summary, Turns, and Response tabs. Render one final task Markdown document separately from tool activity and expose the exact persisted orchestrator JSON and MQ metadata for each execution.

## 0.10.4 - 2026-12-11

- Rename the Settings navigation group to Connections and use a link icon.

- Show a gently breathing, softly glowing green automatic-update indicator in page headers that respects reduced-motion preferences, with amber states for paused editing and automatic retries.
- Replace page and model-catalog refresh buttons with automatic updates while preserving unsaved settings and editor revisions.

- Use distinct branch, document and cloud icons for Agent roles, Agent Presets and Model Providers.
- Label the shared broker settings page and navigation entry MQ Connection.
- Show the real active execution count and up to five running tasks on Dashboard, with elapsed time and links to existing Runs history.
- Add eight synthetic remote Gate 6a accuracy evaluation cases with separate inputs and expected judgments; organize deployment, v1 protocol, report and evaluation examples into documented directories.

## 0.10.3 - 2026-12-10

- Split preset editing into General, System prompt, Output, and Optional tools tabs within the same dialog, retaining drafts and blocking save/next for invalid schema JSON.
- Display Agent Presets as responsive cards with system badges, model and report/tool counts, and existing edit/removal protections.
- Show About instance information as a list with left-aligned labels and right-aligned values, including wrapping for long values.
- Hide the Arco Debug navigation entry by default and add an About switch that persists per browser and updates desktop and mobile menus together. The switch controls navigation visibility without changing MQ validation or processing settings.

## 0.10.2 - 2026-12-10

- Add a preset-specific Gate 6a report schema with four structured checks, optional evidence references, and consistent approve/needs_info/reject decisions.
- Align the IQE Reviewer 6a default prompt with the pipeline PPT Fix Validation responsibilities and require accepted report_result submission for every decision.
- Let roles reference system project presets with `project:<key>`, resolving to the existing instance-local ID before execution and during guided setup validation.
- Load the IQE project's declared DSH standard base composition through public APIs so its 33 allowed tools are available on fresh installations.
- Make the deployment example use the system IQE Reviewer 6a definition without a custom prompt, tool list, schema or fixed ID; preserve Web editing of the system preset.

## 0.10.1 - 2026-12-10

- Ship IQE Reviewer 6a as an editable JSON definition in the packaged project-presets folder, with DSH default model inheritance, 33 optional tools and the existing open object Output schema.
- Seed random project preset IDs once, adopt existing same-name presets unchanged, preserve user edits, and prevent fixed project deletion through both interfaces, the settings API and guided setup.
- Keep credentials, MQ roles and broker activation outside shared project defaults.

## 0.10.0 - 2026-12-10

- Add the explicit orchestrator_v4 adapter for the orchestrator develop wire contract: metadata and execution controls in AMQP headers, two-part JSON bodies, and code-owned result echoes.
- Validate required headers and body/header identity before execution, preserve complete preset input, and persist immutable v4 replies for replay across restarts.
- Offer v4 in both configuration interfaces and select it for new roles. Existing v1 and raw JSON roles retain their configured protocol; switch existing orchestrator roles to v4 explicitly.

## 0.9.1 - 2026-12-08

- Shorten the connection submenu label to Connection.

## 0.9.0 - 2026-12-08

- Group Connection settings and Model Providers under the Settings submenu.
- Add provider configuration for custom APIs and installed providers, with protocol, endpoint, model discovery, token limits, and image-input settings.
- Store API keys through the DSH credential service, preserve blank keys and advanced profile fields, and reject stale updates.
- Make saved providers available to the existing Agent Preset model catalog.

## 0.8.0 - 2026-12-08

- Add Agents -> Skills with managed Markdown creation, editing, enable/disable, removal, and read-only DSH catalog previews.
- Persist skill definitions with revisioned preset settings and register them through public DSH APIs.
- Reject provider-name collisions and preserve skills across preset edits and guided setup.
- Keep skill loader permissions explicit in each Agent Preset.
- Keep skill descriptions on one line and show full text in hover/focus tooltips.

## 0.7.5 - 2026-12-08

- Move the sidebar collapse control beside About in the navigation footer.
- Remove the desktop header toggle and Agent workspace label.

## 0.7.4 - 2026-12-08

- Hide the configuration wizard from navigation and open it from About.
- Automatically show setup on the first authenticated Dashboard visit in each browser, then remember that it was shown.
- Preserve explicit deep links and allow returning to Dashboard without completing setup.

## 0.7.3 - 2026-12-08

- Group Agent roles and Agent Presets under the Agents submenu on desktop and mobile.
- Open the active agent section automatically and retain compact sidebar popup navigation.

## 0.7.2 - 2026-12-08

- Restore the default Arco Design dark palette and remove custom surface color overrides.
- Preserve light/dark switching and grouped conversation history.

## 0.7.1 - 2026-12-08

- Use a pure black canvas and near-black surfaces, with blue reserved for navigation selection and actions.
- Group Runs conversation history into collapsible turns with real execution outcomes and event counts.
- Show compact event previews and timestamps with expandable full message/tool content.
- Merge older history pages into existing turns while preserving failed, interrupted, and partial turns.

## 0.7.0 - 2026-12-07

- Add searchable MQ execution runs with durable task, subtask, message, and session links.
- Show chronological conversation history with expandable tool activity, older-message pagination, and live refresh.
- Index existing saved result sessions without replaying messages; retain interrupted attempts and original sessions for cached results.
- Pin About to the bottom of navigation and correct brand text contrast in dark mode.
- Separate layout, router, and page modules; fix the navbar while scrolling only the page content.

## 0.6.3 - 2026-12-07

- Display LAI Gateway as the sole application name in the brand, logo accessibility label, and tooltip.
- Center collapsed navigation icons in consistent 40px buttons and show text-only tooltips.

## 0.6.2 - 2026-12-07

- Add persistent light/dark appearance and collapsible desktop navigation to the Arco application.
- Reuse the LAI Superagent logo in the sidebar, sign-in page, and favicon.
- Preserve mobile drawer navigation and the separate native DSH configuration page.

## 0.6.1 - 2026-12-07

- Restore the original DSH-native LAI Gateway configuration page and sidebar entry.
- Keep the Arco Dashboard and wizard separate, with shared backend settings and no retired Reviewer Web directory.

## 0.6.0 - 2026-12-07

- Add an Arco Design Dashboard and four-step configuration wizard using shared components.
- Add role and preset editors, connection checks, inline diagnostics, and version information.
- Validate setup revisions and restore owned settings on failure without overwriting concurrent edits.
- Serve native DSH under `/dsh/` through authenticated HTTP and WebSocket proxying.
- Remove the retired Reviewer Web client and its plugin client entry.

Breaking change: the root URL now opens LAI Gateway. Use `/dsh/` for native DSH; standalone plugin installation supplies backend APIs rather than the retired sidebar client.

## 0.5.3 - 2026-12-07

- Rename the user-facing plugin to LAI Gateway across the sidebar, configuration page, About information, and current documentation.
- Preserve internal package names and saved configuration identifiers.

## 0.5.2 - 2026-12-07

- Move provider, model, reasoning effort, and model catalog refresh into one modal with a compact preset summary.
- Keep model changes local to the dialog until Use selection; Cancel discards them.

## 0.5.1 - 2026-12-07

- Show live MQ readiness beside each role name and move Add role / Add preset above their lists.
- Document schema configuration, tool submission, current integration commands, and development invariants.
- Add the mandatory report_result tool and per-Preset Output schemas with a Review example and conditional field validation.
- Replace the legacy Reviewer envelope with the reviewed `{orchestrator, agent}` contract.
- Generate result ULIDs and timestamps in code, preserve task context, and configure the result producer per role.
- Accept opaque business objects, optional subtask/step fields, and empty initial data sources.
- Retain direct reply queues and carry execution status in AMQP headers.
- Remove obsolete Reviewer schemas and update protocol examples.

Breaking change: `orchestrator_v1` now requires the two-section envelope; old flat `payload` messages are not accepted. Use new idempotency keys for the new contract.

## 0.4.0 - 2026-12-02

- Add configurable direct reply queues per role using the default exchange.
- Keep exchange-based replies available under Advanced when no reply queue is set.

## 0.3.0 - 2026-12-02

Initial repository snapshot of the unified LAI Message Processor.

- Consolidate MQ transport, Agent Presets, shared settings, and message processing into one plugin.
- Bind each role to a receive queue, a fixed preset, and a configurable reply exchange and routing key.
- Support role-specific credentials, concurrency, validated `orchestrator_v1` envelopes, and unchanged `raw_json` results.
- Preserve durable result caching, idempotency, and acknowledgement after confirmed result delivery.
- Provide model selection, immutable generated preset IDs, and grouped tool selection.
- Provide English configuration tabs, inline Debug events, and About version information.
- Preserve existing local configuration through backed-up profile migration.
- Define project language, development, documentation, Git history, and versioning rules in `AGENTS.md`.
