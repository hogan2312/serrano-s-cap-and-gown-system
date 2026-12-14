-- Allow repeated school names. Each graduation-level entry is represented by
-- its own schools row so address/contact information can differ independently.
-- Preserve existing assignments by cloning the school row for every additional
-- school_year assignment that currently points to the same school record.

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
      SELECT id, school_id,
             row_number() OVER (PARTITION BY school_id ORDER BY created_at, id) AS position
      FROM public.school_years
    ) ranked
    JOIN public.school_years sy ON sy.id = ranked.id
    JOIN public.schools s ON s.id = sy.school_id
    WHERE ranked.position > 1
    ORDER BY sy.created_at, sy.id
  LOOP
    INSERT INTO public.schools (
      name, address, contact_person, contact_number,
      archived_at, archived_by, created_by
    ) VALUES (
      assignment.name, assignment.address, assignment.contact_person,
      assignment.contact_number, assignment.archived_at,
      assignment.archived_by, assignment.created_by
    )
    RETURNING id INTO new_school_id;

    UPDATE public.school_years
    SET school_id = new_school_id
    WHERE id = assignment.school_year_id;
  END LOOP;
END;
$$;

-- Older installations may have this unique constraint even though newer
-- migration history may already have removed it. Make this safe either way.
ALTER TABLE public.schools
  DROP CONSTRAINT IF EXISTS schools_name_key;

-- Keep a non-unique lookup index for school-name searches.
CREATE INDEX IF NOT EXISTS schools_name_lower_idx
  ON public.schools (lower(name));
