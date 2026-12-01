# ADR-007: Docker and the secrets split

- Status: Accepted
- Date: 2026-12-01

## Context

The stack has three services. A reviewer needs a one-command start. Compose needs the API keys, but a repository must never store a real secret.

## Decision

- Give each app a multi-stage Dockerfile: a dependency stage, a build stage, and a runtime stage.
- The dependency stage copies only the manifests and the lockfile. The layer repeats only when they change. This makes builds fast.
- The runtime stage copies the compiled output and the node modules. No build tool runs in it.
- One `docker-compose.yml` defines the three services. Compose starts each service after the service before it becomes healthy. Health checks use the `/health` routes.
- The nginx stage serves the built web app and proxies `/api/` to the quote API.
- Two env files feed the stack. `.env` holds local values only. The repository tracks it. `.local-secrets` holds the keys. Git ignores it. Compose mounts both through `env_file`.

## Consequences

- `docker compose up --build` starts the whole stack with no local Node.js.
- A clone needs one copy step for the secrets: `cp .local-secrets.example .local-secrets`.
- The secrets never enter an image. The `.dockerignore` excludes them from the build context.
- Both APIs read the same two files in local development through dotenv. In Compose, the environment comes from `env_file`.
- The runtime images carry the dev dependencies of the workspace. Trimming them is future work.
- A failed port bind can leave a container with no network. Compose then reuses the broken container. A `docker compose down` and a fresh `up` clears it.
