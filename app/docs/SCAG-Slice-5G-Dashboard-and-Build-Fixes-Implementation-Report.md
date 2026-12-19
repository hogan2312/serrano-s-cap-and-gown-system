# SCAG Slice 5G — Dashboard and Build Fixes

## Scope

This slice improves the dashboard experience and addresses the TypeScript build errors reported after Slice 5F. Existing Supabase tables, RPC names, query keys, and business calculations were not changed.

## Dashboard changes

- Removed the dashboard KPI/finance summary blocks for now, consistent with the previously requested temporary removal of KPIs.
- Kept the greeting, date, refresh action, role-aware quick actions, and calendar event panels.
- Added a recent activity panel for users with `audit.read` permission.
- Restricted the Salary Advances dashboard shortcut to users with user-management or system-configuration administration permissions; finance access alone no longer exposes an HR shortcut.
- Retained the existing dashboard aggregate RPC and data query contract; no schema or migration changes were made.

## Build-error fixes

- `src/components/AnimatedCounter.tsx`: replaced the invalid hook import path with a compatibility re-export from the canonical UI component.
- `src/types/navigation.ts`: added `more` to the `Page` union so the `/more` route and `AppShell` cases are type-compatible.
- `src/components/DataTable.tsx`: replaced the stale duplicate implementation with a compatibility re-export of the canonical responsive table in `src/components/ui/DataTable.tsx`. This also removes the incorrect root-level relative imports for pagination and skeleton components.

## Verification

- `npm ci --ignore-scripts --no-audit --no-fund` was attempted but timed out in this environment; dependencies were not installed.
- `npm run build` therefore cannot complete here. The run reports missing React, Supabase, Vite, and related dependency declarations, rather than a confirmed application type-check result.
- No Supabase integration, browser, or role-regression test was performed.
- No database migrations were added or modified.

## Files changed

- `src/components/AnimatedCounter.tsx`
- `src/components/DataTable.tsx`
- `src/types/navigation.ts`
- `src/features/dashboard/Dashboard.tsx`
- `src/components/mobile/MobileDashboard.tsx`
- `docs/SCAG-Slice-5G-Dashboard-and-Build-Fixes-Implementation-Report.md`
