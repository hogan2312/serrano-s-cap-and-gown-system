-- 1. Remove the unique constraint first.
-- This allows multiple school records to have the same name.
ALTER TABLE public.schools
  DROP CONSTRAINT IF EXISTS schools_name_key;


-- 2. Give each school-year assignment its own school record.
-- This allows address and contact information to differ independently.

DO $$
DECLARE
  assignment RECORD;
  new_school_id uuid;
BEGIN
  FOR assignment IN
    SELECT
      sy.id AS school_year_id,
      s.name,
      s.address,
      s.contact_person,
      s.contact_number,
      s.archived_at,
      s.archived_by,
      s.created_by
    FROM (
      SELECT
        id,
        school_id,
        row_number() OVER (
          PARTITION BY school_id
          ORDER BY created_at, id
        ) AS position
      FROM public.school_years
    ) ranked
    JOIN public.school_years sy
      ON sy.id = ranked.id
    JOIN public.schools s
      ON s.id = sy.school_id
    WHERE ranked.position > 1
    ORDER BY sy.created_at, sy.id
  LOOP
    INSERT INTO public.schools (
      name,
      address,
      contact_person,
      contact_number,
      archived_at,
      archived_by,
      created_by
    )
    VALUES (
      assignment.name,
      assignment.address,
      assignment.contact_person,
      assignment.contact_number,
      assignment.archived_at,
      assignment.archived_by,
      assignment.created_by
    )
    RETURNING id INTO new_school_id;

    UPDATE public.school_years
    SET school_id = new_school_id
    WHERE id = assignment.school_year_id;
  END LOOP;
END;
$$;


-- 3. Add a non-unique index for faster school-name searches.
CREATE INDEX IF NOT EXISTS schools_name_lower_idx
  ON public.schools (lower(name));