# Project presets

Store each repository-provided project in one JSON file in this directory. The filename (without `.json`) is its stable project key; use lowercase words separated by hyphens. JSON contains the editable preset definition, without a preset ID, credentials, broker settings, or runtime data.

`iqe-reviewer-6a.json` provides **IQE Reviewer 6a** with the existing 33 optional tools and its own Gate 6a Output schema. Blank provider/model inherit the DSH default. The preset must submit business reports through `report_result`.

On first load, the plugin generates a random preset ID and persists the project-to-preset binding in authenticated profile settings. An existing unbound preset with the same display name is adopted without changing its contents. Later starts and Git pulls preserve the saved name, prompt, tools, model and Output schema. The JSON definition supplies initial values, rather than overriding user edits on every start.

Project presets are editable but cannot be deleted or have their IDs replaced through either configuration interface, the settings API, or guided setup. Ordinary user-created presets retain their existing removal behavior. This directory is included in the installable plugin, so fresh clones and plugin installations both receive the project preset without copying local profiles. No MQ role or broker connection is enabled automatically.

Roles can reference a system project with `preset: "project:iqe-reviewer-6a"`. The catalog resolves the project key to the persisted random preset ID before execution; role settings retain the project reference. Missing projects fail explicitly. Direct preset IDs remain supported. Deployment files need only MQ and role settings; do not duplicate the system definition or its generated ID.

A definition can set `basePreset` to a DSH preset ID. IQE Reviewer 6a uses `standard` so its declared optional tools have their DSH components loaded. The managed definition uses the public preset document API and replaces the base persona instructions with its own prompt; the worker still restricts optional tools to the saved allowlist, and mandatory report submission stays separate.

The IQE Reviewer 6a `promptSections` define role identity, boundaries, review procedure, checks, decisions, and tool guidance; its legacy `prompt` is empty. Gateway provides shared execution and mandatory reporting rules, and generates output guidance from `outputSchema`. Existing saved prompts are retained; users can explicitly adopt project prompt defaults in the editor. See [modular prompts](../../../docs/prompt-sections.md).

The IQE Reviewer 6a prompt follows the original project requirements for the Fix Validation gate: review the fix, test results and evidence; assess regression risk; approve the fix or return it for rework. It separates 4a remediation from 5a verification and 6a review, with evidence-gap decisions and business fields following the existing Gateway report contract. Every decision must be submitted through `report_result`, with acceptance confirmed before completion. Updating the file changes defaults for fresh profiles; existing saved prompts remain editable and are not overwritten automatically.

## Gate 6a report contract

The preset's `outputSchema` requires `verdict`, `reason_code`, `requested_info`, and `checks`. Optional `notes` and `rubric_version` are allowed; other top-level fields, including transport identifiers and wrappers, are rejected.

`checks` requires exactly `patch_traceability`, `original_failure_resolution`, `regression_coverage`, and `evidence_consistency`. Every check requires `status` (`pass`, `fail`, `missing`, or `not_applicable`) and a nonblank `reason`. `evidence_refs` is optional. The original failure check includes the validity of Agent 5a verification; regression coverage is Gate 6a's independent judgment.

- `approve`: `reason_code` is `ok`, `requested_info` is empty, original failure resolution passes, and every other check is pass or justified not_applicable.
- `needs_info`: `reason_code` is not `ok`, at least one check is missing, and requested_info contains specific nonblank requests.
- `reject`: `reason_code` is not `ok`, at least one check fails, and requested_info is empty.

Reason codes remain extensible machine-readable strings; the schema does not invent a closed business-code inventory. Worker errors and timeouts use transport error headers, not a fabricated business rejection. See the [needs_info business report example](../../../examples/reports/gate6a.report.json). Submit that business object directly to `report_result`; code adds the protocol wrapper. Invalid submissions remain unaccepted and can be corrected; accepted reports cannot be replaced. These constraints belong to this preset, not every Gateway preset.
