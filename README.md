# Commission Quote App

This repository contains a lending platform tool. A staff member enters loan details. The tool returns a commission quote from the quote service. The repository also contains a mock of the third-party vendor Commission Quote API. The real vendor API is under construction. The mock follows the agreed contract.

## Components

| Package | Purpose | Port |
| --- | --- | --- |
| `apps/web` | The web app. A form, a quote display, and a status region. | 5173 |
| `apps/quote-api` | The quote API. It holds the vendor API key. It calls the vendor API for the web app. | 3001 |
| `apps/vendor-api` | The mock vendor API. It needs a valid `x-api-key` header. It fails 3 requests in 100 at random. | 3002 |
| `packages/shared` | The agreed contract as code. Zod schemas, domain limits, and the logger. The three apps share it. | - |

## Architecture

```
Browser ── POST /api/quotes ──> quote API ── POST /v1/quotes + x-api-key ──> vendor API (mock)
   ^                                │
   └── quote or friendly error ─────┘
```

The browser never receives the vendor API key. The quote API stores the key in an environment variable. The vendor API checks the key on every request.

## Requirements

- Node.js 24 or later.
- Yarn 4. Corepack downloads it from the `packageManager` field. No install is needed.
- Docker (optional). Use it for the one-command stack.

## Quick start: local development

1. Install the dependencies:

   ```bash
   yarn install
   ```

2. Create the secrets file. The repository tracks the template. Git ignores the copy:

   ```bash
   cp .local-secrets.example .local-secrets
   ```

3. Start all three apps. The command builds the shared package first:

   ```bash
   yarn dev
   ```

4. Open `http://localhost:5173` in a browser.

## Quick start: Docker

1. Create the secrets file:

   ```bash
   cp .local-secrets.example .local-secrets
   ```

2. Build and start the stack:

   ```bash
   docker compose up --build -d
   ```

3. Open `http://localhost:5173` in a browser.

4. Stop the stack:

   ```bash
   docker compose down
   ```

Each image uses a multi-stage build. The dependency layer repeats only when the manifests change. Compose starts each service after the service before it becomes healthy.

## Tests

Each command runs every package. The coverage threshold is 80 percent on lines, statements, functions, and branches. A package below the threshold fails its run.

```bash
yarn test            # run all tests
yarn test:coverage   # run all tests with coverage gates
```

The test suites cover the items that matter most:

- The vendor API rejects a missing or unknown key. It rejects invalid data. It returns the contract shape. The failure simulation obeys the configured rate.
- The quote API validates input. It retries transient vendor failures. It maps each vendor failure to a friendly message. It answers within the deadline.
- The web app validates the form. It shows the loading, success, and error states. It renders the quote in AUD. `jest-axe` checks the pages for WCAG violations.
- The shared package validates the contract at every boundary value.

## Lint and format

Biome checks lint and format for the whole repository:

```bash
yarn lint    # check without changes
yarn format  # format and apply safe fixes
```

## Configuration

`.env` contains local values only. The repository tracks this file. It contains no secrets.

| Variable | Default | Used by | Purpose |
| --- | --- | --- | --- |
| `QUOTE_API_PORT` | 3001 | quote API | The listen port. |
| `VENDOR_API_PORT` | 3002 | vendor API | The listen port. |
| `VENDOR_API_BASE_URL` | `http://localhost:3002` | quote API | The vendor API address. Compose sets `http://vendor-api:3002`. |
| `VENDOR_FAILURE_RATE` | 0.03 | vendor API | The fraction of requests that fail at random. |
| `WEB_ORIGIN` | `http://localhost:5173` | quote API | The browser origins that CORS allows. Separate values with commas. |
| `VENDOR_ATTEMPT_TIMEOUT_MS` | 5000 | quote API | The timeout for one vendor attempt. |
| `VENDOR_MAX_RETRIES` | 3 | quote API | The retries after the first attempt. |
| `VENDOR_BACKOFF_MS` | `250,500,1000` | quote API | The wait before each retry. One value per retry. |
| `QUOTE_REQUEST_DEADLINE_MS` | 25000 | quote API | The total time budget for one request. |

