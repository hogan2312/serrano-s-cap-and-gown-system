# SCAG Phase 3.8 — Database Query Optimization

## Scope

This phase adds an optional, manually applied SQL index script based on the actual Supabase query patterns in the Phase 3.7 source archive. It does not alter frontend behavior, table definitions, data, constraints, or RLS policies.

## Query patterns reviewed

- `school_students`: section-scoped active student pages ordered by `full_name`, optional `gown_size`, active student count queries, and archived visibility.
- `school_sections`: lookup by `school_year_id`, ordered by `name`.
- `activity_logs`: newest-first timeline.
- `calendar_events`: upcoming events by `event_date` and calendar/report filtering by `starts_at`.
- `payments`: joins/grouping by `rental_id`.
- `returns`: joins/grouping by `distribution_id`.
- `student_gown_size_history`: student-specific history ordered by `changed_at` descending.
- `notifications`: newest-first panel query.

## Apply the SQL

1. Open Supabase Dashboard → SQL Editor.
2. Inspect existing indexes for equivalent coverage before applying the script.
3. Run `supabase/performance/phase-3.8-indexes.sql` during a low-traffic period.
4. Check the SQL Editor output for errors. If an index already exists under another name, do not create a duplicate; omit the corresponding statement.
5. Verify the application workflows listed below.

The script uses ordinary `CREATE INDEX IF NOT EXISTS` statements for straightforward execution. Index creation can consume I/O and may briefly affect writes on large tables; for a large production database, use `CREATE INDEX CONCURRENTLY` one statement at a time outside a transaction instead.

## Important limitations

- A B-tree index does not accelerate leading-wildcard searches such as `ILIKE '%text%'`. Consider a `pg_trgm` GIN index only after checking query plans and confirming the extension is available in the Supabase project.
- This phase does not replace client-side dashboard/finance/report aggregation with SQL RPCs. That requires confirming the full schema, numeric types, RLS expectations, and existing business rules before writing functions; silently changing those calculations would risk incorrect balances and totals.
- Exact counts still have a cost on very large tables, even when supported by indexes.
- No SQL has been executed against the user's Supabase project by this package. The index script is provided for review and manual application.

## Verification checklist

After applying the SQL, test:

1. Student pagination, name search, gown-size filter, and archived toggle.
2. Student counts on school/section cards.
3. Activity Logs newest-first display and filters.
4. Dashboard upcoming events and recent activity.
5. Finance payment/balance summaries and rental returns.
6. Student gown-size history.
7. Notification panel and mark-read actions.

Use `EXPLAIN (ANALYZE, BUFFERS)` on representative queries in a safe environment to confirm index usage. Compare before/after query duration rather than assuming every index will be selected by the planner.

## Build

No application source code was changed in this phase. The existing Phase 3.7 production build remains the frontend baseline. Run `npm run build` after extracting the package as a sanity check.
