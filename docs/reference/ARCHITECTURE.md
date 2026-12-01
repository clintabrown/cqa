# Architecture Reference

This document describes the architecture of the Commission Quote App. The document follows the C4 model. The C4 model shows a software system at four levels. Each level adds more detail.

| Level | This document shows |
| --- | --- |
| Context | The users and the external systems of the app. |
| Container | The deployable parts of the app and the links between them. |
| Component | The code modules inside each part. |
| Code | The source itself. This document does not show this level. |

For the routes, the payloads, and the error codes, read [API.md](API.md). For the page behavior, read [WEB-APP.md](WEB-APP.md). Each decision has a record in [docs/adrs](../adrs/).

## System context

The app serves one user: a staff member of the lending platform. The staff member enters loan details. The app returns a commission quote.

The app calls one external system: the vendor Commission Quote API. This service is under construction. The repository holds a mock of the service. The mock follows the agreed contract. [ADR-004](../adrs/ADR-004-vendor-failure-simulation.md) records the failure simulation of the mock.

```mermaid
C4Context
title System context for the Commission Quote App

Person(staff, "Staff member", "A member of the lending platform staff. This person enters loan details and reads the quote.")
System(cqa, "Commission Quote App", "Generates a commission quote from the loan details.")
System_Ext(realVendor, "Vendor Commission Quote API", "The third-party quote service. This service is under construction. The mock in this repository follows the agreed contract.")

Rel(staff, cqa, "Uses", "Browser, HTTPS")
Rel(cqa, realVendor, "Requests quotes", "JSON, HTTPS, x-api-key")
```

One security rule sets the context: a browser must never hold a third-party API key. The quote API separates the browser from the vendor API. [ADR-002](../adrs/ADR-002-backend-for-frontend-security-topology.md) records this topology.

## Containers

```mermaid
C4Container
title Container diagram for the Commission Quote App

Person(staff, "Staff member", "A member of the lending platform staff. This person enters loan details and reads the quote.")

System_Boundary(cqa, "Commission Quote App") {
    Container(web, "Web app", "React SPA, Vite, nginx", "One page: a form, a quote display, and a status region.")
    Container(quoteApi, "Quote API", "Node.js, Express", "The backend for the web app. Holds the vendor key. Retries vendor failures and maps them to friendly errors.")
    Container(vendorApi, "Vendor API", "Node.js, Express", "The mock of the third-party vendor. Checks the API key. Fails 1 request in 100 at random.")
    Container(shared, "Shared package", "TypeScript library, Zod", "The contract as code: schemas, domain limits, the error shape, and the logger.")
}

System_Ext(realVendor, "Vendor Commission Quote API", "The third-party quote service. This service is under construction.")

Rel(staff, web, "Uses", "Browser, staff sign-in")
Rel(web, quoteApi, "Generates a quote", "POST /api/quotes, JSON, x-quote-api-key")
Rel(quoteApi, vendorApi, "Requests a quote", "POST /v1/quotes, JSON, x-api-key")
Rel(vendorApi, realVendor, "Is a mock of", "Same contract and payloads")
Rel(web, shared, "Validates input and output", "TypeScript import, @cqa/shared/contract")
Rel(quoteApi, shared, "Validates payloads and logs", "TypeScript import, @cqa/shared")
Rel(vendorApi, shared, "Validates payloads and logs", "TypeScript import, @cqa/shared")
```

| Container | Technology | Purpose | Port |
| --- | --- | --- | --- |
| Web app | React SPA. Vite builds it. nginx serves it in Docker. | One page: a form, a quote display, and a status region. | 5173 |
| Quote API | Node.js 24, Express, TypeScript. | The backend for the web app. It holds the vendor key. It checks the proxy key. It limits requests. It retries vendor failures. It maps each failure to friendly text. | 3001, not published |
| Vendor API | Node.js 24, Express, TypeScript. | The mock of the third-party vendor. It checks the API key. It fails 1 request in 100 at random. | 3002, not published |
| Shared package | TypeScript library with Zod. | The contract as code: schemas, domain limits, the error shape, and the logger. | - |

The workspace names: `@cqa/web`, `@cqa/quote-api`, `@cqa/vendor-api`, `@cqa/shared`.

