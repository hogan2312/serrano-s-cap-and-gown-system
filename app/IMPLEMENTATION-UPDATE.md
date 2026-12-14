# SCAG Implementation Update

This update builds on the uploaded SCAG project. It does not add database migrations or change the established rental, inventory, finance, student, or calendar business rules.

## Implemented in this update

- Replaced the placeholder dashboard with live Supabase-backed summary metrics for schools, students, available/rented inventory, outstanding distributed sets, receivables, payments, upcoming events, and recent audit activity.
- Dashboard data requests are gated by the existing permission codes so users without finance, operations, or audit access do not receive those summaries through the dashboard.
- Added a Reports page to the main navigation.
- Added CSV reports for inventory balances, rental distributions/returns/outstanding sets, school/student listings, finance transactions, calendar events, and activity audit records.
- Reports require `reports.read` plus the corresponding module permission (`operations.read`, `finance.read`, or `audit.read`). Database RLS remains the final authority.
- Added a web app manifest and a conservative service worker. It caches same-origin built assets and the app shell for offline launch after the user has visited online. It does not cache Supabase responses or authenticated records.
- Added a local Supabase backup script and a daily Task Scheduler setup/restore guide. The script exports schema, data, and role definitions to a dated folder and ZIP, with a 30-day local retention default.
- Added `.env.example`; the uploaded `.env` is intentionally excluded from the deliverable archive.

## Intentionally not implemented yet

- Offline write/transaction queue and automatic synchronization. The existing application mixes direct table writes with RPC-based inventory transactions. Queuing arbitrary writes offline without a consistent server-side idempotency contract can create duplicate payments, inventory changes, or rental records. The PWA therefore remains read-only while offline and never pretends an offline write has been saved.
- Automatic scheduling of the Windows backup task. The script is included, but the user must test it on their machine and create the Task Scheduler job. This cannot be scheduled on the user's computer from this source patch.
- Verified database restore. The restore guide requires a staging restore test before production use.
- Live Supabase/RLS end-to-end tests, device viewport testing, and production deployment verification. These require the user's linked project, test accounts, and runtime environment.

## Validation performed here

- TypeScript/TSX syntax transpilation checks passed for the new Dashboard, Reports page, AppShell, and main entry point.
- CSS checked for accidental literal escaped newline sequences.
- Full `npm ci` and `npm run build` could not be run in this environment because required npm package tarballs were not available in the local cache and network installation was unavailable. Run the final build locally after merging.

## Local validation commands

```powershell
npm ci --allow-remote=root
npm run build
npm run preview
```

Before applying any database change, review the migration history. This patch contains no new migration.
