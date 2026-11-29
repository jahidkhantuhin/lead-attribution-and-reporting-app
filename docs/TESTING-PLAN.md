# LeadLens testing plan

Vitest 5.1.2 remains the runner. The existing characterization suites moved unchanged from `test/nuxt/` to the Node-based `test/unit/` project. The `test/nuxt/` project now runs the Nuxt runtime, and Playwright runs browser tests from `test/e2e/`. [Nuxt testing guide](https://nuxt.com/docs/4.x/getting-started/testing)

## Run the suite

Use the Node version in `.nvmrc`. Run the following from the repository root.

```sh
npm ci --include=dev --include=optional
npm test
npm run test:unit
npm run test:nuxt
npm run test:coverage
npx --no-install playwright install chromium
npm run test:e2e
```

Use `npm run test:watch` for iterative Vitest runs. Playwright builds the static showcase and serves it locally on port 4173. It writes screenshots and traces when a test fails. The shared pre-push command runs lint, formatting, type checking, and the fast unit suite. The existing `quality` job also runs Nuxt runtime tests and static generation. A separate `e2e` job installs Chromium and runs Playwright.

## Development dependencies

| Dependency                | Purpose                                                                                       |
| ------------------------- | --------------------------------------------------------------------------------------------- |
| `@nuxt/test-utils@4.4.0`  | Nuxt runtime project and official mounting helper. Its peer range accepts Vitest 5.           |
| `@vue/test-utils@2.6.0`   | Vue mounting peer for Nuxt's runtime utilities.                                               |
| `happy-dom@21.0.4`        | DOM environment for fast Nuxt runtime tests. Browser-specific behavior belongs in Playwright. |
| `msw@3.0.8`               | Explicit synthetic HTTP handlers and rejection of unhandled requests.                         |
| `@playwright/test@1.65.1` | Chromium browser runner, network routing, failure screenshots, and traces.                    |

All additions are development dependencies. Keep application imports separate from the test helpers. The `.nuxtrc` marker records the Nuxt test-utils setup version.

The lockfile comparison found 56 new dev-only entries and no changes to existing package entries. The install reported 13 moderate advisories, up from nine at the discovery baseline. Package-level triage remains open for the dependency hardening phase.

| Tier           | Scope                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit           | KPI, date and currency rules, filter parsing, payload mappings, workbook output, and auth helpers. Use fixed clocks and synthetic tables.                             |
| Data contracts | Exercise Axios and Pinia with mocked transport. Cover session expiry, request config, load/empty/error transitions, and representative response shapes in both modes. |
| Nuxt runtime   | Mount major reports and forms with Pinia, Vuetify, and routing. Query by role or label. Verify permissions, validation, loading, URL updates, and chart props.        |
| E2E            | Run deterministic browser journeys for report filtering and drill-down, export, record edits, and permission boundaries.                                              |

Vitest starts an MSW server per test file and fails a test if it attempts an unmocked request, even when application code catches the request failure. Import `mockServer` from `test/support/block-network.ts` to register handlers. The browser fixtures allow the local Playwright app origin, reject unexpected browser HTTP and WebSocket connections, and block browser service workers. They also intercept HTTP from the Playwright test worker. Import the shared `test` from `test/e2e/fixtures.ts` so the guards run. The servers start in showcase mode with the placeholder environment example.

Use reserved example domains and synthetic IDs and names. The support directory has a client factory, envelope builder, fake-clock helper, and Nuxt mount helper that reuses the app's router, Pinia, and Vuetify. Simulate connected-mode service responses through the application's normal boundaries. Test export against the implemented workbook and upload contract pending clarification about CSV.

Phase 1 adds one smoke test per new tier and verifies the HTTP mock harness. Phases 2A, 3A, and 4A establish behavior before their respective refactor checkpoints. Phase 5 adds browser journeys. Phase 6 considers measured coverage ratchets and safety checks. Phase 7 closes the documentation gaps.

Live OAuth, connected production writes, third-party chart or component internals, and visual redesign are outside the suite. The current Vue-only coverage report is not a proxy for service logic coverage. Add thresholds only after measuring the relevant code. Keep bug fixes separate from refactors, and document surprising behavior before changing it.

The Phase 1 baseline is 16 unit tests, one Nuxt runtime test, and one Chromium smoke test. V8 reported 0.27% Vue statement coverage across the current inclusion patterns. Phase 1 leaves the coverage scope unchanged.

## Phase 2A characterization

The unit suite covers report calendar boundaries, filter coercion, metric aggregation, payment rounding, workbook structures, auth and record policy helpers, and KPI request mapping with a synthetic Axios adapter. The workbook checks use the current report payloads. A separate CSV workflow remains an open product question.

The [bug and discrepancy log](BUGS-FOUND.md) records observed behavior that needs a decision. Matching assertions preserve those results through the Phase 2B refactor until a separate bug-fix change is approved.

## Phase 3A data-layer contracts

The Axios suites exercise synthetic HTTP responses, connected credential configuration, CSRF and login ordering, 401 handling, and error propagation. Timeout behavior is characterized with a simulated transport rejection. The client has no default request timeout or automatic retry policy. The store tests cover loading, empty results, errors, selected records, and in-memory session and workspace reset.

The same assertions check representative user-list and daily KPI envelopes in both modes. Session identity is top-level in showcase mode and nested in the connected fixture. These checks describe the fixture contract. Live backend parity remains open.

## Phase 4A page integration

The Nuxt suite mounts the report pages with the app router and Vuetify. It checks URL-driven requests, date edits, loading, empty and failure states, report permissions, and the anonymous session redirect. Lead Trends uses a chart stub to verify the series and axis categories passed to the chart. Scorer Payments exercises the workbook upload action through the showcase adapter. The suite also exercises team member, client, and nested location creation, plus location assignment, using synthetic data.

Labelled inputs, button names, tab selection and the KPI loading status have targeted DOM assertions. Browser focus behavior and a full accessibility scan remain outside this checkpoint.

## Phase 5 browser journeys

The Chromium suite runs the dashboard smoke test alongside four showcase journeys: sign in and follow the requested destination, update attribution dates and open a lead record, resolve the local export file, and edit a client. The journey dates use a fixed browser clock, and edits use the in-memory showcase adapter. The export fixture is a local text file served in place of a connected Drive upload. Permission denial is covered by the Nuxt integration suite because showcase sign-in grants the seeded administrator session.

Run with `npm run test:e2e`. The existing GitHub Actions browser job runs the same command. Playwright retains screenshots and traces on failure. The pre-push hook continues to run the fast quality checks.

## Phase 6 coverage thresholds

Run `npm run test:coverage -- --no-file-parallelism` to collect both Vitest projects and enforce these directory thresholds. The quality job runs this command. Browser tests run separately and do not contribute to these figures.

| Directory      | Statements | Branches | Functions | Lines  |
| -------------- | ---------- | -------- | --------- | ------ |
| `app/services` | 77.80%     | 64.20%   | 71.92%    | 78.85% |
| `app/stores`   | 94.11%     | 63.15%   | 92.00%    | 94.00% |

These floors come from the measured suite. Raise them as additional behavior is covered.
