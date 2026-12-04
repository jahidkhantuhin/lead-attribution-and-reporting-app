# Run LeadLens with Docker

The production image runs the Nuxt Nitro server as the non-root Node user on port 8080. It contains the built output under `.output/`. The development image runs Nuxt on port 3000 with hot reload. Connected data still comes from the external API.

## Start and stop

Run the production showcase from the repository root.

```sh
docker compose up --build web
```

Open [http://localhost:8080](http://localhost:8080) and check [the health endpoint](http://localhost:8080/healthz). Stop with Ctrl+C and remove the stopped containers and network with `docker compose down`.

For development, use Compose Watch.

```sh
docker compose --profile dev up --build --watch dev
```

Open [http://localhost:3000](http://localhost:3000). Watch syncs `app/`, `public/`, and `server/`, restarts for config changes, and rebuilds for dependency or Dockerfile changes. Stop with Ctrl+C and clean up with `docker compose --profile dev down`.

## Runtime settings

The optional `.env` stays outside the image. Showcase mode is the default. To connect production, set `NUXT_PUBLIC_SHOWCASE_MODE=false` and `NUXT_PUBLIC_API_BASE_URL` to a browser-reachable HTTP(S) API URL. Compose also accepts the legacy `SHOWCASE_MODE` and `BASE_URL_PRODUCTION` values. Recreate the container after environment changes. Public runtime settings are visible to the browser. The external API must allow the UI origin and support its cookie and CSRF behavior.

For development, the legacy `SHOWCASE_MODE` and `BASE_URL_DEVELOPMENT` values still apply. See [deployment decisions](DECISIONS.md#deployment-checklist) for runtime and secret settings.

Docker Desktop must be running in Linux container mode. If the CLI reports that the `dockerDesktopLinuxEngine` pipe is missing, start Docker Desktop and check that `docker version` includes a Server section.

## Historical static deployment verification

The checks below describe the previous Nginx deployment.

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
