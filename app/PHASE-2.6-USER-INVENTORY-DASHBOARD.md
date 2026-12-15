# Phase 2.6 — User Management, Inventory & Dashboard

## Changes

### User Management
- Migrated the user directory from component-owned `users`/`loading` state and a manual loader to the shared `useSupabaseQuery` hook.
- Added the stable query key `["users", "directory"]`.
- Preserved the existing `getUsers()` service, role mapping, search, permissions, create/edit, activate/deactivate, and password workflows.
- Successful create, role/status changes, and profile edits invalidate the user directory cache so the table refreshes from Supabase.
- Query failures continue to surface through the existing notification system.
- The explicit Refresh action now refetches the query.

### Inventory
- Kept the existing TanStack Query inventory read and its current query key.
- After successful stock/adjustment/condition operations, invalidate both inventory items and dashboard queries so dashboard figures refresh after inventory changes.

### Dashboard
- Preserved its existing permission-aware `useSupabaseQuery` implementation and query key.
- Inventory changes now invalidate the dashboard cache. Other dashboard source data continues to refresh on its configured stale time, manual refresh, reconnect, or focus behavior.

## No database changes
No Supabase schema, RPC, RLS, or migration changes were made.

## Validation
- Reviewed the changed TypeScript source and query-key relationships.
- A full production build could not be completed in this environment: `npm ci` did not finish before the execution timeout. Run `npm ci` (or `npm install`) and `npm run build` locally before deployment.

## Apply
Replace the project files with the files in this package, preserving your `.env` file and any local secrets. Then run:

```powershell
npm install
npm run build
npm run dev
```
