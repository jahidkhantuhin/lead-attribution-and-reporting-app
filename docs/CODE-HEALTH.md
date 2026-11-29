# LeadLens code health

## Phase 0 inventory

The Nuxt 4 application lives under `app/`. It has 33 page files, 15 components, two composables, three Pinia stores, two plugins, one route middleware, and one layout. Domain services and column mappings live in `app/services/`. API types live in `app/types/`. The older root-level `components/`, `shared/`, and `utils/` directories still exist.

The API plugin wires Axios, the session store, and the showcase adapter. `SHOWCASE_MODE` defaults to true. Connected builds select `BASE_URL_DEVELOPMENT`, `BASE_URL_STAGING`, or `BASE_URL_PRODUCTION` from `NODE_ENV`. Static generation embeds public config. The showcase uses fixtures and in-memory changes. The separate connected backend owns persistence and authorization.

Vitest uses the Node environment, a Vue Vite plugin, and the `~` alias. Three suites cover payment duration, auth contracts, and showcase API behavior. ESLint, Stylelint, Prettier, and the strict Nuxt TypeScript config are in the repository root. The `Quality checks` workflow uses the npm lockfile and `.nvmrc`, calls the tracked pre-push script, and generates the static showcase. The `scripts/` directory contains the hook installer and ESLint entry point. Docker and Compose serve or develop the same client.

## Baseline verification

The clean npm lockfile install and exact CI command sequence passed in an isolated Linux container on Node 26.13.1. The shared pre-push script passed ESLint, Stylelint, Prettier, Nuxt type checking, and all 15 tests across three files. `SHOWCASE_MODE=true npm run generate` passed. Nuxt reported 60 prerender entries, including the fallback files. Vite reported a 7.34 MB client build and 3.23 MB gzip, with a warning about chunks above 500 kB. These totals describe the build, not a single route's network transfer.

npm reported nine moderate advisories during install and an esbuild postinstall policy warning. Nuxt also reported a deprecated source-map option. No dependencies were changed in this phase.

## Risk map

Priority weighs business impact, path-level change frequency, and behavioral complexity. Change counts come from the current branch's path history. The Nuxt cutover compressed earlier history, so many paths tie at one or two commits. None of these path histories showed a commit subject with an explicit `fix` marker. Lines are physical lines. Branch markers count `if`, `switch`, and `catch` tokens and are a rough proxy that misses declarative complexity.

| Rank | File under `app/`                         | Lines | Commits | Branch markers | Main risk                                             |
| ---- | ----------------------------------------- | ----: | ------: | -------------: | ----------------------------------------------------- |
| 1    | `services/client.ts`                      |    60 |       1 |              7 | Connected credentials and unauthorized handling       |
| 2    | `pages/reports/lead-details-report.vue`   |   515 |       2 |             24 | Attribution, route filters, drill-down, and export    |
| 3    | `services/lead-workbook.ts`               |  1287 |       1 |              0 | Workbook schema and report values                     |
| 4    | `services/auth.ts`                        |    55 |       1 |              7 | Session and recovery requests                         |
| 5    | `pages/reports/kpi.vue`                   |   390 |       2 |             21 | KPI filters, grouping, and export                     |
| 6    | `services/kpi-report.ts`                  |   559 |       1 |              2 | KPI grouping and export columns                       |
| 7    | `pages/reports/payment-report.vue`        |   287 |       2 |             19 | Payable totals and selected range                     |
| 8    | `services/payment-report.ts`              |   130 |       1 |              1 | Duration and payment normalization                    |
| 9    | `pages/reports/client-overview.vue`       |   484 |       2 |             16 | Comparison periods and performance results            |
| 10   | `services/client-performance.ts`          |   256 |       1 |              3 | Comparison and performance calculations               |
| 11   | `showcase/api.ts`                         |   465 |       1 |             48 | Synthetic behavior can drift from connected contracts |
| 12   | `components/records/ClientRecordForm.vue` |   244 |       2 |             15 | Validation and client/location/staff writes           |
| 13   | `components/records/TeamMemberForm.vue`   |   285 |       1 |             23 | Permissions, role assignment, and password changes    |
| 14   | `plugins/api.client.ts`                   |    30 |       1 |              2 | Mode switching and auth redirects                     |
| 15   | `stores/session.ts`                       |    39 |       1 |              0 | User shape, scopes, and clearing state                |
| 16   | `pages/vpn-setup/index.vue`               |   407 |       2 |             30 | Access gating and mutations                           |
| 17   | `pages/site-records/index.vue`            |   434 |       2 |             22 | Search, pagination, and export                        |
| 18   | `components/reports/DateRange.vue`        |   142 |       2 |              5 | Shared presets and filter boundaries                  |
| 19   | `services/report-period.ts`               |    58 |       1 |              2 | Local calendar arithmetic and UTC display             |
| 20   | `services/api.ts`                         |    92 |       1 |              0 | Endpoint and query contract coverage                  |

