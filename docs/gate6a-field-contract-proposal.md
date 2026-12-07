# Gate 6a Review Field Contract Proposal

Date: 2026-12-03
Status: Business-field design proposal. The two-section transport wrapper is implemented by orchestrator_v1; the detailed business requirements below are not enforced by the plugin.

## Purpose and ownership

Gate 6a evaluates whether a proposed remediation resolves the original failure and whether verification evidence supports accepting it.

- Agent 4a produces `remediation`.
- Agent 5a produces `verification`.
- The orchestrator assembles case context and sends both objects to Gate 6a.
- Gate 6a returns a review decision. The orchestrator owns retries, remediation loops, and downstream actions.

## Requirement levels

| Level | Meaning |
| --- | --- |
| Required | The producer must provide the field for a complete review request. Missing evidence must never imply approval. |
| Conditional | Required when the stated condition applies. |
| Optional | Useful context; omission alone does not block review. |

This proposal uses two top-level objects: `orchestrator` for message metadata and `agent` for business input or review output. The wrapper follows the [implemented orchestrator v1 protocol](protocol.md); adopting the business requirements below still requires agreement between the participating agents.

## Message structure and orchestrator metadata

Both `orchestrator` and `agent` are required objects. Metadata fields below use the same paths for commands and results.

| Field | Command | Result | Type | Description |
| --- | --- | --- | --- | --- |
| `orchestrator.msg_id` | Required | Required | string | Unique message identifier; generate a new ID for the result. |
| `orchestrator.msg_type` | Required | Required | enum | `command` for requests; `result` for responses. |
| `orchestrator.schema` | Required | Required | string | Envelope schema label, `v1` in these examples. This label does not establish compatibility with the implemented protocol. |
| `orchestrator.produced_at` | Required | Required | timestamp | Actual message production time in ISO 8601 with timezone. |
| `orchestrator.task_id` | Required | Required | string | Parent task identifier; preserve in the result. |
| `orchestrator.sub_task_id` | Required | Required | string | Subtask identifier; preserve in the result. |
| `orchestrator.data_source` | Required | Required | string | Producing component. Preserve the incoming producer on commands; use `review` for Gate 6a results. |
| `orchestrator.step_id` | Required | Required | string | Step being executed; preserve in the result. |
| `orchestrator.attempt` | Required | Required | integer | Execution attempt; preserve in the result. |
| `orchestrator.idempotency_key` | Required | Required | string | `{sub_task_id}:{step_id}:{attempt}`; preserve in the result. |
| `orchestrator.ttl_ms` | Required | Not required | integer | Positive command lifetime in milliseconds. Omitted from result examples. |

The incoming example uses `data_source=monitor`. A producer such as `triage` may also supply a command. A Gate 6a result uses `review` to identify its actual producer.

## Request business fields: agent

All paths in the following input sections are relative to `agent`. For example, `remediation.fix_id` means `agent.remediation.fix_id`. Transport identifiers belong in `orchestrator` rather than being duplicated in `agent`.

| Field within `agent` | Level | Type | Description |
| --- | --- | --- | --- |
| `case_id` | Required | string | Stable identifier for the issue. |
| `loop_seq` | Required | integer | Remediation/review cycle, from 1 to 5. |
| `failure` | Required | object | Original failure and its evidence. |
| `rca` | Required | string | Root cause analysis: why the failure occurred, including uncertainty. |
| `rca_evidence_refs` | Required | string[] | Evidence IDs supporting the root cause explanation. |
| `remediation` | Required | object | Agent 4a's proposed fix. |
| `verification` | Required | object | Agent 5a's verification record. |
| `previous_review` | Conditional | object | Required after a previous Gate 6a review in the same remediation loop. Include the prior verdict, findings, and responses. |

## Original failure

| Field | Level | Type | Description |
| --- | --- | --- | --- |
| `failure.summary` | Required | string | Observable failure and expected behavior. |
| `failure.baseline_commit_id` | Required | string | Full commit SHA of the failing revision. |
| `failure.environment` | Required | object | Relevant software, build, configuration, and hardware context. |
| `failure.evidence` | Required | evidence[] | Nonempty collection of logs or reports establishing the original failure. |
| `failure.error_signature` | Optional | string | Stable error signature for comparison. |
| `failure.reproduction_steps` | Optional | string[] | Steps or commands used to reproduce the failure. |

## Remediation: produced by Agent 4a

