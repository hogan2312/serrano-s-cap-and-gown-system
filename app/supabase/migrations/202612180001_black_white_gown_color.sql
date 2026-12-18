-- Add a separate gown-color dimension. OLD/NEW/ANY remains the existing
-- gown classification; BLACK/WHITE identifies the physical gown color.
-- Existing records are retained and assigned BLACK as the legacy default.

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS gown_color text;

UPDATE public.inventory_items
SET gown_color = 'BLACK'
WHERE item_type = 'gown'::public.inventory_item_type
  AND gown_color IS NULL;

ALTER TABLE public.inventory_items
  ALTER COLUMN gown_color SET DEFAULT 'BLACK';

ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_gown_size_range_check;
ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_gown_size_range_check
  CHECK (CASE WHEN item_type = 'cap'::public.inventory_item_type THEN true WHEN gown_size ~ '^[0-9]+$' THEN gown_size::integer BETWEEN 20 AND 60 ELSE false END);

ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_gown_color_check;
ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_gown_color_check
  CHECK (
    (item_type = 'gown'::public.inventory_item_type AND gown_color IN ('BLACK', 'WHITE'))
    OR
    (item_type = 'cap'::public.inventory_item_type AND gown_color IS NULL)
  );

-- A size now exists independently for each color and existing OLD/NEW type.
DROP INDEX IF EXISTS public.inventory_items_gown_identity_idx;
CREATE UNIQUE INDEX inventory_items_gown_identity_idx
  ON public.inventory_items (item_type, gown_color, gown_size, classification)
  WHERE item_type = 'gown'::public.inventory_item_type;

ALTER TABLE public.school_years
  ADD COLUMN IF NOT EXISTS gown_color text NOT NULL DEFAULT 'BLACK';
ALTER TABLE public.school_years
  DROP CONSTRAINT IF EXISTS school_years_gown_color_check;
ALTER TABLE public.school_years
  ADD CONSTRAINT school_years_gown_color_check
  CHECK (gown_color IN ('BLACK', 'WHITE'));

-- Keep the existing academic-year copy behavior, including Superadmin restrictions,
-- while copying each school's configured gown color into the new year.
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
      INSERT INTO public.school_years (
        school_id, academic_year_id, gown_classification, gown_color, graduation_level
      )
      SELECT sy.school_id, v_new_year_id, sy.gown_classification,
             COALESCE(sy.gown_color, 'BLACK'), sy.graduation_level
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

-- New RPC signature includes gown color. Keep the original four-argument RPC
-- available for older deployed clients; it continues to create BLACK gowns.
CREATE OR REPLACE FUNCTION public.inventory_create_item(
  p_item_type text,
  p_gown_size text,
  p_classification text,
  p_initial_quantity integer,
  p_gown_color text
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_item_id uuid;
  v_enum_label text;
  v_color text := upper(trim(COALESCE(p_gown_color, 'BLACK')));
  v_qty integer := COALESCE(p_initial_quantity, 0);
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN
    RAISE EXCEPTION 'You do not have permission to manage inventory';
  END IF;
  IF v_qty < 0 THEN RAISE EXCEPTION 'Initial quantity cannot be negative'; END IF;

  IF lower(p_item_type) = 'gown' THEN
    IF NULLIF(trim(COALESCE(p_gown_size, '')), '') IS NULL THEN RAISE EXCEPTION 'Gown size is required'; END IF;
    IF trim(p_gown_size) !~ '^[0-9]+$' THEN RAISE EXCEPTION 'Gown size must be a whole number from 20 to 60'; END IF;
    IF trim(p_gown_size)::integer NOT BETWEEN 20 AND 60 THEN RAISE EXCEPTION 'Gown size must be a whole number from 20 to 60'; END IF;
    IF v_color NOT IN ('BLACK', 'WHITE') THEN RAISE EXCEPTION 'Gown color must be BLACK or WHITE'; END IF;
    SELECT e.enumlabel INTO v_enum_label
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public' AND t.typname = 'gown_classification'
      AND lower(e.enumlabel) = lower(trim(COALESCE(p_classification, '')))
    LIMIT 1;
    IF v_enum_label IS NULL THEN RAISE EXCEPTION 'Unsupported gown classification: %', p_classification; END IF;

    EXECUTE format(
      'INSERT INTO public.inventory_items (item_type, gown_size, classification, gown_color, total_quantity, available_quantity, rented_quantity, awaiting_inspection_quantity) VALUES (''gown''::public.inventory_item_type, $1, %L::public.gown_classification, $2, $3, $3, 0, 0) RETURNING id',
      v_enum_label
    ) INTO v_item_id USING trim(p_gown_size), v_color, v_qty;
  ELSIF lower(p_item_type) = 'cap' THEN
    INSERT INTO public.inventory_items (item_type, gown_size, classification, gown_color, total_quantity, available_quantity, rented_quantity, awaiting_inspection_quantity)
    VALUES ('cap'::public.inventory_item_type, NULL, NULL, NULL, v_qty, v_qty, 0, 0)
    RETURNING id INTO v_item_id;
  ELSE
    RAISE EXCEPTION 'Item type must be gown or cap';
  END IF;

  IF v_qty > 0 THEN
    INSERT INTO public.inventory_movements (
      inventory_item_id, movement_type, quantity, quantity_delta, remarks, recorded_by, client_transaction_id
    ) VALUES (v_item_id, 'stock_add', v_qty, v_qty, 'Initial physical stock', v_user, gen_random_uuid());
  END IF;
  RETURN v_item_id;
END;
$$;

REVOKE ALL ON FUNCTION public.inventory_create_item(text, text, text, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.inventory_create_item(text, text, text, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.inventory_create_item(text, text, text, integer, text) TO service_role;

-- Extend the existing academic setup activity logger so color changes are
-- included in the same school-year audit record (no duplicate log entries).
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
      v_after := jsonb_build_object('school_id', NEW.school_id, 'academic_year_id', NEW.academic_year_id, 'gown_classification', NEW.gown_classification, 'gown_color', NEW.gown_color, 'graduation_level', NEW.graduation_level);
    ELSIF TG_OP = 'UPDATE' THEN
      v_action := CASE WHEN OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN 'SCHOOL_YEAR_ARCHIVED'
        WHEN OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN 'SCHOOL_YEAR_RESTORED' ELSE 'SCHOOL_YEAR_UPDATED' END;
      v_before := jsonb_build_object('gown_classification', OLD.gown_classification, 'gown_color', OLD.gown_color, 'graduation_level', OLD.graduation_level, 'archived_at', OLD.archived_at);
      v_after := jsonb_build_object('gown_classification', NEW.gown_classification, 'gown_color', NEW.gown_color, 'graduation_level', NEW.graduation_level, 'archived_at', NEW.archived_at);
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
