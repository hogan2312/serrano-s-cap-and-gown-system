-- SCAG Students & Labels foundation + graduation level and ANY gown classification.
-- Existing school-year records default to Grade 12 and NEW; users can edit these per year.

ALTER TABLE public.school_years
  ADD COLUMN IF NOT EXISTS graduation_level text NOT NULL DEFAULT 'GRADE_12';

DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.school_years'::regclass AND contype = 'c'
      AND pg_get_constraintdef(oid) ILIKE '%gown_classification%'
  LOOP EXECUTE format('ALTER TABLE public.school_years DROP CONSTRAINT %I', c.conname); END LOOP;
END $$;
ALTER TABLE public.school_years
  ADD CONSTRAINT school_years_gown_classification_check
  CHECK (gown_classification IN ('OLD', 'NEW', 'ANY'));

ALTER TABLE public.school_years
  DROP CONSTRAINT IF EXISTS school_years_graduation_level_check;
ALTER TABLE public.school_years
  ADD CONSTRAINT school_years_graduation_level_check
  CHECK (graduation_level IN ('KINDER', 'GRADE_6', 'GRADE_12'));

CREATE TABLE IF NOT EXISTS public.school_students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_section_id uuid NOT NULL REFERENCES public.school_sections(id) ON DELETE RESTRICT,
  full_name text NOT NULL,
  gown_size text NOT NULL,
  archived_at timestamptz,
  archived_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT school_students_full_name_nonempty CHECK (length(trim(full_name)) > 0),
  CONSTRAINT school_students_gown_size_nonempty CHECK (length(trim(gown_size)) > 0)
);

CREATE INDEX IF NOT EXISTS school_students_section_idx
  ON public.school_students (school_section_id, lower(full_name));
CREATE UNIQUE INDEX IF NOT EXISTS school_students_active_name_per_section
  ON public.school_students (school_section_id, lower(trim(full_name)))
  WHERE archived_at IS NULL;

CREATE TABLE IF NOT EXISTS public.student_gown_size_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.school_students(id) ON DELETE RESTRICT,
  previous_size text,
  new_size text NOT NULL,
  changed_at timestamptz NOT NULL DEFAULT now(),
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS student_gown_size_history_student_idx
  ON public.student_gown_size_history (student_id, changed_at DESC);

-- Store only the summary; never store the uploaded Excel/image source.
CREATE TABLE IF NOT EXISTS public.student_import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_section_id uuid NOT NULL REFERENCES public.school_sections(id) ON DELETE RESTRICT,
  source_type text NOT NULL CHECK (source_type IN ('EXCEL', 'IMAGE')),
  total_rows integer NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
  imported_rows integer NOT NULL DEFAULT 0 CHECK (imported_rows >= 0),
  skipped_rows integer NOT NULL DEFAULT 0 CHECK (skipped_rows >= 0),
  invalid_rows integer NOT NULL DEFAULT 0 CHECK (invalid_rows >= 0),
  imported_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  imported_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS student_import_batches_section_idx
  ON public.student_import_batches (school_section_id, imported_at DESC);

CREATE OR REPLACE FUNCTION public.set_school_student_created_by()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(NEW.created_by, auth.uid());
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS school_students_set_created_by ON public.school_students;
CREATE TRIGGER school_students_set_created_by
BEFORE INSERT OR UPDATE ON public.school_students
FOR EACH ROW EXECUTE FUNCTION public.set_school_student_created_by();

ALTER TABLE public.school_students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_gown_size_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_import_batches ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS school_students_read ON public.school_students;
CREATE POLICY school_students_read ON public.school_students FOR SELECT TO authenticated
USING (public.current_user_has_permission('operations.read') OR public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
DROP POLICY IF EXISTS school_students_insert ON public.school_students;
CREATE POLICY school_students_insert ON public.school_students FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
DROP POLICY IF EXISTS school_students_update ON public.school_students;
CREATE POLICY school_students_update ON public.school_students FOR UPDATE TO authenticated
USING (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'))
WITH CHECK (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));

DROP POLICY IF EXISTS student_gown_size_history_read ON public.student_gown_size_history;
CREATE POLICY student_gown_size_history_read ON public.student_gown_size_history FOR SELECT TO authenticated
USING (public.current_user_has_permission('operations.read') OR public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
DROP POLICY IF EXISTS student_gown_size_history_insert ON public.student_gown_size_history;
CREATE POLICY student_gown_size_history_insert ON public.student_gown_size_history FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));

