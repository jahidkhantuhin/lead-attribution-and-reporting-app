# Connect LeadLens to a verified API

1. Deploy the complete Nitro build to a pinned Node runtime. Use HTTPS, preserve the original request host at the trusted proxy, and cap request sizes at ingress. Verify `GET /healthz`, a deep link, and the public bundle scan.
2. Set `NUXT_PUBLIC_SHOWCASE_MODE=false` and a browser-reachable `NUXT_PUBLIC_API_BASE_URL`. Keep `NUXT_INSIGHTS_DATA_MODE=auto` or set it to `live`. Leave `NUXT_INSIGHTS_LIVE_SCOPE_VERIFIED=false` during initial setup.
3. Use isolated staging accounts from two clients to verify that bearer identity, `/clients`, and `/clients/:id/locations` enforce object scope. Confirm the browser can obtain a suitable credential. The existing connected browser session can use cookies and still needs a verified bearer path for insights.
4. Confirm KPI and attribution envelopes, pagination, period inclusivity, reporting zone, freshness, and metric semantics using redacted fixtures. Replay the local provider contract suite with those fixtures and verify staging access with authorized staging accounts. Enable only capabilities supported by the provider mapping. A verified reporting zone remains necessary for findings and Ask comparisons.
5. Provision MongoDB separately and store the URI in private `NUXT_INBOX_MONGO_URI`. Set `NUXT_INBOX_MONGO_DATABASE`. Verify collection and index initialization, dedupe, scoped reads, owner-only updates and persistence across restart. Establish backups and test restore.
6. Enable `NUXT_INSIGHTS_LIVE_SCOPE_VERIFIED=true` only once the scope contract is verified. Review the findings, Inbox and Ask flows with both staging accounts, including cross-client denial.
7. Keep AI off initially. To enable it, supply the approved private model, key, and monetary settings in [.env.example](../.env.example), then apply a provider-account spending cap. Review the [AI data handling policy](ai-safety.md).
8. Roll out to a limited audience. Roll back by disabling AI or clearing the scope verification flag while preserving the connected report UI and Inbox database. Restore the previous application artifact if needed.

This repository has mocked connected-provider tests. Hosting, external authentication, production MongoDB, and live AI calls remain separate verification steps.
