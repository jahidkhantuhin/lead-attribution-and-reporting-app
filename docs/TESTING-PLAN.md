# LeadLens testing plan

Keep Vitest. The existing tests use the Node environment even though their directory is named `test/nuxt/`. Phase 1 will verify compatible package versions and configure explicit unit and Nuxt runtime projects, with Playwright as a separate E2E tier. [Nuxt testing guide](https://nuxt.com/docs/4.x/getting-started/testing)

| Tier           | Scope                                                                                                                                                                 |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unit           | KPI, date and currency rules, filter parsing, payload mappings, workbook output, and auth helpers. Use fixed clocks and synthetic tables.                             |
| Data contracts | Exercise Axios and Pinia with mocked transport. Cover session expiry, request config, load/empty/error transitions, and representative response shapes in both modes. |
| Nuxt runtime   | Mount major reports and forms with Pinia, Vuetify, and routing. Query by role or label. Verify permissions, validation, loading, URL updates, and chart props.        |
| E2E            | Run deterministic browser journeys for report filtering and drill-down, export, record edits, and permission boundaries.                                              |

Fail tests on unmocked network requests, including during browser runs. Use reserved example domains and synthetic IDs and names. Simulate connected-mode service responses through the application's normal boundaries. Give failures readable assertions and keep traces for browser failures. Test export against the implemented workbook and upload contract pending clarification about CSV.

Phase 0 uses the existing CI gate. Phase 1 adds the projects, test helpers, and coverage reports. Phases 2A, 3A, and 4A establish behavior before their respective refactor checkpoints. Phase 5 adds browser journeys. Phase 6 considers measured coverage ratchets and safety checks. Phase 7 closes the documentation gaps.

Live OAuth, connected production writes, third-party chart or component internals, and visual redesign are outside the suite. The current Vue-only coverage report is not a proxy for service logic coverage. Add thresholds only after measuring the relevant code. Keep bug fixes separate from refactors, and document surprising behavior before changing it.