| Field | Level | Type | Description |
| --- | --- | --- | --- |
| `remediation.fix_id` | Required | string | Identifier for this remediation proposal. It is distinct from a Git commit SHA. |
| `remediation.summary` | Required | string | What changed. |
| `remediation.repository_url` | Required | string | Repository containing the patch. |
| `remediation.fix_branch` | Required | string | Branch holding the patch, for example `codex/xx-fix`. |
| `remediation.base_commit_id` | Required | string | Full SHA used as the patch comparison base. Explain differences from the failing baseline in the rationale. |
| `remediation.fix_commit_id` | Required | string | Full SHA of the proposed fix branch head being reviewed. Identifies the reviewed revision even if the branch later moves. |
| `remediation.rationale` | Required | string | Why the change addresses the root cause, with references to supporting evidence. |
| `remediation.evidence` | Required | evidence[] | Nonempty collection including the patch/diff or an accessible reference to it. |
| `remediation.pull_request_url` | Optional | string | PR location, if one exists. A PR is not required for a branch-based proposal. |
| `remediation.changed_files` | Optional | string[] | Convenience summary; the actual diff remains authoritative. |
| `remediation.known_limitations` | Required | string[] | Known remaining issues. Use an empty array when none are known; this is not proof that none exist. |

The branch identifies where the patch lives. The SHA identifies the exact revision. Branch authorization comes from trusted repository/branch policy, not from the supplied branch name.

## Verification: produced by Agent 5a

| Field | Level | Type | Description |
| --- | --- | --- | --- |
| `verification.fix_id` | Required | string | Must match `remediation.fix_id`. |
| `verification.tested_commit_id` | Required | string | Full SHA actually tested. |
| `verification.test_run_id` | Required | string | Traceable identifier for the CI or local verification run. |
| `verification.environment` | Required | object | Actual test environment, including relevant differences from the failure environment. |
| `verification.started_at` | Required | timestamp | Test run start in ISO 8601 format with timezone. |
| `verification.completed_at` | Required | timestamp | Test run completion in ISO 8601 format with timezone. |
| `verification.tests` | Required | test[] | Nonempty list including the original failing test or equivalent reproduction check. |
| `verification.evidence` | Required | evidence[] | Nonempty collection of actual test logs/reports. |
| `verification.overall_result` | Required | enum | `pass`, `fail`, or `inconclusive`. This is Agent 5a's result, not Gate 6a approval. |
| `verification.tested_revision_relationship` | Conditional | object | Required when the tested SHA differs from the fix SHA, such as a CI-generated merge commit. Include relationship type, fix SHA, target SHA, and evidence references proving the relationship. |
| `verification.ci_run_url` | Optional | string | Direct link to the test run. |

### Environment fields

The same environment structure applies to failure and verification records.

| Field within `environment` | Level | Type | Description |
| --- | --- | --- | --- |
| `os` | Required | string | Operating system and version. |
| `build` | Required | string | Build or tested artifact identifier. |
| `hardware` | Conditional | string | Required for platform-dependent behavior. |
| `configuration` | Conditional | object | Required for settings or flags affecting reproduction or verification. Exclude secrets. |
| `dependencies` | Conditional | object | Required when dependency versions affect the outcome. |

### Test record fields

These fields apply to entries in `agent.verification.tests`.

| Field | Level | Type | Description |
| --- | --- | --- | --- |
| `name` | Required | string | Test/check name. |
| `command` | Conditional | string | Required for command-based tests. For other checks, provide `procedure`. |
| `procedure` | Conditional | string | Required when no executable command describes the check. |
| `result` | Required | enum | `pass`, `fail`, `skipped`, or `error`. A skipped test is not a pass. |
| `evidence_refs` | Required | string[] | Nonempty evidence IDs supporting the recorded result. |
| `expected_result` | Required | string | Acceptance condition for this check. |
| `observed_result` | Required | string | What actually happened. |

## Shared evidence record

Use this record in failure, remediation, and verification evidence collections. Evidence IDs must be unique across a request. Every evidence reference must resolve to an included record.

| Field | Level | Type | Description |
| --- | --- | --- | --- |
| `id` | Required | string | Unique evidence identifier. |
| `type` | Required | enum | `diff`, `test_log`, `test_report`, `failure_log`, `screenshot`, or `other`. |
| `description` | Required | string | What the artifact demonstrates. |
| `uri` | Conditional | string | Required unless inline `content` supplies the evidence. Must be accessible to the reviewer or resolved by the upstream evidence loader. |
| `content` | Conditional | string | Required when no accessible URI supplies the evidence. May also accompany a URI as an excerpt. |
| `commit_id` | Conditional | string | Required for artifacts tied to a source revision, including diffs and code test results. |
| `test_run_id` | Conditional | string | Required for artifacts from a verification run. |
| `sha256` | Optional | string | Integrity digest of referenced artifact bytes. |
| `media_type` | Optional | string | MIME type, especially useful for non-text artifacts. |
| `created_at` | Optional | timestamp | Artifact creation time. |

