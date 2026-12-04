# Changelog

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
