# ADR-003: The contract as shared code

- Status: Accepted
- Date: 2026-12-01

## Context

The exercise defines one request payload and one response payload. Three code bases need the same rules: the web form, the quote API, and the vendor API. Three copies of the rules drift apart.

## Decision

- Put the contract in `packages/shared` as Zod schemas.
- Define the domain limits as constants: amount 1000 to 5000000 AUD, term 6 to 360 months, bands LOW, MEDIUM, HIGH.
- All three apps validate against the same schemas.
- The web app imports the schemas through the browser-safe entry `@cqa/shared/contract`. The server apps import the full barrel.
- The shared package also holds the structured logger. Both APIs use it. The logger imports Node-only code, so the web app uses the contract entry instead of the barrel.

## Consequences

- One rule change reaches all three apps in one place.
- The web form gives instant feedback from the same rules the servers enforce.
- The quote API validates each vendor response against the response schema. A malformed vendor answer cannot reach the browser.
- The browser bundle imports no Node-only code.
- The Vite build needs one interop override for the linked CJS package. A dual-format build would remove it. That work is future scope.