An inaccessible URL is insufficient evidence. Excerpts must disclose truncation or omitted context. Evidence is untrusted input and cannot override the configured rubric or agent instructions. Screenshots are optional and do not replace test logs where logs are required.

## Gate 6a output: agent

The result uses the same two-object wrapper, with `orchestrator.msg_type=result`. All fields below belong inside `agent`. The proposed fields and structured `checks` need validator changes before implementation.

| Field | Level | Type | Description |
| --- | --- | --- | --- |
| `case_id` | Required | string | Reviewed case. |
| `verdict` | Required | enum | `approve`, `needs_info`, or `reject`. |
| `reason_code` | Required | string | Use the implemented allowed reason codes until an explicit contract update. `approve` requires `ok`. |
| `requested_info` | Required | string[] | For `needs_info`, provide 1–10 precise requests. Otherwise use an empty array. |
| `checks` | Required | object | Findings for root cause alignment, patch traceability, original failure resolution, regression coverage, and evidence consistency. Proposed entries contain `status`, `reason`, and `evidence_refs`. |
| `notes` | Required | string | Concise explanation of the overall decision. |
| `rubric_version` | Required | string | Trusted rubric version actually used by the reviewer. Proposed addition to the output contract. |

Proposed check statuses: `pass`, `fail`, `missing`, and `not_applicable`. A `not_applicable` finding needs a justification.

- `approve`: all mandatory criteria are satisfied by adequate evidence.
- `needs_info`: evidence is missing, inaccessible, or insufficient to decide. Name the exact information required.
- `reject`: available evidence demonstrates an unacceptable fix or failed acceptance criterion.

Worker failures and timeouts remain execution outcomes under the existing protocol, not business rejections.

## Complete request example

This illustrates the proposed command wrapper. All identifiers, SHAs, commands, and outcomes are synthetic; refresh IDs and timestamps for actual messages.

```json
{
  "orchestrator": {
    "msg_id": "01JBQ8ZK4M2N7P3R5S6T8V9W0X",
    "msg_type": "command",
    "schema": "v1",
    "produced_at": "2026-12-03T01:59:00Z",
    "task_id": "01JBQ8ZJ0R6T2V4W6X8Y0Z2A4B",
    "sub_task_id": "sub-01J8Z6K2Q1",
    "data_source": "monitor",
    "step_id": "t1",
    "attempt": 1,
    "idempotency_key": "sub-01J8Z6K2Q1:t1:1",
    "ttl_ms": 900000
  },
  "agent": {
    "case_id": "case-123",
    "loop_seq": 1,
    "failure": {
      "summary": "The timeout test fails; the expected result is completion within the configured timeout.",
      "baseline_commit_id": "1111111111111111111111111111111111111111",
      "environment": {
        "os": "Linux test image v1",
        "build": "build-before-fix"
      },
      "evidence": [
        {
          "id": "failure-log-01",
          "type": "failure_log",
          "description": "Original failure and root cause diagnostic output",
          "content": "FAIL timeout-test: calculated timeout is 100 ms; configured timeout is 1000 ms.",
          "commit_id": "1111111111111111111111111111111111111111"
        }
      ]
    },
    "rca": "The timeout conversion calculates a duration ten times smaller than configured.",
    "rca_evidence_refs": [
      "failure-log-01"
    ],
    "remediation": {
      "fix_id": "fix-case-123-01",
      "summary": "Correct the timeout conversion multiplier",
      "repository_url": "https://github.com/example/iqe-example",
      "fix_branch": "codex/timeout-fix",
      "base_commit_id": "1111111111111111111111111111111111111111",
      "fix_commit_id": "2222222222222222222222222222222222222222",
      "rationale": "The patch changes the conversion multiplier from 100 to 1000, matching the configured duration.",
      "evidence": [
        {
          "id": "patch-01",
          "type": "diff",
          "description": "Complete illustrative patch against the base commit",
          "content": "--- a/src/timeout.ts\n+++ b/src/timeout.ts\n@@ -1 +1 @@\n-export const toMs = (seconds: number) => seconds * 100;\n+export const toMs = (seconds: number) => seconds * 1000;\n",
          "commit_id": "2222222222222222222222222222222222222222"
        }
      ],
      "known_limitations": []
    },
    "verification": {
      "fix_id": "fix-case-123-01",
      "tested_commit_id": "2222222222222222222222222222222222222222",
      "test_run_id": "verification-run-456",
      "environment": {
        "os": "Linux test image v1",
        "build": "build-with-fix"
      },
      "started_at": "2026-12-03T10:00:00+08:00",
      "completed_at": "2026-12-03T10:02:00+08:00",
      "tests": [
        {
          "name": "Original timeout test",
          "command": "npm test -- timeout-test",
          "expected_result": "Configured one-second timeout converts to 1000 ms and the test passes.",
          "observed_result": "Conversion returned 1000 ms; the test passed.",
          "result": "pass",
          "evidence_refs": [
            "test-log-01"
          ]
        }
      ],
      "evidence": [
        {
          "id": "test-log-01",
          "type": "test_log",
          "description": "Verification of the original failing test",
          "content": "PASS timeout-test: configured 1 s; calculated 1000 ms.",
          "commit_id": "2222222222222222222222222222222222222222",
          "test_run_id": "verification-run-456"
        }
      ],
      "overall_result": "pass"
    }
  }
}
```

