# IQE Review Agent

A standalone DeepSeek Harness application and plugin for **IQE Gate 6a / Gate 2 Review**. It consumes RabbitMQ commands, runs each review in an independent worker session, and publishes validated results to the orchestrator.

The project follows the LAI-Trial directory structure and public Session APIs, with DSH pinned to `0.2.2-rc.1`. It uses an isolated profile and does not modify framework source or LAI-Trial runtime data.

## Message flow

```text
Command broker → q.agent.review → independent DSH worker
  → validated decision + durable audit → result broker → q.orch.results
```

The reviewer returns `approve`, `needs_info`, or `reject`. It evaluates supplied evidence without executing fixes, modifying tickets, or invoking downstream stages. Results are stored before publishing; input messages are acknowledged only after broker confirmation.

## Quick start

Requires Node.js 24.9 or later, RabbitMQ, and a configured model.

```sh
npm install
npm start -- --no-open
```

Open the authenticated URL printed by DSH, then select **LAI Message Processor** in the home sidebar. Configure the model under **Settings → Models**. Enter the shared broker credentials, queues, and routing settings, then enable the subscription. Subscriptions are disabled initially.

## Project structure

```text
app/reviewer-web/          Compact English configuration panel and sidebar entry
plugins/orchestrator-interpreter/  Unified LAI plugin
  src/transport/          AMQP connection and reliable delivery
  src/presets/            Model, prompt and tool configuration
  src/shared/             Settings and diagnostics
config/                   Pinned DSH baseline
scripts/                  Isolated profile launcher
tests/integration/       RabbitMQ and real DSH Session integration tests
examples/                 Review v1 command example
docs/                     Setup, protocol, architecture and testing guides
.runtime/                 Ignored local profiles, sessions, results and audit data
```

## Validation

```sh
npm run check
npm run config:dump
```

The integration suite uses real RabbitMQ and DSH Sessions with a local deterministic model fixture. Production credentials and real-model quality evaluation are separate deployment checks.

## Documentation

- [Configuration guide](docs/guide.md)
- [Review v1 protocol](docs/protocol.md)
- [Architecture and delivery guarantees](docs/architecture.md)
- [Integration testing](docs/testing.md)
- [D-group interface draft](https://tcn281zp606c.feishu.cn/wiki/Bq6SwPvG7i5zOHkrvWFcYJL3nXf)

## Install as a plugin

Build from the repository root and run `npm pack` in `plugins/orchestrator-interpreter`. Add `@lai/orchestrator-interpreter` to the profile's dependencies and `dsh.profile.bundles`, after the official base and Web bundles. Its bundle loads the internal transport, presets, and message processing modules.

Delivery is at least once. Downstream consumers must deduplicate result message IDs. Use one process per state directory; distributed deduplication and external evidence retrieval are outside this initial release.


## Modular LAI configuration

One plugin, `@lai/orchestrator-interpreter`, provides all functionality on the **LAI Message Processor** page:

- MQ Transport manages connections and reliable message delivery.
- Agent Presets provides model selection from the DSH catalog, prompt editing, and an allowed-tools dialog.
- LAI Message Processor binds each role to one receive queue, one fixed preset, and one reply destination.

Complete JSON messages are passed directly to the fixed preset, without content matchers, regular expressions, or field mappings. Advanced options provide role-specific credentials, concurrency, and `orchestrator_v1` or `raw_json` reply formats. The launcher migrates legacy Reviewer settings with `scripts/migrate-profile.mjs` and saves a backup beside the profile.

Run `npm run check` for builds, type checking, and unit tests. Run `npm run test:integration` to verify migration. The real MQ/DSH pipeline test is `tests/integration/modular-pipeline.test.ts`; enable it with `PIPELINE_TEST_MQ`, `PIPELINE_TEST_USER`, `PIPELINE_TEST_PASS`, and optionally `PIPELINE_TEST_VHOST`. It uses isolated test queues and leaves business queues unchanged.

### Direct reply queues

Set **Reply queue** on each Agent Role to publish directly to that queue using the default exchange (`""`). Queue names are configurable per role. If the field is blank, the exchange and routing key under Advanced are used. The broker account must have permission to publish through the default exchange to the destination queue. Publisher confirmation and mandatory delivery checks still apply before acknowledging the input.
