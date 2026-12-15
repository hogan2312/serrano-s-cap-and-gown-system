# Phase 2.7 — Final System-Wide Standardization

## Included

### Canonical TanStack Query keys
- Added `src/lib/query/queryKeys.ts` as the single source of truth for the query keys currently used by Dashboard, Academic Years & Schools, Students, Users, Roles & Permissions, Inventory, Activity Logs, and shared operational tables.
- Updated those modules to consume the shared key factory for reads, fetches, and invalidations.
- Kept Dashboard's permission-scoped cache keys while adding a common dashboard root key so Inventory mutations invalidate every permission-scoped dashboard query.

### Stylesheet architecture cleanup
- Simplified `src/index.css` to a single ordered stylesheet entry point.
- Added the existing `styles/consistency.css` layer to the global import chain; it was present in the source but not previously imported.
- Moved the Calendar month-view CSS out of the entry-point stylesheet and into `styles/modules.css`.
- Preserved existing style files and feature-specific CSS rules.

### Security/package hygiene
- Excluded Supabase CLI `.temp` files from the delivered archive. These are machine/project-link artifacts and should not be distributed with source packages.
- No `.env` file or credentials are included.

## Scope and limitations
- This is a consistency and cache-key cleanup, not a rewrite of every remaining component-owned async workflow.
- Existing Supabase queries, mutations, permissions, database schema, and business rules were not intentionally changed.
- No database migrations were added.
- A production build was not run in this environment because dependencies are not installed in the extracted workspace. Run `npm ci` and `npm run build` locally before deploying.

## Apply
1. Back up your current project.
2. Extract this archive over the project, or replace the project with its contents while preserving your local `.env` file.
3. Run:

```powershell
npm ci
npm run build
npm run dev
```

## Regression checks
- Open Dashboard with different roles and verify permission-scoped cards remain correct.
- Add/adjust inventory and verify dashboard figures refresh.
- Create/edit/archive students and verify directory and section data refresh.
- Change user roles/status and verify the user directory refreshes.
- Change role permissions and verify the permission grid refreshes.
- Open Activity Logs and verify it loads and retries after a network error.
- Open Academic Years & Schools and verify school-year and section data refreshes.
- Check Calendar month view at desktop and mobile widths.
