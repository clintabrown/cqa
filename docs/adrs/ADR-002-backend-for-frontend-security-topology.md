# ADR-002: Backend-for-frontend security topology

- Status: Accepted
- Date: 2026-12-01

## Context

The vendor API needs an `api-key` header. A browser must never hold a third-party API key. Any key in browser code is public. The exercise asks for a secure integration.

## Decision

- Put a backend between the browser and the vendor API.
- The browser calls `POST /v1/quotes` on the web origin. The app shell is public and shows a staff sign-in form. The quote API checks the staff Basic credential on every protected `/v1` call. The web edge proxies the call and sets `api-key`, replacing any client-supplied value.
- The quote API checks the proxy key before it parses the body. It reads `QUOTE_API_KEY` from the environment.
- The quote API calls `POST /v1/quotes` on the vendor API with `VENDOR_API_KEY`. The key never reaches the browser bundle.
- The vendor API accepts keys from the `VENDOR_API_KEYS` list. A list models more than one client.
- The vendor answer for a missing key and an unknown key is the same. The caller learns nothing.
- The quote API answer for a missing proxy key and a wrong proxy key is the same. Neither calls the vendor.
- Compose publishes only the web port. The quote API and the vendor API bind to `127.0.0.1` by default. Compose sets `0.0.0.0` only inside its network.
- CORS is a browser policy. It limits which origins may read a response. It is not an authentication control: a non-browser caller can omit `Origin` or set an allowed value.
- The quote API limits authorized requests and caps in-flight vendor calls. Nginx limits requests per client address.

## Consequences

- The browser code holds no API key. After sign-in it holds the staff Basic credential in `sessionStorage` for the current tab.
- The staff password is shared by all staff. It is an interim gate until staff SSO arrives.
- The app shell is public. The quote API rejects every protected `/v1` call without the staff credential and sends no `WWW-Authenticate` challenge.
- Rotating the staff password needs a restart of the quote API. Rotating the proxy key needs the new value in both the quote API and the web edge, followed by a restart of both. Rotating the vendor key needs the vendor API to accept the new value and a restart of the quote API with that value.
- A vendor 401 becomes a 500 `VENDOR_CONFIGURATION` for the browser. Our own key is a server problem, not a user problem.
- One extra service runs in every environment.
- The quote API maps every vendor failure to friendly text. The browser never sees a raw vendor error.
- CSRF stays out of scope: the app uses no cookies and no session. When SSO adds a cookie, it needs `SameSite`, CSRF protection, and a Host allowlist. Staff SSO is future work.
