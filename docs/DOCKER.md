# LeadLens Docker plan

Phases 0–1 planning draft. The default target is a configuration-free, static showcase served by Nginx. The optional development target runs Nuxt with hot reload. LeadLens uses an external API in connected mode and needs no database or other backing service.

## Node and npm

The checkout pins Node.js 26.13.1 in `.nvmrc`. The manifest and lockfile declare `>=26.13.1 <27` to allow later Node 26 patches. GitHub Actions reads the exact pin from `.nvmrc` and caches npm downloads. The pre-push hook prints the active Node version and runs the same quality checks as CI. There is an npm lockfile and no project `.npmrc`, `.node-version`, `.tool-versions`, or `packageManager` field.

`npm run dev` starts Nuxt, `npm run generate` builds the static site, `npm run lint` runs ESLint and Stylelint, and `npm test` runs Vitest. There are no separate `build` or `preview` scripts. The CI workflow calls `sh .githooks/pre-push` for lint, formatting, type checking, and tests, then runs `npm run generate` with showcase mode enabled.

Node 26 entered LTS on October 28, 2026, enters maintenance on October 20, 2027, and reaches end of life on April 30, 2029. Node 26.13.1 meets the locked Nuxt and toolchain engine ranges and includes security fixes after the Phase 0 baseline. [Official release schedule](https://github.com/nodejs/Release/blob/main/schedule.json) · [Node 26.13.1 release notes](https://nodejs.org/en/blog/release/v26.13.1)

Use Debian slim for Node-based stages. The lockfile includes platform-specific binaries for Rolldown, Rollup, Lightning CSS, and the ESLint resolver. It provides both glibc and musl variants. Debian slim provides the glibc path for the first Linux verification. Use a versioned unprivileged Nginx image for the static production stage. Confirm both exact registry tags before creating the Dockerfile. [Official Node image](https://hub.docker.com/_/node) · [Unprivileged Nginx images](https://github.com/nginx/docker-nginx-unprivileged)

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

## Planned stages and ports

| Stage or service         | Plan                                                                                                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `base` and `deps`        | Use the pinned Node image and install from the npm lockfile with a BuildKit npm cache. The project `prepare` script needs the Nuxt source, so separate the dependency install from project preparation and explicitly verify the lifecycle steps used by the image. |
| `dev`                    | Run Nuxt as the non-root `node` user, bind to `0.0.0.0:3000`, and use Compose Watch for source and configuration updates. Rebuild on lockfile or manifest changes. Host port 3000 by default.                                                                       |
| `build`                  | Generate the static site. Default the build mode to showcase.                                                                                                                                                                                                       |
| `prod` and Compose `web` | Serve the static output on unprivileged Nginx. Use host port 8080 by default and include a health endpoint, gzip, basic security headers, and distinct caching for HTML and hashed assets.                                                                          |

Plain `docker compose up` should start `web` in showcase mode with an optional environment file. The `dev` profile will provide the live-reload workflow. CI will continue running directly on its GitHub runner.

## Verification and remaining decisions

- A clean lockfile install passed in an isolated Windows checkout using Node 26.13.0 and npm 12.2.1. The exact pre-push script used by CI passed ESLint, Stylelint, Prettier, Nuxt type checking, and all 15 Vitest tests. Static showcase generation passed and wrote 57 directory indexes plus the `200.html` and `404.html` fallbacks. The Lead Attribution route was confirmed in the output.
- Phase 1 repeated the clean install, pre-push script, and showcase generation on Node 26.13.1 with its bundled npm 11.20.0. All checks passed, including 15 Vitest tests. The build again produced 57 directory indexes and both fallbacks.
- npm reported nine moderate advisories and an esbuild postinstall policy warning. The quality checks and generation completed with those warnings. Hosted GitHub Actions and the connected API remain unverified.
- The Windows host has Docker CLI 29.9.2 and Compose 5.6.1. The Docker engine was unreachable during discovery. Container builds, health checks, routing, hot reload, and image sizes are **NOT VERIFIED**.
- Check the npm version bundled in the chosen Node image and exercise the lockfile and native bindings on Linux.
- Proposed for later approval: `engine-strict=true` in a project `.npmrc`. It enforces the engine range during install and can block contributors until they select a compatible Node version.
- No existing Dockerfile, Compose file, Nginx configuration, or Docker ignore file was found. No application source changes are needed for the initial Docker setup.
- A Node runtime image for future server-side features, Docker-based CI, a Playwright container, Kubernetes, Helm, dev containers, multi-architecture builds, signing, registries, and extra services are outside this plan.
