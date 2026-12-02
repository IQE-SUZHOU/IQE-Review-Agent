# Testing

`npm run check` runs type checking, deterministic unit tests, and the build. Unit tests cover contract validation, publisher confirms/returns, TTL, conflicting idempotency keys, duplicate delivery, cancellation, worker failure, and cached results across runtime restart.

## Local integration test

Start a loopback-only RabbitMQ instance using test credentials `guest/guest` and vhost `/ci`:

```sh
docker run -d --rm --name iqe-reviewer-test-mq \
  -p 127.0.0.1:5679:5672 -e RABBITMQ_DEFAULT_VHOST=/ci rabbitmq:4-alpine
docker exec iqe-reviewer-test-mq rabbitmq-diagnostics -q ping
npm run build
REVIEWER_TEST_MQ=5679 npm run test:integration
docker stop iqe-reviewer-test-mq
```

The test harness provisions temporary exchanges, queues, and bindings before starting the plugin, including a command queue with an existing TTL argument. The plugin only consumes and publishes. The suite also creates an isolated DSH profile, worker directories, and SQLite state. It runs real Harness Sessions and RabbitMQ with a local OpenAI-compatible SSE fixture, without consuming production model quota. It checks all three verdicts, separate Sessions, duplicate suppression, result publication, authenticated configuration access, credential redaction, secret preservation, and revision conflicts.

Commands and results share one broker connection, with separate consumer and publisher-confirm channels.

Artifacts remain in `.runtime/integration-*` for inspection. The suite closes its child process and removes its broker topology. Production model quality, account permissions, and actual topology compatibility require separate deployment validation.
