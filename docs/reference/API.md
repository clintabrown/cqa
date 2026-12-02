# API Reference

This document describes the two APIs of the Commission Quote App: the quote API and the vendor API. Both APIs speak JSON. Both APIs return errors in one shape.

## Conventions

- Every request body is JSON. Set `Content-Type: application/json`.
- The body limit is 100 kB. A larger body gets a 413 response.
- Every error body uses this shape:

  ```json
  {
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "The request data is not valid.",
      "details": [{ "path": "loanAmount", "message": "Enter a loan amount between 1000 and 5000000 AUD." }]
    }
  }
  ```

  The `details` array appears only on validation errors. Each entry names one field and the reason.

- Every response carries an `x-request-id` header. The APIs accept a caller `x-request-id` and echo it. The same value appears in the logs of both APIs.

## The quote request

Both APIs accept the same request payload.

| Field | Type | Limits | Description |
| --- | --- | --- | --- |
| `loanAmount` | number | 1000 to 5000000 | The loan amount in AUD. Decimals are allowed. |
| `loanTermInMonths` | number | 6 to 360 | The whole number of months. |
| `riskBand` | string | `LOW`, `MEDIUM`, `HIGH` | The risk band of the loan. |

Example request body:

```json
{
  "loanAmount": 25000,
  "loanTermInMonths": 36,
  "riskBand": "MEDIUM"
}
```

## The quote response

Both APIs return the same response payload on success.

| Field | Type | Description |
| --- | --- | --- |
| `quoteId` | UUID | The unique ID of this quote. Each request makes a new one. |
| `commissionRate` | number | The rate as a decimal fraction, for example 0.0175. |
| `totalCommission` | number | The total commission in AUD, rounded to two decimals. |

Example response body:

```json
{
  "quoteId": "4f7c1d2e-9a3b-4e6a-8f1d-0b2c3d4e5f60",
  "commissionRate": 0.0175,
  "totalCommission": 1312.5
}
```

## Vendor API (the mock third party)

Base URL: `http://localhost:3002` in local development. The service binds to the loopback and is not published by Compose. Inside Compose, other containers reach it at `http://vendor-api:3002`.

### `POST /v1/quotes`

Security: set the `api-key` header to a key from the vendor key list. The response for a missing key and an unknown key is the same.

| Status | Error code | Cause |
| --- | --- | --- |
| 200 | - | The quote was generated. |
| 400 | `VALIDATION_ERROR` | The payload breaks the contract. The `details` array names the fields. |
| 401 | `UNAUTHORIZED` | The `api-key` header is missing or unknown. |
| 413 | `PAYLOAD_TOO_LARGE` | The body exceeds 100 kB. |
| 503 | `VENDOR_UNAVAILABLE` | The random failure simulation. 3 requests in 100 fail by default. |

### `GET /v1/health`

Returns `{"status":"ok"}`. No key is needed. Compose uses this route for the health check.

### Commission calculation

The vendor uses these domain rules:

| Risk band | `commissionRate` |
| --- | --- |
| LOW | 0.0125 |
| MEDIUM | 0.0175 |
| HIGH | 0.025 |

`totalCommission = loanAmount x commissionRate x loanTermInMonths / 12`, rounded to two decimals. The rate is a yearly fraction of the loan amount. The term scales the total.

### Failure simulation

The vendor API fails valid requests at random. The default rate is 0.03. Set `VENDOR_FAILURE_RATE` to control it:

- `0` never fails. Use it for a clean demo.
- `1` always fails. Use it to show the error handling.

The simulation runs after the key check and the validation. A bad key still gets a 401. Bad data still gets a 400.

## Quote API (the backend for the web app)

Base URL: `http://localhost:3001` in local development. The service binds to the loopback and is not published by Compose. Nginx proxies `/v1/` to this service.

### `POST /v1/session`

The web app calls this route after the staff member submits the sign-in form. Send the staff credential as HTTP Basic `Authorization`. The route answers 204 when the credential is correct and 401 when it is missing or wrong. The 401 has no `WWW-Authenticate` header, so the browser shows no basic auth dialog. The response is not cached.

### `POST /v1/quotes`

The caller must send the staff Basic `Authorization` header and `api-key` with the value of `QUOTE_API_KEY`. The web proxy sets the proxy key and replaces any client-supplied value. A browser never holds this key. `Origin` is not checked as a credential: a non-browser caller can omit it or set an allowed value. CORS only controls which browser origins may read a response.

