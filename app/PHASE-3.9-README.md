# SCAG Phase 3.9 – Database Aggregation Optimization

## Included changes

- Added `public.scag_dashboard_aggregates(boolean, boolean)` for database-side dashboard totals. It aggregates school/student counts, inventory quantities, outstanding distributed sets, and school-level Finance figures without downloading all underlying rows to the browser.
- Dashboard now makes one aggregate RPC request alongside its existing upcoming-events and recent-activity requests.
- Corrected the Financial Summary report to use the current school-level payment relationship (`payments.school_academic_year_id`) and the same school/year expected-balance model used by Finance, instead of relying on legacy rental-linked payments.
- Added targeted indexes for active school-year/section/student lookups and distribution/return aggregation. Existing schema indexes were reviewed to avoid recreating exact duplicates.

## Apply the database migration

1. Open Supabase Dashboard → SQL Editor.
2. Open `supabase/migrations/202612160001_phase_3_9_aggregations.sql` from this ZIP.
3. Run the complete SQL script.
4. Refresh the local SCAG app and open Dashboard.

The RPC is `SECURITY INVOKER`, so it does not bypass the existing Row Level Security policies. It is granted to the `authenticated` role only. The migration does not change table data or schemas.

## Important validation

- Confirm users with Operations access can see operational dashboard totals.
- Confirm users with Finance access can see school-level billed, paid, and due totals.
- Test two school/year records where one is overpaid and another is unpaid; the unpaid school's due balance must remain due.
- Compare Dashboard school balances due against Finance's remaining balance.
- Generate the Financial Summary report with and without date filters. Payments should be associated with school/year IDs, and expenses should respect the selected date range.

## Build status

A dependency install was attempted in the packaging environment but timed out before `tsc`/Vite became available. Therefore this ZIP has **not** been build-verified here. Run locally:

```powershell
npm ci --allow-remote=root
npm run build
```

Apply the SQL migration before testing Dashboard, because the updated Dashboard calls the new RPC.
