-- Run once in the Supabase SQL Editor (or include in your database migration process).
-- Adds existing SCAG tables to Supabase Realtime without failing when a table
-- is absent from a particular deployment or is already in the publication.
DO $$
DECLARE
  table_name text;
  realtime_tables text[] := ARRAY[
    'academic_years', 'activity_logs', 'calendar_event_types', 'calendar_events',
    'distributions', 'employees', 'expenses', 'expense_categories', 'inventory_items',
    'notifications', 'payments', 'payroll_records', 'payroll_periods', 'payroll_payments',
    'salary_advances', 'profiles', 'rental_packages', 'rentals', 'returns',
    'role_permissions', 'school_academic_years', 'school_sections', 'school_students',
    'school_years', 'schools', 'user_permission_overrides', 'user_roles', 'stock',
    'stock_movements', 'stock_transfers', 'stock_adjustments', 'stock_requests',
    'stock_request_items'
  ];
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE EXCEPTION 'Supabase Realtime publication "supabase_realtime" was not found.';
  END IF;

  FOREACH table_name IN ARRAY realtime_tables LOOP
    IF to_regclass(format('public.%I', table_name)) IS NOT NULL
       AND NOT EXISTS (
         SELECT 1
         FROM pg_publication_tables
         WHERE pubname = 'supabase_realtime'
           AND schemaname = 'public'
           AND tablename = table_name
       ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', table_name);
    END IF;
  END LOOP;
END
$$;
