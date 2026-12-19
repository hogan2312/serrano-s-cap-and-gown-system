# SCAG Slice 5I — Quality Assurance and Access/PWA Checks

## Scope

This slice addresses two concrete issues found during static QA and records the remaining manual regression checks. The goal is to improve route-level access handling and make the PWA manifest's referenced icons real assets without changing database contracts or business workflows.

## Changes implemented

### 1. Shared route permission map
- Added one `PAGE_PERMISSION` map in `src/types/navigation.ts`.
- Updated `Sidebar` to use the shared map instead of maintaining a separate copy.
- Updated `AppShell` to enforce the same map on direct URL navigation.
- Protected pages are not mounted while permission checks are still loading.
- Users without the required permission are redirected to the dashboard.
- The UI guard is defense-in-depth only. Supabase RLS and permission-checking RPCs remain the authoritative security boundary.
- Finance and HR continue to use `finance.read`; users and activity continue to use their existing permission codes. No role definitions or permission codes were changed.

### 2. PWA icon assets
- Added `public/favicon.png` (180×180).
- Added `public/icon-192.png` (192×192).
- Added `public/icon-512.png` (512×512).
- Assets use the existing Serrano emblem and the established deep-purple brand background.
- These filenames match the existing `index.html` and `vite.config.ts` references.

## Static verification performed
- TypeScript transpilation/syntax checks passed for `AppShell.tsx`, `Sidebar.tsx`, and `navigation.ts` using the globally available TypeScript transpiler.
- Confirmed all three PWA PNG files exist and have their intended dimensions.
- Reviewed the route permission mapping for parity between sidebar visibility and direct-route checks.

## Build status
- A full `npm run build` could not be completed in this environment.
- `npm ci --ignore-scripts --no-audit --no-fund` timed out and left an incomplete `node_modules` tree.
- The subsequent build stopped at missing type-definition packages (`estree`, `node`, `react`, `react-dom`, `resolve`, and `trusted-types`). These are environment/dependency-installation errors, not confirmed source-code diagnostics.
- Re-run `npm install` and `npm run build` in the user's Windows project directory to validate the complete dependency tree.

## Manual regression checklist still required

### Admin account
- Sign in and open Dashboard, Schools, Students, Inventory, Calendar, Reports, Finance, HR/Payroll, User Management, and Activity Logs.
- Verify expected write actions still work and confirmations remain present.
- Paste a restricted route URL directly and verify it redirects when the account lacks that permission.

### Staff account
- Verify permitted operational pages remain available.
- Verify Finance and all HR/Payroll routes are hidden and direct navigation redirects without mounting the protected page.
- Verify user-management and activity pages remain unavailable unless explicitly granted.

### PWA and devices
- Install from a supported mobile browser and confirm the app icon renders.
- Confirm the install prompt and update prompt still work.
- Test mobile navigation, modal focus, keyboard Escape behavior, and safe-area spacing on an actual phone/tablet.

### Data and backend
- Verify Supabase RLS still blocks unauthorized reads/writes independently of the client UI.
- Test live Realtime updates, offline/online transitions, and session expiry against the configured Supabase project.

## Not changed
- No Supabase migrations, tables, columns, RPCs, or RLS policies.
- No business calculations or finance/payroll workflows.
- No attendance, performance, or leave-management features.
- No changes to role names or permission codes.
