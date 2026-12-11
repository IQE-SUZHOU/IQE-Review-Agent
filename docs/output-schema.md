# Output schemas and report submission

Each Agent Preset defines the business object its MQ worker must submit. A prompt explains the task; JSON Schema defines the machine-checkable result shape. The plugin provides a mandatory report_result tool and validates the submitted arguments before accepting a result.

## Configure a preset

1. Open **Agents -> Agent Presets** in LAI Gateway.
2. Select **Edit** on a preset and open its **Output** tab.
3. Enter a JSON Schema, or choose **Load Review example**.
4. Select **Save and apply** to validate and persist the preset.

Malformed JSON blocks saving the preset. Schema compilation happens before saving settings; an invalid schema leaves the saved configuration unchanged. New presets default to an unconstrained object schema, so define stricter rules when fixed fields are required.

## Field rules

| Keyword | Purpose |
| --- | --- |
| type | Object, string, number, integer, boolean, array, or another supported JSON Schema type |
| properties | Names and definitions of business fields |
| required | Fields that must be present |
| enum / const | Allowed or fixed values |
| additionalProperties | Whether fields outside properties are allowed |
| minLength / maxLength | String length constraints |
| minimum / maximum | Numeric bounds |
| items / minItems / maxItems | Array element definitions and size constraints |
| if / then / else / allOf | Conditional and combined requirements |

The root must declare type: object. Supported dialects are JSON Schema draft 2020-12 and draft-07. Validation does not coerce values, fill defaults, or remove unknown fields. Asynchronous schemas and unresolved references are rejected.

## Review example

The built-in Review example requires verdict, reason_code, requested_info, and checks; notes is optional. Verdict must be approve, needs_info, or reject. Only approve uses reason_code=ok. needs_info requires a nonempty requested_info list; other verdicts require an empty list.

```json
{
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "verdict": {
      "type": "string",
      "enum": [
        "approve",
        "needs_info",
        "reject"
      ]
    },
    "reason_code": {
      "type": "string",
      "minLength": 1
    },
    "requested_info": {
      "type": "array",
      "items": {
        "type": "string",
        "minLength": 1
      }
    },
    "checks": {
      "type": "object",
      "additionalProperties": true
    },
    "notes": {
      "type": "string"
    }
  },
  "required": [
    "verdict",
    "reason_code",
    "requested_info",
    "checks"
  ],
  "allOf": [
    {
      "if": {
        "properties": {
          "verdict": {
            "const": "approve"
          }
        }
      },
      "then": {
        "properties": {
          "reason_code": {
            "const": "ok"
          }
        }
      },
      "else": {
        "properties": {
          "reason_code": {
            "not": {
              "const": "ok"
            }
          }
        }
      }
    },
    {
      "if": {
        "properties": {
          "verdict": {
            "const": "needs_info"
          }
        }
      },
      "then": {
        "properties": {
          "requested_info": {
            "minItems": 1
          }
        }
      },
      "else": {
        "properties": {
          "requested_info": {
            "maxItems": 0
          }
        }
      }
    }
  ]
}
```

The model submits a business object such as:

```json
{
  "verdict": "needs_info",
  "reason_code": "insufficient_evidence",
  "requested_info": ["Provide verification logs for the proposed fix."],
  "checks": {
    "verification": {"status": "missing"}
  }
}
```

The example leaves checks internally open-ended. Define its nested properties and required fields if individual check names or values must also be enforced. Structural validation cannot prove evidence quality or that a model actually performed a claimed check.

## Tool lifecycle

The worker receives the complete input JSON and the report_result tool. It submits the business object directly as the tool arguments, without an orchestrator wrapper or an extra result property.

- Invalid arguments produce field validation errors for the model to correct.
- A valid submission returns accepted:true and is retained by the worker's collector.
- The accepted report cannot be replaced with different content.
- Plain chat JSON is not a submission. A worker ending without an accepted report fails instead of publishing a successful business result.
- Input cancellation still prevents publication, even if the report was submitted.

The report tool is installed automatically for MQ execution and does not need to be selected in Allowed tools. Ordinary chats using the same preset do not automatically run the MQ report collector.

## Result publication

For orchestrator_v4 and orchestrator_v1, code places the report under agent and generates the orchestrator metadata. The model does not generate task IDs, timestamps, result message IDs, or the reporting source. For raw_json, the accepted report object is published without the wrapper.

The result is stored before publisher confirmation; the original command is acknowledged only after confirmed publication. Direct reply queue consumers read execution status from headers.status. A needs_info or reject business verdict can still have execution status ok. A missing report returns an execution error, not an invented verdict.

See [the protocol](protocol.md) for metadata and status details, [configuration](guide.md) for role bindings, and [testing](testing.md) for the local mock and integration fixtures.

## IQE Reviewer 6a preset

The system IQE Reviewer 6a preset ships its own schema in [the project definition](../plugins/orchestrator-interpreter/project-presets/iqe-reviewer-6a.json), rather than the generic Review example or an open object schema. It requires four structured findings: patch traceability, original failure resolution and verification, independent regression coverage assessment, and evidence consistency. Verdicts, reason codes and requested information must agree with those findings. Evidence references remain optional. See the [report contract](../plugins/orchestrator-interpreter/project-presets/README.md#gate-6a-report-contract) and [business report example](../examples/reports/gate6a.report.json).

Fresh profiles receive the schema automatically. Existing saved presets are not silently overwritten by a Git pull; update that preset's Output schema explicitly when adopting this contract.

## Prompt contract synchronization

The modular prompt assembler derives required/declared field guidance from this same schema and refers to the actual report_result parameter schema for types, references and conditional rules. Each worker captures the schema alongside its prompt and optional tool list. Editing settings changes subsequent tasks; it cannot replace the collector or prompt snapshot of an existing execution. See [prompt sections](prompt-sections.md).
