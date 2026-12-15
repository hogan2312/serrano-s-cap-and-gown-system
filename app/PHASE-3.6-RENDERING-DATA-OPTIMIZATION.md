# SCAG Phase 3.6 — Rendering & Data Filtering Optimization

## Scope
This phase makes targeted client-side filtering improvements in the Students, Users, and Activity Logs screens. It does not change database schema, Supabase queries, authentication, permissions, pagination behavior, import/export workflows, or business rules.

## Changes
- Students: normalize the debounced search term and gown-size filter once per render, then reuse them during filtering.
- Users: memoize the filtered user list and normalize the search term once. The list is recomputed only when the fetched user data or debounced search term changes.
- Activity Logs: build a searchable text index when logs/actor names change, then reuse it while search and filter controls change. This avoids rebuilding the concatenated searchable string for every record on each filter update.

## Validation
Run `npm run build` locally. Then smoke-test:
1. Students: search, gown-size filter, archived toggle, pagination, edit/archive/restore, labels, and imports.
2. Users: search, role changes, activation/deactivation, and pagination.
3. Activity Logs: search, date/action/module filters, clear filters, and pagination.

No claim of measured runtime improvement is made; this is a low-risk reduction in repeated client-side work. For very large datasets, the next step would be server-side pagination/filtering with a deliberate review of label printing, duplicate detection, and import/export flows that currently rely on the loaded student records.
