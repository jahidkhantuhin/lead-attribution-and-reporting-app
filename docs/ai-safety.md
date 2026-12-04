# LeadLens AI data handling

AI defaults to disabled. All report values, deltas and evidence links originate in LeadLens. The optional integrations operate only after server-side authorization.

| Feature           | Hosted model input                                                            | Allowed model output                                                      |
| ----------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Performance Brief | Up to three metric IDs and their computed current, previous, and delta values | A permutation of finding indices and a choice of metric or coverage focus |
| Ask LeadLens      | One approved catalog phrase selected by the local grammar                     | A tool call selecting the matching metric ID                              |

No raw questions, lead contact data, account names or IDs, chats, transcripts, report URLs, dates, bearer tokens or database secrets enter the model prompt. The provider key authenticates the SDK request. Model output is checked against the request and never rendered verbatim. Invalid output and timeouts fall back to deterministic behavior. The Inbox does not use AI.

Provider configuration and budget ceilings are private. The current local limits are per process and reset on restart. Configure an account-level cap for aggregate usage. Review provider terms and data retention for the target deployment before enabling hosted narration.

## Gemini configuration

Choose `NUXT_LLM_PROVIDER=gemini` in private runtime configuration. Set `NUXT_LLM_MODEL` to a Gemini Developer API model available to your project that supports structured output and function calling, `NUXT_LLM_API_KEY` to the key from your secret store, and both positive budget values from [.env.example](../.env.example). Set `NUXT_AI_ENABLED=true` and restart. Use `anthropic` to keep the original adapter. Both providers share the same input restrictions, local validators, and deterministic fallback. Gemini uses the official Google Gen AI SDK. [Structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) · [Function calling](https://ai.google.dev/gemini-api/docs/function-calling)

The server pins `@google/genai` to 3.7.0 (Apache-2.0) for typed schema and tool requests through the official SDK. Gemini uses a 3.5-second timeout and one attempt per selection. The existing shared budget reserves capacity conservatively across both adapters. Tests intercept SDK requests with synthetic keys and responses.
