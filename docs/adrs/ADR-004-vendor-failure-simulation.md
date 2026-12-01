# ADR-004: Vendor failure simulation

- Status: Accepted
- Date: 2026-12-01

## Context

The real vendor API is under construction. The mock must mimic real-world network conditions. The task requires occasional random errors. The demo must also stay usable during a review.

## Decision

- The vendor API fails valid requests at random with a 503.
- The default rate is 0.03. Three requests in 100 fail.
- The `VENDOR_FAILURE_RATE` variable controls the rate. `0` never fails. `1` always fails.
- The failure roll runs after the key check and the validation. Auth and contract behavior stay deterministic.
- The design rejects a stall knob. The timeout path is covered by unit tests with an injected slow client.

## Consequences

- A normal demo shows a clean flow. The random failure appears about once in 33 requests.
- A reviewer sets `VENDOR_FAILURE_RATE=1` to see the error state on demand.
- Tests run with the rate set to 0 or 1. The test suite stays deterministic.
- The default rate rarely triggers the retry path in a manual demo. The tests cover that path.
- No mechanism stalls a request on purpose. A manual timeout demo needs a code change.
