# ADR 0001 — LeadLens insights architecture

Status: Proposed. Inbox storage and live data assumptions are open.

## Current application

The Nuxt 4 client renders with `ssr: false`. `SHOWCASE_MODE` defaults to true. Connected mode selects a legacy environment-specific API URL, exposed to the browser through public runtime config. The Axios plugin selects the showcase adapter or HTTP transport. The adapter serves synthetic envelopes and keeps edits in memory. The connected login calls `/sanctum/csrf-cookie`, then `/login`, then `/user?noswal`. The browser holds the resulting session in Pinia. An eligible 401 clears the session and redirects to login. Existing browser permissions are UI controls. The external backend owns connected authorization and persistence.

| Report             | Request and response consumed                                                                    | URL inputs                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Lead Attribution   | `GET /leads` returns an envelope containing client, locations, and attribution details           | `client`, `location_ids`, `dates`                                                                    |
| Client Performance | `GET /clients/leads` returns an envelope with summary rows and optional cache metadata           | `status`, `account_manager_id`, `dates`, `ref_month`, `comp_month`, `comparing_report`, `seo_report` |
| Location KPIs      | `GET /clients/:id/kpi` returns client and locations with daily rows or monthly grouped summaries | `client_id`, `location_ids`, `dates`, `type`                                                         |
| Lead Trends        | `GET /reports/data` returns a month-keyed set of lead counts and call outcomes                   | `dates`                                                                                              |
| Scorer Payments    | `GET /reports` with `type=payment` returns ratings and pay rate                                  | `user_id`, `dates`                                                                                   |

Client and location selectors consume listing envelopes with result arrays and pagination. Workbook exports post to `/reports/upload` and read the returned URL. Dashboard and Reporting Hub are entry points. The legacy Data Mining URL redirects to Lead Trends. These are frontend observations. Live schemas and permission semantics remain unverified.

The existing service layer also reads and writes clients, locations, staff, users, and VPN access. Record endpoints use single-record envelopes and directory endpoints use listing envelopes. Website detail and graph requests read `/sites/:id` and `/sites/:id/graph`. These admin and monitoring contracts remain with the existing UI. The insights providers should map only the data each insight requires.

Docker runs Nuxt in development and generates `.output/public` for an Nginx production container. Compose provides development and production entry points. The quality workflow runs the tracked pre-push checks, Vitest coverage, and static generation. A separate job runs Chromium against the generated showcase. Tests use mock HTTP, sanitized fixtures, and network guards. See [testing plan](../TESTING-PLAN.md).

## Proposed boundaries

Vue calls same-origin Nitro routes. Routes verify user context, parse filters, enforce authorization and rate limits, and map errors. Services compute metrics and findings, assemble briefs, manage the Inbox, and execute validated Ask requests. Only `LeadDataProvider` implementations read source payloads. A provider returns authorized normalized data, capabilities, and freshness. The fixture and mocked HTTP implementations must pass the same contract suite. Invalid live configuration fails closed. Missing live data produces a limited result. No fixture fallback is available in connected mode.

- `UserContext` carries the verified user ID, roles, allowed client and location IDs, and available permissions. Requested IDs only narrow that scope. Deny requests when verified scope is unavailable.
- Normalized records include client and location IDs, reporting time zone, UTC occurrence timestamps, source, lead and call outcome fields, bookings where supported, and aggregate campaign spend with currency and period. Keep unknown values explicit. Contact details and free text stay out of findings and model inputs.
- Capability flags describe support for bookings, stable lead identity, spend, missed calls, scores, and freshness. Derive them from validated provider data and include the reason when a metric is unavailable.
- `Clock` supplies time for comparisons and tests. `InboxRepository` owns durable state changes and dedupe. `LlmClient` is a server-only port. Its fake is the default for automated tests. Validate structured outputs and fall back to deterministic narration when the model is disabled or its output fails validation.
- Public errors use a stable code, safe message, and request ID. Use 400 for invalid input, 401 for an unverified caller, 403 for denied scope, 429 for rate limits, and a generic 502 or 503 for an unavailable upstream. Partial observations preserve availability and freshness metadata.
- Authenticate before cache lookup. Key cache entries by provider, verified scope and principal, filters, metric version, periods and time zone, and source version or freshness. Briefs also include a findings hash and narration version. Use bounded expiry and avoid raw source data or secrets in cache keys and logs.

