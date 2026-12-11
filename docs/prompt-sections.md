# Modular preset prompts and execution snapshots

Each Agent Preset can store editable business instructions in `promptSections`. Gateway assembles these with its read-only execution rules, schema-derived output guidance, and mandatory reporting contract. A saved preset also owns its model choice, tool allowlist, and Output schema.

## Assembly order

| Section | Owner | Purpose |
| --- | --- | --- |
| `runtime/shared` | Gateway, read-only | Treat incoming JSON as task data; preserve role boundaries and distinguish evidence from assumptions. |
| `role/identity` | Preset | Role and responsibilities. |
| `role/boundaries` | Preset | Work the role owns and work it delegates or excludes. |
| `role/custom` | Preset | Existing single-string instructions, preserved verbatim. |
| `review/procedure` | Preset | Steps for reviewing the supplied information. |
| `review/checks` | Preset | Business meaning and scope of individual checks. |
| `review/decisions` | Preset | Evidence-based decision rules. |
| `tools/guidance` | Preset | How the role should use its allowed tools. |
| `output/contract` | Generated, read-only | Required and declared top-level fields from the current Output schema, with a reference to the authoritative tool parameter schema. |
| `runtime/reporting` | Gateway, read-only | Submit through `report_result`, correct invalid reports, stop after acceptance, and leave protocol construction to code. |

Empty business sections are omitted. Text is joined in the order above, with Markdown headings and blank lines. Literal template-like text such as `{{value}}` is preserved without interpolation. DSH still supplies its own framework and tool instructions; Gateway does not replace those with a complete custom prompt.

The Output JSON Schema remains the source of truth for field types, enums, references, and conditional validation. The generated section does not maintain a second handwritten schema. Prompt instructions do not grant tools: the code-enforced allowlist and mandatory report tool remain separate.

## Editing and preview

Open **Agents -> Agent Presets -> Edit -> System prompt**. Select a business section and edit its text. Choose a project definition to restore individual sections, or select **Adopt project prompt defaults** to replace only the draft's business sections. Model, tools, and Output schema are preserved by that action. Nothing is saved until **Save and apply**.

**Gateway rules** shows the read-only shared and reporting text. **Assembled prompt preview** shows the current valid draft, section sources, character count, and content revision. Editing the Output schema updates the generated output guidance in that preview. The native DSH configuration page uses the same prompt defaults and preview APIs.

## Existing presets and packaged defaults

Existing presets without `promptSections` retain their `prompt` string. It becomes the literal `role/custom` contribution during assembly. Opening the editor does not rewrite it; editing a section saves the modular representation with an empty legacy `prompt`.

A preset cannot have both nonempty `prompt` and `promptSections`. Unknown section names and attempts to override Gateway-owned sections are rejected. Business sections have a combined 64,000-character limit.

The [packaged Reviewer 6a definition](../plugins/orchestrator-interpreter/project-presets/iqe-reviewer-6a.json) uses modular sections on new installations. The unchanged shipped legacy Reviewer 6a prompt migrates automatically to the packaged sections on startup. Its identity, model, tools, and Output schema remain unchanged. Customized legacy prompts remain intact as Custom instructions; use **Adopt project prompt defaults** explicitly to replace those instructions.

## Task version boundary

At execution start, the worker resolves and clones the preset, assembles its Gateway instructions, and creates an independent report collector with that Output schema. It restricts optional tools to the captured allowlist and selects the configured model. The first request's resolved model selection is pinned for subsequent steps.

A settings revision identifies the saved configuration revision. A SHA-256 content revision identifies the preset and assembled Gateway sections, including schema, tool list, and model configuration. Equivalent schema property ordering leaves that content revision unchanged. A single preset snapshot is captured for each execution; later settings changes apply to later executions rather than replacing the in-flight instructions or report collector.

The worker uses the public DSH `system-prompt/assemble` waterfall to substitute the captured business prompt into the persona contribution. It preserves the surrounding framework instructions and records the rendered system prompt at the first model-request assembly.

## Runs prompt history

The **Prompt** tab in Runs shows:

- Gateway instructions and their source sections/content revision.
- Preset settings revision and capture time.
- The rendered system prompt captured at the first model request.
- The captured preset, Output schema, tool allowlist, and resolved model selection.

Snapshots are stored separately from task identifiers and report results in `run_prompts` in the existing state database. Writes are insert-only per execution ID. Old runs and failures before prompt assembly show an explicit missing-snapshot state; no historical prompt is reconstructed from current settings. Later framework runtime context may differ from the first captured assembly.

## Authenticated APIs

| Endpoint | Method | Behavior |
| --- | --- | --- |
| `/presets-api/prompt-defaults` | GET | Business section descriptors, read-only Gateway rules, and packaged project prompt defaults. |
| `/presets-api/prompt-preview` | POST | Validate a preset draft and return its assembled Gateway prompt, sources, length, and content revision without saving or executing a model. |
| `/gateway-api/run-prompt?id=<run-id>` | GET | Return the immutable snapshot for an indexed run, or `null` when no snapshot was captured. |

Preview uses the existing authenticated write-request checks, including `x-iqe-config: 1`. Settings saves retain revision conflict protection. Task JSON remains a separate user message; transport headers, IDs, TTL, publishing, and input acknowledgement remain code-owned.
