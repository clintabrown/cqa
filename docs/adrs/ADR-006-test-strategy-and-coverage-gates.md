# ADR-006: Test strategy and coverage gates

- Status: Accepted
- Date: 2026-12-01

## Context

The task asks for the tests that matter most. The stack uses one language, so one test runner fits every package. The coverage target must stay honest: a gate that fails the build.

## Decision

- Use Jest in every package. Use `ts-jest` for TypeScript.
- Use `supertest` against the app factories for both APIs. The factories do not listen; the entry files do.
- Use `jest-environment-jsdom` with Testing Library for the web app. Use `jest-axe` for the WCAG checks.
- Unit tests inject the fetch, the clock, the sleep, and the logger. No test waits on real time.
- The test suites cover: vendor auth and validation, the failure rate, the commission math, quote API validation, every vendor failure mapping, the retry matrix, the web form states, and the accessibility of both pages.
- An integration suite starts the vendor API in-process and drives the quote API against it over real HTTP.
- Each package enforces a coverage gate of 80 percent on lines, statements, functions, and branches. `yarn test:coverage` fails below the gate.

## Consequences

- The suites run in seconds. `yarn test` completes in under 30 seconds.
- The retry and timeout paths are deterministic. No flaky timing.
- The in-process integration suite imports the vendor package source across packages. This is a test-only import.
- The gate drives test effort to the meaningful paths, not to 100 percent.
