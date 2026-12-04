# LeadLens AI decisions

The proposed boundary, security model, metric semantics, and deployment changes are recorded in [ADR 0001](adr/0001-leadlens-architecture.md). Phase 0 leaves application code and dependencies unchanged.

## Phase 0 baseline

On Node 26.13.1, the clean npm install, pre-push gate, coverage thresholds, static generation, and Chromium suite passed locally. Vitest passed 94 unit and 15 Nuxt integration tests. Chromium passed five showcase tests using synthetic data. Hosted CI and live integrations remain unverified.

## Unverified assumptions

- Whether the existing upstream can verify a server-forwarded credential, how cookies and CSRF work through a same-origin Nitro route, and whether bearer authentication is supported for each required endpoint.
- Whether the user response and authorized listings enumerate complete client and location scope. The browser's current capability strings do not establish object-level access.
- Which observed report fields are guaranteed, nullable, paginated or cached. Confirm timestamp and time-zone semantics, date inclusivity, data freshness, source IDs, and error shapes.
- Whether stable lead IDs support cross-source dedupe, outcomes identify eligible leads and bookings, attribution windows are documented, and costs include comparable currencies and periods.
- Whether platform limits support shared caching and rate limits, and which connected integrations can be exercised safely in staging.

## Open questions

- Choose Inbox storage and the production runtime. The ADR recommends PostgreSQL for production with a disposable in-memory showcase.
- Confirm the authoritative definition of booking eligibility, the reporting zone per client, and the live authorization source before enabling dependent capabilities.
- Anthropic is the initial provider behind the server-only LLM interface. Select the model and justify the SDK and validation dependencies in the phase that adds them. Configure the model server-side and verify the chosen ID against provider documentation at that point.
- Triage the baseline npm audit before adopting the server runtime. The clean install on Node 26.13.1 reported 13 moderate entries and one critical entry for `cross-spawn`. npm reports a fix is available. Review the lockfile changes in a separate dependency update. [GitHub advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

## Deployment checklist

1. Select a Node 26.13.1 runtime for the Nitro Node build. Configure the host to run `npm ci --include=dev --include=optional`, `npm run build`, and `npm run check:client-bundle` at build time. Run `npm start` on the host or deploy the Node production container. Preserve the full `.output/` directory. A static-only hosting configuration must be replaced for server routes.
2. Set `NITRO_HOST` and the host-assigned `NITRO_PORT` as needed. Use `GET /healthz` for the health probe. Check an application deep link and a missing hashed asset after switching traffic. Confirm the host applies HTTPS and forwards any needed proxy headers.
3. Keep the default showcase setting for the public demo. For a connected deployment, set `NUXT_PUBLIC_SHOWCASE_MODE=false` and `NUXT_PUBLIC_API_BASE_URL` at runtime. Use a public, browser-reachable HTTP(S) URL without credentials, query strings, or fragments. Configure the external API's origin, cookies, and CSRF behavior outside this repository.
4. Leave `NUXT_AI_ENABLED=false` during the server foundation rollout. Future AI configuration uses private `NUXT_LLM_PROVIDER`, `NUXT_LLM_MODEL`, and `NUXT_LLM_API_KEY` runtime settings. Supply the key through the host's secret store. Keep public and private settings separate.
5. Verify the server can start in the expected mode and that coverage, browser tests, and the bundle scan pass before promoting an artifact. The Windows baseline does not verify a particular hosting provider or live API.

The Docker guide describes the current server build. The README and migration notes still include the historical static build instructions. The README overhaul is scheduled for Phase 8.

## Phase 2 data-provider decisions

- Set private `NUXT_INSIGHTS_DATA_MODE` to `auto` to follow the deployment mode. An explicit `fixture` or `live` must match that mode. A conflict prevents startup.
- Connected insights remain unavailable unless private `NUXT_INSIGHTS_LIVE_SCOPE_VERIFIED=true` is set after checking upstream permissions in staging. Confirm that `/user?noswal` verifies a forwarded bearer token and that `/clients` and `/clients/:id/locations` are scoped to that principal. The current browser session and cookie flow still work as before. Forwarding cookies or obtaining a connected bearer credential from the browser remains open.
- The shared provider checks report permission and client and location membership before it reads report data. The returned context covers the requested pair. Confirm whether clients or locations use identifiers outside letters, digits, underscores, and hyphens, and whether listing metadata guarantees stable pagination.
- Missing daily values remain null and disable dependent capabilities. The provider rejects mismatched client, location, or reporting periods. Verify the live daily KPI field semantics, timezone, freshness, source credit, unique identity, and spend currency before enabling dependent findings.
- Phase 2 adds no insights HTTP routes. Phase 3 will connect the provider to the authenticated findings route.

## Phase 3 findings decisions

- `GET /api/insights/findings` checks the caller and requested scope before reading the two periods. The result distinguishes synthetic data and limited observations. See the [metric catalog](metrics.md).
- The bounded process-local cache retains computed results for one minute and uses the verified principal, scope, filters, catalog version, and a hash of the normalized metrics and freshness. The provider is read again to check access and data freshness before reusing cached findings. HTTP responses are private and uncached.
- The process-local limit permits 30 requests per verified principal per minute. The synthetic demo shares a seeded principal. Independent replicas have independent limits and caches. A shared store for coordinated limits remains open.
- A synthetic daily KPI seed for November 8, 2026 produces a deterministic missed-call finding. The existing report shows the same underlying values through its daily evidence link. Connected findings remain limited until the reporting time zone and data contracts are verified.

## Phase 4 Performance Brief

- Dashboard and Client Performance use the same brief panel. Select a client and location and generate the brief for the page's active date range. The Client Performance month-pair comparison uses a different comparison model, so the brief prompts for an ordinary date range in that view.
- The findings endpoint accepts `view=brief` and performs the same authorization and scope checks. The browser receives server-rendered sentences and report links. AI only selects the order and whether each finding emphasizes the metric or reporting coverage. Numbers and guidance come from approved templates. No model text, contact data, account identifiers, report links, or date strings enter the hosted narration request.
- The AI kill switch defaults to off. Invalid, incomplete, duplicate, or out-of-range model references and service failures use the deterministic brief. The validated focus selection is cached for five minutes by principal, configured model, and findings hash. The cache and quotas are process-local.
- Each lookup uses at most three findings, 1,024 input data characters, and 256 output tokens per attempt. The SDK timeout is 3.5 seconds, with one bounded retry for a connection error, 429, or server error. The server caps model selections at four per principal per minute and at most 100 per instance per UTC day. Set `NUXT_LLM_DAILY_BUDGET_MICROS` and a conservative `NUXT_LLM_ATTEMPT_CEILING_MICROS` in USD millionths using the selected model's pricing and full request costs. The app reserves two attempts per selection against that budget. State resets on restart and is independent per replica. Use an account-level spending cap for aggregate billing.
- Set the private model ID from the provider's list of models that support structured outputs. No model ID is built into the application. The integration has been exercised with fakes only. [Claude model IDs](https://platform.claude.com/docs/en/models/overview) · [Structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

## Phase 5 Leakage Inbox

- MongoDB is the selected connected store. Set private `NUXT_INBOX_MONGO_URI` and `NUXT_INBOX_MONGO_DATABASE` only for a verified connected deployment. Use the hosting secret store for the URI. The showcase uses a disposable in-memory repository. An unconfigured connected deployment leaves the Inbox unavailable.
- The first connected use creates `leadlens_leakage_inbox` and its versioned scope and priority index. The MongoDB `_id` index enforces fingerprint uniqueness. The runtime role needs permission to initialize the collection and index. Confirm the indexes and write privileges in staging before rollout.
- The Inbox derives items from missed calls, unscored calls, and booking-rate findings. Collecting the same finding preserves the existing item and its review history. The queue exposes the first 100 prioritized items for the verified client and location. Updates use the expected revision to detect concurrent edits.
- Assignment is self-claim until an upstream directory can verify assignee membership. Owners can move an item from open to in progress to resolved and reopen it. Notes are predefined review actions so the Inbox does not copy personal data or free-text lead details.
- The lockfile audit now reports a high-severity `tar` entry in addition to the earlier findings. The `tar` version did not change with the MongoDB driver. Review audit remediation separately.

## Phase 6 Ask LeadLens

- `/search` uses a fixed question grammar for the four existing catalog metrics. The client, location, and dates come from explicit controls and are verified on the server. Unsupported or ambiguous input receives a prompt to choose a supported metric.
- Optional Anthropic tool selection receives an approved catalog phrase only. The server validates the tool result against that phrase. User text, filters, account identifiers and period details stay in LeadLens. AI-off and rejected tool output use deterministic selection. Ask shares the Performance Brief's model budget.
- The answer includes current and prior matching dates, values, freshness, and a KPI link. Missing capabilities, unknown reporting time zones, and insufficient booking outcomes produce limited data. Live backend and hosted AI behavior remain unverified.

## Phase 7 hardening

- Insights endpoints reject cross-origin browser access and omit CORS allow headers. The trusted reverse proxy must preserve the public Host header and terminate HTTPS. Proxy-level rate limits and request limits remain important because application quotas apply after identity verification and are local to each process.
- Ask and Inbox accept JSON bodies up to 4 KiB. Invalid input is rejected before calling upstream services. API responses are private and uncached, and unexpected errors log a request ID rather than the request or exception contents.
- See the current [architecture](architecture.md), [AI data policy](ai-safety.md), and [go-live checklist](GO-LIVE.md). Tests cover synthetic fixtures and mocked HTTP. The live bearer flow, connected data semantics, production MongoDB, and hosted model behavior require staging verification.
- The lockfile audit still reports one critical `cross-spawn` entry, one high `tar` entry, and 13 moderate entries. Dependency versions were unchanged in this phase. The release review still needs to address these entries.
