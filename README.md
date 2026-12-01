# Commission Quote App

This repository contains a lending platform tool. A staff member enters loan details. The tool returns a commission quote from the quote service. The repository also contains a mock of the third-party vendor Commission Quote API. The real vendor API is under construction. The mock follows the agreed contract.

## Components

| Package | Purpose | Host port |
| --- | --- | --- |
| `apps/web` | The web app. A form, a quote display, and a status region. | 5173 |
| `apps/quote-api` | The quote API. It holds the vendor API key. It calls the vendor API for the web app. | Not published |
| `apps/vendor-api` | The mock vendor API. It needs a valid `x-api-key` header. It fails 1 request in 100 at random. | Not published |
| `packages/shared` | The agreed contract as code. Zod schemas, domain limits, and the logger. The three apps share it. | - |

Only the web container publishes a host port. Nginx proxies `/api/` to the quote API over the Compose network. The quote API and the vendor API are reachable only from that network. In local development both APIs bind to `127.0.0.1`.

## Architecture

```
Browser ── POST /api/quotes ──> quote API ── POST /v1/quotes + x-api-key ──> vendor API (mock)
   ^                                │
   └── quote or friendly error ─────┘
```

The browser never receives the vendor API key or the quote API key. The quote API stores the vendor key as a secret. The web proxy stores the quote API key and sets it on the forwarded request. The vendor API checks its key on every request.

## Requirements

- Node.js 24 or later.
- Yarn 4. Corepack downloads it from the `packageManager` field. No install is needed.
- Docker (optional). Use it for the one-command stack.

## Quick start: Docker

1. Create the secrets file and replace the placeholder values. The local development steps below show how to generate them:

   ```bash
   cp .local-secrets.example .local-secrets
   chmod 600 .local-secrets
   ```

2. Build and start the stack:

   ```bash
   docker compose up --build -d
   ```

3. Open `http://localhost:5173` in a browser. Sign in with the staff user and password from `.local-secrets`.

4. Stop the stack:

   ```bash
   docker compose down
   ```

Each image uses a multi-stage build. The dependency layer repeats only when the manifests change. Compose starts each service after the service before it becomes healthy.

## Quick start: local development

1. Install the dependencies:

   ```bash
   yarn install
   ```

2. Create the secrets file. The repository tracks the template. Git ignores the copy:

   ```bash
   cp .local-secrets.example .local-secrets
   chmod 600 .local-secrets
   ```

3. Edit `.local-secrets`. Replace the `replace-me` values. The stack refuses to start with the placeholders. Generate a quote API key and a staff password with:

   ```bash
   openssl rand -hex 32      # use for QUOTE_API_KEY
   openssl rand -base64 24   # use for STAFF_BASIC_AUTH_PASSWORD
   ```

4. Start all three apps. The command builds the shared package first:

   ```bash
   yarn dev
   ```

5. Open `http://localhost:5173` in a browser. Sign in with the staff user and password from `.local-secrets`.

## Tests

Each command runs every package. The coverage threshold is 80 percent on lines, statements, functions, and branches. A package below the threshold fails its run.

```bash
yarn test            # run all tests
yarn test:coverage   # run all tests with coverage gates
```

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
| `QUOTE_API_HOST` | 127.0.0.1 | quote API | The bind address. Compose sets `0.0.0.0` inside the container. |
| `VENDOR_API_PORT` | 3002 | vendor API | The listen port. |
| `VENDOR_API_HOST` | 127.0.0.1 | vendor API | The bind address. Compose sets `0.0.0.0` inside the container. |
| `VENDOR_API_BASE_URL` | `http://localhost:3002` | quote API | The vendor API address. Compose sets `http://vendor-api:3002`. |
| `VENDOR_FAILURE_RATE` | 0.01 | vendor API | The fraction of requests that fail at random. |
| `WEB_ORIGIN` | `http://localhost:5173` | quote API | The browser origins that CORS allows. Separate values with commas. |
| `VENDOR_ATTEMPT_TIMEOUT_MS` | 5000 | quote API | The timeout for one vendor attempt. |
| `VENDOR_MAX_RETRIES` | 3 | quote API | The retries after the first attempt. |
| `VENDOR_BACKOFF_MS` | `250,500,1000` | quote API | The wait before each retry. One value per retry. |
| `QUOTE_REQUEST_DEADLINE_MS` | 25000 | quote API | The total time budget for one request. |
| `QUOTE_MAX_IN_FLIGHT` | 8 | quote API | The most vendor calls that may run at once. |
| `QUOTE_RATE_LIMIT_MAX` | 60 | quote API | The most authorized quote requests accepted in one window. |
| `QUOTE_RATE_LIMIT_WINDOW_MS` | 60000 | quote API | The length of the rate-limit window. |

`.local-secrets` contains the secrets. Git ignores this file. In Compose, the APIs receive it through `env_file`, and the web container mounts it read-only at `/run/secrets/local-secrets`. The apps also read it in local development.