### Repository layout

The repository is a Yarn 4 workspace with the `node-modules` linker. [ADR-001](../adrs/ADR-001-typescript-monorepo-with-yarn-4.md) records this choice. The workspaces live in `apps/*` and `packages/*`. Each workspace lists its own dependencies.

The build order matters. The shared package builds first. Each app compiles against its output in `packages/shared/dist`. The commands `yarn dev`, `yarn build`, and `yarn test` all build the shared package first.

### Responsibilities

**The web app.**

- Validates the form values against the shared schemas before a request.
- Sends `POST /api/quotes` to its own origin. A proxy forwards the call. See "Deployment".
- Shows the loading, success, and error states.
- Aborts the request after 30 seconds. This guard fires only when the quote API fails to answer.

**The quote API.**

- Requires the proxy key on `POST /api/quotes`. The web proxy sets it. A browser value is not trusted. Origin is not a credential.
- Limits authorized quote requests and caps in-flight vendor calls. Unauthorized calls do not call the vendor and do not consume the rate limit.
- Validates each request body against the shared request schema.
- Calls `POST /v1/quotes` with the `x-api-key` header.
- Retries a 5xx answer, a timeout, or a network error. It makes up to 3 retries.
- Does not retry a 401, a 400, or a malformed answer. Those failures repeat.
- Maps each vendor failure kind to one status code, one error code, and one friendly message.
- Enforces a total deadline of 25 seconds per request.

**The vendor API.**

- Checks the `x-api-key` header against its key list. A missing key and an unknown key get the same answer.
- Validates each request body against the shared request schema.
- Fails valid requests at random. The default rate is 0.03.
- Calculates the quote with the domain rules of [ADR-008](../adrs/ADR-008-commission-domain-rules.md).

**The shared package.**

- Holds the request schema and the response schema.
- Holds the domain limits: amount 1000 to 5000000 AUD, term 6 to 360 months, bands LOW, MEDIUM, HIGH.
- Holds the one error body shape for both APIs.
- Holds the structured logger.
- Serves all three apps. The web app imports the browser-safe entry `@cqa/shared/contract`. The APIs import the full barrel `@cqa/shared`. [ADR-003](../adrs/ADR-003-the-contract-as-shared-code.md) records this split.

### How the containers communicate

- The browser never calls the vendor API. Only the quote API does.
- The quote API sends the vendor key in the `x-api-key` header. The vendor API checks the key on every request.
- The web proxy sends the quote key in the `x-quote-api-key` header. The quote API checks the key before it parses the body.
- Both APIs limit the request body to 100 kB. A larger body gets a 413.
- The quote API accepts an `x-request-id` header from the caller, or it makes a new ID. It echoes the ID in the response. It sends the same ID to the vendor API. The logs of both APIs carry the ID. This ID correlates one request across both APIs.

### The quote request flow

1. The staff member enters the three values and selects "Generate quote".
2. The web app validates the values with the shared request schema. Invalid values stop the flow. The app shows the field errors and sends no request.
3. The web app sends `POST /api/quotes` to its own origin. The proxy adds the quote key and forwards the call to the quote API.
4. The quote API checks the quote key and the rate limit. Then it validates the body again with the same schema.
5. The quote API sends `POST /v1/quotes` with the key header. It makes up to four attempts inside the deadline.
6. The vendor API checks the key and validates the body. Then it applies the failure simulation.
7. The vendor API calculates the quote and returns it.
8. The quote API validates the vendor answer against the shared response schema. A malformed answer never reaches the browser.
9. The web app shows the quote card, or a friendly error. The status region announces the outcome.

## Components

Each diagram shows the inside of one container. Each table names the file of each component. The test suites live next to the source in `src/__tests__/`.

### The web app

