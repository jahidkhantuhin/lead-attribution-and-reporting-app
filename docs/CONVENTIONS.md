# LeadLens conventions

The Nuxt 4 application already uses domain folders, PascalCase components, typed Vue script setup, and domain Pinia stores. Keep those conventions. Use filenames that describe a component's role. Use the existing directory-derived component name in templates. [Vue style guide](https://vuejs.org/style-guide/) · [Nuxt component auto-imports](https://nuxt.com/docs/4.x/directory-structure/app/components)

- Use `<script setup lang="ts">`, typed props and emits, camelCase in scripts, and kebab-case for multiword props and events in templates.
- Name composables `useXxx` and stores `useXxxStore`. Match the filename to the composable export. Return a named object from composables.
- Use PascalCase for types. Keep interfaces for object contracts and type aliases for unions, tuples, and composed types. Name functions for their action, and use `is`, `has`, `can`, or `should` where a boolean reads naturally.
- Choose domain-specific names for values with multiple meanings. Use upper snake case for true shared constants when extracting them. Preserve existing casing for exported names until dependents are reviewed.
- Keep page paths, component auto-import names, emitted events, test IDs, translations, and public exports stable. A page rename requires approval and a redirect plan.

| Current                                    | Proposed                                            | Classification                                                                                                                   |
| ------------------------------------------ | --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Local `active` in Lead Attribution         | `activeReportTab`                                   | SAFE after characterization. Update its template bindings together.                                                              |
| Local `busy` in Lead Attribution           | `isLoadingReport`                                   | SAFE when the tests confirm its loading scope.                                                                                   |
| Local `expanded` in Lead Attribution       | `selectedLeadDetail`                                | SAFE after the detail interaction is covered.                                                                                    |
| `app/services/client.ts`                   | `app/services/api-client.ts`                        | NEEDS APPROVAL. Import paths and any consumers must move together.                                                               |
| `app/components/sites/InspectorDetail.vue` | `WebsiteInspectorDetail.vue` within the same folder | NEEDS APPROVAL. Nuxt changes the `SitesInspectorDetail` auto-import. The current name is adequate unless the component is split. |
| Existing route files and folders           | Keep them                                           | NEEDS APPROVAL for any future URL or generated route name change.                                                                |

Phase 0 makes no renames, event changes, CSS changes, or enforcement changes.
