# ADR-005: Retry policy with exponential backoff

- Status: Accepted
- Date: 2026-12-01

## Context

The vendor API fails some requests at random. A single failure blocks the user. A quote request has no side effects, so a retry is safe. An endless wait is worse than a clear error.

## Decision

- The quote API retries transient vendor failures: a 5xx response, a timeout, or a network error.
- It makes up to 3 retries. The waits are 250 ms, then 500 ms, then 1000 ms.
- It does not retry a 401, a 400, or a malformed response. Those failures repeat.
- One attempt gets a 5000 ms timeout.
- The whole request gets a 25 second deadline. The worst case is four attempts of 5000 ms plus 1750 ms of backoff, so the deadline never cuts a full chain short.
- The web app adds one guard of its own: a 30 second abort. The guard fires only when the quote API itself fails to answer.

## Consequences

- A random vendor failure stays invisible in most cases. The retry clears it.
- The worst-case answer time is under 22 seconds. The UI shows the loading state for that whole time.
- A vendor outage returns one friendly 502 or 504 after about 2 seconds of fast failures, or about 22 seconds of timeouts.
- The client takes an injected fetch, clock, and sleep. The unit tests cover every retry branch without real time.
