# lead-attribution-and-reporting-app

A lead attribution dashboard for marketing and account teams to see where leads come from and compare performance across clients and locations.

## Showcase overview

![Animated tour of the LeadLens dashboard, reports, record inspectors, and forms](docs/media/leadlens-overview.gif)

The overview follows the dashboard, reports, and record workflows. [Browse the full-page screenshots for all 57 showcase routes](docs/media/screenshots), including seeded details, edit forms, account screens, and the error page. Some wide reports have additional column captures.

## Key features

- Break down leads by source and inspect individual leads in Lead Attribution.
- Compare client and website performance using Client Performance, Location KPIs, and Lead Trends.
- View and manage client, location, staff, site, and user records from the same workspace.
- Review call scoring activity and payable amounts in Scorer Payments.

## Tech stack

| Area               | Technologies                                      |
| ------------------ | ------------------------------------------------- |
| Frontend           | Nuxt 4, Vue 3.5, TypeScript 6, Vuetify 4, Pinia   |
| Data and charts    | Axios, ApexCharts                                 |
| Connected backend  | External API using Laravel Sanctum                |
| Showcase and build | In-browser fixtures, Vite, Nuxt static generation |
| Code quality       | ESLint, Stylelint, Prettier, Vitest               |

## Architecture overview

Nuxt pages and Vuetify components use shared services and Pinia for records and reports. Those services make Axios requests. In showcase mode, the requests go to the local adapter. In connected mode, they go to the configured API.

- [API plugin](app/plugins/api.client.ts) installs a synthetic session and attaches the adapter to shared Axios requests.
- [Showcase API](app/showcase/api.ts) handles lookups, pagination, filters, and simulated mutations using [fixtures](app/showcase/fixtures.ts) and [report payloads](app/showcase/reports.ts).
- [Nuxt configuration](nuxt.config.ts) selects the mode and includes seeded nested routes in static showcase builds.

## Engineering decisions

- **Use an Axios adapter for the showcase.** The same UI and service paths consume API-shaped responses in both modes. This keeps the demo usable without a backend and lets it exercise the real report filters and record forms.
- **Keep demo changes in memory.** The local adapter resets supported record changes and the synthetic session on a full page load. This makes each fresh visit start from the same fixtures.
- **Delegate connected auth and persistence to the backend.** The Nuxt 4 session service and Pinia handle frontend session state. The external API owns session validation, authorization, and durable writes. The repository contains the frontend only.

## Quick start

Run either path from the repository root. The default showcase uses synthetic data and needs no `.env` file or API credentials.

### A. Run locally without Docker

Use Node.js 26.13.1, pinned in [.nvmrc](.nvmrc). If you already have that version active, start with `node --version`. With Unix nvm, run `nvm use`. With nvm-windows, use `nvm use 26.13.1` after installing that version.

