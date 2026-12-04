# LAI Message Processor

Package: `@lai/orchestrator-interpreter`. MQ transport, Agent Presets, shared configuration, and message processing are internal modules of this single plugin. Each subscription binds to one fixed Agent Preset.

```text
Receive queue -> fixed preset (complete JSON message) -> reply exchange + routing key
```

The configuration page provides MQ connection settings, Agent Presets, and role bindings, plus Debug and About tabs. Each role has a name, receive queue, preset, reply exchange, and reply routing key. Advanced options provide concurrency, separate credentials, and reply format selection.

Agent selection does not depend on message content, mode, regular expressions, or field mappings.

The `orchestrator_v1` reply format validates IQE review decisions and constructs the orchestrator envelope. The `raw_json` format returns the agent's JSON result unchanged. The Reviewer gate field comes from the original request for the reply contract only; it does not control dispatch.

Results are written to SQLite before the internal MQ transport module publishes them. Duplicate messages reuse saved results. Configuration and Debug endpoints use DSH local authentication. Versioned updates prevent configuration conflicts.

Legacy settings are migrated at startup with a backup beside the original profile. Existing queue names and credentials are preserved.

### Direct reply queues

Set **Reply queue** on each Agent Role to publish directly to that queue using the default exchange (`""`). Queue names are configurable per role. If the field is blank, the exchange and routing key under Advanced are used. The broker account must have permission to publish through the default exchange to the destination queue. Publisher confirmation and mandatory delivery checks still apply before acknowledging the input.