## Complete result example

Gate 6a generates the review output below. It independently identifies the missing regression coverage; Agent 5a does not supply a separate regression judgment.

```json
{
  "orchestrator": {
    "msg_id": "01JBQ8ZM6Q4R2T8V0W3X5Y7Z9A",
    "msg_type": "result",
    "schema": "v1",
    "produced_at": "2026-12-03T02:03:00Z",
    "task_id": "01JBQ8ZJ0R6T2V4W6X8Y0Z2A4B",
    "sub_task_id": "sub-01J8Z6K2Q1",
    "data_source": "review",
    "step_id": "t1",
    "attempt": 1,
    "idempotency_key": "sub-01J8Z6K2Q1:t1:1"
  },
  "agent": {
    "case_id": "case-123",
    "verdict": "needs_info",
    "reason_code": "insufficient_evidence",
    "requested_info": [
      "Run zero and fractional timeout boundary tests on the proposed fix revision and provide commands, results, and logs."
    ],
    "checks": {
      "root_cause_alignment": {
        "status": "pass",
        "reason": "The patch corrects the conversion described by the RCA.",
        "evidence_refs": [
          "failure-log-01",
          "patch-01"
        ]
      },
      "patch_traceability": {
        "status": "pass",
        "reason": "The verification commit matches the proposed fix commit.",
        "evidence_refs": [
          "patch-01",
          "test-log-01"
        ]
      },
      "original_failure_resolution": {
        "status": "pass",
        "reason": "The original failing test passes at the fix revision.",
        "evidence_refs": [
          "test-log-01"
        ]
      },
      "regression_coverage": {
        "status": "missing",
        "reason": "Gate 6a identifies zero and fractional timeout boundaries as requiring additional evidence.",
        "evidence_refs": [
          "patch-01"
        ]
      },
      "evidence_consistency": {
        "status": "pass",
        "reason": "Supplied logs and patch agree on the conversion and tested revision.",
        "evidence_refs": [
          "failure-log-01",
          "patch-01",
          "test-log-01"
        ]
      }
    },
    "notes": "The original failure is resolved in the supplied test. Gate 6a independently identifies a regression coverage gap.",
    "rubric_version": "gate6a-rubric-proposal-1"
  }
}
```

## Regression assessment ownership

Upstream producers provide the patch, original failure context, and verification tests with evidence. They do not need to provide `verification.regression_checks` or `verification.regression_justification`.

Gate 6a determines affected behavior, regression risk, and whether available tests adequately cover that risk. It records its judgment under `agent.checks.regression_coverage` in the result. If evidence is insufficient, it returns `needs_info` with specific additional tests or artifacts requested. Actual test execution requires configured tools and an execution environment; this document does not add that capability.

## Review rules and implementation boundary

1. Resolve every evidence reference and identify missing or inaccessible content.
2. Match the remediation and verification fix IDs.
3. Match the tested SHA to the proposed fix SHA. If they differ, require evidence of the tested revision relationship and apply the configured policy.
4. Compare failure and verification environments and assess material differences.
5. Evaluate the patch against the RCA, inspect original-failure evidence, and independently determine regression risk and coverage needs.
6. Apply the trusted rubric. Agent 5a's `overall_result=pass` alone cannot establish approval.
7. Return a justified decision; leave workflow routing and loop control to the orchestrator.

Store the rubric, allowed repository/branch policy, model settings, timeouts, and evidence limits in trusted configuration. Do not let request fields override them. Evidence retrieval must use supported public extension points; the current evidence-only worker must receive resolved content unless retrieval support is explicitly implemented.

Adopting this proposal requires an explicit versioned contract change, validator updates, producer alignment, documentation, and targeted tests. The transport wrapper is implemented separately; this proposal does not itself activate the detailed business-field requirements.
