# Review v1 protocol

Based on the [D-group interface draft](https://tcn281zp606c.feishu.cn/wiki/Bq6SwPvG7i5zOHkrvWFcYJL3nXf), revision 95. This release implements `review` only. Gate 1, Gate 3, and Reporting are separate components.

Commands use `ci.cmd.review.run` → `q.agent.review`. Results use `ci.result.review` → `q.orch.results`. Exchange names are deployment settings because the draft does not prescribe them.

## Command envelope

The [complete example](../examples/review.command.json) uses the shared `schema=v1` envelope. Refresh `produced_at` and `timestamp` to the same current instant before sending it to avoid expiration.

Commands require `run_id`, `case_id`, an identical `correlation_id`, and `attempt` from 1 to 5. The idempotency key is `{case_id}:{step_id or v1}:{attempt}`. Message IDs contain 26 uppercase alphanumeric characters.

`payload.mode` is `run`. Required input fields are `case_id`, `source`, `job`, `signal`, `rca`, and `loop_seq`. `signal` is `none` or `error`; `loop_seq` is 1–5. The draft does not define exact enums for `rca`, `reproducible`, or `ticket_status`, so this implementation accepts nonempty strings. Additional evidence fields such as `key_frames`, `repro_attempted`, `verify_result`, and `fix_ref` are preserved.

## Results

Results preserve context and idempotency fields, generate a new 26-character message ID, and set `produced_by=review`, `stage=review`, `from=q.agent.review`, and `to=q.orch.results`. Both timestamps use the same current instant.

Example result payload, wrapped in the full public envelope:

```json
{
  "stage": "review",
  "attempt": 1,
  "status": "ok",
  "output": {
    "case_id": "case-example",
    "verdict": "needs_info",
    "reason_code": "missing_repro",
    "requested_info": ["Provide reproduction logs"],
    "checks": {"reproduction": "missing"},
    "notes": "Return to the orchestrator for reproduction evidence"
  }
}
```

`reject` is a business verdict under `status=ok`. `approve` requires `reason_code=ok`; other verdicts must use a different reason. `needs_info` requires 1–10 requested items. Allowed reasons are `ok`, `insufficient_evidence`, `inconsistent_evidence`, `missing_repro`, `missing_ticket_sections`, `duplicate_ticket`, `missing_triage`, `mock_reject`, and `loop_exhausted`.

Worker timeout produces `retryable + timeout`; command TTL expiration produces `expired + timeout`. Worker/model failures or invalid decisions produce retryable results. Orchestrator retries must increment the attempt and update the idempotency key. The plugin does not independently retry reviews, call downstream stages, or increment `loop_seq`.

Malformed JSON, oversized commands, invalid envelopes/inputs, and conflicting business content under the same idempotency key receive `nack(requeue=false)`. Configure a dead-letter policy to retain these messages. The plugin does not invent result context for invalid commands.
