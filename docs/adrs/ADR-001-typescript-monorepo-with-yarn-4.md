# ADR-001: TypeScript monorepo with Yarn 4

- Status: Accepted
- Date: 2026-12-01

## Context

The exercise needs three apps and one shared contract. The project owner chose the stack in the design rounds. The same language for the web app and both APIs keeps one set of types across the stack. Yarn 4 ships with the Node.js corepack. The plugin-and-play linker adds ceremony that does not help this project.

## Decision

- Build a monorepo with Yarn 4 workspaces and the `node-modules` linker.
- Use TypeScript for all packages. Use `strict` mode everywhere.
- Use Express for both APIs. Use React with Vite for the web app.
- Keep the packages in `apps/*` and `packages/*`.
- Declare each dependency in the package that uses it.

## Consequences

- One command runs the whole stack. One command runs all tests.
- The types flow from the shared contract package into all three apps.
- The `node-modules` linker keeps the Docker builds simple. No PnP setup is needed.
- Each package lists its own tools, so a workspace script finds its binaries without root help.
- Yarn 4 runs workspace scripts from the workspace directory. The apps resolve the env files from the module location, not from the working directory.
