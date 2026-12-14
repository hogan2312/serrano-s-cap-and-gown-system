-- Keep the current school setup (school_years) connected to the existing
-- rental, finance and calendar foreign keys (school_academic_years).
-- The application now stores school setup in school_years, while existing
-- operational tables still reference school_academic_years.

CREATE OR REPLACE FUNCTION public.sync_school_year_to_academic_year_link()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_enum_label text;
BEGIN
  SELECT e.enumlabel
    INTO v_enum_label
  FROM pg_enum e
  JOIN pg_type t ON t.oid = e.enumtypid
  JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE n.nspname = 'public'
    AND t.typname = 'gown_classification'
    AND lower(e.enumlabel) = lower(NEW.gown_classification)
  LIMIT 1;

  IF v_enum_label IS NULL THEN
    RAISE EXCEPTION 'Unsupported gown classification: %', NEW.gown_classification;
  END IF;

  INSERT INTO public.school_academic_years (
    school_id, academic_year_id, gown_classification, archived_at, archived_by
  )
  VALUES (
    NEW.school_id,
    NEW.academic_year_id,
    v_enum_label::public.gown_classification,
    NEW.archived_at,
    NEW.archived_by
  )
  ON CONFLICT (school_id, academic_year_id)
  DO UPDATE SET
    gown_classification = EXCLUDED.gown_classification,
    archived_at = EXCLUDED.archived_at,
    archived_by = EXCLUDED.archived_by,
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS school_years_sync_operational_link ON public.school_years;
CREATE TRIGGER school_years_sync_operational_link
AFTER INSERT OR UPDATE OF school_id, academic_year_id, gown_classification, archived_at, archived_by
ON public.school_years
FOR EACH ROW
EXECUTE FUNCTION public.sync_school_year_to_academic_year_link();

-- Backfill the operational link for all existing school-year assignments.
DO $$
DECLARE
  r record;
  v_enum_label text;
BEGIN
  FOR r IN
    SELECT id, school_id, academic_year_id, gown_classification, archived_at, archived_by
    FROM public.school_years
  LOOP
    SELECT e.enumlabel
      INTO v_enum_label
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'gown_classification'
      AND lower(e.enumlabel) = lower(r.gown_classification)
    LIMIT 1;

    IF v_enum_label IS NULL THEN
      RAISE EXCEPTION 'Unsupported gown classification on school_years row %: %', r.id, r.gown_classification;
    END IF;

    INSERT INTO public.school_academic_years (
      school_id, academic_year_id, gown_classification, archived_at, archived_by
    )
    VALUES (
      r.school_id, r.academic_year_id,
      v_enum_label::public.gown_classification,
      r.archived_at, r.archived_by
    )
    ON CONFLICT (school_id, academic_year_id)
    DO UPDATE SET
      gown_classification = EXCLUDED.gown_classification,
      archived_at = EXCLUDED.archived_at,
      archived_by = EXCLUDED.archived_by,
      updated_at = now();
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';
