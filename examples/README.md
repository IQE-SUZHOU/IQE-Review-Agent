# Examples

| Directory | Purpose | Entry point |
| --- | --- | --- |
| [deployment](deployment/) | Startup MQ and role configuration using the system IQE Reviewer 6a preset | [deployment.yml](deployment/deployment.yml) |
| [agent-test-cases](agent-test-cases/) | Synthetic Gate 6a judgment-accuracy cases for a remote Agent evaluation | [Evaluation guide](agent-test-cases/README.md), [manifest](agent-test-cases/manifest.json) |
| [reports](reports/) | Business reports submitted directly to report_result | [Gate 6a needs_info report](reports/gate6a.report.json) |
| [protocol/v1](protocol/v1/) | Original v1 command/result envelope examples | [Command](protocol/v1/review.command.json), [result](protocol/v1/review.result.json) |

## Startup configuration

Copy the deployment example to an ignored private file before adding credentials:

```sh
mkdir -p .runtime
cp examples/deployment/deployment.yml .runtime/deployment.yml
REVIEWER_DSH_HOME=.runtime/deployment/dsh npm start -- --patch .runtime/deployment.yml --no-open
```

The role references `project:iqe-reviewer-6a`; it does not redefine the system preset. MQ processing is disabled in the sample. Follow the [root setup instructions](../README.md#configure-from-the-command-line) before enabling it.

## Message and report boundaries

The current develop integration uses orchestrator_v4. The files under protocol/v1 are explicitly v1 examples, not v4 command bodies. For v4 headers and two-part bodies, see [the protocol](../docs/protocol.md#orchestrator-v4-develop).

Files under reports contain only business objects passed to report_result. Code supplies their orchestrator wrapper and AMQP headers. The Agent accuracy cases similarly keep transport metadata separate from expected reviewer judgments.

All evaluation artifacts and repository addresses in these examples are synthetic. No credentials or captured production messages are included.
