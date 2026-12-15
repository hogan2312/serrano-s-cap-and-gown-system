-- SCAG Phase 3.9: database-side summary aggregation.
-- SECURITY INVOKER is intentional: underlying table RLS remains in force.
CREATE OR REPLACE FUNCTION public.scag_dashboard_aggregates(
  p_include_operations boolean DEFAULT true,
  p_include_finance boolean DEFAULT true
) RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  WITH
  school_counts AS (
    SELECT count(*)::bigint AS total FROM public.schools WHERE archived_at IS NULL
  ),
  student_counts AS (
    SELECT count(*)::bigint AS total FROM public.school_students WHERE archived_at IS NULL
  ),
  inventory_totals AS (
    SELECT coalesce(sum(available_quantity),0)::numeric AS available,
           coalesce(sum(rented_quantity),0)::numeric AS rented
    FROM public.inventory_items WHERE archived_at IS NULL
  ),
  distribution_totals AS (
    SELECT coalesce(sum(greatest(0, d.total_sets - coalesce(r.returned,0))),0)::numeric AS outstanding
    FROM public.distributions d
    LEFT JOIN (
      SELECT distribution_id, sum(returned_sets)::numeric AS returned
      FROM public.returns GROUP BY distribution_id
    ) r ON r.distribution_id = d.id
  ),
  school_year_counts AS (
    SELECT sy.school_id, sy.academic_year_id,
           min(say.id::text)::uuid AS legacy_id,
           coalesce((array_agg(sy.rental_price ORDER BY sy.created_at ASC)
             FILTER (WHERE sy.rental_price > 0))[1],0)::numeric AS price,
           count(ss.id)::numeric AS students
    FROM public.school_years sy
    JOIN public.school_academic_years say
      ON say.school_id = sy.school_id
     AND say.academic_year_id = sy.academic_year_id
     AND say.archived_at IS NULL
    LEFT JOIN public.school_sections sec
      ON sec.school_year_id = sy.id AND sec.archived_at IS NULL
    LEFT JOIN public.school_students ss
      ON ss.school_section_id = sec.id AND ss.archived_at IS NULL
    WHERE sy.archived_at IS NULL
    GROUP BY sy.school_id, sy.academic_year_id
  ),
  finance_by_school AS (
    SELECT s.legacy_id, s.price * s.students AS expected,
           coalesce(p.paid,0)::numeric AS paid
    FROM school_year_counts s
    LEFT JOIN (
      SELECT school_academic_year_id, sum(amount)::numeric AS paid
      FROM public.payments WHERE school_academic_year_id IS NOT NULL
      GROUP BY school_academic_year_id
    ) p ON p.school_academic_year_id = s.legacy_id
  ),
  finance_totals AS (
    SELECT coalesce(sum(expected),0)::numeric AS billed,
           coalesce(sum(paid),0)::numeric AS paid,
           coalesce(sum(greatest(0, expected-paid)),0)::numeric AS due
    FROM finance_by_school
  )
  SELECT jsonb_build_object(
    'schools', CASE WHEN p_include_operations THEN (SELECT total FROM school_counts) ELSE 0 END,
    'students', CASE WHEN p_include_operations THEN (SELECT total FROM student_counts) ELSE 0 END,
    'available', CASE WHEN p_include_operations THEN (SELECT available FROM inventory_totals) ELSE 0 END,
    'rented', CASE WHEN p_include_operations THEN (SELECT rented FROM inventory_totals) ELSE 0 END,
    'outstanding', CASE WHEN p_include_operations THEN (SELECT outstanding FROM distribution_totals) ELSE 0 END,
    'billed', CASE WHEN p_include_finance THEN (SELECT billed FROM finance_totals) ELSE 0 END,
    'paid', CASE WHEN p_include_finance THEN (SELECT paid FROM finance_totals) ELSE 0 END,
    'due', CASE WHEN p_include_finance THEN (SELECT due FROM finance_totals) ELSE 0 END
  );
$$;

REVOKE ALL ON FUNCTION public.scag_dashboard_aggregates(boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.scag_dashboard_aggregates(boolean, boolean) TO authenticated;

-- Targeted indexes only where the uploaded schema did not already have an
-- equivalent active-row lookup index. IF NOT EXISTS keeps this migration safe
-- to re-run.
CREATE INDEX IF NOT EXISTS school_years_active_school_year_idx
  ON public.school_years (school_id, academic_year_id, created_at)
  WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS school_sections_active_school_year_idx
  ON public.school_sections (school_year_id)
  WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS school_students_active_section_idx
  ON public.school_students (school_section_id)
  WHERE archived_at IS NULL;
CREATE INDEX IF NOT EXISTS distributions_rental_sets_idx
  ON public.distributions (rental_id, id, total_sets);
CREATE INDEX IF NOT EXISTS returns_distribution_sets_idx
  ON public.returns (distribution_id, returned_sets);
