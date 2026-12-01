# ADR-002: Backend-for-frontend security topology

- Status: Accepted
- Date: 2026-12-01

## Context

The vendor API needs an `x-api-key` header. A browser must never hold a third-party API key. Any key in browser code is public. The exercise asks for a secure integration.

## Decision

- Put a backend between the browser and the vendor API.
- The browser calls `POST /api/quotes` on the quote API. The quote API calls `POST /v1/quotes` on the vendor API with the key.
- The quote API reads `VENDOR_API_KEY` from the environment. The key never reaches the browser bundle.
- The vendor API accepts keys from the `VENDOR_API_KEYS` list. A list models more than one client.
- The vendor answer for a missing key and an unknown key is the same. The caller learns nothing.
- CORS on the quote API allows the configured origins only.

## Consequences

- The browser code holds no secret.
- A vendor 401 becomes a 500 `VENDOR_CONFIGURATION` for the browser. Our own key is a server problem, not a user problem.
- One extra service runs in every environment.
- The quote API maps every vendor failure to friendly text. The browser never sees a raw vendor error.
- CSRF stays out of scope: the app uses no cookies and no session. Staff SSO stays out of scope for this exercise. Both items are future work.
