# LeadLens

LeadLens helps agencies and multi-location teams see which sources bring in leads, track which calls book, and find where follow-up may be falling through. When a metric changes, the app links to the report behind it so the team can decide what to investigate next.

## Showcase overview

![Animated tour of the LeadLens dashboard, reports, record inspectors, and forms](docs/media/leadlens-overview.gif)

The overview follows the dashboard, reports, and record workflows. The [full-page showcase screenshots](docs/media/screenshots) include seeded details, edit forms, account screens, and the error page. Some wide reports have additional column captures.

## Key features

- **Performance Brief** summarizes changes on the Dashboard and Client Performance pages, with evidence and concrete next checks.
- **Leakage Inbox** turns missed-call increases, booking-rate declines, and unscored-call increases into a queue where reviewers can claim items, update status, and add preset notes.
- **Ask LeadLens** compares lead volume, booking rate, missed calls, or unscored calls for a selected location and date range.
- Break down leads by source and inspect individual leads in Lead Attribution.
- Compare client and website performance using Client Performance, Location KPIs, and Lead Trends.
- View and manage client, location, staff, site, and user records from the same workspace.
- Review call scoring activity and payable amounts in Scorer Payments.

## Tech stack

| Area               | Technologies                                                                    |
| ------------------ | ------------------------------------------------------------------------------- |
| Frontend           | Nuxt 4, Vue 3.5, TypeScript 6, Vuetify 4, Pinia                                 |
| Data and charts    | Axios, ApexCharts                                                               |
| Connected backend  | External API using Laravel Sanctum                                              |
| Showcase and build | Synthetic fixtures, Vite, Nuxt Nitro on Node.js                                 |
| Insights           | Zod, optional Anthropic and Google Gen AI SDKs, MongoDB for the connected Inbox |
| Code quality       | ESLint, Stylelint, Prettier, Vitest, Playwright                                 |

## How it works

Nitro verifies the requested client and location before the data provider returns normalized metrics. The findings engine compares periods in code. The Performance Brief can use AI to prioritize findings and select a review focus. The Inbox queues actionable findings, and Ask LeadLens compares a supported metric directly.

```mermaid
flowchart LR
    Provider["Scoped data provider"] --> Catalog["Metric catalog"]
    Catalog --> Findings["Deterministic findings"]
    Findings --> Brief["Performance Brief with optional AI"]
    Findings --> Inbox["Leakage Inbox"]
    Catalog --> Ask["Ask LeadLens"]
    Brief --> Evidence["KPI evidence links"]
    Inbox --> Evidence
    Ask --> Evidence
```

The existing Vue and Vuetify pages use shared Axios services and Pinia for reports and records. Showcase requests use the local adapter, and connected requests use the configured API.

- [API plugin](app/plugins/api.client.ts) installs a synthetic session and attaches the adapter to shared Axios requests.
- [Showcase API](app/showcase/api.ts) handles lookups, pagination, filters, and simulated mutations using [fixtures](app/showcase/fixtures.ts) and [report payloads](app/showcase/reports.ts).
- [Nuxt configuration](nuxt.config.ts) selects the mode. The Nitro build serves both page routes and insights endpoints. See the [architecture guide](docs/architecture.md).

## Engineering decisions

- **Use an Axios adapter for the showcase.** The same UI and service paths consume API-shaped responses in both modes. This keeps the demo usable without a backend and lets it exercise the real report filters and record forms.
- **Keep demo changes in memory.** The local adapter resets supported record changes and the synthetic session on a full page load. This makes each fresh visit start from the same fixtures.
- **Keep authorization with the connected API.** Pinia holds frontend session state. Nitro verifies connected insights scope through the external API. The external API owns legacy records and writes, and MongoDB stores the connected Inbox workflow.

## How LeadLens keeps AI grounded