DROP POLICY IF EXISTS student_import_batches_read ON public.student_import_batches;
CREATE POLICY student_import_batches_read ON public.student_import_batches FOR SELECT TO authenticated
USING (public.current_user_has_permission('operations.read') OR public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
DROP POLICY IF EXISTS student_import_batches_insert ON public.student_import_batches;
CREATE POLICY student_import_batches_insert ON public.student_import_batches FOR INSERT TO authenticated
WITH CHECK (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));

GRANT SELECT, INSERT, UPDATE ON public.school_students TO authenticated;
GRANT SELECT, INSERT ON public.student_gown_size_history TO authenticated;
GRANT SELECT, INSERT ON public.student_import_batches TO authenticated;

-- Student activity logging is self-contained so this migration does not depend on
-- a manually-created private helper that may not exist in a fresh environment.
CREATE OR REPLACE FUNCTION public.capture_school_student_activity_log()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_before jsonb;
  v_after jsonb;
  v_action text;
  v_entity_id uuid;
BEGIN
  v_before := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  v_after := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  v_entity_id := COALESCE((v_after ->> 'id')::uuid, (v_before ->> 'id')::uuid);
  v_action := CASE
    WHEN TG_OP = 'INSERT' THEN 'insert'
    WHEN TG_OP = 'UPDATE' AND v_before ->> 'archived_at' IS NULL AND v_after ->> 'archived_at' IS NOT NULL THEN 'archive'
    WHEN TG_OP = 'UPDATE' AND v_before ->> 'archived_at' IS NOT NULL AND v_after ->> 'archived_at' IS NULL THEN 'restore'
    ELSE 'update'
  END;
  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (auth.uid(), v_action, TG_TABLE_NAME, v_entity_id, v_before, v_after);
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;
DROP TRIGGER IF EXISTS school_students_activity_log ON public.school_students;
CREATE TRIGGER school_students_activity_log
AFTER INSERT OR UPDATE ON public.school_students
FOR EACH ROW EXECUTE FUNCTION public.capture_school_student_activity_log();