```bash
node --version
npm ci --include=dev --include=optional
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Showcase mode is enabled by default and uses synthetic data.

### B. Run with Docker Compose

Start Docker Desktop or Docker Engine with the Compose plugin, then run:

```bash
docker compose up
```

Open [http://localhost:8080](http://localhost:8080). Press Ctrl+C, then run `docker compose down` to remove the project containers and network.

For development with hot reload, open [http://localhost:3000](http://localhost:3000) after running:

```bash
docker compose --profile dev up --build --watch dev
```

Press Ctrl+C and run `docker compose --profile dev down` when finished. See the [Docker guide](docs/DOCKER.md) for port overrides, Windows and WSL2 setup, and troubleshooting.

### Generate the static site

To build the static showcase, set `SHOWCASE_MODE=true` in the build environment and run `npm run generate`. The publish directory is `.output/public/`. Configure the static host to serve directory indexes and use the generated fallback for client-side routes. See the [deployment checklist](MIGRATION.md#deployment-checklist).

### Connect the original backend

Copy [.env.example](.env.example) to `.env` for local configuration. Set `SHOWCASE_MODE=false` and `BASE_URL_DEVELOPMENT` when running the development server. For a production static build, set `SHOWCASE_MODE=false` and `BASE_URL_PRODUCTION` before generation. Rebuild when the mode or API base URL changes. Keep credentials and secrets on the separate backend.

With Docker, the same optional `.env` configures the dev profile. Recreate the dev container after changing it. For the static web service, run `docker compose up --build web` after changing the mode or public API URL so Nuxt can bake the values into the new image.

Connected Google sign-in is pending verification of the external OAuth exchange and session contract. Connected sign-in, recovery, and writes still require an authorized test backend for end-to-end verification.

## Walk through the app

1. Open `/` to see the lead-source chart and summary.
2. Open `/client-records/1` to explore Cedar Dental Studio, then follow its links to Cedar Downtown or Riley Chen.
3. Open `/reports/lead-details-report` to inspect lead summaries and individual records.

In showcase mode, **Client Performance, Lead Attribution, Location KPIs, Lead Trends, and Scorer Payments** initialize with demo filters and load results. The Reporting Hub links to each report. To generate a payment report manually, open `/reports/payment-report`, select **Taylor Reed** under **Call scorer**, choose **Last 14 days**, and click **Apply**.

<details>
<summary>Route reference</summary>

| Area                       | Routes                                                                                                                                   |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Dashboard                  | `/`                                                                                                                                      |
| Reports                    | `/reports`, `/reports/client-overview`, `/reports/lead-details-report`, `/reports/kpi`, `/reports/statistics`, `/reports/payment-report` |
| Client records             | `/client-records`, `/client-records/add`, `/client-records/1`, `/client-records/1/edit`                                                  |
| Client locations and staff | `/client-records/1/locations/1`, `/client-records/1/staff/1`                                                                             |
| Location administration    | `/all-locations`, `/location-settings`, `/location-settings/add?id=5&name=Riverfront%20Intake`                                           |
| Site records               | `/site-records`, `/site-records/1`                                                                                                       |
| Users and profile          | `/users`, `/users/add`, `/users/2/edit`, `/profile`                                                                                      |
| VPN setup                  | `/vpn-setup`                                                                                                                             |
| Authentication             | `/login`, `/social-login`, `/reset-password`                                                                                             |
| Other routes               | `/data-mining` redirects to Statistics. `/search` is a placeholder. `/404` displays the error page.                                      |

</details>

## Quality baseline

```bash
npm run lint
npm run format:check
npm run typecheck
npm test
npm run test:coverage
npm run generate
```

Vitest runs 15 regression cases for payment duration formatting, showcase API contracts, and authentication routing. Coverage reporting is available for Vue pages and components. The current suites exercise logic and contracts, so the Vue-only coverage report currently shows 0% statement coverage.

The [Quality checks workflow](.github/workflows/quality.yml) runs lint, formatting, type checking, tests, and static generation for pushes and pull requests.

### Pre-push hook

`npm ci` prepares the app and installs the tracked hook for local Git clones that have no custom hooks path. If you manage hooks manually, use `git config --local core.hooksPath .githooks` to enable this repository’s hook. The hook reports the Node version it uses and runs lint, formatting, type checking, and tests. If Vitest or a native binding is missing, rerun the install command above and let it finish before pushing.

## Known limitations

- The showcase uses synthetic records and report values. It simulates sign-in, sign-out, and password recovery without changing access to the demo.
- Supported client, location, staff, and user edits reset on refresh.
- Call playback uses no external recordings. Report upload returns a local placeholder.
- VPN setup uses documentation-only IP addresses and makes no changes to a server.
- Connected mode requires a compatible external API. Search is still a placeholder.

## License

This project is licensed under the [MIT License](LICENSE). ApexCharts has separate Community, Commercial, and redistribution terms. Review the applicable tier before commercial deployment or distribution. [ApexCharts licensing](https://apexcharts.com/license/)

## Author

**Jahid Khan Tuhin** · Full-stack JavaScript engineer

[LinkedIn](https://www.linkedin.com/in/jahidkhantuhin/)