```mermaid
C4Component
title Component diagram for the web app

Container_Boundary(web, "Web app") {
    Component(entry, "Entry point", "src/main.tsx", "Renders the App on the page.")
    Component(app, "App", "src/App.tsx, React", "Holds the page state. Validates the form values. Handles the submit. Moves the focus to the status region.")
    Component(quoteForm, "Quote form", "src/components/QuoteForm.tsx, React", "Renders three fields with labels. Shows the field errors. Disables the button while the request runs.")
    Component(errorBanner, "Error banner", "src/components/ErrorBanner.tsx, React", "Renders the friendly error message.")
    Component(quoteResult, "Quote result", "src/components/QuoteResult.tsx, React", "Renders the quote card: the quote ID, the rate as a percentage, and the total in AUD.")
    Component(apiClient, "Quote API client", "src/api/quote-api.ts", "Sends the request to /api/quotes. Aborts after 30 seconds. Validates the response body. Converts each failure to friendly text.")
}

Rel(entry, app, "Renders")
Rel(app, quoteForm, "Renders")
Rel(app, errorBanner, "Renders on error")
Rel(app, quoteResult, "Renders on success")
Rel(app, apiClient, "Sends the request through")
```

| Component | File | Responsibility |
| --- | --- | --- |
| Entry point | `src/main.tsx` | Renders the App on the page. |
| App | `src/App.tsx` | Holds the page state: values, status, quote, error text, field errors. Validates the form values with the shared schema. Handles the submit. Moves the keyboard focus to the status region. |
| Quote form | `src/components/QuoteForm.tsx` | Renders the three fields with visible labels. Ties each error text to its field. Disables the button while the request runs. |
| Error banner | `src/components/ErrorBanner.tsx` | Renders a heading and one friendly message. Uses the alert role. |
| Quote result | `src/components/QuoteResult.tsx` | Renders the quote card. The rate shows as a percentage with two decimals. The total shows in the AUD currency format. The quote ID shows in a monospace font. |
| Quote API client | `src/api/quote-api.ts` | Sends `POST /api/quotes`. Aborts after 30 seconds. Validates the response body with the shared response schema. Converts each failure to friendly text. |

The page styles live in `src/index.css`. The page centers in a column of 560 pixels.

### The quote API

```mermaid
C4Component
title Component diagram for the quote API

Container_Boundary(quoteApi, "Quote API") {
    Component(entry, "Entry point", "src/main.ts", "Loads the env files. Reads the config. Creates the app. Starts the listener. Registers the shutdown.")
    Component(config, "Config", "src/config.ts", "Reads and validates the environment. Fails fast when a key is missing. Checks the admission limits and one backoff value per retry.")
    Component(appFactory, "App factory", "src/server.ts", "Builds the Express app: CORS, the request ID, the quote key and rate limit, the body limit, the health route, and the error handlers.")
    Component(quotesRouter, "Quotes router", "src/routes/quotes.ts", "Serves POST /api/quotes. Validates the body. Caps in-flight vendor calls. Maps each vendor failure kind to one friendly response.")
    Component(vendorClient, "Vendor quote client", "src/services/vendor-quote-client.ts", "Calls POST /v1/quotes with the key. Applies the attempt timeout, the backoff, the retry count, and the deadline. Validates the vendor answer against the response schema.")
    Component(shutdown, "Shutdown", "src/shutdown.ts", "Handles SIGINT and SIGTERM. Stops new connections. Finishes in-flight requests. Exits within 10 seconds.")
}

Rel(entry, config, "Reads")
Rel(entry, appFactory, "Creates the app with")
Rel(entry, shutdown, "Registers")
Rel(appFactory, quotesRouter, "Mounts")
Rel(quotesRouter, vendorClient, "Requests a quote through")
```

| Component | File | Responsibility |
| --- | --- | --- |
| Entry point | `src/main.ts` | Loads the two env files. Reads the config. Creates the app. Starts the listener on the configured host and port. Registers the shutdown. |
| Config | `src/config.ts` | Reads and validates the environment with Zod. Fails fast when `VENDOR_API_KEY` or `QUOTE_API_KEY` is missing or a placeholder. Checks the admission limits and one backoff value per retry. |
| App factory | `src/server.ts` | Builds the Express app: CORS, the request ID middleware, the quote key and rate limit, the 100 kB body limit, `GET /health`, and the error handlers. The factory does not listen. The entry point listens. The tests drive the factory without a listener. |
| Quotes router | `src/routes/quotes.ts` | Serves `POST /api/quotes`. Validates the body with the shared request schema. Caps in-flight vendor calls. Maps each vendor failure kind to one status code, one error code, and one message. |
| Vendor quote client | `src/services/vendor-quote-client.ts` | Calls `POST /v1/quotes` with the key header and the request ID. Applies a 5000 ms timeout per attempt. Retries a 5xx, a timeout, or a network error with the backoff 250, 500, 1000 ms. Stops the chain inside the 25 second deadline. Validates each vendor answer against the response schema. |
| Shutdown | `src/shutdown.ts` | Handles SIGINT and SIGTERM. Stops new connections. Finishes in-flight requests. Exits within 10 seconds. |

