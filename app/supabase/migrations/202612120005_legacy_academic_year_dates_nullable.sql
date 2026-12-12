-- SCAG: year-only academic years.
-- The original academic_years table may still contain legacy starts_on/ends_on
-- columns with NOT NULL constraints. New year-only records do not populate them.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'academic_years'
      AND column_name = 'starts_on'
  ) THEN
    ALTER TABLE public.academic_years ALTER COLUMN starts_on DROP NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'academic_years'
      AND column_name = 'ends_on'
  ) THEN
    ALTER TABLE public.academic_years ALTER COLUMN ends_on DROP NOT NULL;
  END IF;

  -- Also ensure the earlier date-based column names are optional if present.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'academic_years'
      AND column_name = 'start_date'
  ) THEN
    ALTER TABLE public.academic_years ALTER COLUMN start_date DROP NOT NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'academic_years'
      AND column_name = 'end_date'
  ) THEN
    ALTER TABLE public.academic_years ALTER COLUMN end_date DROP NOT NULL;
  END IF;
END;
$$;
