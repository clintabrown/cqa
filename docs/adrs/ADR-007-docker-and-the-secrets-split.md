# ADR-007: Docker and the secrets split

- Status: Accepted
- Date: 2026-12-01

## Context

The stack has three services. A reviewer needs a one-command start. Compose needs the API keys, but a repository must never store a real secret.

## Decision

- Give each app a multi-stage Dockerfile: a dependency stage, a build stage, and a runtime stage.
- The dependency stage copies only the manifests and the lockfile. The layer repeats only when they change. This makes builds fast.
- The runtime stage copies the compiled output and the node modules. No build tool runs in it.
- One `docker-compose.yml` defines the three services. Compose starts each service after the service before it becomes healthy. Health checks use `GET /v1/health` on both APIs.
- Only the web service publishes a host port. The quote API and the vendor API bind to `0.0.0.0` inside the Compose network but have no host port mapping.
- The nginx stage serves the built web app and proxies `/v1/` to the quote API. The app shell is public; the quote API checks the staff credential and nginx sets the proxy key on the forwarded request.
- Two env files feed the stack. `.env` holds local values only. The repository tracks it. `.local-secrets` holds the keys and the staff credential. Git ignores it. The APIs receive both files through `env_file`.
- The web container does not receive `.local-secrets` through `env_file`. Compose mounts the file read-only at `/run/secrets/local-secrets`. The entrypoint reads it, exports only `QUOTE_API_KEY`, and starts nginx. The staff credential goes to the quote API through `env_file`.

## Consequences

- `docker compose up --build` starts the whole stack with no local Node.js.
- A clone copies the template and replaces the placeholder values: `cp .local-secrets.example .local-secrets`. The quote API rejects a placeholder `QUOTE_API_KEY` or placeholder staff credentials. The web proxy also rejects a placeholder `QUOTE_API_KEY`.
- The secrets never enter an image. The `.dockerignore` excludes them from the build context.
- The vendor key never enters the web container's environment.
- Both APIs read the same two files in local development through dotenv. In Compose, the environment comes from `env_file`.
- The runtime images carry the dev dependencies of the workspace. Trimming them is future work.
- A failed port bind can leave a container with no network. Compose then reuses the broken container. A `docker compose down` and a fresh `up` clears it.
