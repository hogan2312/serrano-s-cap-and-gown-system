-- The first/current academic year can be created by an authorized operations manager.
-- Once a current year exists, only Superadmin can create additional years.
-- Existing school/year/section data is preserved and copied as before.
CREATE OR REPLACE FUNCTION public.create_academic_year_with_copy(
  p_year integer,
  p_copy_from_year_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_new_year_id uuid;
  v_academic_year_name text;
  v_has_current boolean;
  v_is_superadmin boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM public.academic_years
    WHERE is_current = true AND archived_at IS NULL
  ) INTO v_has_current;

  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = auth.uid() AND role = 'super_admin'::public.app_role
  ) INTO v_is_superadmin;

  IF v_has_current THEN
    IF NOT v_is_superadmin THEN
      RAISE EXCEPTION 'Only Superadmin can create additional academic years.';
    END IF;
  ELSE
    IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN
      RAISE EXCEPTION 'You do not have permission to create the current academic year.';
    END IF;
    IF p_year <> EXTRACT(YEAR FROM CURRENT_DATE)::integer THEN
      RAISE EXCEPTION 'The first academic year must be the current calendar year (%).', EXTRACT(YEAR FROM CURRENT_DATE)::integer;
    END IF;
  END IF;

  IF p_year < 2000 OR p_year > 2199 THEN
    RAISE EXCEPTION 'Enter a valid starting year between 2000 and 2199.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.academic_years WHERE year = p_year) THEN
    RAISE EXCEPTION 'Academic year %-% already exists.', p_year, p_year + 1;
  END IF;
  IF p_copy_from_year_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.academic_years WHERE id = p_copy_from_year_id AND archived_at IS NULL
  ) THEN
    RAISE EXCEPTION 'The source academic year does not exist or is archived.';
  END IF;

  v_academic_year_name := p_year::text || '-' || (p_year + 1)::text;
  INSERT INTO public.academic_years (year, name, is_current)
  VALUES (p_year, v_academic_year_name, NOT v_has_current)
  RETURNING id INTO v_new_year_id;

  IF p_copy_from_year_id IS NOT NULL THEN
    WITH copied_links AS (
      INSERT INTO public.school_years (school_id, academic_year_id, gown_classification, graduation_level)
      SELECT sy.school_id, v_new_year_id, sy.gown_classification, sy.graduation_level
      FROM public.school_years sy
      JOIN public.schools s ON s.id = sy.school_id AND s.archived_at IS NULL
      WHERE sy.academic_year_id = p_copy_from_year_id AND sy.archived_at IS NULL
      RETURNING id, school_id, graduation_level
    )
    INSERT INTO public.school_sections (school_year_id, name)
    SELECT copied_links.id, old_sections.name
    FROM copied_links
    JOIN public.school_years old_links
      ON old_links.school_id = copied_links.school_id
     AND old_links.graduation_level = copied_links.graduation_level
     AND old_links.academic_year_id = p_copy_from_year_id
     AND old_links.archived_at IS NULL
    JOIN public.school_sections old_sections
      ON old_sections.school_year_id = old_links.id AND old_sections.archived_at IS NULL;
  END IF;
  RETURN v_new_year_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_academic_year_with_copy(integer, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_academic_year_with_copy(integer, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_academic_year_with_copy(integer, uuid) TO service_role;
