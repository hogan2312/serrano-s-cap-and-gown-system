# SCAG Realtime V6 notes

## What changed
- Realtime database events now invalidate all active TanStack Query requests. This avoids missing updates when a module uses a query-key prefix not anticipated by a feature-specific map.
- A 10-second online/visible-tab fallback refreshes active queries only. It does not reload the browser. Realtime remains the primary near-immediate path; the fallback is a recovery safety net.
- Added `supabase/realtime_diagnostics.sql` to inspect publication membership, RLS status, and SELECT policies without changing security settings.

## Required Supabase verification
1. Run `supabase/enable_realtime_publication.sql` in the Supabase SQL Editor.
2. Run `supabase/realtime_diagnostics.sql` and inspect the results.
3. Confirm the second account has SELECT access under the existing intended RLS policies for the rows it should see. Postgres Changes respects RLS; do not disable RLS or add broad policies just to make Realtime work.
4. In both devices' browser consoles, look for `[SCAG] Realtime connected`.
5. When one device changes a record, the other should log `[SCAG] Database change received; refreshing active data:`.

## If updates still do not arrive
- If `Realtime connected` is absent, investigate the Supabase Realtime service/network/channel status.
- If connected but the database-change log is absent, check that the changed table is in `supabase_realtime` and that the subscriber's SELECT policy permits visibility of the changed row.
- If the database-change log appears but the screen does not change, inspect the failed query in the console and the relevant module query function. The query must read from the same table/view and must not retain stale local component state.

The 10-second fallback should still make active query-backed screens converge while the tab is visible and online, even if a Realtime event is missed. It cannot update data that is only held in local component state or queries that are disabled/not active.