## Findings

| Severity | Classification | Evidence and next step                                                                                                                                                                                                                                                                            |
| -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| High     | SAFE           | Add characterization of the Axios origin check, 401 handling, role gates, and Pinia session reset. The bearer token is held in memory, and the application source had no direct Web Storage calls.                                                                                                |
| High     | SAFE           | Establish expected dates, financial values, and workbook output before changing report logic. Local calendar arithmetic, UTC formatting, and Moment formatting all exist. Use boundary and timezone cases.                                                                                        |
| High     | LOG ONLY       | The shared client does not set a default timeout or retry policy. Confirm the expected backend behavior before changing request semantics.                                                                                                                                                        |
| Medium   | SAFE           | Exercise loading, error, and empty states. Reports handle failures locally, and several pages combine unrelated responsibilities such as route synchronization, data fetching, and export. Extract only after component contracts are covered.                                                    |
| Medium   | NEEDS APPROVAL | The root-level `ProfileImageCropper.vue`, `PageNames.ts`, `reportTableHeaders.ts`, and related pre-cutover components are deletion candidates. The active app paths showed no references to these specific names in the initial search. Check dynamic resolution and entry points before removal. |
| Medium   | LOG ONLY       | The report column JSON files have 1,744 and 1,284 lines. The lead workbook builder has 1,287 lines. These sizes include declarative mapping. Verify field order, labels, and output before deduplication.                                                                                         |
| Medium   | LOG ONLY       | ApexCharts is imported by the shared chart wrapper. Generation emits an oversized-chunk warning. Measure which routes load the chart chunk before changing its import strategy.                                                                                                                   |
| Medium   | SAFE           | Cover keyboard navigation, form error announcements, focus return from dialogs, icon-only controls, and chart labels with rendered tests. This is an audit queue based on the interface surfaces, pending automated checks.                                                                       |
| Medium   | LOG ONLY       | Nuxt config contains fixed recording-player URLs for connected environments. Keep them out of tests and review whether they should be configurable. Existing dependency advisories need triage by package and runtime reachability.                                                               |
| Low      | LOG ONLY       | TypeScript AST inspection found zero explicit `any` types and zero TS suppressions across 83 TS/Vue files. A static graph of 116 resolved relative and `~/` imports had no cycles. Auto-import and dynamic edges were outside that graph.                                                         |
| Low      | LOG ONLY       | The source scan found no `v-html`, direct `innerHTML`, or application `console` calls. The lint runner intentionally writes diagnostics. Canvas and clipboard operations are browser integration surfaces for later tests.                                                                        |
| Low      | LOG ONLY       | Nuxt 4 and Pinia are already the prevailing app conventions. Moment usage and the inactive root folders are migration cleanup candidates. Cookie and bearer behaviors must be characterized first.                                                                                                |

## Open questions

