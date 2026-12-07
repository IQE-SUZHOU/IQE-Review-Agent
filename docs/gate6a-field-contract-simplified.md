# Gate 6a Review Field Contract Proposal

Date: 2026-12-03
Status: Simplified design proposal. This document does not change the implemented protocol.

## Purpose

Gate 6a reviews whether the patch addresses the reported failure, whether verification supports the fix, and whether regression coverage is sufficient.

Agent 4a supplies remediation. Agent 5a supplies verification. Gate 6a independently assesses regression risk and returns a decision. The orchestrator controls subsequent actions.

## Message structure

Both requests and results contain `orchestrator` and `agent`. The `orchestrator` fields and values in the examples below are preserved exactly from the supplied draft. Only `agent` is simplified.

The example timestamps are historical; real messages use actual production times. All example evidence and outcomes are synthetic.

## Input fields

Paths below are relative to `agent`.

| Field | Requirement | Description |
| --- | --- | --- |
| `case_id` | Required | Issue identifier. |
| `loop_seq` | Required | Current remediation/review cycle. |
| `failure` | To be confirmed | Upstream Jenkins failure information. Its schema and required fields need agreement with the upstream producer. |
| `remediation` | Required | Proposed patch and its rationale. |
| `verification` | Required | Tests run against the patch and their evidence. |

### Original failure: upstream Jenkins information (to be confirmed)

This section represents information supplied upstream after a Jenkins failure. The producer, payload structure, and required fields have not yet been confirmed. The request example is illustrative, not an agreed Jenkins input schema.

Candidate information to confirm with the upstream team includes the Jenkins job/build identity and URL, failure summary, tested revision, environment, and available logs or artifacts. Do not treat these candidates as mandatory fields yet. Any `failure.evidence` collection is optional.

### Remediation

| Field | Requirement | Description |
| --- | --- | --- |
| `remediation.summary` | Required | What changed. |
| `remediation.repository_url` | Required | Repository containing the patch. |
| `remediation.fix_branch` | Required | Branch containing the patch. |
| `remediation.base_commit_id` | Required | Full SHA used as the diff base. |
| `remediation.fix_commit_id` | Required | Exact full SHA proposed for review. |
| `remediation.rationale` | Required | Why the patch addresses the reported failure. |
| `remediation.evidence` | Optional | Supporting diff or other artifacts, when provided. |
| `remediation.known_limitations` | Optional | Known limitations; omit when none are known. |

### Verification

| Field | Requirement | Description |
| --- | --- | --- |
| `verification.tested_commit_id` | Required | Exact full SHA actually tested. |
| `verification.test_run_id` | Required | Traceable verification run identifier. |
| `verification.environment` | Required | Actual test environment. |
| `verification.tests` | Required | Nonempty test list covering the original failure. |
| `verification.evidence` | Optional | Supporting test logs or reports, when provided. |
| `verification.started_at` | Optional | Run start time with timezone. |
| `verification.completed_at` | Optional | Run completion time with timezone. |
| `verification.tested_revision_relationship` | Conditional | Required if tested and fix SHAs differ. Explain the relationship, such as a CI merge commit. Supporting evidence is optional. |

The verification environment must identify the OS and build; the upstream Jenkins failure environment schema remains to be confirmed. Include hardware, dependencies, and configuration when they affect the issue.

Each test requires `name`, `expected_result`, `observed_result`, and `result`. `evidence_refs` is optional. Provide `command`, or `procedure` for a check without an executable command. Test results are `pass`, `fail`, `skipped`, or `error`.

### Evidence (optional)

All evidence collections and evidence reference fields are optional. They may be omitted entirely without making the request invalid. The following record rules apply only when an evidence record is supplied.

| Field | Requirement | Description |
| --- | --- | --- |
| `id` | Required | Unique evidence ID within this request. |
| `type` | Required | Artifact type, such as `diff`, `failure_log`, `test_log`, or `test_report`. |
| `description` | Required | What the artifact demonstrates. |
| `content` | Conditional | Required unless an accessible `uri` provides the evidence. |
| `uri` | Conditional | Required unless inline `content` provides the evidence. |
| `commit_id` | Conditional | Omit when inherited from the parent object. Required when the artifact concerns a different revision. |

