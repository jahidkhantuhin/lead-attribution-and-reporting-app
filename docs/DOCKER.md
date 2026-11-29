# LeadLens Docker guide

The default target is a configuration-free, static showcase served by Nginx. The optional development target runs Nuxt with hot reload. LeadLens uses an external API in connected mode and needs no database or other backing service.

## Node and npm

The checkout pins Node.js 26.13.1 in `.nvmrc`. The manifest and lockfile declare `>=26.13.1 <27` to allow later Node 26 patches. GitHub Actions reads the exact pin from `.nvmrc` and caches npm downloads. The pre-push hook prints the active Node version and runs the same quality checks as CI. There is an npm lockfile and no project `.npmrc`, `.node-version`, `.tool-versions`, or `packageManager` field.

`npm run dev` starts Nuxt, `npm run generate` builds the static site, `npm run lint` runs ESLint and Stylelint, and `npm test` runs Vitest. There are no separate `build` or `preview` scripts. The CI workflow calls `sh .githooks/pre-push` for lint, formatting, type checking, and tests, then runs `npm run generate` with showcase mode enabled.

Node 26 entered LTS on October 28, 2026, enters maintenance on October 20, 2027, and reaches end of life on April 30, 2029. Node 26.13.1 meets the locked Nuxt and toolchain engine ranges and includes security fixes after the Phase 0 baseline. [Official release schedule](https://github.com/nodejs/Release/blob/main/schedule.json) · [Node 26.13.1 release notes](https://nodejs.org/en/blog/release/v26.13.1)

The Dockerfile uses `node:26.13.1-bookworm-slim` for Node-based stages and `ghcr.io/nginx/nginx-unprivileged:1.31.8-alpine` for static serving. Both tags were checked against their public registries. The lockfile includes platform-specific binaries for Rolldown, Rollup, Lightning CSS, and the ESLint resolver. Debian slim uses the glibc variants. The Nginx stage has no Node dependencies. [Official Node image](https://hub.docker.com/_/node) · [Unprivileged Nginx images](https://github.com/nginx/docker-nginx-unprivileged)

## Static output and routing

`npm run generate` runs `nuxt generate` with SSR disabled. Publish only `.output/public/`. Nitro pre-generates the configured routes, including demo record URLs, and the build fails if its expected routes are missing. Serve matching files and directory indexes first, then use `200.html` for client-side navigation where applicable. Keep `404.html` available for HTTP 404 responses and return a real 404 for missing hashed assets. Verify the dashboard, a pre-generated deep link, a fallback route, and a missing asset against Nginx.

## Mode and environment

| Variable               | Default and behavior                                                                                                                                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SHOWCASE_MODE`        | Enabled unless the value is exactly `false`. Showcase uses the fixture adapter and an empty recording-player URL.                                                                                                                           |
| `BASE_URL_DEVELOPMENT` | Unset by default. Selected when `NODE_ENV=development` in connected mode.                                                                                                                                                                   |
| `BASE_URL_STAGING`     | Unset by default. Selected when `NODE_ENV=staging` in connected mode.                                                                                                                                                                       |
| `BASE_URL_PRODUCTION`  | Unset by default. Selected when `NODE_ENV=production` in connected mode.                                                                                                                                                                    |
| `NODE_ENV`             | Supplied by tooling or the process environment. It selects the connected API and the corresponding recording-player URL defined in Nuxt config. An unmatched environment or unset API URL produces an empty API base URL in connected mode. |

Nuxt resolves these values into public runtime config during generation. The static image must be rebuilt to change mode or its API base URL. In development, restart the Nuxt process after changing its environment. An API address used in the browser must be reachable from the browser, and its CORS and cookie configuration must support the UI origin. A container reaching a host service may use `host.docker.internal` where supported. Keep `.env` and related files outside the image build context. Public build values must contain no credentials.

## Stages and ports

| Stage or service         | Purpose                                                                                                                                                                                                                                                             |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base` and `deps`        | Use the pinned Node image and install from the npm lockfile with a BuildKit npm cache. The project `prepare` script needs the Nuxt source, so separate the dependency install from project preparation and explicitly verify the lifecycle steps used by the image. |
| `dev`                    | Run Nuxt as the non-root `node` user, bind to `0.0.0.0:3000`, and use Compose Watch for source and configuration updates. Rebuild on lockfile or manifest changes. Host port 3000 by default.                                                                       |
| `build`                  | Generate the static site. Default the build mode to showcase.                                                                                                                                                                                                       |
| `prod` and Compose `web` | Serve the static output on unprivileged Nginx. Use host port 8080 by default and include a health endpoint, gzip, basic security headers, and distinct caching for HTML and hashed assets.                                                                          |

The `deps` stage temporarily removes the app's source-dependent `prepare` script from its copy of the manifest before installing. The `dev` and `build` stages copy the original manifest back. Nuxt prepares the app when development or generation starts.

For a connected static build, pass `SHOWCASE_MODE=false` and a public `BASE_URL_PRODUCTION` to the build stage. Nginx serves the generated site from `/srv/leadlens`. It revalidates HTML and build metadata, caches hashed assets, and exposes `/healthz`.

## Running Compose

From the repo root, `docker compose up` starts only the static showcase at `http://localhost:8080` by default. `docker compose up --build` rebuilds it. Use `docker compose down` to stop and remove the project containers and network.

Run `docker compose --profile dev up --build --watch dev` for Nuxt at `http://localhost:3000`. Watch syncs edits under `app/` and `public/`, restarts Nuxt for changes to its config or `tsconfig.json`, and rebuilds after dependency manifest, lockfile, or Dockerfile changes. It uses no bind mounts. Use `docker compose --profile dev down` to clean up the dev service.

Both ports are published on the host loopback interface. Override them with `HOST_PORT_WEB` or `HOST_PORT_DEV` in your shell or optional local `.env`. Docker Compose can start both services without that file. The web health check uses Nginx's `/healthz`, and the dev health check requests the Nuxt homepage.

For connected mode, set `SHOWCASE_MODE=false` and the appropriate public API base URL in your shell or optional local `.env`. For `web`, use `BASE_URL_PRODUCTION` and rebuild with `docker compose up --build web`. For `dev`, use `BASE_URL_DEVELOPMENT` and recreate the dev service so it reads the new environment. A browser on the same host can reach a host API through its published `localhost` port. If a process inside the container needs to reach that host API, use `host.docker.internal` on Docker Desktop where available. Configure the external API to accept the UI's origin.

## Windows and WSL2

Docker Desktop must be running in Linux container mode. If you work from WSL2, enable Docker Desktop integration for your distro and keep the checkout in the distro's filesystem, such as `~/projects/lead-attribution-and-reporting-app`. This keeps source reads and file-watch events on the Linux side. Open that checkout from your WSL terminal or editor. [Docker Desktop WSL2 best practices](https://docs.docker.com/desktop/features/wsl/best-practices/)

## Troubleshooting

| Symptom                         | What to check                                                                                                                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Port already in use             | Stop the other local service or set `HOST_PORT_WEB` or `HOST_PORT_DEV` in your optional `.env`. Use the updated port in your browser.                                                                        |
| Docker engine unavailable       | Start Docker Desktop and wait for `docker version` to show both **Client** and **Server**. On Windows, a missing `dockerDesktopLinuxEngine` pipe indicates the Linux engine is unavailable to the CLI.       |
| Source edits are slow to appear | Start the dev service with `--watch`. On WSL2, use the distro filesystem instead of a Windows-mounted drive.                                                                                                 |
| Dependencies changed            | Compose Watch rebuilds the dev image on manifest or lockfile changes. To rebuild manually, use the same dev quick-start command with `--build`. For the static service, use `docker compose up --build web`. |

## Future server runtime

Nginx is the production stage because the current app generates a static client and connected mode uses a separate API. If LeadLens later needs server-side AI features, a server build could replace the static generation command with a Nuxt server build and replace the Nginx stage with a non-root Node runtime serving the Nitro output.

## Verification and remaining decisions

### CI runtime alignment

The `Quality checks` workflow's `quality` job runs directly on `ubuntu-latest` on pushes and pull requests. It already uses `actions/setup-node@v7` with `node-version-file: .nvmrc` and `cache: npm`. The Node version in `.nvmrc` matches the Docker build argument and satisfies both engine declarations. The workflow and pre-push hook use the same check script. Both workflow actions are on their current stable major. [Checkout releases](https://github.com/actions/checkout/releases) · [Setup Node releases](https://github.com/actions/setup-node/releases)

After pushing, confirm that GitHub reports Node 26.13.1 in the setup and pre-push logs and that the install, quality checks, and static showcase build all pass. The local replay validates the commands, while GitHub verifies runner setup and npm caching.

A small optional consistency check could compare `.nvmrc` with the Docker argument and verify that the pin satisfies the manifest's Node engine range. Adding it requires approval. This repository currently has no Dependabot or Renovate configuration.

Phase 4 parsed the workflow as YAML and checked the triggers, job, Node setup, and npm cache settings. Actionlint was unavailable. On Windows, the clean install, shared pre-push script, all 15 tests, and static generation passed on Node 26.13.1 with npm 11.20.0. Both Compose configurations validated without dotenv. Docker runtime checks were not rerun because the local engine was unreachable.

### Local checks

- A clean lockfile install passed in an isolated Windows checkout using Node 26.13.0 and npm 12.2.1. The exact pre-push script used by CI passed ESLint, Stylelint, Prettier, Nuxt type checking, and all 15 Vitest tests. Static showcase generation passed and wrote 57 directory indexes plus the `200.html` and `404.html` fallbacks. The Lead Attribution route was confirmed in the output.
- Phase 1 repeated the clean install, pre-push script, and showcase generation on Node 26.13.1 with its bundled npm 11.20.0. All checks passed, including 15 Vitest tests. The build again produced 57 directory indexes and both fallbacks.
- npm reported nine moderate advisories and an esbuild postinstall policy warning. The quality checks and generation completed with those warnings. Hosted GitHub Actions and the connected API remain unverified.
- The Windows host has Docker CLI and Linux engine 29.9.2 and Compose 5.6.1. Access to the Docker Desktop named pipe was verified in Phase 2.
- Phase 2 built the development, build, and production targets. BuildKit's Dockerfile check and `nginx -t` passed. The running production image served the dashboard, a pre-generated report, the client fallback, and a hashed asset. A missing asset returned HTTP 404. HTTP checks confirmed the showcase config, health endpoint, cache headers, security headers, and gzip.
- The development server responded over HTTP. Development and production ran as UIDs 1000 and 101. Image history and filesystem checks found no project dotenv files.
- A clean Linux install, the exact pre-push script, and static generation passed on Node 26.13.1 and npm 11.20.0. The hook passed all 15 tests.
- Docker reported image sizes of 973 MB for `dev`, 1,014 MB for `build`, and 94 MB for `prod` on Linux amd64.
- Phase 3 validated both Compose profiles and optional dotenv overrides with synthetic settings. In an isolated copy with no dotenv file, `web` was the only default service and became healthy on port 8080. The dev profile became healthy on port 3000. A temporary Vue edit synced to the running container, generated a Vite HMR update, and was restored byte for byte. Both Compose projects came down successfully.
- Phase 5 verified the native Windows quick start on Node 26.13.1, plain `docker compose up`, and the documented Compose Watch startup. The static web rebuild also embedded a synthetic API URL and switched showcase mode off. That check made requests only to the local Nginx service. Lint, formatting, type checking, all 15 tests, the coverage command, and static generation passed. The Node version manager commands and WSL2-specific setup were not exercised.
- Hadolint was unavailable. Hosted CI and connected API behavior remain unverified.
- Proposed for later approval: `engine-strict=true` in a project `.npmrc`. It enforces the engine range during install and can block contributors until they select a compatible Node version.

## Scope

This setup covers the existing static showcase and Nuxt development workflow. A server runtime for AI features, Docker-based CI, a Playwright container, image scanning and signing, Kubernetes, Helm, dev containers, multi-architecture builds, registry publishing, and additional backing services are future work.