- Confirm which current callers use `useUsersStore` before changing overlapping list requests. Phase 3A reproduced stale replacement in the store, but its impact on the current UI remains unverified. See [US-01](BUGS-FOUND.md#us-01--overlapping-user-list-requests-can-replace-newer-results).

- Phase 2A reproduced three discrepancies that need a decision before behavior changes. Confirm the Facebook unscored-call source, the leap-year February averaging rule, and where impossible date queries should be rejected. See the [bug and discrepancy log](BUGS-FOUND.md).

- Is `useUsersStore` consumed through generated imports or another integration? A direct source search found only its declaration. Classify deletion as NEEDS APPROVAL until that is confirmed.
- Client Performance, Location KPIs, Lead Attribution, Lead Trends, and Scorer Payments each synchronize report filters with the URL. Review their differing query shapes and watch timing before extracting shared code or concluding that requests are duplicated.

- Which report dates are business-local, and must exported timestamps use the same timezone as the UI?
- The implemented export path posts a workbook payload to `/reports/upload` and receives a URL. Is there a separate CSV workflow to preserve, or should the test plan treat workbook export as the current product contract?
- What timeout and retry behavior does the connected backend expect? Include read versus write operations in that decision.
- Dependency advisories and version drift need an isolated metadata review. Historical secrets, dynamic unused-code detection, repeated-request measurements, automated accessibility testing, and bundle attribution remain open. No production endpoints were used.

## Phase 2B checkpoint

`formatReportRange` now reuses two UTC date formatters for short and full labels. The Phase 2A assertions passed unchanged, including the date and workbook suites under `America/New_York`. The clean install, pre-push hook, Nuxt runtime test, Chromium smoke test, and static builds passed on Node 26.13.1.

A temporary Chromium check opened all 57 showcase routes in both showcase and mocked connected mode, including a filtered Lead Attribution report. The connected run fulfilled 148 HTTP requests with local fixtures. Live API behavior remains unverified.

This change affected only private formatting. Public renames and dead-code deletions totaled zero. Component extraction stays deferred until integration tests cover the affected interactions. The behavior discrepancies remain tracked in the [bug log](BUGS-FOUND.md).

## Phase 6 hardening

| Area                       | Finding and decision                                                                                                                                                                                                                                                    |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Coverage                   | SAFE. Enforce the measured Vitest baselines for `app/services` and `app/stores` in the existing quality job. Unit and Nuxt tests both contribute. Keep the Vue coverage report for visibility.                                                                          |
| Console logging            | SAFE. ESLint rejects console calls in active TypeScript and Vue app files. Tooling scripts retain their command-line diagnostics.                                                                                                                                       |
| Secrets                    | LOG ONLY. The working tree and locally available Git history had no matches for the targeted Google API key, GitHub token, AWS access key ID, and private-key patterns. A dedicated scanner was unavailable, so the result is limited to those patterns and local refs. |
| Session and errors         | LOG ONLY. The bearer token is in Pinia memory, and the active app has no direct Web Storage or `v-html` usage. Sampled report and form errors use fixed messages. Connected cookie attributes and backend error contracts need separate verification.                   |
| Dependency audit           | NEEDS APPROVAL. The registry audit reported 13 moderate package entries tracing to `glob` and `minimatch`. Its suggested Nuxt and Vue Test Utils changes are downgrades from the pinned versions. Keep the lockfile until a compatible resolution can be verified.      |
| Bundle and repeat requests | LOG ONLY. Vite still reports chunks above 500 kB. Measure route-level transfer and chart behavior before lazy loading. Request deduplication needs concurrency and failure coverage so it preserves results and refresh behavior.                                       |
| Type and naming rules      | LOG ONLY. Nuxt already enables strict TypeScript. Broader naming rules and additional compiler flags need a focused review of existing domain names and backend fields.                                                                                                 |

The direct dependency version check surfaced TypeScript 7.0.2 as a major upgrade from 6.0.3. It surfaced no patch or minor upgrades for the pinned direct dependencies.

Open questions include where connected errors should be reported, which dependency remediation the deployment can accept, and which route has the highest measured bundle cost. A global error handler, dependency overrides, and mutation testing remain deferred.
