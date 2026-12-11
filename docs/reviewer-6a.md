# IQE Reviewer 6a

IQE Reviewer 6a is the built-in Fix Validation preset for LAI Gateway. It is the independent quality gate after remediation and verification in the IQE Agent Pipeline.

## Responsibilities and boundaries

The original project requirements give Gate 6a three responsibilities:

- Review the fix, test results, and evidence.
- Assess regression risk.
- Approve the fix or send it back for rework.

Agent 4a produces remediation; Agent 5a reproduces the original failure, reruns relevant tests, and provides verification evidence. Gate 6a independently reviews their outputs. The orchestrator owns routing, retries, and follow-up actions. Gateway owns execution, result validation, persistence, and MQ delivery.

The Reviewer does not implement changes, deliver separate root-cause analysis, modify repositories or tickets, publish commits, or trigger CI. Its regression-risk assessment is separate from external-path Agent 5b classifying a failure as a regression and Agent 6c identifying a guilty patch.

## Input

The preset receives the complete JSON body, including task context and business data. It reviews the original failure, remediation, verification, revision or configuration, relevant environment, and available evidence. These are information categories, not a newly enforced universal input schema.

Use the [complete-fix fixture](../examples/agent-test-cases/01-complete-fix/input.json) for a raw input example. It keeps `remediation` and `verification` separate. Its repository URLs, revisions, and test observations are synthetic.

Script and configuration fixes do not universally require a Git commit. Evidence links are optional when inline information is sufficient. Missing information should lead to specific clarification requests rather than invented facts or automatic approval.

## Decisions and checks

| Verdict | Meaning | Report conditions |
| --- | --- | --- |
| `approve` | The fix resolves the original failure and regression risk is adequately addressed. | `reason_code=ok`, empty `requested_info`, original failure resolution passes, and the other checks pass or have a justified `not_applicable` status. |
| `needs_info` | Available information cannot support a reliable decision. | Non-`ok` reason code, specific nonempty `requested_info`, and at least one `missing` check. |
| `reject` | Evidence demonstrates an unresolved failure or unacceptable regression. | Non-`ok` reason code, empty `requested_info`, and at least one `fail` check. |

The preset requires these four checks:

| Check | Review scope |
| --- | --- |
| `patch_traceability` | The reviewed remediation and actual verified change are traceable to each other, including script or configuration changes. |
| `original_failure_resolution` | Agent 5a verification supports resolution of the original failure on the relevant revision/configuration and environment. |
| `regression_coverage` | The Reviewer independently assesses affected behavior, regression risk, and whether boundary and neighboring cases are adequately covered. |
| `evidence_consistency` | Failure context, remediation, revision/configuration, environment, logs, and verification conclusions agree. |

Every check requires `status` (`pass`, `fail`, `missing`, or `not_applicable`) and a nonblank `reason`; `evidence_refs` is optional. The business report requires `verdict`, `reason_code`, `requested_info`, and `checks`, with optional `notes` and `rubric_version`. Additional fields are rejected.

These fields make the review responsibilities explicit. Review criteria belong to the domain owners; a configured schema constrains report structure and does not establish the factual correctness of a model judgment.

See the [preset definition](../plugins/orchestrator-interpreter/project-presets/iqe-reviewer-6a.json), [report contract](../plugins/orchestrator-interpreter/project-presets/README.md#gate-6a-report-contract), and [raw needs_info report](../examples/reports/gate6a.report.json).

## Report submission and response

The model must call `report_result` with the business object directly. Invalid submissions return validation errors and remain unaccepted. The model can correct and resubmit until the tool returns `accepted:true`. Accepted reports are immutable.

Gateway adds the protocol envelope and task metadata, persists the response, and publishes it to the configured reply destination. A business `reject` or `needs_info` is still a successfully executed review; execution failures are handled by the selected protocol. See [MQ protocols and delivery](protocol.md).

Runs separates three views:

- **Summary**: the final human-readable Markdown document after the task ends.
- **Turns**: chronological model messages and tool activity.
- **Prompt**: the captured instruction version, schema, tools, and first system-prompt assembly.
- **Response**: the persisted JSON prepared for the orchestrator, with separate MQ metadata.

Final model text does not substitute for an accepted report. Persisted output does not itself prove confirmed MQ delivery.

## Preset configuration

Fresh installations include the [project preset](../plugins/orchestrator-interpreter/project-presets/README.md), inheriting the DSH default model and declaring 33 optional tools. The mandatory `report_result` tool remains available independently of that allowlist.

Use **Agents -> Agent Presets -> Edit** to configure its model, system instructions, Output schema, and optional tools. Its packaged instructions are split into role, boundaries, procedure, checks, decisions, and tool guidance. Gateway adds shared execution rules and schema-derived reporting guidance; see [prompt assembly and snapshots](prompt-sections.md). Existing saved prompts remain unchanged until you explicitly adopt the project defaults. System presets are editable but protected from deletion. Their generated IDs and saved edits persist across restarts; changing the packaged JSON changes defaults for fresh profiles rather than replacing existing user edits.

Roles and deployment overlays can use `preset: "project:iqe-reviewer-6a"` to resolve the instance-local ID. The [deployment example](../examples/deployment/deployment.yml) does not duplicate the preset prompt, tools, or schema. Broker credentials, model authentication, queues, and activation are deployment-specific.

## Evaluation

[Eight synthetic cases](../examples/agent-test-cases/README.md) cover a complete fix, missing boundary coverage, proven regression, wrong verified revision, unresolved failure, sufficient inline evidence without references, a traceable merge revision, and conflicting evidence containing instruction injection.

Assess verdict accuracy, false approvals, individual check statuses, information requests, evidence-grounded explanations, and accepted `report_result` submission separately. Keep expected judgments outside the Agent input. The evaluation guide describes remote execution and result review; deterministic contract tests do not measure model judgment accuracy.

## Design documents

- [Gate 6a Reviewer Agent Design](https://tcn281zp606c.feishu.cn/wiki/AKOPwA8GEiMmwXkhMXzc2tYwnJg)
- [LAI Gateway capability and integration overview](https://tcn281zp606c.feishu.cn/wiki/JRt6wHOaAiQ75ekGgAFcTHNVnOd)