-- Preserve graduation level when copying a previous academic year's setup.
CREATE OR REPLACE FUNCTION public.create_academic_year_with_copy(
  p_year integer,
  p_copy_from_year_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_new_year_id uuid;
  v_academic_year_name text;
BEGIN
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN
    RAISE EXCEPTION 'You do not have permission to manage academic years.';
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
  VALUES (p_year, v_academic_year_name,
    NOT EXISTS (SELECT 1 FROM public.academic_years WHERE is_current = TRUE AND archived_at IS NULL))
  RETURNING id INTO v_new_year_id;

  IF p_copy_from_year_id IS NOT NULL THEN
    WITH copied_links AS (
      INSERT INTO public.school_years (school_id, academic_year_id, gown_classification, graduation_level)
      SELECT sy.school_id, v_new_year_id, sy.gown_classification, sy.graduation_level
      FROM public.school_years sy
      JOIN public.schools s ON s.id = sy.school_id AND s.archived_at IS NULL
      WHERE sy.academic_year_id = p_copy_from_year_id AND sy.archived_at IS NULL
      RETURNING id, school_id
    )
    INSERT INTO public.school_sections (school_year_id, name)
    SELECT copied_links.id, old_sections.name
    FROM copied_links
    JOIN public.school_years old_links
      ON old_links.school_id = copied_links.school_id
     AND old_links.academic_year_id = p_copy_from_year_id
     AND old_links.archived_at IS NULL
    JOIN public.school_sections old_sections
      ON old_sections.school_year_id = old_links.id AND old_sections.archived_at IS NULL;
  END IF;
  RETURN v_new_year_id;
END;
$$;
GRANT EXECUTE ON FUNCTION public.create_academic_year_with_copy(integer, uuid) TO authenticated;

-- Extend the existing academic-setup audit payload to include graduation level.
CREATE OR REPLACE FUNCTION public.capture_academic_setup_activity_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_entity_id uuid;
  v_action text;
  v_before jsonb := NULL;
  v_after jsonb := NULL;
BEGIN
  IF v_actor IS NULL THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN v_entity_id := OLD.id; ELSE v_entity_id := NEW.id; END IF;

  IF TG_TABLE_NAME = 'academic_years' THEN
    IF TG_OP = 'INSERT' THEN v_action := 'ACADEMIC_YEAR_CREATED'; v_after := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := CASE WHEN OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN 'ACADEMIC_YEAR_ARCHIVED'
        WHEN OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN 'ACADEMIC_YEAR_RESTORED' ELSE 'ACADEMIC_YEAR_UPDATED' END;
      v_before := jsonb_build_object('name', OLD.name, 'is_current', OLD.is_current, 'archived_at', OLD.archived_at);
      v_after := jsonb_build_object('name', NEW.name, 'is_current', NEW.is_current, 'archived_at', NEW.archived_at);
    ELSE v_action := 'ACADEMIC_YEAR_DELETED'; v_before := to_jsonb(OLD); END IF;
  ELSIF TG_TABLE_NAME = 'schools' THEN
    IF TG_OP = 'INSERT' THEN v_action := 'SCHOOL_CREATED'; v_after := to_jsonb(NEW);
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := CASE WHEN OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN 'SCHOOL_ARCHIVED'
        WHEN OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN 'SCHOOL_RESTORED' ELSE 'SCHOOL_UPDATED' END;
      v_before := jsonb_build_object('name', OLD.name, 'address', OLD.address, 'contact_person', OLD.contact_person, 'contact_number', OLD.contact_number, 'archived_at', OLD.archived_at);
      v_after := jsonb_build_object('name', NEW.name, 'address', NEW.address, 'contact_person', NEW.contact_person, 'contact_number', NEW.contact_number, 'archived_at', NEW.archived_at);
    ELSE v_action := 'SCHOOL_DELETED'; v_before := to_jsonb(OLD); END IF;
  ELSIF TG_TABLE_NAME = 'school_years' THEN
    IF TG_OP = 'INSERT' THEN
      v_action := 'SCHOOL_YEAR_LINKED';
      v_after := jsonb_build_object('school_id', NEW.school_id, 'academic_year_id', NEW.academic_year_id, 'gown_classification', NEW.gown_classification, 'graduation_level', NEW.graduation_level);
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := CASE WHEN OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN 'SCHOOL_YEAR_ARCHIVED'
        WHEN OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN 'SCHOOL_YEAR_RESTORED' ELSE 'SCHOOL_YEAR_UPDATED' END;
      v_before := jsonb_build_object('gown_classification', OLD.gown_classification, 'graduation_level', OLD.graduation_level, 'archived_at', OLD.archived_at);
      v_after := jsonb_build_object('gown_classification', NEW.gown_classification, 'graduation_level', NEW.graduation_level, 'archived_at', NEW.archived_at);
    ELSE v_action := 'SCHOOL_YEAR_DELETED'; v_before := to_jsonb(OLD); END IF;
  ELSIF TG_TABLE_NAME = 'school_sections' THEN
    IF TG_OP = 'INSERT' THEN v_action := 'SCHOOL_SECTION_CREATED'; v_after := jsonb_build_object('school_year_id', NEW.school_year_id, 'name', NEW.name);
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := CASE WHEN OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN 'SCHOOL_SECTION_ARCHIVED'
        WHEN OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN 'SCHOOL_SECTION_RESTORED' ELSE 'SCHOOL_SECTION_UPDATED' END;
      v_before := jsonb_build_object('name', OLD.name, 'archived_at', OLD.archived_at);
      v_after := jsonb_build_object('name', NEW.name, 'archived_at', NEW.archived_at);
    ELSE v_action := 'SCHOOL_SECTION_DELETED'; v_before := to_jsonb(OLD); END IF;
  ELSE
    RETURN NULL;
  END IF;

  INSERT INTO public.activity_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
  VALUES (v_actor, v_action, TG_TABLE_NAME, v_entity_id, v_before, v_after);
  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;
