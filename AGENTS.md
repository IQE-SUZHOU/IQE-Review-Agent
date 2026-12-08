# Project instructions

## Language

- All repository content must be in English: UI labels, errors, logs, comments, documentation, examples, test fixtures, commit messages, and release notes.
- Conversation with the user may use their preferred language. Preserve user-provided runtime messages as received.
- Before committing, scan tracked text for CJK characters with `git grep -n -I -P '[\x{3400}-\x{9fff}]'`. No matches is the expected result.

## Architecture

- Use **LAI Gateway** as the user-facing product name in UI, logs, and current documentation. Keep internal package identifiers stable unless a package migration is requested.
- Ship one plugin: `@lai/orchestrator-interpreter` in `plugins/orchestrator-interpreter`.
- Keep MQ communication in `src/transport`, Agent Presets in `src/presets`, and shared settings/authentication/diagnostics in `src/shared`. Message processing owns fixed role bindings, execution, result validation, and persistence.
- These are internal modules, not separate workspace packages or independently installed plugins. Do not restore the retired Reviewer package.
- Keep the Arco Design application in `app/gateway-web`. Dashboard is `/`, guided setup is `/setup`, and DSH is mounted at `/dsh/`. Keep the original DSH-native LAI Gateway configuration page in the plugin client, separate from the Arco Dashboard and wizard. Both interfaces use the same authenticated settings APIs. Keep the retired `app/reviewer-web` directory removed.
- Keep the Arco shell in `app/gateway-web/src/layout`, route definitions and navigation behavior in `src/router`, and page content in `src/pages`. The navbar and sidebar are fixed; only the content viewport scrolls.
- Build pages from shared layout, form, dialog, status, and selection components. Keep consistent dimensions and spacing. Tool selection uses grouped, wrapping grids; Debug is an inline page and About is last in navigation.
- Keep connection and model-provider configuration under Settings. Use DSH public settings, provider discovery, and credential APIs. Never return provider API keys or persist them in profile settings; blank keys preserve existing authentication.
- Keep Skills under Agents. Persist managed definitions with preset settings and use public DSH skill APIs. External skill sources remain read-only; enabling a skill must not silently grant the skill loader tool.
- Keep Runs as chronological conversation history, not a DAG. Persist MQ task-to-session links and use passive public DSH history APIs without resuming agents.
- Hide the setup wizard from navigation. Show it once on the first authenticated Dashboard visit per browser, and keep a manual entry in About.
- Pin About to the bottom of desktop and mobile navigation.
- Show MQ readiness beside each role name, using actual transport subscription state rather than configuration readiness. Poll status without replacing unsaved form drafts. Keep Add role and Add preset controls above their lists.
- Each subscription maps to one fixed preset. Pass complete JSON input through; do not introduce message matchers, regex routing, mode-based dispatch, or field mapping without an explicit request.
- Require MQ workers to submit business objects through `report_result`. Do not restore parsing of final assistant chat text as a successful result.
- Keep each Preset's Output schema configurable. Compile schemas before settings are saved; validate submissions without coercion, default insertion, or field removal. Invalid submissions must remain unaccepted and accepted reports must be immutable.
- Keep report submission separate from optional task tools. The mandatory report tool must remain available even when the allowed-tools list is empty.
- Let code own the orchestrator envelope, task identifiers and publishing. Models submit only the business report. Preserve direct reply queue delivery and AMQP status headers unless explicitly changed.
- Generate random preset IDs on creation and do not expose ID editing. Display names are editable. Do not introduce compatibility aliases unless requested.
- Keep defaults valid when presets are removed. Use DSH public APIs and lifecycle hooks; do not edit installed framework code.

## Development

- Use Node.js >=24.9 and the pinned DSH version. Use TypeScript with the existing NodeNext configuration and preserve repository style.
- Read the relevant code before changing it. Keep changes scoped to the request and avoid speculative abstractions or fallback layers.
- Preserve local profiles, sessions, queues, credentials, and task results. Store runtime data under ignored `.runtime/`.
- Never commit credentials, launch tokens, `.env`, runtime databases, generated `lib/`, or `node_modules/`.
- Broker topology belongs to the orchestrator or broker administrator. Do not alter business queues or bindings during development checks.
- Confirm result publishing before acknowledging input. Preserve mandatory returns, NACK behavior, durable results, and idempotency semantics.
- Keep settings authenticated, versioned, and protected against stale writes. Preserve blank secret inputs when updating settings.
- Prefer public extension points over patching or replacing framework service methods.

## Documentation

- Update the root README and relevant plugin documentation when behavior, setup, configuration, package structure, or APIs change.
- Keep instructions consistent with the current implementation; remove obsolete names and setup steps.
- Record user-visible changes and migrations in `CHANGELOG.md`. Use actual versions and dates, and do not invent historical releases.
- About must read the actual package version, not a separately hardcoded version.

## Validation

- Match verification to the change. Run build/type checks for code changes and targeted tests for behavior changes; do not repeatedly run unchanged checks.
- `npm run typecheck` builds and checks types. `npm test` runs unit tests. `npm run test:integration` includes migration tests; real broker tests require explicit fixture environment variables.
- Real MQ checks must use isolated test queues. Do not consume business messages merely to test a change.
- For documentation-only changes, inspect the diff, links, and language; avoid unnecessary test runs.
- Respect an explicit request to skip tests and report what was skipped. Never claim an unperformed check passed.
- Use CLI checks for this project. Do not use Computer Use or browser automation for verification unless explicitly requested.

## Git history

- Inspect status, current branch, and remotes before committing or pushing. Preserve unrelated work.
- Follow Conventional Commits for every commit, including the initial commit: `<type>[optional scope][!]: <description>`. Use English and an imperative description. Allowed types: `feat`, `fix`, `refactor`, `docs`, `test`, `build`, `ci`, `perf`, `style`, `chore`, and `revert`.
- Use `!` and a `BREAKING CHANGE:` footer for breaking public contracts. Keep commits focused on the final change, and avoid generic messages such as `Initial commit` or `Update code`.
- Review staged content and run `git diff --cached --check` before committing.
- Keep published history append-only by default. Do not amend published commits, reset remote branches, squash history, or force push unless explicitly instructed.
- When history replacement is explicitly requested, verify the target and use an explicit lease against the fetched remote commit.
- Push only within the user's authorized scope. Confirm push completion and report the commit and branch accurately.

## Versioning

- Use Semantic Versioning. Patch: compatible fixes; minor: new features; major: breaking public contracts. Before 1.0, breaking package/configuration changes increment the minor version.
- Keep the root application, plugin, and Web workspace versions synchronized. Update `package-lock.json` in the same change.
- For a release, run `npm version <version> --workspaces --include-workspace-root --no-git-tag-version`, update `CHANGELOG.md`, and confirm About uses the resulting package version.
- Do not create release tags or publish packages unless requested. Avoid separate version bumps for each small edit within one unreleased change.