## Proposed metric semantics

| Metric or boundary | Design                                                                                                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Booking rate       | Booked eligible leads divided by eligible leads with known outcomes in the same scope. Confirm which outcomes qualify before enabling. Return limited data for zero denominator or missing outcome coverage.  |
| Unique leads       | Count distinct authoritative lead IDs within the requested scope and period. Provider-supplied unique totals may be shown at their original grain. Summed subtotals do not establish cross-source uniqueness. |
| Attribution window | Use the source credit and documented lookback window if the provider can verify them. Otherwise expose the window as unknown and suppress comparisons that depend on it.                                      |
| Comparison periods | Compare equivalent completed local-calendar periods, preserving weekday mix where practical. Show the actual dates, data freshness, and volume floors used.                                                   |
| Time zones         | Use an explicit IANA reporting zone per client. Map inclusive local dates to a UTC start and exclusive end. Calendar boundaries handle DST. Unknown zones limit time-sensitive metrics.                       |

## Inbox storage decision

| Option                        | Long-running Node                                                                      | Serverless                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| In-memory                     | Suitable for disposable showcase and tests                                             | Instance-local and lost on recycle or scale-out                                                 |
| SQLite on a persistent volume | Simple single-instance deployment with backups and transactions                        | Suitable only with a durable SQLite service or a dependable persistent single-writer host       |
| Managed PostgreSQL            | Shared transactions and migrations across replicas with an external service to operate | Shared persistence across invocations with connection pooling or a serverless-compatible driver |

Recommend PostgreSQL for production if the host or replication plan is uncertain. Use memory for showcase and tests. SQLite is viable if deployment commits to one long-running Node instance with a durable volume. Wait for the owner's storage choice before implementing persistence.

## Deployment impact and rejected alternatives

The future production build uses `nuxt build` and runs `node .output/server/index.mjs` on Node, or uses the chosen Nitro serverless preset. Keep client rendering. The static-only Nginx image cannot execute Nitro handlers. Replace it with a server runtime or proxy to one. Update Compose, health probes, start commands, CI and Playwright hosting. Inject secrets at runtime into private config. Verify cookies, origin behavior, TLS, proxy headers and readiness before rolling out connected mode.

Keep calculations in code and constrain Ask to the metric catalog. Reject free-form queries, browser-side model credentials, browser-supplied authorization, silent fixture fallback, and raw transcript input. Keep static-only deployment as the current baseline until the server foundation is verified.

## Phase 2 provider implementation

The provider verifies the session and requested membership using the existing user, client listing, and client location listing endpoints. Each resulting context is bound to the provider instance and the verified client and location. The report reader maps the existing daily KPI and attribution envelopes. The two transports share the mapper and permission checks, and neither transport falls back to the other.

Zod 4.6.7 is the only Phase 2 dependency. It is MIT-licensed and was already present at the same version in the lockfile. The npm registry reported it as the stable release during implementation. Schemas validate untrusted API envelopes and strip fields the normalized types do not use. TypeScript's static types cannot validate remote response bodies. Keep schema imports server-side and test their contracts with both transports.

The normalized period uses inclusive report dates because the current endpoints accept calendar dates. Lead event timestamps are converted to UTC only when the source provides an offset. The fixture calendar uses UTC. Connected reporting time zones, currency, and cross-source lead identity remain unavailable. A complete series with explicit zeroes is distinct from missing, malformed, or partial observations.

## Phase 4 narration adapter

The server uses the official Anthropic TypeScript SDK, pinned to the npm registry's stable version 1.16.0 and licensed under Apache-2.0. It is a direct dependency for the vendor's typed Messages API, structured response format, and error handling. The local `LlmClient` port isolates the SDK from the brief service and makes a fake usable in tests. Zod validates the returned choices independently of the SDK. The browser never imports either the adapter or the model configuration. See [Phase 4 decisions](../DECISIONS.md#phase-4-performance-brief).

## Phase 5 Inbox storage decision

The owner selected MongoDB for connected persistence and memory for the showcase. The official Node.js MongoDB driver, pinned to stable version 7.9.1 and licensed under Apache-2.0, supplies connection pooling, BSON handling, and atomic conditional writes. Node has no built-in MongoDB transport. Scope and workflow logic stay behind the same repository interface in both modes. See [Phase 5 decisions](../DECISIONS.md#phase-5-leakage-inbox).