Every component takes injected dependencies. The tests inject the fetch, the clock, the sleep, and the logger. No test waits on real time.

### The vendor API

```mermaid
C4Component
title Component diagram for the vendor API

Container_Boundary(vendorApi, "Vendor API") {
    Component(entry, "Entry point", "src/main.ts", "Loads the env files. Reads the config. Creates the app. Starts the listener. Registers the shutdown.")
    Component(config, "Config", "src/config.ts", "Reads the port, the failure rate, and the key list. Fails fast when the key list is missing.")
    Component(appFactory, "App factory", "src/server.ts", "Builds the Express app: the request ID, the body limit, the health route, and the error handlers.")
    Component(quotesRouter, "Quotes router", "src/routes/quotes.ts", "Serves POST /v1/quotes. Checks the key. Validates the body. Applies the failure simulation after both checks.")
    Component(commission, "Commission service", "src/services/commission.ts", "Holds the rate per risk band. Calculates the total commission. Makes a new quote ID.")
    Component(shutdown, "Shutdown", "src/shutdown.ts", "Handles SIGINT and SIGTERM. Stops new connections. Finishes in-flight requests. Exits within 10 seconds.")
}

Rel(entry, config, "Reads")
Rel(entry, appFactory, "Creates the app with")
Rel(entry, shutdown, "Registers")
Rel(appFactory, quotesRouter, "Mounts")
Rel(quotesRouter, commission, "Creates the quote with")
```

| Component | File | Responsibility |
| --- | --- | --- |
| Entry point | `src/main.ts` | Loads the two env files. Reads the config. Creates the app. Starts the listener on the port. Registers the shutdown. |
| Config | `src/config.ts` | Reads the port, the failure rate, and the key list. Fails fast when `VENDOR_API_KEYS` is missing. |
| App factory | `src/server.ts` | Builds the Express app: the request ID middleware, the 100 kB body limit, `GET /health`, and the error handlers. The factory does not listen. |
| Quotes router | `src/routes/quotes.ts` | Serves `POST /v1/quotes`. Checks the key against the list. Validates the body with the shared schema. Applies the failure simulation after both checks. Calculates the quote on success. |
| Commission service | `src/services/commission.ts` | Holds the rate per band: LOW 0.0125, MEDIUM 0.0175, HIGH 0.025. Calculates `loanAmount x rate x months / 12`, rounded to two decimals. Makes a new UUID for each quote. |
| Shutdown | `src/shutdown.ts` | Handles SIGINT and SIGTERM. Stops new connections. Finishes in-flight requests. Exits within 10 seconds. |

### The shared package

```mermaid
C4Component
title Component diagram for the shared package

Container_Boundary(shared, "Shared package, @cqa/shared") {
    Component(constants, "Constants", "src/constants.ts", "Holds the domain limits: amount 1000 to 5000000 AUD, term 6 to 360 months, bands LOW MEDIUM HIGH.")
    Component(contract, "Contract", "src/contract.ts", "Holds the request schema and the response schema. This module imports no Node-only code.")
    Component(apiError, "API error", "src/api-error.ts", "Holds the one error body shape. Builds every error response of both APIs.")
    Component(logger, "Logger", "src/logger.ts", "Writes one JSON line per event. This module needs Node.js.")
    Component(barrel, "Barrel", "src/index.ts", "Re-exports every module. The server apps import this entry.")
}

Rel(contract, constants, "Uses the limits from")
Rel(barrel, contract, "Re-exports")
Rel(barrel, apiError, "Re-exports")
Rel(barrel, logger, "Re-exports")
```

