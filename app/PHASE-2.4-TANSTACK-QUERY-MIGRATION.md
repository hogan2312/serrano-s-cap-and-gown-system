# SCAG Phase 2.4 — TanStack Query Migration (Incremental)

## Migrated in this phase

- **Shared operations data hook (`useRows`)**: moved paginated table reads from component-owned `useEffect`/`useState` fetching to TanStack Query. Existing 1,000-row page batching and optional descending sort are preserved. `refresh()` now refetches through the query cache.
- **Finance**: inherits the shared query-backed `useRows` implementation for payments, methods, expenses, and categories.
- **Rentals**: inherits the shared query-backed `useRows` implementation for rentals, packages, prices, distributions, and returns.
- **Calendar**: inherits the shared query-backed `useRows` implementation for calendar events and event types.
- **Roles & Permissions**: role permissions now load through a keyed TanStack Query. Successful changes invalidate the role-permissions cache; failures remain visible in the page.
- **Activity Logs**: activity rows and actor profile names load together through a keyed TanStack Query. Added retry through the shared error state.

## Preserved behavior

- Existing Supabase table selections, ordering, mutation code, and business rules are unchanged.
- Existing `refresh()` call sites in Finance, Rentals, and Calendar remain supported.
- No database schema or migration changes were made.
- Existing query client defaults remain unchanged.

## Not yet migrated

Academic Years & Schools, Students, User Management, Inventory, Dashboard, and Reports still contain module-specific fetching/mutation flows. They require separate review because they contain more complex permissions, dependent data, imports, and multi-step workflows. This phase intentionally does not rewrite those flows blindly.

## Validation

`npm run build` could not run in this environment because the supplied `node_modules/.bin/tsc` is a Windows launcher (`node.exe` not found). Direct Node invocation also failed because `@typescript/typescript-linux-x64` is missing. Run `npm install` and `npm run build` locally on Windows before deployment.
