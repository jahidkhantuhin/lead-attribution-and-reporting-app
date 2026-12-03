# LeadLens AI data handling

AI defaults to disabled. All report values, deltas and evidence links originate in LeadLens. The optional integrations operate only after server-side authorization.

| Feature           | Hosted model input                                                            | Allowed model output                                                      |
| ----------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Performance Brief | Up to three metric IDs and their computed current, previous, and delta values | A permutation of finding indices and a choice of metric or coverage focus |
| Ask LeadLens      | One approved catalog phrase selected by the local grammar                     | A tool call selecting the matching metric ID                              |

No raw questions, lead contact data, account names or IDs, chats, transcripts, report URLs, dates, bearer tokens or database secrets enter the model prompt. The provider key authenticates the SDK request. Model output is checked against the request and never rendered verbatim. Invalid output and timeouts fall back to deterministic behavior. The Inbox does not use AI.

Provider configuration and budget ceilings are private. The current local limits are per process and reset on restart. Configure an account-level cap for aggregate usage. Review provider terms and data retention for the target deployment before enabling hosted narration.
