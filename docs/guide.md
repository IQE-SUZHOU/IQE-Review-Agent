# Configuration guide

Run `npm start -- --no-open` to launch the isolated `iqe-reviewer` profile on port 3080. To select another port, use `npm start -- --no-open --port 3083`. Open the authenticated launch URL first, then select **LAI Message Processor** in the home sidebar. The former `/reviewer` URL redirects to the DSH home page.

## Broker connections

The shared broker endpoint supports host, port, vhost, username, password, and TLS. Enter a hostname without a protocol prefix. TLS commonly uses port 5671. The default vhost is `/ci`. Certificate verification uses the system trust configuration.

The routing configuration contains only three fields:

- **Command queue**: the existing queue to consume, default `q.agent.review`.
- **Result exchange**: the existing exchange to publish results to, default `ci.results`.
- **Result routing key**: the routing key attached to published results, default `ci.result.review`.

The plugin does not create exchanges, queues, or bindings. The orchestrator or broker administrator must provision them, including result routing and dead-letter policies. Consumption uses only the queue name; the publisher does not need the destination result queue name. These defaults still follow the initial draft and must match the deployment's protocol.

Removed `commandExchange`, `commandRoutingKey`, `resultQueue`, and `declareTopology` settings are ignored and removed from saved configuration on the next panel save.

## Saving settings

The panel uses DSH authentication, Settings schemas, and revision-checked field updates. Credential reads are redacted. Blank username or password inputs preserve stored values. To remove a credential, explicitly clear its field in the DSH configuration file.

Saving stops consumer connections, cancels active workers, waits for shutdown, and reconnects with the new settings. RabbitMQ redelivers unacknowledged commands. Avoid changing `stateDirectory` while processing tasks because existing idempotency records remain in the previous directory.

## Reviewer behavior

The default `iqe-reviewer` preset mounts no tools. The plugin also restricts all tools for its worker. Reviews use supplied evidence only; this release does not fetch external case data. The orchestrator should supply logs, verification results, and ticket sections needed for a decision. Adjust `rubric` to change review criteria. Workers use the DSH default model. Broker credentials are never included in worker messages.

## Runtime data

- `.runtime/dsh/`: isolated profile, settings, model credentials, and Session history.
- `.runtime/reviewer/workspaces/review-<uuid>/`: separate workspace for each execution.
- `.runtime/reviewer/state/reviewer.sqlite`: cached results and audit records, including case evidence and decisions.

`REVIEWER_DSH_HOME` overrides the DSH home directory. Each plugin instance owns one subscription. Commands and results always share the same broker credentials and vhost. Do not share a state directory between processes. Multiple replicas have separate local idempotency records; distributed locking and shared persistence are outside this release.

The panel uses DSH theme tokens and native buttons/switches. **Workers and audit** is collapsed initially. Legacy `input` and `output` endpoint settings are replaced by `broker` on the next save; the old input endpoint supplies the shared connection and credentials.
