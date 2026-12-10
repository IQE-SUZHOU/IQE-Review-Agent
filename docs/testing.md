# Testing

## Build and unit checks

```sh
npm run typecheck
npm test
```

First-visit tests cover one-time setup, preserving explicit deep links, direct setup visits, and unavailable browser storage.

Turn grouping tests cover real boundaries, outcomes, partial-page merging, deduplication, empty failed turns, and compact previews.

Provider tests cover endpoint/protocol validation, model IDs, advanced field preservation, authenticated writes, credential redaction, blank-key preservation, catalog refresh, and stale revisions. Discovery uses a local fixture endpoint and does not run inference.

Skill tests cover names, duplicate definitions, Markdown preservation, registry lifecycle, provider collisions, authenticated catalog/body reads, stale revisions, and preserving skills through preset edits and wizard saves.

Run tracing tests cover active/completed/cancelled/expired execution, search, pagination, cached replay, and additive indexing of historical result sessions. The real MQ/DSH fixture checks authenticated history reads without model activation.

Unit tests cover nested envelopes, optional metadata, producer attribution, intact business objects, TTL, conflicting idempotency keys, duplicate delivery, worker failures, publisher confirms, mandatory returns, and ACK/NACK behavior.

Report tests cover required fields, types, enums, additional properties, conditional rules, independent preset schemas, immutable accepted reports, and rejection of invalid schemas. Runtime validation must not coerce types, insert defaults, or silently remove fields.

For documentation-only edits, inspect language, links, examples, and the diff instead of rerunning code tests.

## Integration suite

```sh
npm run test:integration
```

HTTP routing, static assets, authentication forwarding, and WebSocket tunneling are checked through CLI integration tests without browser automation. The real MQ/DSH test also checks wizard validation, stale revisions, successful setup, and rollback after a late configuration failure.

The profile migration test runs without RabbitMQ. The real MQ/DSH test is skipped unless `PIPELINE_TEST_MQ` is supplied. Its environment variables are:

| Variable | Meaning | Default |
| --- | --- | --- |
| `PIPELINE_TEST_MQ` | AMQP port on localhost; enables the test | Not set |
| `PIPELINE_TEST_USER` | Broker username | `guest` |
| `PIPELINE_TEST_PASS` | Broker password | `guest` |
| `PIPELINE_TEST_VHOST` | Dedicated test vhost | `ci` |

The test uses unique temporary command/reply queues and exchanges, an isolated DSH profile, and a local OpenAI-compatible streaming fixture. The fixture submits through `report_result`; the final assistant acknowledgement is not the result. Assertions cover separate preset bindings, complete input, validated reports, result envelopes, direct replies, duplicate replay without another model call, authenticated APIs, and secret preservation.

### Disposable broker example

Run from the repository root. Use an unused local port and a dedicated test container:

```sh
export RABBITMQ_DEFAULT_USER=lai_test
export RABBITMQ_DEFAULT_PASS="$(openssl rand -hex 16)"
docker run -d --rm --name lai-contract-test-mq \
  -p 127.0.0.1:5679:5672 \
  -e RABBITMQ_DEFAULT_USER -e RABBITMQ_DEFAULT_PASS \
  -e RABBITMQ_DEFAULT_VHOST=ci rabbitmq:4-alpine
```

Wait until `docker exec lai-contract-test-mq rabbitmq-diagnostics -q ping` succeeds, then run:

```sh
npm run build
PIPELINE_TEST_MQ=5679 \
PIPELINE_TEST_USER="$RABBITMQ_DEFAULT_USER" \
PIPELINE_TEST_PASS="$RABBITMQ_DEFAULT_PASS" \
PIPELINE_TEST_VHOST=ci npm run test:integration
docker stop lai-contract-test-mq
unset RABBITMQ_DEFAULT_USER RABBITMQ_DEFAULT_PASS
```

The test removes only its own temporary topology. Artifacts remain under `.runtime/modular-*`. Do not point development probes at business queues or change broker policies to make a test pass.

## Current local mock workflow

If the local fixture has been configured in `.runtime/mq-mock`, its README contains the active endpoints and connection-file location. This ignored directory is machine-specific and is not installed by cloning the repository.

```sh
node .runtime/mq-mock/send.mjs approve
node .runtime/mq-mock/send.mjs needs_info
node .runtime/mq-mock/send.mjs invalid_then_fix
node .runtime/mq-mock/send.mjs approve --repeat
```

Verify that invalid fields are rejected before correction, business needs_info still has execution status ok, and repeat delivery reuses the same saved result. These fixtures validate integration, not real model reasoning or review quality.

## Orchestrator v4 integration

The modular pipeline fixture also supports `PIPELINE_TEST_ADAPTER=orchestrator_v4` with the existing explicit `PIPELINE_TEST_MQ`, `PIPELINE_TEST_USER`, `PIPELINE_TEST_PASS`, and `PIPELINE_TEST_VHOST` variables. It creates isolated temporary queues and exchanges, uses a deterministic local model with `report_result`, verifies v4 reply headers, full input delivery, deduplication, and session history, and removes only its own topology. Set `PIPELINE_TEST_RESULT_FILE` to an ignored runtime path to save the returned body and headers for validation by the orchestrator parser. Without the MQ environment variables, real broker tests remain skipped.