- LeadLens calculates every number and builds evidence links from the verified report scope.
- AI can reorder Brief findings, choose a review focus, or select an approved metric for Ask. LeadLens validates those choices and falls back to deterministic behavior when needed.
- Nitro enforces client and location scope. Missing metrics are labeled as limited data. The AI kill switch defaults to off.
- Hosted AI can use Anthropic or Gemini. See the [private Gemini setup](docs/ai-safety.md#gemini-configuration).
- The model receives only computed metric values for the Brief or an approved catalog phrase for Ask. Contact data, transcripts, raw questions, account IDs, and dates stay out of the prompt. See the [AI data policy](docs/ai-safety.md).

## Example from the synthetic showcase

**Cedar Downtown recorded 9 missed calls on Nov 8, 2026, versus 3 on the prior matching Sunday.** The findings engine reports the increase of 6. With the local dev server running, open [Nov 8 daily KPI evidence](http://localhost:3000/reports/kpi?client_id=1&location_ids=1&dates=2026-11-08&dates=2026-11-08&type=daily) or the [Nov 1 comparison](http://localhost:3000/reports/kpi?client_id=1&location_ids=1&dates=2026-11-01&dates=2026-11-01&type=daily). These are synthetic values.

## Quick start

Run either path from the repository root. The default showcase uses synthetic data and needs no `.env` file or API credentials.

### A. Run locally without Docker

Use Node.js 26.13.1, pinned in [.nvmrc](.nvmrc). Select that version with your Node version manager before installing.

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

### Build and run the production server

```bash
npm run build
npm run check:client-bundle
npm start
```

Deploy the complete `.output/` directory to a Node runtime so the insights routes can run. Set host and port as needed. See the [deployment checklist](docs/DECISIONS.md#deployment-checklist) and [Nuxt migration history](MIGRATION.md).

### Showcase and connected modes

Copy [.env.example](.env.example) to `.env` if you want to override local settings. The default showcase uses synthetic reports and a disposable Inbox. The server checks that the insights provider matches the deployment mode and never substitutes fixture data for a connected request.

For a connected deployment, set `NUXT_PUBLIC_SHOWCASE_MODE=false` and `NUXT_PUBLIC_API_BASE_URL`, then restart the server or recreate its container. The development path also accepts `SHOWCASE_MODE=false` and `BASE_URL_DEVELOPMENT`. Use the [go-live checklist](docs/GO-LIVE.md) to verify bearer credentials, client and location scope, upstream report data, and MongoDB before enabling connected insights. Keep secrets in private runtime settings.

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
| Insights                   | `/leakage-inbox`, `/search` (Ask LeadLens)                                                                                               |
| Other routes               | `/data-mining` redirects to Lead Trends. `/404` displays the error page.                                                                 |

</details>

## Quality baseline

```bash
npm run lint
npm run format:check
npm run typecheck
npm test -- --no-file-parallelism
npm run test:unit -- --no-file-parallelism insights-providers
npm run test:coverage -- --no-file-parallelism
npx --no-install playwright install chromium
npm run test:e2e
```

Vitest covers reporting logic, provider contracts in fixture and mocked connected modes, authorization, and Nuxt integration. Chromium exercises showcase workflows, including the brief, Inbox, Ask, and evidence links. The optional model is tested with fakes. See the [testing plan](docs/TESTING-PLAN.md) for coverage thresholds and test tiers.

The [Quality checks workflow](.github/workflows/quality.yml) runs lint, formatting, type checking, tests, the Nitro build, and the public bundle scan on pushes and pull requests.

### Pre-push hook

`npm ci` prepares the app and installs the tracked hook for local Git clones that have no custom hooks path. If you manage hooks manually, point `core.hooksPath` at `.githooks`. The hook reports the Node version it uses and runs lint, formatting, type checking, and unit tests. If Vitest or a native binding is missing, rerun the install command above and let it finish before pushing.

## Known limitations

- The showcase uses synthetic records and report values. It simulates sign-in, sign-out, and password recovery without changing access to the demo.
- Supported client, location, staff, and user edits reset on a full page load. The in-memory showcase Inbox resets when the Nitro process restarts.
- Showcase call playback uses no external recordings. Its report upload returns a local placeholder.
- VPN setup uses documentation-only IP addresses and makes no changes to a server.
- Connected sign-in, Google OAuth, recovery, and writes need verification against an authorized backend. Connected insights require a verified bearer session, scoped listings, and reporting time zones. MongoDB persistence and hosted model calls still need staging verification.
- Ask accepts a fixed set of comparison questions. Unsupported questions return the supported metric choices.

## Ideas for future releases

- CRM closed-loop attribution
- Call outcome intelligence through an integration
- Forecasts and budget scenarios
- Notifications and an MCP interface for the metric catalog

## License

This project is licensed under the [MIT License](LICENSE). ApexCharts has separate Community, Commercial, and redistribution terms. Review the applicable tier before commercial deployment or distribution. [ApexCharts licensing](https://apexcharts.com/license/)

## Author

**Jahid Khan Tuhin** · Full-stack JavaScript engineer

[LinkedIn](https://www.linkedin.com/in/jahidkhantuhin/)
