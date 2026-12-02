# Agent Guide

Commission Quote App lets lending staff enter loan details and receive commission quotes through a secure web app, a quote API, and a mock third-party vendor API.

## Project map

| Path | Purpose |
| --- | --- |
| `apps/web` | React and Vite staff sign-in, quote form, quote display, and web proxy configuration. |
| `apps/quote-api` | Express backend for the web app; handles authentication, validation, admission limits, vendor retries, and error mapping. |
| `apps/vendor-api` | Express mock of the third-party vendor API; handles API-key authentication, failure simulation, and commission calculation. |
| `packages/shared` | Shared Zod contract, domain limits, API error shape, and structured logger. |
| `apps/*/src/__tests__`, `packages/shared/src/__tests__` | Co-located unit and integration tests; web edge tests also live in `apps/web/server/__tests__`. |
| `docs/reference` | Architecture, API, web app, and original task references. |
| `docs/adrs` | Numbered Architecture Decision Records (ADRs). |
| `.agents/skills` | Repository-local agent skills. |
| `docker-compose.yml` | Three-service Docker Compose stack; only the web service publishes a host port. |
| `package.json`, `biome.json` | Yarn workspace scripts and repository-wide Biome lint/format configuration. |

## Skills

| Skill | When to use |
| --- | --- |
| [`grilling`](.agents/skills/grilling/SKILL.md) | When the user wants to stress-test a plan, decision, or idea, or uses a "grill" trigger phrase. |
| [`grill-with-docs`](.agents/skills/grill-with-docs/SKILL.md) | Only when explicitly invoked; use for a design interview that sharpens a plan while producing documentation such as ADRs and a glossary. |

## Verification

Run commands from the repository root. Before finishing a changeset, verify lint, formatting, tests with coverage, and the build.

### Local / Yarn

Local verification requires Node.js 24 or later. Install dependencies once with `yarn install --immutable`.

| Check | Command |
| --- | --- |
| Lint | `yarn lint` |
| Format (read-only check) | `yarn biome format .` |
| Tests and coverage gates | `yarn test:coverage` |
| Build all workspaces | `yarn build` |

Use `yarn test` for a faster test run without coverage during development. Use `yarn format` to apply formatting and safe fixes, then rerun the checks and review the diff for unrelated changes.

### Docker

Verify all three production images separately:

```bash
docker compose build
```

For a runtime smoke test, first configure `.local-secrets` as described in the [README](README.md#quick-start-docker), then run:

```bash
docker compose up --build -d
docker compose ps
docker compose down
```

## Git

- Limit each changeset to a single feature, bug fix, or refactor, with no unrelated changes.
- Keep commits and pull requests focused on that same single change.
- Briefly describe what changed in commits and pull requests, but focus on how and why key decisions were made.

## Documentation

- [README](README.md) — setup, local and Docker commands, configuration, security, and observability.
- [Architecture reference](docs/reference/ARCHITECTURE.md) — C4 views, component responsibilities, deployment, and cross-cutting rules.
- [API reference](docs/reference/API.md) — routes, payloads, errors, retries, logging, and request examples.
- [Web app reference](docs/reference/WEB-APP.md) — sign-in, form behavior, page states, errors, and accessibility.
- [Original task](docs/reference/TASK.md) — the original exercise brief and requirements.
- [ADR-001](docs/adrs/ADR-001-typescript-monorepo-with-yarn-4.md) — TypeScript monorepo with Yarn 4.
- [ADR-002](docs/adrs/ADR-002-backend-for-frontend-security-topology.md) — backend-for-frontend security topology.
- [ADR-003](docs/adrs/ADR-003-the-contract-as-shared-code.md) — the contract as shared code.
- [ADR-004](docs/adrs/ADR-004-vendor-failure-simulation.md) — vendor failure simulation.
- [ADR-005](docs/adrs/ADR-005-retry-policy-with-exponential-backoff.md) — retry policy with exponential backoff.
- [ADR-006](docs/adrs/ADR-006-test-strategy-and-coverage-gates.md) — test strategy and coverage gates.
- [ADR-007](docs/adrs/ADR-007-docker-and-the-secrets-split.md) — Docker design and the secrets split.
- [ADR-008](docs/adrs/ADR-008-commission-domain-rules.md) — commission domain rules.

Update the relevant reference when behavior changes and record significant architecture decisions in an ADR.