| Component | File | Responsibility |
| --- | --- | --- |
| Constants | `src/constants.ts` | Holds the domain limits of the contract: amount 1000 to 5000000 AUD, term 6 to 360 months, bands LOW, MEDIUM, HIGH. |
| Contract | `src/contract.ts` | Holds `QuoteRequestSchema` and `QuoteResponseSchema`. The web app imports this module through the entry `@cqa/shared/contract`. The module imports no Node-only code. |
| API error | `src/api-error.ts` | Holds the one error body shape of the system. Builds every error response of both APIs. |
| Logger | `src/logger.ts` | Writes one JSON line per event to standard output. Takes an injectable writer. This module needs Node.js. The web app does not import it. |
| Barrel | `src/index.ts` | Re-exports every module with explicit names. The server apps import this entry. |

The web bundler needs one interop override for the linked CJS package. A dual-format build would remove it. [ADR-003](../adrs/ADR-003-the-contract-as-shared-code.md) records this trade-off.

## Deployment

The app runs in two ways.

**Local development.** `yarn dev` starts the three workspaces. Vite serves the web app on `127.0.0.1:5173` and shows the staff sign-in form. Vite proxies `/api` to the quote API on port 3001, forwards the staff `Authorization` header, and adds the proxy key. Both APIs bind to `127.0.0.1`.

**Docker Compose.** `docker compose up --build` builds three images and starts three services. Compose starts each service after the service before it becomes healthy.

| Service | Runtime image | Host port | Depends on | Health check |
| --- | --- | --- | --- | --- |
| `vendor-api` | `node:24-alpine` with the compiled output | Not published | Nothing | `GET /health` every 5 seconds |
| `quote-api` | `node:24-alpine` with the compiled output | Not published | `vendor-api`, healthy | `GET /health` every 5 seconds |
| `web` | `nginx:alpine` with the static bundle | 5173, mapped to 80 | `quote-api`, healthy | None |

The browser calls its own origin in both modes. A proxy forwards each API call:

- In local development, the Vite dev server proxies `/api` to port 3001, forwards the staff `Authorization` header, and adds the proxy key.
- In Compose, nginx serves the bundle on port 80. Nginx proxies `/api/` to `quote-api:3001`. Compose maps host port 5173 to container port 80.

The web container is the only published service. The quote API and the vendor API are reachable only on the Compose network. In local development both APIs bind to `127.0.0.1`. The app shell is public in both modes so the sign-in form can load. The quote API checks the staff credential on every `/api` call and answers 401 without a `WWW-Authenticate` header. The proxy sets the quote key on the proxied request and replaces any client-supplied value.

CORS is a browser policy. It stops a foreign page from reading a response. It does not authorize a caller, because a non-browser caller can omit `Origin` or set an allowed value.

Each image uses a multi-stage build: a dependency stage, a build stage, and a runtime stage. The dependency stage copies the manifests and the lockfile only. Docker repeats that layer only when the manifests change. The runtime stage carries the compiled output. No build tool runs in it. [ADR-007](../adrs/ADR-007-docker-and-the-secrets-split.md) records the Docker design.

### Configuration and secrets

Two env files feed the stack. [ADR-007](../adrs/ADR-007-docker-and-the-secrets-split.md) records the split.

| File | Contents | Version control |
| --- | --- | --- |
| `.env` | Local values: the ports, the bind addresses, the vendor base URL, the failure rate, the browser origins, the admission limits. No secrets. | The repository tracks this file. |
| `.local-secrets` | The API keys and the staff credential: `VENDOR_API_KEY`, `VENDOR_API_KEYS`, `QUOTE_API_KEY`, `STAFF_BASIC_AUTH_USER`, `STAFF_BASIC_AUTH_PASSWORD`. | Git ignores this file. |

