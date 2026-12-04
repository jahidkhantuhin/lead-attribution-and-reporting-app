# LeadLens architecture

The client-rendered Nuxt application serves from a Nitro Node build. Existing report pages still use the shared Axios client. New insights features use same-origin API routes that verify the request before calling the provider.

| Layer                       | Responsibility                                                                                                           |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Vue pages and shared panels | Select scope and dates. Present values, limitations, evidence, and status feedback.                                      |
| Nitro routes and middleware | Request IDs, browser origin policy, bounded JSON bodies, schema validation, authorization, rate limits, and safe errors. |
| Insights services           | Compute findings, render Performance Briefs, manage Inbox transitions, or compare a catalog metric.                      |
| `LeadDataProvider`          | Verify identity and scoped membership, validate upstream envelopes, and normalize data and capabilities.                 |
| Storage and model adapters  | In-memory showcase Inbox or MongoDB persistence. Optional Anthropic tool and focus selection.                            |

The private mode guard ties provider selection to deployment mode. Connected insights fail closed until scope verification is enabled. Synthesized findings are labeled in the UI. Cache entries and usage counters are local to each Nitro process. Inbox writes use a unique fingerprint and a conditional revision update.

See [ADR 0001](adr/0001-leadlens-architecture.md), the [metric catalog](metrics.md), and [deployment decisions](DECISIONS.md#deployment-checklist).
