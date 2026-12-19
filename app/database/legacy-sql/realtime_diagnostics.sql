-- Run in Supabase SQL Editor to verify that SCAG's tables are published.
-- This is read-only: it does not change RLS policies or grant data access.

-- 1) Tables currently included in Supabase Realtime.
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
ORDER BY tablename;

-- 2) SCAG tables that exist but are NOT in the Realtime publication.
WITH expected(tablename) AS (
  VALUES
    ('academic_years'), ('activity_logs'), ('calendar_event_types'), ('calendar_events'),
    ('distributions'), ('employees'), ('expenses'), ('expense_categories'),
    ('inventory_items'), ('notifications'), ('payments'), ('payroll_records'),
    ('payroll_periods'), ('payroll_payments'), ('salary_advances'), ('profiles'),
    ('rental_packages'), ('rentals'), ('returns'), ('role_permissions'),
    ('school_academic_years'), ('school_sections'), ('school_students'),
    ('school_years'), ('schools'), ('user_permission_overrides'), ('user_roles'),
    ('stock'), ('stock_movements'), ('stock_transfers'), ('stock_adjustments'),
    ('stock_requests'), ('stock_request_items')
)
SELECT e.tablename AS missing_from_realtime
FROM expected e
JOIN information_schema.tables t
  ON t.table_schema = 'public' AND t.table_name = e.tablename
LEFT JOIN pg_publication_tables p
  ON p.pubname = 'supabase_realtime'
 AND p.schemaname = 'public'
 AND p.tablename = e.tablename
WHERE p.tablename IS NULL
ORDER BY e.tablename;

-- 3) RLS status for existing SCAG tables. Realtime Postgres Changes are subject
-- to the subscriber's SELECT access. Do not disable RLS to make events appear.
SELECT c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relkind = 'r'
  AND c.relname IN (
    'academic_years','activity_logs','calendar_event_types','calendar_events',
    'distributions','employees','expenses','expense_categories','inventory_items',
    'notifications','payments','payroll_records','payroll_periods','payroll_payments',
    'salary_advances','profiles','rental_packages','rentals','returns',
    'role_permissions','school_academic_years','school_sections','school_students',
    'school_years','schools','user_permission_overrides','user_roles','stock',
    'stock_movements','stock_transfers','stock_adjustments','stock_requests',
    'stock_request_items'
  )
ORDER BY c.relname;

-- 4) Existing SELECT policies. Check that the second user's role can SELECT the
-- rows it is expected to see. Realtime will not disclose rows hidden by RLS.
SELECT schemaname, tablename, policyname, roles, cmd, qual
FROM pg_policies
WHERE schemaname = 'public'
  AND cmd IN ('SELECT', 'ALL')
ORDER BY tablename, policyname;