- Compose mounts both files through `env_file` for the APIs. The web container mounts `.local-secrets` read-only at `/run/secrets/local-secrets`, so the vendor key never enters its environment. The secrets never enter an image. The `.dockerignore` excludes them from the build context.
- In local development, each API reads both files with dotenv. Each API resolves the files from the module location, not from the working directory.
- Both APIs fail fast when a secret is missing. The error message names the file and the variable.
- The full variable list lives in the [README](../../README.md#configuration). The retry variables: `VENDOR_ATTEMPT_TIMEOUT_MS` (5000), `VENDOR_MAX_RETRIES` (3), `VENDOR_BACKOFF_MS` (250,500,1000), `QUOTE_REQUEST_DEADLINE_MS` (25000).

## Security rules

[ADR-002](../adrs/ADR-002-backend-for-frontend-security-topology.md) records the security topology.

- Only the quote API holds the vendor key. The key never reaches the browser bundle.
- The quote API key is held by the web proxy. The browser never sees it.
- The APIs never log a key or the auth headers. A test enforces this rule.
- The vendor API gives the same answer for a missing key and an unknown key. The caller learns nothing.
- The quote API gives the same answer for a missing proxy key and a wrong proxy key. It does not call the vendor for either.
- The quote API requires the staff sign-in on every `/api` call. The app shell is public and shows the sign-in form. The proxy forwards the staff `Authorization` header and adds the proxy key. Origin is not a credential.
- Only the web container publishes a host port. The quote API and the vendor API are not published.
- The quote API limits authorized requests and caps in-flight vendor calls. Nginx limits requests per client address.
- The request body limit is 100 kB. Larger bodies get a 413.
- CSRF: the app uses no cookies and no session. Staff SSO: future work. When SSO adds a cookie, it needs `SameSite`, CSRF protection, and a Host allowlist.

## Reliability rules

[ADR-005](../adrs/ADR-005-retry-policy-with-exponential-backoff.md) records the retry policy. [ADR-004](../adrs/ADR-004-vendor-failure-simulation.md) records the failure simulation.

- One attempt gets 5000 ms. The whole request gets 25 seconds.
- The client retries a 5xx, a timeout, or a network error. It makes up to 3 retries. The waits are 250 ms, then 500 ms, then 1000 ms.
- The client does not retry a 401, a 400, or a malformed answer. Those failures repeat.
- The worst case is four attempts of 5000 ms plus 1750 ms of backoff. The deadline never cuts a full retry chain short.
- The web app aborts after 30 seconds. The guard fires only when the quote API itself fails to answer.
- Both APIs handle SIGINT and SIGTERM. In-flight requests finish. The process exits within 10 seconds.
- The failure simulation runs after the key check and the validation. Auth and contract behavior stay deterministic.
- The quote API rejects a request with 503 `QUOTE_SERVICE_BUSY` when the in-flight cap is full, and with 429 `RATE_LIMITED` when the caller passes the rate limit.

## Observability

- Each API writes one JSON line per event to standard output. Docker collects the lines.
- Every line carries a timestamp, a level, the app name, the machine, the task, the request ID, and the message.
- The `requestId` field correlates one request across both APIs.
- The log field schema lives in [API.md](API.md#logging).

## Decisions

| Record | Decision |
| --- | --- |
| [ADR-001](../adrs/ADR-001-typescript-monorepo-with-yarn-4.md) | A TypeScript monorepo with Yarn 4 workspaces. |
| [ADR-002](../adrs/ADR-002-backend-for-frontend-security-topology.md) | The backend-for-frontend security topology. |
| [ADR-003](../adrs/ADR-003-the-contract-as-shared-code.md) | The contract as shared code. |
| [ADR-004](../adrs/ADR-004-vendor-failure-simulation.md) | The vendor failure simulation. |
| [ADR-005](../adrs/ADR-005-retry-policy-with-exponential-backoff.md) | The retry policy with exponential backoff. |
| [ADR-006](../adrs/ADR-006-test-strategy-and-coverage-gates.md) | The test strategy and the coverage gates. |
| [ADR-007](../adrs/ADR-007-docker-and-the-secrets-split.md) | Docker and the secrets split. |
| [ADR-008](../adrs/ADR-008-commission-domain-rules.md) | The commission domain rules. |

[ADR-006](../adrs/ADR-006-test-strategy-and-coverage-gates.md) records the test strategy: Jest in every package, injected dependencies, an in-process integration suite, and a coverage gate of 80 percent on lines, statements, functions, and branches.

## Related documents

- [README.md](../../README.md) — the quick start, the commands, and the configuration tables.
- [API.md](API.md) — the routes, the payloads, the error codes, and the retry rules.
- [WEB-APP.md](WEB-APP.md) — the page fields, the states, and the accessibility rules.
- [TASK.md](TASK.md) — the original exercise brief.
