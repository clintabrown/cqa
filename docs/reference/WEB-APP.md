# Web App Reference

This document describes the web app of the Commission Quote App. A staff member first sees a sign-in form. After sign-in, the same page shows a quote form, a button, and a status region.

## Staff sign-in

The app shell loads without a credential and shows a staff sign-in form. The form sends the user and password to `POST /v1/session`. The quote API checks them against `STAFF_BASIC_AUTH_USER` and `STAFF_BASIC_AUTH_PASSWORD`. On success the app stores the HTTP Basic `Authorization` header in `sessionStorage` for the current tab. Every quote API call sends that header. Sign-out clears it. A 401 from the quote API also clears it and returns the user to the form.

The quote API's 401 response has no `WWW-Authenticate` header. The browser therefore never opens its own basic auth dialog.

Basic auth does not encrypt the credential. Deploy the edge behind TLS. The sign-in is an interim gate until staff SSO.

## Sign-in states

| State | What the user sees |
| --- | --- |
| Idle | The user name field, the password field, and the "Sign in" button. |
| Loading | The button reads "Signing in..." and is disabled. |
| Invalid credential | A red banner reads "The user name or password is not correct." |
| Sign-in service unreachable | A red banner reads "The sign-in service could not be reached. Try again." |
| Success | The quote page replaces the form. |

The sign-in form checks that both fields are filled before it calls the API. A stored credential that the quote API rejects shows "Your sign-in has expired. Sign in again." on the form.

## Page layout

The page contains these parts:

1. A heading, a "Sign out" button, and one sentence of guidance.
2. A form with three fields and a "Generate quote" button.
3. A status region under the form. The region announces the outcome.

## Form fields

| Field | Label | Input type | Limits | Error message on failure |
| --- | --- | --- | --- | --- |
| `loanAmount` | Loan amount (AUD) | number | 1000 to 5000000 | `Enter a loan amount between 1000 and 5000000 AUD.` |
| `loanTermInMonths` | Loan term (months) | number | 6 to 360 | `Enter a whole number of months between 6 and 360.` |
| `riskBand` | Risk band | select | LOW, MEDIUM, HIGH | `Select a risk band. Use LOW, MEDIUM or HIGH.` |

The amount field accepts decimals. The term field accepts whole numbers only. The select field starts with no value.

## The generate procedure

1. The staff member types the loan amount.
2. The staff member types the loan term in months.
3. The staff member selects a risk band.
4. The staff member selects "Generate quote".
5. The app validates the three values against the shared contract schema.
6. Valid values start the request. Invalid values show an error under the field. The app sends no request.
7. The status region shows the outcome.

The web app validates with the same schema as both APIs. The staff member gets instant feedback. The server still enforces the contract.

## Page states

| State | What the user sees |
| --- | --- |
| Idle | The form and the button. No status text. |
| Loading | The button reads "Generating..." and is disabled. The status region reads "Generating the quote. Please wait." |
| Success | The button returns to normal. The quote card shows the quote. |
| Error | The button returns to normal. A red banner shows a heading and a friendly message. |

The status region uses `aria-live="polite"`. A screen reader announces the result without a page reload. The app moves the keyboard focus to the region after each request.

## The quote card

| Row | Display rule | Example |
| --- | --- | --- |
| Quote ID | The full UUID in a monospace font. | `4f7c1d2e-9a3b-4e6a-8f1d-0b2c3d4e5f60` |
| Commission rate | The decimal fraction as a percentage with two decimals. | `1.75%` |
| Total commission (AUD) | The AUD currency format for Australia. | `$1,312.50` |

The card reads "Your quote" as its heading.

## Error messages

The app shows friendly text. It never shows a stack trace or a vendor error body.

| Cause | Message |
| --- | --- |
| Validation failure | The field message from the schema. See the form fields table. |
| Quote API error with a message: vendor failure, rate limit, or busy service | The `message` from the quote API error body. |
| Unexpected API failure | `The quote service is temporarily unavailable. Try again.` |
| Stored staff credential rejected (401) | `Your sign-in has expired. Sign in again.` on the sign-in form. |
| Network failure in the browser | `The quote service could not be reached. Try again.` |
| Browser timeout after 30 seconds | `The quote request timed out. Try again.` |

The browser timeout is the last guard. It fires only when the quote API itself fails to answer.

## Accessibility

The web app targets WCAG 2.1 level AA:

- Every field has a visible label tied to its input.
- The sign-in form checks that both fields are filled and shows the error under the field.
- Field errors link to their fields through `aria-describedby` and `aria-invalid`.
- The status region announces results through `aria-live`. The sign-in error banner uses `role="alert"`.
- The app moves the focus to the status region after each quote request.
- The text contrast meets the AA ratio. The focus outline stays visible.
- All controls work with the keyboard alone.
- `jest-axe` tests the sign-in page, the idle quote page, and the result page for violations.

## Responsive layout

The page centers in a column of 560 pixels. On screens of 480 pixels or less, the padding shrinks and the heading scales down. No content overflows horizontally.
