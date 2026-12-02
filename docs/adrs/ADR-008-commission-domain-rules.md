# ADR-008: Commission domain rules

- Status: Updated
- Date: 2026-12-02

## Context

The task fixes the contract fields but not the commission numbers. The mock needs an internally consistent rule that a reviewer can verify in one step. The amounts are in AUD.

## Decision

- The commission rate is a decimal fraction per risk band: LOW 0.0125, MEDIUM 0.0175, HIGH 0.025.
- The total is `loanAmount x commissionRate x loanTermInMonths / 12`, rounded to two decimals.
- The response returns the rate as a fraction, for example 0.0175. The web app shows it as a percentage, for example 1.75%.
- The web app formats money with the AUD currency format for Australia.
- The input limits are: amount 1000 to 1000000000 AUD, term 1 to 360 whole months.
- The exact rate numbers are placeholders. The rule, the limits, and the format are the decision.

## Consequences

- The term changes the total in a readable way: 25000 AUD at MEDIUM gives 1312.50 for 36 months and 656.25 for 18 months.
- A reviewer can check any quote by hand.
- The rounding uses floating point. A production money system would use integer cents. That change is future work.
- The UI shows one currency. The contract has no currency field. A multi-currency future needs a contract change.