| Status | Error code | Cause |
| --- | --- | --- |
| 200 | - | The quote from the vendor. |
| 400 | `VALIDATION_ERROR` | The payload breaks the contract. The `details` array names the fields. |
| 400 | `INVALID_JSON` | The body is not valid JSON. |
| 401 | `UNAUTHORIZED` | The staff credential or the `api-key` header is missing or wrong. |
| 413 | `PAYLOAD_TOO_LARGE` | The body exceeds 100 kB. |
| 429 | `RATE_LIMITED` | The caller passed the quote rate limit. The window is configurable. |
| 500 | `VENDOR_CONFIGURATION` | The vendor rejected our key. Check `VENDOR_API_KEY` and `VENDOR_API_KEYS`. |
| 502 | `QUOTE_SERVICE_UNAVAILABLE` | The vendor returned a 5xx after all retries. |
| 502 | `QUOTE_SERVICE_UNREACHABLE` | The vendor could not be reached after all retries. |
| 502 | `VENDOR_ERROR` | The vendor returned data that breaks the contract. |
| 503 | `QUOTE_SERVICE_BUSY` | Too many vendor calls are already in progress. |
| 504 | `QUOTE_SERVICE_TIMEOUT` | The vendor did not answer before the deadline. |

Nginx also limits requests per client address.

### `GET /v1/health`

Returns `{"status":"ok"}`. No staff credential or key is needed. Compose uses this route for the health check.

### Retry rules

The quote API calls the vendor API with these rules:

- One attempt gets `VENDOR_ATTEMPT_TIMEOUT_MS`. The default is 5000 ms.
- The client retries a 5xx response, a timeout, or a network error. It makes up to `VENDOR_MAX_RETRIES` retries. The default is 3.
- The wait before a retry comes from `VENDOR_BACKOFF_MS`. The default is 250 ms, then 500 ms, then 1000 ms.
- The client does not retry a 401, a 400, or a malformed response.
- The whole request gets `QUOTE_REQUEST_DEADLINE_MS`. The default is 25000 ms. The worst case is four attempts of 5000 ms plus 1750 ms of backoff, so the deadline never cuts a full retry chain short.

The browser adds one last guard. The web app gives up after 30 seconds. The guard fires only when the quote API itself fails to answer.

## Logging

Each API writes JSON lines to standard output. The schema:

| Field | Description |
| --- | --- |
| `timestamp` | The UTC time of the event in ISO 8601. |
| `level` | `info`, `warn`, or `error`. |
| `app` | `quote-api` or `vendor-api`. |
| `machine` | The host name or the container ID. |
| `task` | The task that produced the line, for example `generate-quote`. |
| `requestId` | The ID that correlates one request across both APIs. |
| `message` | The human-readable event. |

Extra fields may follow. Examples: `statusCode`, `durationMs`, `attempts`. The APIs never log the API key or auth headers.

## Examples

Generate a quote through the whole stack (through nginx in Compose). Use the staff user and password from `.local-secrets`. Set `STAFF_BASIC_AUTH_USER` and `STAFF_BASIC_AUTH_PASSWORD` in your shell first:

```bash
curl -u "$STAFF_BASIC_AUTH_USER:$STAFF_BASIC_AUTH_PASSWORD" \
  -X POST http://localhost:5173/v1/quotes \
  -H 'Content-Type: application/json' \
  -d '{"loanAmount":25000,"loanTermInMonths":36,"riskBand":"HIGH"}'
```

Call the quote API directly in local development. The request needs the staff credential and the proxy key. Set `STAFF_BASIC_AUTH_USER`, `STAFF_BASIC_AUTH_PASSWORD`, and `QUOTE_API_KEY` in your shell first:

```bash
curl -u "$STAFF_BASIC_AUTH_USER:$STAFF_BASIC_AUTH_PASSWORD" \
  -X POST http://localhost:3001/v1/quotes \
  -H 'Content-Type: application/json' \
  -H "api-key: $QUOTE_API_KEY" \
  -d '{"loanAmount":25000,"loanTermInMonths":36,"riskBand":"HIGH"}'
```

The vendor API is not published. Call it only from another container on the Compose network, with the vendor key. The container expands the key, so it does not need to be exported on the host:

```bash
docker compose exec quote-api sh -c 'wget -qO- \
  --header "Content-Type: application/json" \
  --header "api-key: $VENDOR_API_KEY" \
  --post-data "{\"loanAmount\":25000,\"loanTermInMonths\":36,\"riskBand\":\"HIGH\"}" \
  http://vendor-api:3002/v1/quotes'
```

Watch the failure path. Start the vendor API with `VENDOR_FAILURE_RATE=1`. Then call the quote API with the staff credential and the proxy key:

```bash
curl -u "$STAFF_BASIC_AUTH_USER:$STAFF_BASIC_AUTH_PASSWORD" \
  -X POST http://localhost:3001/v1/quotes \
  -H 'Content-Type: application/json' \
  -H "api-key: $QUOTE_API_KEY" \
  -d '{"loanAmount":25000,"loanTermInMonths":36,"riskBand":"HIGH"}'
```

The answer is a 502 with the code `QUOTE_SERVICE_UNAVAILABLE`. The response arrives after four attempts and three waits.