| Variable | Used by | Purpose |
| --- | --- | --- |
| `VENDOR_API_KEY` | quote API | The key that the quote API sends to the vendor API. |
| `VENDOR_API_KEYS` | vendor API | The keys that the vendor API accepts. Separate keys with commas. |
| `QUOTE_API_KEY` | quote API, web proxy | The key the proxy sends to the quote API. Use 16-128 letters, digits, underscores, or hyphens. |
| `STAFF_BASIC_AUTH_USER` | quote API | The staff user name for the sign-in form. |
| `STAFF_BASIC_AUTH_PASSWORD` | quote API | The staff password. Use at least 16 characters. |

Both APIs fail fast when a value is missing. The error message names the file and the variable. The quote API refuses placeholder staff credentials, and the web proxy refuses a placeholder `QUOTE_API_KEY`. Keep the file readable only by its owner: `chmod 600 .local-secrets`.

### Failure demo

Set `VENDOR_FAILURE_RATE=1` in `.env`. Then every vendor request fails with a 503. This setting shows the retry behavior and the error state in the browser. Set the value back to `0.01` after the demo.

## Security notes

- The vendor API key never reaches the browser. Only the quote API holds it.
- The quote API key never reaches the browser either. The web proxy sets it, and it replaces any client-supplied value.
- The APIs never write a key to the logs. A test enforces this rule.
- The vendor API answer for a missing key and an unknown key is the same. The caller learns nothing.
- The quote API answer for a missing proxy key and a wrong proxy key is the same. Unauthorized calls do not call the vendor and do not consume the rate limit.
- The quote API checks the staff credential on every `/api` call. After sign-in, the app stores the Basic `Authorization` header in `sessionStorage` for the current tab and explicitly sends it on API requests.
- The web proxy forwards the staff `Authorization` header and sets the private proxy key. The quote API checks both credentials before generating a quote.
- The Compose stack serves HTTP for local use. Basic auth does not encrypt the credential. Terminate TLS in front of the web container for any shared deployment.
- Origin is not a credential. A non-browser caller can omit `Origin` or set an allowed value. CORS stops a foreign page from reading a response. It does not authorize a caller.
- Compose publishes only the web port. The quote API and the vendor API are not published. In local development both APIs bind to `127.0.0.1`.
- The quote API limits authorized quote requests and caps in-flight vendor calls. Nginx adds a per-address request limit on `/api/`.
- CSRF: the app uses no cookies and no session. Staff SSO remains future work. When SSO adds a cookie, it needs `SameSite`, CSRF protection, and a Host allowlist.
- The request body limit is 100 kB. Larger bodies get a 413 response.
- Both APIs handle SIGINT and SIGTERM. In-flight requests finish. The process exits within 10 seconds.

## Observability

### Logging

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

- [docs/reference/ARCHITECTURE.md](docs/reference/ARCHITECTURE.md) documents the overall architecture: the C4 context, container, and component views, the deployment, and the cross-cutting rules.
- [docs/reference/API.md](docs/reference/API.md) documents both APIs: routes, payloads, error codes, and retry rules.
- [docs/reference/WEB-APP.md](docs/reference/WEB-APP.md) documents the web app: fields, limits, states, and accessibility.
- [docs/adrs/](docs/adrs/) holds the numbered Architecture Decision Records.
- [docs/reference/TASK.md](docs/reference/TASK.md) holds the original exercise brief.

## Future changes required

- Implement the third-party vendor API and deprecate the mock `vendor-api`.
- Replace the shared staff password with staff SSO for the web app. Basic auth is an interim gate.
- Persist every quote. Lending systems need a trace of each quote for audit.
- Add tracing and metrics. OpenTelemetry spans for each request. Prometheus counters for vendor failures.
- Instructions (AGENTS.md) and skills for agents.
- Add a circuit breaker for the vendor API. It would stop long waits during a vendor outage.
- Move the rate limit to a shared store. The current limit is per process, so each replica has its own budget.
- Split the shared package into a browser build and a server build. This removes the interop override in the Vite config.
- Add a CI pipeline. Run lint, tests, and the Docker build on each push.
- Add end-to-end tests. Drive the full stack in a Compose environment.

## AI usage

This section records how AI assisted the work, as the task requires.

- The design came from a structured question-and-answer session between the candidate and an AI agent using the [grill-with-docs](.agents/skills/grill-with-docs/SKILL.md) skill. The agent asked the questions. The candidate made every decision: stack, topology, contract, domain rules, retry policy, tooling, and documentation rules.
- The AI agent wrote the initial code for each package from the agreed plan: scaffold, shared contract, vendor API, quote API, web app, Docker files, and tests.
- The candidate reviewed, corrected, and tested every line.
- The candidate can explain any part of this codebase: the structure, the behavior, and the trade-offs.