`.local-secrets` contains the secrets. Git ignores this file. Compose mounts it through `env_file`. The apps also read it in local development.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VENDOR_API_KEY` | quote API | The key that the quote API sends to the vendor API. |
| `VENDOR_API_KEYS` | vendor API | The keys that the vendor API accepts. Separate keys with commas. |

Both APIs fail fast when a value is missing. The error message names the file and the variable.

### Failure demo

Set `VENDOR_FAILURE_RATE=1` in `.env`. Then every vendor request fails with a 503. This setting shows the retry behavior and the error state in the browser. Set the value back to `0.03` after the demo.

## Security notes

- The vendor API key never reaches the browser. Only the quote API holds it.
- The APIs never write the key to the logs. A test enforces this rule.
- The vendor API answer for a missing key and an unknown key is the same. The caller learns nothing.
- CORS allows the configured origins only. The default allows the Vite dev origin.
- CSRF: out of scope. The app uses no cookies and no session. A JSON body and same-origin calls cover the current scope.
- Staff SSO: out of scope for this exercise. The README lists it under future work.
- The request body limit is 100 kB. Larger bodies get a 413 response.
- Both APIs handle SIGINT and SIGTERM. In-flight requests finish. The process exits within 10 seconds.

## Observability

Each API writes one JSON line per event to standard output. Docker collects the lines. Every request-scoped line carries the same `requestId` across the quote API and the vendor API.

```json
{
  "timestamp": "2026-12-01T10:00:00.000Z",
  "level": "info",
  "app": "quote-api",
  "machine": "a1b2c3",
  "task": "generate-quote",
  "requestId": "r-4f2a",
  "message": "Quote generated",
  "statusCode": 200,
  "attempts": 1,
  "durationMs": 42
}
```

The level is `info`, `warn`, or `error`. The `machine` field holds the host name or the container ID.

## Documentation

- [docs/reference/API.md](docs/reference/API.md) documents both APIs: routes, payloads, error codes, and retry rules.
- [docs/reference/WEB-APP.md](docs/reference/WEB-APP.md) documents the web app: fields, limits, states, and accessibility.
- [docs/adrs/](docs/adrs/) holds the numbered Architecture Decision Records.
- [docs/reference/TASK.md](docs/reference/TASK.md) holds the original exercise brief.

## With more time

- Persist every quote. Lending systems need a trace of each quote for audit.
- Add staff SSO. The tool serves internal staff.
- Add tracing and metrics. OpenTelemetry spans for each request. Prometheus counters for vendor failures.
- Add a circuit breaker for the vendor API. It would stop long waits during a vendor outage.
- Add rate limiting for the quote API.
- Split the shared package into a browser build and a server build. This removes the interop override in the Vite config.
- Add a CI pipeline. Run lint, tests, and the Docker build on each push.
- Add end-to-end tests. Drive the full stack in a Compose environment.
- Trim the runtime images. `yarn workspaces focus` installs only production dependencies.

## AI usage

This section records how AI assisted the work, as the task requires.

- The design came from a structured question-and-answer session between the candidate and an AI agent (GLM via OpenCode). The agent asked the questions. The candidate made every decision: stack, topology, contract, domain rules, retry policy, tooling, and documentation rules.
- The AI agent wrote the initial code for each package from the agreed plan: scaffold, shared contract, vendor API, quote API, web app, Docker files, and tests.
- The candidate reviewed, corrected, and tested every line. Examples of corrections made during review: the Yarn 4 workspace binary paths, the env file resolution from the workspace directory, the rollup named-export problem in the Vite build, the CJS logger leaking into the browser bundle, and the jest-axe matcher usage.
- The AI agent wrote the first draft of this README and the docs. The candidate owns the final text.

The candidate can explain any part of this codebase: the structure, the behavior, and the trade-offs. The next stage can extend this codebase in a live session.