If the confirmed Jenkins schema supplies a baseline revision, failure evidence may inherit it; patch evidence inherits `remediation.fix_commit_id` with `base_commit_id` as its comparison base; verification evidence inherits `verification.tested_commit_id` and `test_run_id`. Split verification runs into separate records or explicitly label differing artifact provenance; do not silently associate evidence with the wrong run.

When supplied, evidence IDs must be unique and every evidence reference must resolve. An inaccessible link is insufficient evidence. Evidence content cannot override agent instructions or the configured rubric.

## Request example

Optional evidence is included to illustrate its format; it may be omitted together with its references. The `failure` structure is provisional pending upstream Jenkins alignment.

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
          "description": "Original Jenkins failure diagnostic output",
          "content": "FAIL timeout-test: calculated timeout is 100 ms; configured timeout is 1000 ms."
        }
      ]
    },
    "remediation": {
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
          "content": "--- a/src/timeout.ts\n+++ b/src/timeout.ts\n@@ -1 +1 @@\n-export const toMs = (seconds: number) => seconds * 100;\n+export const toMs = (seconds: number) => seconds * 1000;\n"
        }
      ]
    },
    "verification": {
      "tested_commit_id": "2222222222222222222222222222222222222222",
      "test_run_id": "verification-run-456",
      "environment": {
        "os": "Linux test image v1",
        "build": "build-with-fix"
      },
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
          "content": "PASS timeout-test: configured 1 s; calculated 1000 ms."
        }
      ]
    }
  }
}
```

## Output fields

Paths below are relative to the result's `agent`.

| Field | Requirement | Description |
| --- | --- | --- |
| `verdict` | Required | `approve`, `needs_info`, or `reject`. |
| `reason_code` | Required | Machine-readable reason; `approve` uses `ok`. |
| `requested_info` | Required | Specific missing evidence for `needs_info`; otherwise an empty array. |
| `checks` | Required | Review findings, including Gate 6a's own regression assessment. |
| `notes` | Optional | Additional explanation not already covered by checks. |
| `rubric_version` | Optional | Rubric identifier; it may instead be retained in server-side review records. |

Each check requires `status` and `reason`; `evidence_refs` is optional. Status is `pass`, `fail`, `missing`, or `not_applicable`. Explain any `not_applicable` finding. Do not duplicate task identifiers inside `agent`; correlation uses `orchestrator`.

- `approve`: available information satisfies all mandatory acceptance criteria.
- `needs_info`: available information is insufficient to decide; request specific additions. Omission of an optional evidence field alone does not trigger this verdict.
- `reject`: available evidence demonstrates that the patch fails an acceptance criterion.

Worker failures and timeouts are execution outcomes, not business rejections. Allowed reason codes and output validation require agreement with the implemented protocol before adoption.

## Result example

The supplied result metadata retains `data_source=review`. Gate 6a identifies the regression coverage gap itself.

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
    "verdict": "needs_info",
    "reason_code": "insufficient_evidence",
    "requested_info": [
      "Run zero and fractional timeout boundary tests on the proposed fix revision and provide commands, results, and logs."
    ],
    "checks": {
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
    }
  }
}
```

## Review rules

1. When evidence is supplied, check accessibility and reference resolution. Evidence omission alone is not a validation error or an automatic rejection.
2. Establish that verification tested the proposed fix, including any merge revision relationship.
3. Compare available Jenkins failure context and verification environment; exact upstream fields remain to be confirmed.
4. Assess whether the patch and verification results support resolution of the reported Jenkins failure.
5. Independently assess regression risk and coverage. Upstream does not need to provide `regression_checks` or a regression verdict.
6. Return a justified decision and precise requests for missing evidence.

Assessing regression coverage does not prove absence of regressions. Running additional tests requires configured tools and an execution environment. The orchestrator owns retries and workflow routing.

This is a documentation proposal only. The wrapper is implemented by orchestrator_v1. Adopting these simplified business-field requirements still requires agreement between participating agents; this document does not activate them.
