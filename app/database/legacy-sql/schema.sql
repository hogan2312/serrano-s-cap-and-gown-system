


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE TYPE "public"."app_role" AS ENUM (
    'super_admin',
    'admin',
    'staff',
    'finance_staff'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."event_status" AS ENUM (
    'planned',
    'confirmed',
    'completed',
    'cancelled'
);


ALTER TYPE "public"."event_status" OWNER TO "postgres";


CREATE TYPE "public"."gown_classification" AS ENUM (
    'old',
    'new',
    'ANY'
);


ALTER TYPE "public"."gown_classification" OWNER TO "postgres";


CREATE TYPE "public"."inventory_item_type" AS ENUM (
    'gown',
    'cap'
);


ALTER TYPE "public"."inventory_item_type" OWNER TO "postgres";


CREATE TYPE "public"."payment_status" AS ENUM (
    'unpaid',
    'partial',
    'paid'
);


ALTER TYPE "public"."payment_status" OWNER TO "postgres";


CREATE TYPE "public"."rental_status" AS ENUM (
    'draft',
    'active',
    'closed',
    'cancelled'
);


ALTER TYPE "public"."rental_status" OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."capture_academic_setup_activity_log"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."capture_academic_setup_activity_log"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."capture_activity_log"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
    v_actor uuid := auth.uid();
    v_entity_id uuid;
    v_action text;
    v_before jsonb := null;
    v_after jsonb := null;
BEGIN
    -- Avoid duplicate actor-less trigger records.
    IF v_actor IS NULL THEN
        IF tg_op = 'DELETE' THEN
            RETURN old;
        ELSE
            RETURN new;
        END IF;
    END IF;

    IF tg_table_name = 'profiles' THEN

        v_entity_id := CASE
            WHEN tg_op = 'DELETE' THEN old.id
            ELSE new.id
        END;

        IF tg_op = 'INSERT' THEN
            v_action := 'USER_PROFILE_CREATED';
            v_after := to_jsonb(new) - 'created_at' - 'updated_at';

        ELSIF tg_op = 'UPDATE' THEN

            IF old.username IS NOT DISTINCT FROM new.username
                AND old.display_name IS NOT DISTINCT FROM new.display_name
                AND old.is_active IS NOT DISTINCT FROM new.is_active
            THEN
                RETURN new;
            END IF;

            v_action := CASE
                WHEN old.is_active IS DISTINCT FROM new.is_active
                    AND old.username IS NOT DISTINCT FROM new.username
                    AND old.display_name IS NOT DISTINCT FROM new.display_name
                THEN
                    CASE
                        WHEN new.is_active THEN 'USER_ACTIVATED'
                        ELSE 'USER_DEACTIVATED'
                    END
                ELSE 'USER_PROFILE_UPDATED'
            END;

            v_before := jsonb_build_object(
                'username', old.username,
                'display_name', old.display_name,
                'is_active', old.is_active
            );

            v_after := jsonb_build_object(
                'username', new.username,
                'display_name', new.display_name,
                'is_active', new.is_active
            );

        ELSE
            v_action := 'USER_PROFILE_DELETED';
            v_before := to_jsonb(old) - 'created_at' - 'updated_at';
        END IF;

    ELSIF tg_table_name = 'user_roles' THEN

        v_entity_id := CASE
            WHEN tg_op = 'DELETE' THEN old.user_id
            ELSE new.user_id
        END;

        IF tg_op = 'INSERT' THEN
            v_action := 'ROLE_ASSIGNED';
            v_after := jsonb_build_object('role', new.role);

        ELSIF tg_op = 'UPDATE' THEN

            IF old.role IS NOT DISTINCT FROM new.role THEN
                RETURN new;
            END IF;

            v_action := 'ROLE_CHANGED';
            v_before := jsonb_build_object('role', old.role);
            v_after := jsonb_build_object('role', new.role);

        ELSE
            v_action := 'ROLE_REMOVED';
            v_before := jsonb_build_object('role', old.role);
        END IF;

    ELSIF tg_table_name = 'user_permission_overrides' THEN

        v_entity_id := CASE
            WHEN tg_op = 'DELETE' THEN old.user_id
            ELSE new.user_id
        END;

        IF tg_op = 'INSERT' THEN

            v_action := CASE
                WHEN new.is_granted THEN 'PERMISSION_GRANTED'
                ELSE 'PERMISSION_DENIED'
            END;

            v_after := jsonb_build_object(
                'permission_code', new.permission_code,
                'is_granted', new.is_granted
            );

        ELSIF tg_op = 'UPDATE' THEN

            IF old.is_granted IS NOT DISTINCT FROM new.is_granted THEN
                RETURN new;
            END IF;

            v_action := CASE
                WHEN new.is_granted THEN 'PERMISSION_GRANTED'
                ELSE 'PERMISSION_DENIED'
            END;

            v_before := jsonb_build_object(
                'permission_code', old.permission_code,
                'is_granted', old.is_granted
            );

            v_after := jsonb_build_object(
                'permission_code', new.permission_code,
                'is_granted', new.is_granted
            );

        ELSE
            v_action := 'PERMISSION_OVERRIDE_REMOVED';

            v_before := jsonb_build_object(
                'permission_code', old.permission_code,
                'is_granted', old.is_granted
            );
        END IF;

    ELSE
        RETURN NULL;
    END IF;

    INSERT INTO public.activity_logs (
        actor_id,
        action,
        entity_type,
        entity_id,
        before_data,
        after_data
    )
    VALUES (
        v_actor,
        v_action,
        tg_table_name,
        v_entity_id,
        v_before,
        v_after
    );

    IF tg_op = 'DELETE' THEN
        RETURN old;
    ELSE
        RETURN new;
    END IF;
END;
$$;


ALTER FUNCTION "public"."capture_activity_log"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."capture_school_student_activity_log"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


ALTER FUNCTION "public"."capture_school_student_activity_log"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_academic_year_with_copy"("p_year" integer, "p_copy_from_year_id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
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


ALTER FUNCTION "public"."create_academic_year_with_copy"("p_year" integer, "p_copy_from_year_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_academic_year_with_copy"("p_name" "text", "p_start_date" "date", "p_end_date" "date", "p_copy_from_year_id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
declare
  v_new_year_id uuid;
begin
  if not (
    public.current_user_has_permission('operations.manage')
    or public.current_user_has_permission('system.manage_configuration')
  ) then
    raise exception 'You do not have permission to manage academic years.';
  end if;

  if nullif(trim(p_name), '') is null then
    raise exception 'Academic year name is required.';
  end if;

  if p_end_date < p_start_date then
    raise exception 'The end date must be on or after the start date.';
  end if;

  if p_copy_from_year_id is not null and not exists (
    select 1 from public.academic_years
    where id = p_copy_from_year_id and archived_at is null
  ) then
    raise exception 'The source academic year does not exist or is archived.';
  end if;

  insert into public.academic_years (name, start_date, end_date)
  values (trim(p_name), p_start_date, p_end_date)
  returning id into v_new_year_id;

  if p_copy_from_year_id is not null then
    with copied_links as (
      insert into public.school_years (
        school_id, academic_year_id, gown_classification
      )
      select sy.school_id, v_new_year_id, sy.gown_classification
      from public.school_years sy
      join public.schools s on s.id = sy.school_id and s.archived_at is null
      where sy.academic_year_id = p_copy_from_year_id
        and sy.archived_at is null
      returning id, school_id
    )
    insert into public.school_sections (school_year_id, name)
    select copied_links.id, sections.name
    from copied_links
    join public.school_years old_links
      on old_links.school_id = copied_links.school_id
     and old_links.academic_year_id = p_copy_from_year_id
     and old_links.archived_at is null
    join public.school_sections sections
      on sections.school_year_id = old_links.id
     and sections.archived_at is null;
  end if;

  return v_new_year_id;
end;
$$;


ALTER FUNCTION "public"."create_academic_year_with_copy"("p_name" "text", "p_start_date" "date", "p_end_date" "date", "p_copy_from_year_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_manufacturing_batch_with_expense_v1"("p_batch_code" "text", "p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_quantity" integer, "p_unit_cost" numeric, "p_manufactured_on" "date", "p_notes" "text", "p_expense_category_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_user uuid := auth.uid();
  v_batch_id uuid;
  v_classification public.gown_classification;
  v_item_type public.inventory_item_type;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication is required.'; END IF;
  IF NOT private.has_permission('finance.manage') THEN RAISE EXCEPTION 'You do not have permission to record manufacturing batches.'; END IF;
  IF p_item_type NOT IN ('gown','cap') THEN RAISE EXCEPTION 'Invalid manufacturing item type.'; END IF;
  IF p_quantity <= 0 OR p_unit_cost < 0 THEN RAISE EXCEPTION 'Quantity must be positive and unit cost cannot be negative.'; END IF;
  v_item_type := p_item_type::public.inventory_item_type;
  IF p_item_type = 'gown' THEN
    IF p_gown_size IS NULL OR p_classification IS NULL THEN RAISE EXCEPTION 'Gown size and classification are required.'; END IF;
    v_classification := p_classification::public.gown_classification;
  END IF;

  INSERT INTO public.manufacturing_batches
    (batch_code,item_type,gown_size,classification,quantity,unit_cost,manufactured_on,notes,created_by)
  VALUES
    (p_batch_code,v_item_type,CASE WHEN p_item_type='gown' THEN p_gown_size END,v_classification,p_quantity,p_unit_cost,p_manufactured_on,p_notes,v_user)
  RETURNING id INTO v_batch_id;

  INSERT INTO public.expenses
    (description,manufacturing_batch_id,expense_category_id,amount,incurred_on,recorded_by)
  VALUES
    ('Manufacturing batch ' || p_batch_code,v_batch_id,p_expense_category_id,p_quantity*p_unit_cost,COALESCE(p_manufactured_on,CURRENT_DATE),v_user);

  RETURN v_batch_id;
END;
$$;


ALTER FUNCTION "public"."create_manufacturing_batch_with_expense_v1"("p_batch_code" "text", "p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_quantity" integer, "p_unit_cost" numeric, "p_manufactured_on" "date", "p_notes" "text", "p_expense_category_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_user_has_permission"("requested_permission" "text") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select private.has_permission(requested_permission);
$$;


ALTER FUNCTION "public"."current_user_has_permission"("requested_permission" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_return_quantity_v1"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_distributed integer;
  v_returned integer;
BEGIN
  SELECT total_sets INTO v_distributed
  FROM public.distributions
  WHERE id = NEW.distribution_id
  FOR UPDATE;

  IF v_distributed IS NULL THEN
    RAISE EXCEPTION 'Distribution record was not found.';
  END IF;

  SELECT COALESCE(SUM(returned_sets), 0)::integer INTO v_returned
  FROM public.returns
  WHERE distribution_id = NEW.distribution_id;

  IF v_returned + NEW.returned_sets > v_distributed THEN
    RAISE EXCEPTION 'Return exceeds distributed quantity. Only % set(s) remain.', (v_distributed - v_returned);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."guard_return_quantity_v1"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."guard_school_payment_v1"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_charge numeric(12,2);
  v_paid numeric(12,2);
BEGIN
  -- New Finance workflow: payment is attached to the school/year, not a rental.
  IF NEW.rental_id IS NULL THEN
    IF NEW.school_academic_year_id IS NULL THEN
      RAISE EXCEPTION 'A school and academic year must be selected for this payment.';
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM public.school_academic_years
      WHERE id = NEW.school_academic_year_id
    ) THEN
      RAISE EXCEPTION 'School and academic year record was not found.';
    END IF;

    RETURN NEW;
  END IF;

  -- Legacy workflow: retain the original rental-based safeguards for
  -- historical or explicitly rental-linked payment inserts.
  SELECT total_charge INTO v_charge
  FROM public.rentals
  WHERE id = NEW.rental_id
  FOR UPDATE;

  IF v_charge IS NULL THEN
    RAISE EXCEPTION 'Rental record was not found.';
  END IF;

  SELECT COALESCE(SUM(amount), 0)::numeric(12,2) INTO v_paid
  FROM public.payments
  WHERE rental_id = NEW.rental_id;

  IF v_paid + NEW.amount > v_charge THEN
    RAISE EXCEPTION 'Payment exceeds remaining balance of %.', (v_charge - v_paid);
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."guard_school_payment_v1"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inventory_add_stock"("p_item_id" "uuid", "p_quantity" integer, "p_remarks" "text" DEFAULT NULL::"text", "p_client_transaction_id" "uuid" DEFAULT "gen_random_uuid"()) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE v_user uuid := auth.uid(); v_movement uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN
    RAISE EXCEPTION 'You do not have permission to manage inventory';
  END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Quantity must be greater than zero'; END IF;
  UPDATE public.inventory_items
    SET total_quantity = total_quantity + p_quantity,
        available_quantity = available_quantity + p_quantity,
        updated_at = now()
    WHERE id = p_item_id AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inventory item not found or archived'; END IF;
  INSERT INTO public.inventory_movements
    (inventory_item_id, movement_type, quantity, quantity_delta, remarks, recorded_by, client_transaction_id)
  VALUES (p_item_id, 'stock_add', p_quantity, p_quantity, p_remarks, v_user, p_client_transaction_id)
  RETURNING id INTO v_movement;
  RETURN v_movement;
END; $$;


ALTER FUNCTION "public"."inventory_add_stock"("p_item_id" "uuid", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inventory_adjust_stock"("p_item_id" "uuid", "p_quantity_delta" integer, "p_remarks" "text", "p_client_transaction_id" "uuid" DEFAULT "gen_random_uuid"()) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE v_user uuid := auth.uid(); v_movement uuid; v_item public.inventory_items%ROWTYPE; v_qty integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN
    RAISE EXCEPTION 'You do not have permission to manage inventory';
  END IF;
  IF COALESCE(p_quantity_delta, 0) = 0 THEN RAISE EXCEPTION 'Adjustment cannot be zero'; END IF;
  IF NULLIF(trim(COALESCE(p_remarks,'')), '') IS NULL THEN RAISE EXCEPTION 'Please provide an adjustment reason'; END IF;
  SELECT * INTO v_item FROM public.inventory_items WHERE id = p_item_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inventory item not found or archived'; END IF;
  IF v_item.available_quantity + p_quantity_delta < 0 OR v_item.total_quantity + p_quantity_delta < 0 THEN
    RAISE EXCEPTION 'Adjustment would make available stock or total stock negative';
  END IF;
  v_qty := abs(p_quantity_delta);
  UPDATE public.inventory_items SET
    available_quantity = available_quantity + p_quantity_delta,
    total_quantity = total_quantity + p_quantity_delta,
    updated_at = now()
  WHERE id = p_item_id;
  INSERT INTO public.inventory_movements
    (inventory_item_id, movement_type, quantity, quantity_delta, remarks, recorded_by, client_transaction_id)
  VALUES (p_item_id, 'adjustment', v_qty, p_quantity_delta, p_remarks, v_user, p_client_transaction_id)
  RETURNING id INTO v_movement;
  RETURN v_movement;
END; $$;


ALTER FUNCTION "public"."inventory_adjust_stock"("p_item_id" "uuid", "p_quantity_delta" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inventory_create_distribution"("p_rental_id" "uuid", "p_total_sets" integer, "p_items" "jsonb", "p_remarks" "text" DEFAULT NULL::"text", "p_client_transaction_id" "uuid" DEFAULT "gen_random_uuid"()) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE v_user uuid := auth.uid(); v_distribution uuid; v_line jsonb; v_item_id uuid; v_qty integer; v_available integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN RAISE EXCEPTION 'You do not have permission to manage inventory'; END IF;
  IF p_total_sets IS NULL OR p_total_sets <= 0 THEN RAISE EXCEPTION 'Distributed sets must be greater than zero'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Add at least one inventory item'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.rentals WHERE id = p_rental_id) THEN RAISE EXCEPTION 'Rental record not found'; END IF;
  INSERT INTO public.distributions (rental_id, total_sets, remarks, recorded_by, client_transaction_id)
  VALUES (p_rental_id, p_total_sets, p_remarks, v_user, p_client_transaction_id)
  RETURNING id INTO v_distribution;
  FOR v_line IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_item_id := (v_line->>'inventory_item_id')::uuid;
    v_qty := (v_line->>'quantity')::integer;
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Each distributed quantity must be greater than zero'; END IF;
    SELECT available_quantity INTO v_available FROM public.inventory_items WHERE id = v_item_id AND archived_at IS NULL FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'An inventory item was not found or is archived'; END IF;
    IF v_available < v_qty THEN RAISE EXCEPTION 'Insufficient available stock for one of the selected items'; END IF;
    UPDATE public.inventory_items SET available_quantity = available_quantity - v_qty,
      rented_quantity = rented_quantity + v_qty, updated_at = now() WHERE id = v_item_id;
    INSERT INTO public.inventory_movements
      (inventory_item_id, movement_type, quantity, quantity_delta, distribution_id, remarks, recorded_by)
    VALUES (v_item_id, 'distribution', v_qty, -v_qty, v_distribution, p_remarks, v_user);
  END LOOP;
  RETURN v_distribution;
END; $$;


ALTER FUNCTION "public"."inventory_create_distribution"("p_rental_id" "uuid", "p_total_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inventory_create_item"("p_item_type" "text", "p_gown_size" "text" DEFAULT NULL::"text", "p_classification" "text" DEFAULT NULL::"text", "p_initial_quantity" integer DEFAULT 0) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
DECLARE
  v_user uuid := auth.uid();
  v_item_id uuid;
  v_enum_label text;
  v_qty integer := COALESCE(p_initial_quantity, 0);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN
    RAISE EXCEPTION 'You do not have permission to manage inventory';
  END IF;
  IF v_qty < 0 THEN
    RAISE EXCEPTION 'Initial quantity cannot be negative';
  END IF;

  IF lower(p_item_type) = 'gown' THEN
    IF NULLIF(trim(COALESCE(p_gown_size, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Gown size is required';
    END IF;
    SELECT e.enumlabel INTO v_enum_label
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'gown_classification'
      AND lower(e.enumlabel) = lower(trim(COALESCE(p_classification, '')))
    LIMIT 1;
    IF v_enum_label IS NULL THEN
      RAISE EXCEPTION 'Unsupported gown classification: %. Check the gown_classification enum values.', p_classification;
    END IF;

    EXECUTE format(
      'INSERT INTO public.inventory_items (item_type, gown_size, classification, total_quantity, available_quantity, rented_quantity, awaiting_inspection_quantity) VALUES (''gown''::public.inventory_item_type, $1, %L::public.gown_classification, $2, $2, 0, 0) RETURNING id',
      v_enum_label
    ) INTO v_item_id USING trim(p_gown_size), v_qty;
  ELSIF lower(p_item_type) = 'cap' THEN
    EXECUTE 'INSERT INTO public.inventory_items (item_type, gown_size, classification, total_quantity, available_quantity, rented_quantity, awaiting_inspection_quantity) VALUES (''cap''::public.inventory_item_type, NULL, NULL, $1, $1, 0, 0) RETURNING id'
      INTO v_item_id USING v_qty;
  ELSE
    RAISE EXCEPTION 'Item type must be gown or cap';
  END IF;

  IF v_qty > 0 THEN
    INSERT INTO public.inventory_movements (
      inventory_item_id, movement_type, quantity, quantity_delta, remarks, recorded_by, client_transaction_id
    ) VALUES (
      v_item_id, 'stock_add', v_qty, v_qty, 'Initial physical stock', v_user, gen_random_uuid()
    );
  END IF;

  RETURN v_item_id;
END;
$_$;


ALTER FUNCTION "public"."inventory_create_item"("p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_initial_quantity" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inventory_create_return"("p_distribution_id" "uuid", "p_returned_sets" integer, "p_items" "jsonb", "p_remarks" "text" DEFAULT NULL::"text", "p_client_transaction_id" "uuid" DEFAULT "gen_random_uuid"()) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE v_user uuid := auth.uid(); v_return uuid; v_line jsonb; v_item_id uuid; v_qty integer; v_rented integer; v_distributed integer; v_returned integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN RAISE EXCEPTION 'You do not have permission to manage inventory'; END IF;
  IF p_returned_sets IS NULL OR p_returned_sets <= 0 THEN RAISE EXCEPTION 'Returned sets must be greater than zero'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Add at least one returned inventory item'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.distributions WHERE id = p_distribution_id) THEN RAISE EXCEPTION 'Distribution not found'; END IF;
  INSERT INTO public.returns (distribution_id, returned_sets, remarks, recorded_by, client_transaction_id)
  VALUES (p_distribution_id, p_returned_sets, p_remarks, v_user, p_client_transaction_id)
  RETURNING id INTO v_return;
  FOR v_line IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_item_id := (v_line->>'inventory_item_id')::uuid;
    v_qty := (v_line->>'quantity')::integer;
    IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'Each returned quantity must be greater than zero'; END IF;
    SELECT COALESCE(sum(quantity),0)::integer INTO v_distributed FROM public.inventory_movements
      WHERE distribution_id = p_distribution_id AND inventory_item_id = v_item_id AND movement_type = 'distribution';
    SELECT COALESCE(sum(quantity),0)::integer INTO v_returned FROM public.inventory_movements m
      JOIN public.returns r ON r.id = m.return_id
      WHERE r.distribution_id = p_distribution_id AND m.inventory_item_id = v_item_id AND m.movement_type = 'return';
    IF v_returned + v_qty > v_distributed THEN RAISE EXCEPTION 'Return quantity exceeds the distributed quantity for one of the items'; END IF;
    SELECT rented_quantity INTO v_rented FROM public.inventory_items WHERE id = v_item_id FOR UPDATE;
    IF NOT FOUND OR v_rented < v_qty THEN RAISE EXCEPTION 'Outstanding rented stock is insufficient for this return'; END IF;
    UPDATE public.inventory_items SET rented_quantity = rented_quantity - v_qty,
      awaiting_inspection_quantity = awaiting_inspection_quantity + v_qty, updated_at = now()
      WHERE id = v_item_id;
    INSERT INTO public.inventory_movements
      (inventory_item_id, movement_type, quantity, quantity_delta, return_id, remarks, recorded_by)
    VALUES (v_item_id, 'return', v_qty, v_qty, v_return, p_remarks, v_user);
  END LOOP;
  RETURN v_return;
END; $$;


ALTER FUNCTION "public"."inventory_create_return"("p_distribution_id" "uuid", "p_returned_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inventory_inspect_return"("p_return_id" "uuid", "p_items" "jsonb", "p_remarks" "text" DEFAULT NULL::"text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE v_user uuid := auth.uid(); v_line jsonb; v_item_id uuid; v_good integer; v_damaged integer; v_pending integer; v_previously_inspected integer; v_processed integer := 0; v_qty integer;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN RAISE EXCEPTION 'You do not have permission to inspect returns'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.returns WHERE id = p_return_id) THEN RAISE EXCEPTION 'Return record not found'; END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN RAISE EXCEPTION 'Add inspection results'; END IF;
  FOR v_line IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_item_id := (v_line->>'inventory_item_id')::uuid;
    v_good := GREATEST(COALESCE((v_line->>'good_quantity')::integer,0),0);
    v_damaged := GREATEST(COALESCE((v_line->>'damaged_quantity')::integer,0),0);
    v_qty := v_good + v_damaged;
    IF v_qty <= 0 THEN CONTINUE; END IF;
    SELECT COALESCE(sum(quantity),0)::integer INTO v_pending FROM public.inventory_movements
      WHERE return_id = p_return_id AND inventory_item_id = v_item_id AND movement_type = 'return';
    SELECT COALESCE(sum(quantity),0)::integer INTO v_previously_inspected FROM public.inventory_movements
      WHERE return_id = p_return_id AND inventory_item_id = v_item_id AND movement_type = 'inspection_release';
    IF v_previously_inspected + v_qty > v_pending THEN RAISE EXCEPTION 'Inspection quantity exceeds the uninspected returned quantity'; END IF;
    PERFORM 1 FROM public.inventory_items WHERE id = v_item_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Inventory item not found'; END IF;
    UPDATE public.inventory_items SET
      awaiting_inspection_quantity = awaiting_inspection_quantity - v_qty,
      available_quantity = available_quantity + v_good,
      damaged_quantity = damaged_quantity + v_damaged,
      updated_at = now()
      WHERE id = v_item_id AND awaiting_inspection_quantity >= v_qty;
    IF NOT FOUND THEN RAISE EXCEPTION 'Awaiting-inspection stock is insufficient'; END IF;
    IF v_good > 0 THEN
      INSERT INTO public.inventory_movements
        (inventory_item_id, movement_type, quantity, quantity_delta, return_id, inspection_result, remarks, recorded_by)
      VALUES (v_item_id, 'inspection_release', v_good, v_good, p_return_id, 'good', p_remarks, v_user);
    END IF;
    IF v_damaged > 0 THEN
      INSERT INTO public.inventory_movements
        (inventory_item_id, movement_type, quantity, quantity_delta, return_id, inspection_result, remarks, recorded_by)
      VALUES (v_item_id, 'inspection_release', v_damaged, 0, p_return_id, 'damaged', p_remarks, v_user);
    END IF;
    v_processed := v_processed + v_qty;
  END LOOP;
  RETURN v_processed;
END; $$;


ALTER FUNCTION "public"."inventory_inspect_return"("p_return_id" "uuid", "p_items" "jsonb", "p_remarks" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."inventory_update_condition"("p_item_id" "uuid", "p_from_condition" "text", "p_to_condition" "text", "p_quantity" integer, "p_remarks" "text" DEFAULT NULL::"text", "p_client_transaction_id" "uuid" DEFAULT "gen_random_uuid"()) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_item public.inventory_items%ROWTYPE;
  v_user_id uuid := auth.uid();
  v_movement_type text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF NOT (
    public.current_user_has_permission('operations.manage')
    OR public.current_user_has_permission('system.manage_configuration')
  ) THEN
    RAISE EXCEPTION 'You do not have permission to update inventory condition';
  END IF;

  IF p_quantity IS NULL OR p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than zero';
  END IF;

  IF p_from_condition NOT IN ('good', 'needs_repair')
     OR p_to_condition NOT IN ('good', 'needs_repair', 'damaged')
     OR p_from_condition = p_to_condition THEN
    RAISE EXCEPTION 'Invalid inventory condition transition';
  END IF;

  IF p_from_condition = 'needs_repair' AND p_to_condition <> 'good' THEN
    RAISE EXCEPTION 'Items needing repair can only be returned to ready-to-use condition';
  END IF;

  SELECT * INTO v_item
  FROM public.inventory_items
  WHERE id = p_item_id AND archived_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Inventory item not found or archived';
  END IF;

  IF p_from_condition = 'good' THEN
    IF v_item.available_quantity < p_quantity THEN
      RAISE EXCEPTION 'Not enough ready-to-use stock';
    END IF;

    UPDATE public.inventory_items
    SET available_quantity = available_quantity - p_quantity,
        needs_repair_quantity = needs_repair_quantity +
          CASE WHEN p_to_condition = 'needs_repair' THEN p_quantity ELSE 0 END,
        damaged_quantity = damaged_quantity +
          CASE WHEN p_to_condition = 'damaged' THEN p_quantity ELSE 0 END,
        updated_at = now()
    WHERE id = p_item_id;

    v_movement_type := 'inspection_hold';
  ELSE
    IF v_item.needs_repair_quantity < p_quantity THEN
      RAISE EXCEPTION 'Not enough items awaiting repair';
    END IF;

    UPDATE public.inventory_items
    SET needs_repair_quantity = needs_repair_quantity - p_quantity,
        available_quantity = available_quantity + p_quantity,
        updated_at = now()
    WHERE id = p_item_id;

    v_movement_type := 'inspection_release';
  END IF;

  INSERT INTO public.inventory_movements (
    inventory_item_id,
    movement_type,
    quantity,
    occurred_at,
    remarks,
    recorded_by,
    client_transaction_id
  ) VALUES (
    p_item_id,
    v_movement_type,
    p_quantity,
    now(),
    p_remarks,
    v_user_id,
    p_client_transaction_id
  );

  RETURN p_item_id;
END;
$$;


ALTER FUNCTION "public"."inventory_update_condition"("p_item_id" "uuid", "p_from_condition" "text", "p_to_condition" "text", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
  tbl name;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;
        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_academic_setup_created_by"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(new.created_by, auth.uid());
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."set_academic_setup_created_by"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_current_academic_year"("p_year_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  if not (public.current_user_has_permission('operations.manage') or public.current_user_has_permission('system.manage_configuration')) then
    raise exception 'You do not have permission to change the current year.';
  end if;
  if not exists (select 1 from public.academic_years where id = p_year_id and archived_at is null) then
    raise exception 'The selected year does not exist or is archived.';
  end if;
  update public.academic_years set is_current = false where is_current = true;
  update public.academic_years set is_current = true where id = p_year_id;
end;
$$;


ALTER FUNCTION "public"."set_current_academic_year"("p_year_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_school_student_created_by"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_by := COALESCE(NEW.created_by, auth.uid());
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_school_student_created_by"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_school_year_to_academic_year_link"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog', 'public'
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


ALTER FUNCTION "public"."sync_school_year_to_academic_year_link"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."academic_years" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "starts_on" "date",
    "ends_on" "date",
    "is_current" boolean DEFAULT false NOT NULL,
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "year" integer NOT NULL,
    "start_date" "date",
    "end_date" "date",
    "created_by" "uuid",
    CONSTRAINT "academic_years_check" CHECK (("ends_on" > "starts_on")),
    CONSTRAINT "academic_years_name_check" CHECK (("name" ~ '^\d{4}-\d{4}$'::"text"))
);


ALTER TABLE "public"."academic_years" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."activity_logs" (
    "id" bigint NOT NULL,
    "actor_id" "uuid",
    "action" "text" NOT NULL,
    "entity_type" "text" NOT NULL,
    "entity_id" "uuid",
    "before_data" "jsonb",
    "after_data" "jsonb",
    "occurred_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "client_transaction_id" "uuid",
    CONSTRAINT "activity_logs_action_check" CHECK (("action" = ANY (ARRAY['insert'::"text", 'update'::"text", 'archive'::"text", 'restore'::"text", 'payment'::"text", 'inventory_movement'::"text", 'login'::"text", 'USER_CREATED'::"text", 'USER_ACTIVATED'::"text", 'USER_DEACTIVATED'::"text", 'USER_PROFILE_CREATED'::"text", 'USER_PROFILE_UPDATED'::"text", 'USER_PROFILE_DELETED'::"text", 'ROLE_ASSIGNED'::"text", 'ROLE_CHANGED'::"text", 'ROLE_REMOVED'::"text", 'PERMISSION_GRANTED'::"text", 'PERMISSION_DENIED'::"text", 'PERMISSION_OVERRIDE_REMOVED'::"text", 'USER_PASSWORD_CHANGED'::"text", 'ACADEMIC_YEAR_CREATED'::"text", 'ACADEMIC_YEAR_UPDATED'::"text", 'ACADEMIC_YEAR_ARCHIVED'::"text", 'ACADEMIC_YEAR_RESTORED'::"text", 'ACADEMIC_YEAR_DELETED'::"text", 'SCHOOL_CREATED'::"text", 'SCHOOL_UPDATED'::"text", 'SCHOOL_ARCHIVED'::"text", 'SCHOOL_RESTORED'::"text", 'SCHOOL_DELETED'::"text", 'SCHOOL_YEAR_LINKED'::"text", 'SCHOOL_YEAR_UPDATED'::"text", 'SCHOOL_YEAR_ARCHIVED'::"text", 'SCHOOL_YEAR_RESTORED'::"text", 'SCHOOL_YEAR_DELETED'::"text", 'SCHOOL_SECTION_CREATED'::"text", 'SCHOOL_SECTION_UPDATED'::"text", 'SCHOOL_SECTION_ARCHIVED'::"text", 'SCHOOL_SECTION_RESTORED'::"text", 'SCHOOL_SECTION_DELETED'::"text"])))
);


ALTER TABLE "public"."activity_logs" OWNER TO "postgres";


COMMENT ON TABLE "public"."activity_logs" IS 'Application or database operations must write a trace for additions, edits, archives, payments and inventory movements.';



ALTER TABLE "public"."activity_logs" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "public"."activity_logs_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."calendar_event_types" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "is_system" boolean DEFAULT false NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."calendar_event_types" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."calendar_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_academic_year_id" "uuid" NOT NULL,
    "event_type_id" "uuid" NOT NULL,
    "parent_event_id" "uuid",
    "title" "text" NOT NULL,
    "status" "public"."event_status" DEFAULT 'planned'::"public"."event_status" NOT NULL,
    "remarks" "text",
    "created_by" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "event_date" "date" NOT NULL,
    CONSTRAINT "calendar_events_title_check" CHECK ((("char_length"(TRIM(BOTH FROM "title")) >= 1) AND ("char_length"(TRIM(BOTH FROM "title")) <= 180)))
);


ALTER TABLE "public"."calendar_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."distributions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "rental_id" "uuid" NOT NULL,
    "total_sets" integer NOT NULL,
    "distributed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "remarks" "text",
    "recorded_by" "uuid" NOT NULL,
    "client_transaction_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "distributions_total_sets_check" CHECK (("total_sets" > 0))
);


ALTER TABLE "public"."distributions" OWNER TO "postgres";


COMMENT ON TABLE "public"."distributions" IS 'School-level total rental sets; no individual student assignment.';



CREATE TABLE IF NOT EXISTS "public"."expense_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."expense_categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."expenses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "description" "text" NOT NULL,
    "expense_category_id" "uuid",
    "manufacturing_batch_id" "uuid",
    "amount" numeric(12,2) NOT NULL,
    "payment_method_id" "uuid",
    "incurred_on" "date" DEFAULT CURRENT_DATE NOT NULL,
    "remarks" "text",
    "recorded_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "expenses_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "expenses_description_check" CHECK ((("char_length"(TRIM(BOTH FROM "description")) >= 1) AND ("char_length"(TRIM(BOTH FROM "description")) <= 500)))
);


ALTER TABLE "public"."expenses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."import_batches" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_academic_year_id" "uuid" NOT NULL,
    "original_filename" "text" NOT NULL,
    "rows_received" integer NOT NULL,
    "rows_imported" integer NOT NULL,
    "rows_rejected" integer NOT NULL,
    "summary" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "imported_by" "uuid" NOT NULL,
    "imported_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "import_batches_check" CHECK ((("rows_imported" + "rows_rejected") <= "rows_received")),
    CONSTRAINT "import_batches_rows_imported_check" CHECK (("rows_imported" >= 0)),
    CONSTRAINT "import_batches_rows_received_check" CHECK (("rows_received" >= 0)),
    CONSTRAINT "import_batches_rows_rejected_check" CHECK (("rows_rejected" >= 0))
);


ALTER TABLE "public"."import_batches" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."inventory_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "item_type" "public"."inventory_item_type" NOT NULL,
    "gown_size" "text",
    "classification" "public"."gown_classification",
    "total_quantity" integer DEFAULT 0 NOT NULL,
    "available_quantity" integer DEFAULT 0 NOT NULL,
    "rented_quantity" integer DEFAULT 0 NOT NULL,
    "awaiting_inspection_quantity" integer DEFAULT 0 NOT NULL,
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "damaged_quantity" integer DEFAULT 0 NOT NULL,
    "needs_repair_quantity" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "inventory_items_available_quantity_check" CHECK (("available_quantity" >= 0)),
    CONSTRAINT "inventory_items_awaiting_inspection_quantity_check" CHECK (("awaiting_inspection_quantity" >= 0)),
    CONSTRAINT "inventory_items_check1" CHECK (((("item_type" = 'gown'::"public"."inventory_item_type") AND ("gown_size" IS NOT NULL) AND ("classification" IS NOT NULL)) OR (("item_type" = 'cap'::"public"."inventory_item_type") AND ("gown_size" IS NULL) AND ("classification" IS NULL)))),
    CONSTRAINT "inventory_items_damaged_quantity_check" CHECK (("damaged_quantity" >= 0)),
    CONSTRAINT "inventory_items_gown_size_20_60_check" CHECK ((("item_type" <> 'gown'::"public"."inventory_item_type") OR ("gown_size" ~ '^(2[0-9]|[3-5][0-9]|60)$'::"text"))),
    CONSTRAINT "inventory_items_rented_quantity_check" CHECK (("rented_quantity" >= 0)),
    CONSTRAINT "inventory_items_stock_total_check" CHECK ((("available_quantity" >= 0) AND ("rented_quantity" >= 0) AND ("awaiting_inspection_quantity" >= 0) AND ("needs_repair_quantity" >= 0) AND ("damaged_quantity" >= 0) AND ("total_quantity" >= 0) AND ((((("available_quantity" + "rented_quantity") + "awaiting_inspection_quantity") + "needs_repair_quantity") + "damaged_quantity") <= "total_quantity"))),
    CONSTRAINT "inventory_items_total_quantity_check" CHECK (("total_quantity" >= 0))
);


ALTER TABLE "public"."inventory_items" OWNER TO "postgres";


COMMENT ON TABLE "public"."inventory_items" IS 'Quantity-based stock. Direct quantity updates will be replaced by a controlled inventory transaction function in the next migration.';



CREATE TABLE IF NOT EXISTS "public"."inventory_movements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "inventory_item_id" "uuid" NOT NULL,
    "movement_type" "text" NOT NULL,
    "quantity" integer NOT NULL,
    "distribution_id" "uuid",
    "return_id" "uuid",
    "occurred_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "remarks" "text",
    "recorded_by" "uuid" NOT NULL,
    "client_transaction_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "inspection_result" "text",
    "quantity_delta" integer,
    CONSTRAINT "inventory_movements_check" CHECK ((NOT (("distribution_id" IS NOT NULL) AND ("return_id" IS NOT NULL)))),
    CONSTRAINT "inventory_movements_inspection_result_check" CHECK ((("inspection_result" IS NULL) OR ("inspection_result" = ANY (ARRAY['good'::"text", 'damaged'::"text"])))),
    CONSTRAINT "inventory_movements_movement_type_check" CHECK (("movement_type" = ANY (ARRAY['stock_add'::"text", 'adjustment'::"text", 'distribution'::"text", 'return'::"text", 'inspection_hold'::"text", 'inspection_release'::"text"]))),
    CONSTRAINT "inventory_movements_quantity_check" CHECK (("quantity" > 0))
);


ALTER TABLE "public"."inventory_movements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."manufacturing_batches" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "batch_code" "text" NOT NULL,
    "item_type" "public"."inventory_item_type" NOT NULL,
    "gown_size" "text",
    "classification" "public"."gown_classification",
    "quantity" integer NOT NULL,
    "unit_cost" numeric(12,2) NOT NULL,
    "manufactured_on" "date",
    "notes" "text",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "manufacturing_batches_check" CHECK (((("item_type" = 'gown'::"public"."inventory_item_type") AND ("gown_size" IS NOT NULL) AND ("classification" IS NOT NULL)) OR (("item_type" = 'cap'::"public"."inventory_item_type") AND ("gown_size" IS NULL) AND ("classification" IS NULL)))),
    CONSTRAINT "manufacturing_batches_gown_size_20_60_check" CHECK ((("item_type" <> 'gown'::"public"."inventory_item_type") OR ("gown_size" ~ '^(2[0-9]|[3-5][0-9]|60)$'::"text"))),
    CONSTRAINT "manufacturing_batches_quantity_check" CHECK (("quantity" > 0)),
    CONSTRAINT "manufacturing_batches_unit_cost_check" CHECK (("unit_cost" >= (0)::numeric))
);


ALTER TABLE "public"."manufacturing_batches" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."notifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "message" "text" NOT NULL,
    "notification_type" "text" DEFAULT 'info'::"text" NOT NULL,
    "reference_type" "text",
    "reference_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "read_at" timestamp with time zone,
    CONSTRAINT "notifications_message_check" CHECK ((("char_length"(TRIM(BOTH FROM "message")) >= 1) AND ("char_length"(TRIM(BOTH FROM "message")) <= 1000))),
    CONSTRAINT "notifications_notification_type_check" CHECK (("notification_type" = ANY (ARRAY['info'::"text", 'success'::"text", 'warning'::"text", 'error'::"text"]))),
    CONSTRAINT "notifications_title_check" CHECK ((("char_length"(TRIM(BOTH FROM "title")) >= 1) AND ("char_length"(TRIM(BOTH FROM "title")) <= 160)))
);


ALTER TABLE "public"."notifications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payment_methods" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."payment_methods" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "rental_id" "uuid",
    "amount" numeric(12,2) NOT NULL,
    "payment_method_id" "uuid" NOT NULL,
    "paid_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "allocation_details" "jsonb",
    "remarks" "text",
    "recorded_by" "uuid" NOT NULL,
    "client_transaction_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "school_academic_year_id" "uuid",
    CONSTRAINT "payments_amount_check" CHECK (("amount" > (0)::numeric))
);


ALTER TABLE "public"."payments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "username" "text" NOT NULL,
    "display_name" "text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "profiles_display_name_check" CHECK ((("char_length"(TRIM(BOTH FROM "display_name")) >= 1) AND ("char_length"(TRIM(BOTH FROM "display_name")) <= 120))),
    CONSTRAINT "profiles_username_check" CHECK (("username" ~ '^[A-Za-z0-9._-]{3,64}$'::"text"))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rental_packages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "includes_gown" boolean DEFAULT true NOT NULL,
    "includes_cap" boolean DEFAULT true NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "rental_packages_check" CHECK (("includes_gown" OR "includes_cap"))
);


ALTER TABLE "public"."rental_packages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rental_prices" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_academic_year_id" "uuid" NOT NULL,
    "rental_package_id" "uuid" NOT NULL,
    "price_per_set" numeric(12,2) NOT NULL,
    "effective_from" "date" DEFAULT CURRENT_DATE NOT NULL,
    "effective_to" "date",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "rental_prices_check" CHECK ((("effective_to" IS NULL) OR ("effective_to" >= "effective_from"))),
    CONSTRAINT "rental_prices_price_per_set_check" CHECK (("price_per_set" >= (0)::numeric))
);


ALTER TABLE "public"."rental_prices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."rentals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_academic_year_id" "uuid" NOT NULL,
    "rental_package_id" "uuid" NOT NULL,
    "price_per_set" numeric(12,2) NOT NULL,
    "student_count" integer NOT NULL,
    "total_charge" numeric(12,2) GENERATED ALWAYS AS (("price_per_set" * ("student_count")::numeric)) STORED,
    "status" "public"."rental_status" DEFAULT 'draft'::"public"."rental_status" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "rentals_price_per_set_check" CHECK (("price_per_set" >= (0)::numeric)),
    CONSTRAINT "rentals_student_count_check" CHECK (("student_count" >= 0))
);


ALTER TABLE "public"."rentals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."returns" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "distribution_id" "uuid" NOT NULL,
    "returned_sets" integer NOT NULL,
    "returned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "remarks" "text",
    "recorded_by" "uuid" NOT NULL,
    "client_transaction_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "returns_returned_sets_check" CHECK (("returned_sets" > 0))
);


ALTER TABLE "public"."returns" OWNER TO "postgres";


COMMENT ON TABLE "public"."returns" IS 'Multiple return transactions are allowed per distribution.';



CREATE TABLE IF NOT EXISTS "public"."role_permissions" (
    "role" "public"."app_role" NOT NULL,
    "permission_code" "text" NOT NULL,
    CONSTRAINT "role_permissions_permission_code_check" CHECK (("permission_code" ~ '^[a-z]+(\.[a-z_]+)+$'::"text"))
);


ALTER TABLE "public"."role_permissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_academic_years" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_id" "uuid" NOT NULL,
    "academic_year_id" "uuid" NOT NULL,
    "gown_classification" "public"."gown_classification" NOT NULL,
    "copied_from_id" "uuid",
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."school_academic_years" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_sections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_year_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid"
);


ALTER TABLE "public"."school_sections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_students" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_section_id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "gown_size" "text" NOT NULL,
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "school_students_full_name_nonempty" CHECK (("length"(TRIM(BOTH FROM "full_name")) > 0)),
    CONSTRAINT "school_students_gown_size_20_60_check" CHECK (("gown_size" ~ '^(2[0-9]|[3-5][0-9]|60)$'::"text")),
    CONSTRAINT "school_students_gown_size_nonempty" CHECK (("length"(TRIM(BOTH FROM "gown_size")) > 0))
);


ALTER TABLE "public"."school_students" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_years" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_id" "uuid" NOT NULL,
    "academic_year_id" "uuid" NOT NULL,
    "gown_classification" "text" DEFAULT 'ANY'::"text" NOT NULL,
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "graduation_level" "text" DEFAULT 'GRADE_12'::"text" NOT NULL,
    "rental_price" numeric(12,2),
    CONSTRAINT "school_years_gown_classification_check" CHECK (("gown_classification" = ANY (ARRAY['OLD'::"text", 'NEW'::"text", 'ANY'::"text"]))),
    CONSTRAINT "school_years_graduation_level_check" CHECK (("graduation_level" = ANY (ARRAY['KINDER'::"text", 'GRADE_6'::"text", 'GRADE_12'::"text"]))),
    CONSTRAINT "school_years_rental_price_nonnegative" CHECK ((("rental_price" IS NULL) OR ("rental_price" >= (0)::numeric)))
);


ALTER TABLE "public"."school_years" OWNER TO "postgres";


COMMENT ON COLUMN "public"."school_years"."rental_price" IS 'Rental price per student for this school in this academic year. Shared across same-name graduation-level entries by the application.';



CREATE TABLE IF NOT EXISTS "public"."schools" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "address" "text",
    "contact_person" "text",
    "contact_number" "text",
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "schools_name_check" CHECK ((("char_length"(TRIM(BOTH FROM "name")) >= 1) AND ("char_length"(TRIM(BOTH FROM "name")) <= 180)))
);


ALTER TABLE "public"."schools" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."sections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_academic_year_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "sections_name_check" CHECK ((("char_length"(TRIM(BOTH FROM "name")) >= 1) AND ("char_length"(TRIM(BOTH FROM "name")) <= 100)))
);


ALTER TABLE "public"."sections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."student_gown_size_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "student_id" "uuid" NOT NULL,
    "previous_size" "text",
    "new_size" "text" NOT NULL,
    "changed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "changed_by" "uuid"
);


ALTER TABLE "public"."student_gown_size_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."student_import_batches" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_section_id" "uuid" NOT NULL,
    "source_type" "text" NOT NULL,
    "total_rows" integer DEFAULT 0 NOT NULL,
    "imported_rows" integer DEFAULT 0 NOT NULL,
    "skipped_rows" integer DEFAULT 0 NOT NULL,
    "invalid_rows" integer DEFAULT 0 NOT NULL,
    "imported_by" "uuid",
    "imported_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "student_import_batches_imported_rows_check" CHECK (("imported_rows" >= 0)),
    CONSTRAINT "student_import_batches_invalid_rows_check" CHECK (("invalid_rows" >= 0)),
    CONSTRAINT "student_import_batches_skipped_rows_check" CHECK (("skipped_rows" >= 0)),
    CONSTRAINT "student_import_batches_source_type_check" CHECK (("source_type" = ANY (ARRAY['EXCEL'::"text", 'IMAGE'::"text"]))),
    CONSTRAINT "student_import_batches_total_rows_check" CHECK (("total_rows" >= 0))
);


ALTER TABLE "public"."student_import_batches" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."student_size_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "student_id" "uuid" NOT NULL,
    "previous_size" "text",
    "new_size" "text" NOT NULL,
    "changed_by" "uuid",
    "changed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reason" "text"
);


ALTER TABLE "public"."student_size_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."students" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_academic_year_id" "uuid" NOT NULL,
    "section_id" "uuid",
    "full_name" "text" NOT NULL,
    "gown_size" "text" NOT NULL,
    "import_batch_id" "uuid",
    "archived_at" timestamp with time zone,
    "archived_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "students_full_name_check" CHECK ((("char_length"(TRIM(BOTH FROM "full_name")) >= 2) AND ("char_length"(TRIM(BOTH FROM "full_name")) <= 180))),
    CONSTRAINT "students_gown_size_20_60_check" CHECK (("gown_size" ~ '^(2[0-9]|[3-5][0-9]|60)$'::"text")),
    CONSTRAINT "students_gown_size_check" CHECK ((("char_length"(TRIM(BOTH FROM "gown_size")) >= 1) AND ("char_length"(TRIM(BOTH FROM "gown_size")) <= 32)))
);


ALTER TABLE "public"."students" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_permission_overrides" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "permission_code" "text" NOT NULL,
    "is_granted" boolean NOT NULL,
    "set_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_permission_overrides_permission_code_check" CHECK (("permission_code" ~ '^[a-z]+(\.[a-z_]+)+$'::"text"))
);


ALTER TABLE "public"."user_permission_overrides" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_roles" (
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" DEFAULT 'staff'::"public"."app_role" NOT NULL,
    "assigned_by" "uuid",
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_roles" OWNER TO "postgres";


ALTER TABLE ONLY "public"."academic_years"
    ADD CONSTRAINT "academic_years_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."academic_years"
    ADD CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."activity_logs"
    ADD CONSTRAINT "activity_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_event_types"
    ADD CONSTRAINT "calendar_event_types_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."calendar_event_types"
    ADD CONSTRAINT "calendar_event_types_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_events"
    ADD CONSTRAINT "calendar_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."distributions"
    ADD CONSTRAINT "distributions_client_transaction_id_key" UNIQUE ("client_transaction_id");



ALTER TABLE ONLY "public"."distributions"
    ADD CONSTRAINT "distributions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expense_categories"
    ADD CONSTRAINT "expense_categories_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."expense_categories"
    ADD CONSTRAINT "expense_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_manufacturing_batch_id_key" UNIQUE ("manufacturing_batch_id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."import_batches"
    ADD CONSTRAINT "import_batches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory_items"
    ADD CONSTRAINT "inventory_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_client_transaction_id_key" UNIQUE ("client_transaction_id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."manufacturing_batches"
    ADD CONSTRAINT "manufacturing_batches_batch_code_key" UNIQUE ("batch_code");



ALTER TABLE ONLY "public"."manufacturing_batches"
    ADD CONSTRAINT "manufacturing_batches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payment_methods"
    ADD CONSTRAINT "payment_methods_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."payment_methods"
    ADD CONSTRAINT "payment_methods_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_client_transaction_id_key" UNIQUE ("client_transaction_id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."rental_packages"
    ADD CONSTRAINT "rental_packages_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."rental_packages"
    ADD CONSTRAINT "rental_packages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rental_prices"
    ADD CONSTRAINT "rental_prices_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rentals"
    ADD CONSTRAINT "rentals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."rentals"
    ADD CONSTRAINT "rentals_school_academic_year_id_rental_package_id_key" UNIQUE ("school_academic_year_id", "rental_package_id");



ALTER TABLE ONLY "public"."returns"
    ADD CONSTRAINT "returns_client_transaction_id_key" UNIQUE ("client_transaction_id");



ALTER TABLE ONLY "public"."returns"
    ADD CONSTRAINT "returns_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."role_permissions"
    ADD CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role", "permission_code");



ALTER TABLE ONLY "public"."school_academic_years"
    ADD CONSTRAINT "school_academic_years_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_academic_years"
    ADD CONSTRAINT "school_academic_years_school_id_academic_year_id_key" UNIQUE ("school_id", "academic_year_id");



ALTER TABLE ONLY "public"."school_sections"
    ADD CONSTRAINT "school_sections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_students"
    ADD CONSTRAINT "school_students_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_years"
    ADD CONSTRAINT "school_years_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."schools"
    ADD CONSTRAINT "schools_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sections"
    ADD CONSTRAINT "sections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."sections"
    ADD CONSTRAINT "sections_school_academic_year_id_name_key" UNIQUE ("school_academic_year_id", "name");



ALTER TABLE ONLY "public"."student_gown_size_history"
    ADD CONSTRAINT "student_gown_size_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."student_import_batches"
    ADD CONSTRAINT "student_import_batches_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."student_size_history"
    ADD CONSTRAINT "student_size_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."students"
    ADD CONSTRAINT "students_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_permission_overrides"
    ADD CONSTRAINT "user_permission_overrides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_permission_overrides"
    ADD CONSTRAINT "user_permission_overrides_user_id_permission_code_key" UNIQUE ("user_id", "permission_code");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id");



CREATE UNIQUE INDEX "academic_years_name_lower_unique" ON "public"."academic_years" USING "btree" ("lower"("name"));



CREATE UNIQUE INDEX "academic_years_one_current_idx" ON "public"."academic_years" USING "btree" ("is_current") WHERE "is_current";



CREATE UNIQUE INDEX "academic_years_single_current" ON "public"."academic_years" USING "btree" ("is_current") WHERE (("is_current" = true) AND ("archived_at" IS NULL));



CREATE UNIQUE INDEX "academic_years_year_unique" ON "public"."academic_years" USING "btree" ("year");



CREATE INDEX "activity_logs_actor_id_idx" ON "public"."activity_logs" USING "btree" ("actor_id");



CREATE INDEX "activity_logs_actor_idx" ON "public"."activity_logs" USING "btree" ("actor_id", "occurred_at" DESC);



CREATE INDEX "activity_logs_entity_idx" ON "public"."activity_logs" USING "btree" ("entity_type", "entity_id", "occurred_at" DESC);



CREATE INDEX "activity_logs_occurred_at_idx" ON "public"."activity_logs" USING "btree" ("occurred_at" DESC);



CREATE INDEX "distributions_rental_idx" ON "public"."distributions" USING "btree" ("rental_id");



CREATE INDEX "expenses_incurred_on_idx" ON "public"."expenses" USING "btree" ("incurred_on" DESC);



CREATE INDEX "idx_calendar_events_event_date" ON "public"."calendar_events" USING "btree" ("event_date");



CREATE UNIQUE INDEX "inventory_items_cap_identity_idx" ON "public"."inventory_items" USING "btree" ("item_type") WHERE ("item_type" = 'cap'::"public"."inventory_item_type");



CREATE UNIQUE INDEX "inventory_items_gown_identity_idx" ON "public"."inventory_items" USING "btree" ("item_type", "gown_size", "classification") WHERE ("item_type" = 'gown'::"public"."inventory_item_type");



CREATE INDEX "inventory_movements_distribution_idx" ON "public"."inventory_movements" USING "btree" ("distribution_id") WHERE ("distribution_id" IS NOT NULL);



CREATE INDEX "inventory_movements_inventory_item_occurred_idx" ON "public"."inventory_movements" USING "btree" ("inventory_item_id", "occurred_at" DESC);



CREATE INDEX "inventory_movements_item_idx" ON "public"."inventory_movements" USING "btree" ("inventory_item_id", "occurred_at" DESC);



CREATE INDEX "inventory_movements_return_idx" ON "public"."inventory_movements" USING "btree" ("return_id") WHERE ("return_id" IS NOT NULL);



CREATE INDEX "notifications_user_created_idx" ON "public"."notifications" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "notifications_user_unread_idx" ON "public"."notifications" USING "btree" ("user_id", "created_at" DESC) WHERE ("read_at" IS NULL);



CREATE INDEX "payments_rental_idx" ON "public"."payments" USING "btree" ("rental_id", "paid_at" DESC);



CREATE INDEX "payments_school_academic_year_idx" ON "public"."payments" USING "btree" ("school_academic_year_id", "paid_at" DESC);



CREATE UNIQUE INDEX "rental_prices_active_period_idx" ON "public"."rental_prices" USING "btree" ("school_academic_year_id", "rental_package_id", "effective_from");



CREATE INDEX "returns_distribution_idx" ON "public"."returns" USING "btree" ("distribution_id");



CREATE UNIQUE INDEX "school_sections_active_name_unique" ON "public"."school_sections" USING "btree" ("school_year_id", "lower"("name")) WHERE ("archived_at" IS NULL);



CREATE INDEX "school_sections_school_year_idx" ON "public"."school_sections" USING "btree" ("school_year_id");



CREATE UNIQUE INDEX "school_students_active_name_per_section" ON "public"."school_students" USING "btree" ("school_section_id", "lower"(TRIM(BOTH FROM "full_name"))) WHERE ("archived_at" IS NULL);



CREATE INDEX "school_students_section_idx" ON "public"."school_students" USING "btree" ("school_section_id", "lower"("full_name"));



CREATE INDEX "school_years_academic_year_idx" ON "public"."school_years" USING "btree" ("academic_year_id");



CREATE INDEX "school_years_school_idx" ON "public"."school_years" USING "btree" ("school_id");



CREATE UNIQUE INDEX "school_years_school_year_level_unique" ON "public"."school_years" USING "btree" ("school_id", "academic_year_id", "graduation_level");



CREATE INDEX "schools_archived_at_idx" ON "public"."schools" USING "btree" ("archived_at");



CREATE INDEX "schools_name_lower_idx" ON "public"."schools" USING "btree" ("lower"("name"));



CREATE INDEX "student_gown_size_history_student_idx" ON "public"."student_gown_size_history" USING "btree" ("student_id", "changed_at" DESC);



CREATE INDEX "student_import_batches_section_idx" ON "public"."student_import_batches" USING "btree" ("school_section_id", "imported_at" DESC);



CREATE INDEX "students_school_year_idx" ON "public"."students" USING "btree" ("school_academic_year_id") WHERE ("archived_at" IS NULL);



CREATE INDEX "students_section_idx" ON "public"."students" USING "btree" ("section_id") WHERE ("archived_at" IS NULL);



CREATE OR REPLACE TRIGGER "academic_years_set_created_by" BEFORE INSERT ON "public"."academic_years" FOR EACH ROW EXECUTE FUNCTION "public"."set_academic_setup_created_by"();



CREATE OR REPLACE TRIGGER "academic_years_updated_at" BEFORE UPDATE ON "public"."academic_years" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "audit_academic_years_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."academic_years" FOR EACH ROW EXECUTE FUNCTION "public"."capture_academic_setup_activity_log"();



CREATE OR REPLACE TRIGGER "audit_profiles_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."capture_activity_log"();



CREATE OR REPLACE TRIGGER "audit_school_sections_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."school_sections" FOR EACH ROW EXECUTE FUNCTION "public"."capture_academic_setup_activity_log"();



CREATE OR REPLACE TRIGGER "audit_school_years_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."school_years" FOR EACH ROW EXECUTE FUNCTION "public"."capture_academic_setup_activity_log"();



CREATE OR REPLACE TRIGGER "audit_schools_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."schools" FOR EACH ROW EXECUTE FUNCTION "public"."capture_academic_setup_activity_log"();



CREATE OR REPLACE TRIGGER "audit_user_permission_overrides_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."user_permission_overrides" FOR EACH ROW EXECUTE FUNCTION "public"."capture_activity_log"();



CREATE OR REPLACE TRIGGER "audit_user_roles_changes" AFTER INSERT OR DELETE OR UPDATE ON "public"."user_roles" FOR EACH ROW EXECUTE FUNCTION "public"."capture_activity_log"();



CREATE OR REPLACE TRIGGER "calendar_events_activity_log" AFTER INSERT OR UPDATE ON "public"."calendar_events" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "calendar_events_updated_at" BEFORE UPDATE ON "public"."calendar_events" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "distributions_activity_log" AFTER INSERT OR UPDATE ON "public"."distributions" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "expenses_activity_log" AFTER INSERT OR UPDATE ON "public"."expenses" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "inventory_items_activity_log" AFTER INSERT OR UPDATE ON "public"."inventory_items" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "inventory_items_updated_at" BEFORE UPDATE ON "public"."inventory_items" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "inventory_movements_activity_log" AFTER INSERT OR UPDATE ON "public"."inventory_movements" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "manufacturing_batches_activity_log" AFTER INSERT OR UPDATE ON "public"."manufacturing_batches" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "payments_activity_log" AFTER INSERT OR UPDATE ON "public"."payments" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "profiles_updated_at" BEFORE UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "rental_packages_updated_at" BEFORE UPDATE ON "public"."rental_packages" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "rental_prices_activity_log" AFTER INSERT OR UPDATE ON "public"."rental_prices" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "rental_prices_updated_at" BEFORE UPDATE ON "public"."rental_prices" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "rentals_activity_log" AFTER INSERT OR UPDATE ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "rentals_updated_at" BEFORE UPDATE ON "public"."rentals" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "returns_activity_log" AFTER INSERT OR UPDATE ON "public"."returns" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "returns_validate_quantity_trigger" BEFORE INSERT OR UPDATE OF "returned_sets", "distribution_id" ON "public"."returns" FOR EACH ROW EXECUTE FUNCTION "private"."validate_return_quantity"();



CREATE OR REPLACE TRIGGER "school_academic_years_activity_log" AFTER INSERT OR UPDATE ON "public"."school_academic_years" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "school_academic_years_updated_at" BEFORE UPDATE ON "public"."school_academic_years" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "school_sections_set_created_by" BEFORE INSERT ON "public"."school_sections" FOR EACH ROW EXECUTE FUNCTION "public"."set_academic_setup_created_by"();



CREATE OR REPLACE TRIGGER "school_students_activity_log" AFTER INSERT OR UPDATE ON "public"."school_students" FOR EACH ROW EXECUTE FUNCTION "public"."capture_school_student_activity_log"();



CREATE OR REPLACE TRIGGER "school_students_set_created_by" BEFORE INSERT OR UPDATE ON "public"."school_students" FOR EACH ROW EXECUTE FUNCTION "public"."set_school_student_created_by"();



CREATE OR REPLACE TRIGGER "school_years_set_created_by" BEFORE INSERT ON "public"."school_years" FOR EACH ROW EXECUTE FUNCTION "public"."set_academic_setup_created_by"();



CREATE OR REPLACE TRIGGER "school_years_sync_operational_link" AFTER INSERT OR UPDATE OF "school_id", "academic_year_id", "gown_classification", "archived_at", "archived_by" ON "public"."school_years" FOR EACH ROW EXECUTE FUNCTION "public"."sync_school_year_to_academic_year_link"();



CREATE OR REPLACE TRIGGER "schools_set_created_by" BEFORE INSERT ON "public"."schools" FOR EACH ROW EXECUTE FUNCTION "public"."set_academic_setup_created_by"();



CREATE OR REPLACE TRIGGER "schools_updated_at" BEFORE UPDATE ON "public"."schools" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "sections_activity_log" AFTER INSERT OR UPDATE ON "public"."sections" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "sections_updated_at" BEFORE UPDATE ON "public"."sections" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "students_activity_log" AFTER INSERT OR UPDATE ON "public"."students" FOR EACH ROW EXECUTE FUNCTION "private"."write_activity_log"();



CREATE OR REPLACE TRIGGER "students_size_history_trigger" AFTER UPDATE OF "gown_size" ON "public"."students" FOR EACH ROW EXECUTE FUNCTION "private"."capture_student_size_change"();



CREATE OR REPLACE TRIGGER "students_updated_at" BEFORE UPDATE ON "public"."students" FOR EACH ROW EXECUTE FUNCTION "private"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_guard_return_quantity_v1" BEFORE INSERT ON "public"."returns" FOR EACH ROW EXECUTE FUNCTION "public"."guard_return_quantity_v1"();



CREATE OR REPLACE TRIGGER "trg_guard_school_payment_v1" BEFORE INSERT ON "public"."payments" FOR EACH ROW EXECUTE FUNCTION "public"."guard_school_payment_v1"();



ALTER TABLE ONLY "public"."academic_years"
    ADD CONSTRAINT "academic_years_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."academic_years"
    ADD CONSTRAINT "academic_years_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."activity_logs"
    ADD CONSTRAINT "activity_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."calendar_event_types"
    ADD CONSTRAINT "calendar_event_types_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."calendar_events"
    ADD CONSTRAINT "calendar_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."calendar_events"
    ADD CONSTRAINT "calendar_events_event_type_id_fkey" FOREIGN KEY ("event_type_id") REFERENCES "public"."calendar_event_types"("id");



ALTER TABLE ONLY "public"."calendar_events"
    ADD CONSTRAINT "calendar_events_parent_event_id_fkey" FOREIGN KEY ("parent_event_id") REFERENCES "public"."calendar_events"("id");



ALTER TABLE ONLY "public"."calendar_events"
    ADD CONSTRAINT "calendar_events_school_academic_year_id_fkey" FOREIGN KEY ("school_academic_year_id") REFERENCES "public"."school_academic_years"("id");



ALTER TABLE ONLY "public"."distributions"
    ADD CONSTRAINT "distributions_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."distributions"
    ADD CONSTRAINT "distributions_rental_id_fkey" FOREIGN KEY ("rental_id") REFERENCES "public"."rentals"("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_expense_category_id_fkey" FOREIGN KEY ("expense_category_id") REFERENCES "public"."expense_categories"("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_manufacturing_batch_id_fkey" FOREIGN KEY ("manufacturing_batch_id") REFERENCES "public"."manufacturing_batches"("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "public"."payment_methods"("id");



ALTER TABLE ONLY "public"."expenses"
    ADD CONSTRAINT "expenses_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."import_batches"
    ADD CONSTRAINT "import_batches_imported_by_fkey" FOREIGN KEY ("imported_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."import_batches"
    ADD CONSTRAINT "import_batches_school_academic_year_id_fkey" FOREIGN KEY ("school_academic_year_id") REFERENCES "public"."school_academic_years"("id");



ALTER TABLE ONLY "public"."inventory_items"
    ADD CONSTRAINT "inventory_items_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_distribution_id_fkey" FOREIGN KEY ("distribution_id") REFERENCES "public"."distributions"("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_inventory_item_id_fkey" FOREIGN KEY ("inventory_item_id") REFERENCES "public"."inventory_items"("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."inventory_movements"
    ADD CONSTRAINT "inventory_movements_return_id_fkey" FOREIGN KEY ("return_id") REFERENCES "public"."returns"("id");



ALTER TABLE ONLY "public"."manufacturing_batches"
    ADD CONSTRAINT "manufacturing_batches_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."notifications"
    ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_payment_method_id_fkey" FOREIGN KEY ("payment_method_id") REFERENCES "public"."payment_methods"("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_rental_id_fkey" FOREIGN KEY ("rental_id") REFERENCES "public"."rentals"("id");



ALTER TABLE ONLY "public"."payments"
    ADD CONSTRAINT "payments_school_academic_year_id_fkey" FOREIGN KEY ("school_academic_year_id") REFERENCES "public"."school_academic_years"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."rental_prices"
    ADD CONSTRAINT "rental_prices_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."rental_prices"
    ADD CONSTRAINT "rental_prices_rental_package_id_fkey" FOREIGN KEY ("rental_package_id") REFERENCES "public"."rental_packages"("id");



ALTER TABLE ONLY "public"."rental_prices"
    ADD CONSTRAINT "rental_prices_school_academic_year_id_fkey" FOREIGN KEY ("school_academic_year_id") REFERENCES "public"."school_academic_years"("id");



ALTER TABLE ONLY "public"."rentals"
    ADD CONSTRAINT "rentals_rental_package_id_fkey" FOREIGN KEY ("rental_package_id") REFERENCES "public"."rental_packages"("id");



ALTER TABLE ONLY "public"."rentals"
    ADD CONSTRAINT "rentals_school_academic_year_id_fkey" FOREIGN KEY ("school_academic_year_id") REFERENCES "public"."school_academic_years"("id");



ALTER TABLE ONLY "public"."returns"
    ADD CONSTRAINT "returns_distribution_id_fkey" FOREIGN KEY ("distribution_id") REFERENCES "public"."distributions"("id");



ALTER TABLE ONLY "public"."returns"
    ADD CONSTRAINT "returns_recorded_by_fkey" FOREIGN KEY ("recorded_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."school_academic_years"
    ADD CONSTRAINT "school_academic_years_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id");



ALTER TABLE ONLY "public"."school_academic_years"
    ADD CONSTRAINT "school_academic_years_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."school_academic_years"
    ADD CONSTRAINT "school_academic_years_copied_from_id_fkey" FOREIGN KEY ("copied_from_id") REFERENCES "public"."school_academic_years"("id");



ALTER TABLE ONLY "public"."school_academic_years"
    ADD CONSTRAINT "school_academic_years_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id");



ALTER TABLE ONLY "public"."school_sections"
    ADD CONSTRAINT "school_sections_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_sections"
    ADD CONSTRAINT "school_sections_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_sections"
    ADD CONSTRAINT "school_sections_school_year_id_fkey" FOREIGN KEY ("school_year_id") REFERENCES "public"."school_years"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."school_students"
    ADD CONSTRAINT "school_students_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_students"
    ADD CONSTRAINT "school_students_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_students"
    ADD CONSTRAINT "school_students_school_section_id_fkey" FOREIGN KEY ("school_section_id") REFERENCES "public"."school_sections"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."school_years"
    ADD CONSTRAINT "school_years_academic_year_id_fkey" FOREIGN KEY ("academic_year_id") REFERENCES "public"."academic_years"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."school_years"
    ADD CONSTRAINT "school_years_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_years"
    ADD CONSTRAINT "school_years_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_years"
    ADD CONSTRAINT "school_years_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."schools"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."schools"
    ADD CONSTRAINT "schools_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."sections"
    ADD CONSTRAINT "sections_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."sections"
    ADD CONSTRAINT "sections_school_academic_year_id_fkey" FOREIGN KEY ("school_academic_year_id") REFERENCES "public"."school_academic_years"("id");



ALTER TABLE ONLY "public"."student_gown_size_history"
    ADD CONSTRAINT "student_gown_size_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."student_gown_size_history"
    ADD CONSTRAINT "student_gown_size_history_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."school_students"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."student_import_batches"
    ADD CONSTRAINT "student_import_batches_imported_by_fkey" FOREIGN KEY ("imported_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."student_import_batches"
    ADD CONSTRAINT "student_import_batches_school_section_id_fkey" FOREIGN KEY ("school_section_id") REFERENCES "public"."school_sections"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."student_size_history"
    ADD CONSTRAINT "student_size_history_changed_by_fkey" FOREIGN KEY ("changed_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."student_size_history"
    ADD CONSTRAINT "student_size_history_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."students"
    ADD CONSTRAINT "students_archived_by_fkey" FOREIGN KEY ("archived_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."students"
    ADD CONSTRAINT "students_import_batch_fk" FOREIGN KEY ("import_batch_id") REFERENCES "public"."import_batches"("id");



ALTER TABLE ONLY "public"."students"
    ADD CONSTRAINT "students_school_academic_year_id_fkey" FOREIGN KEY ("school_academic_year_id") REFERENCES "public"."school_academic_years"("id");



ALTER TABLE ONLY "public"."students"
    ADD CONSTRAINT "students_section_id_fkey" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id");



ALTER TABLE ONLY "public"."user_permission_overrides"
    ADD CONSTRAINT "user_permission_overrides_set_by_fkey" FOREIGN KEY ("set_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."user_permission_overrides"
    ADD CONSTRAINT "user_permission_overrides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "public"."profiles"("id");



ALTER TABLE ONLY "public"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



CREATE POLICY "Users with audit permission can read activity logs" ON "public"."activity_logs" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."profiles" "p"
     JOIN "public"."user_roles" "ur" ON (("ur"."user_id" = "p"."id")))
  WHERE (("p"."id" = "auth"."uid"()) AND ("p"."is_active" = true) AND (("ur"."role" = 'super_admin'::"public"."app_role") OR (COALESCE(( SELECT "upo"."is_granted"
           FROM "public"."user_permission_overrides" "upo"
          WHERE (("upo"."user_id" = "auth"."uid"()) AND ("upo"."permission_code" = 'audit.read'::"text"))
         LIMIT 1), (EXISTS ( SELECT 1
           FROM "public"."role_permissions" "rp"
          WHERE (("rp"."role" = "ur"."role") AND ("rp"."permission_code" = 'audit.read'::"text"))))) = true))))));



ALTER TABLE "public"."academic_years" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "academic_years_insert" ON "public"."academic_years" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "academic_years_operations_insert" ON "public"."academic_years" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "academic_years_operations_read" ON "public"."academic_years" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "academic_years_operations_update" ON "public"."academic_years" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "academic_years_read" ON "public"."academic_years" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "academic_years_update" ON "public"."academic_years" FOR UPDATE TO "authenticated" USING (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."activity_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "activity_logs_audit_read" ON "public"."activity_logs" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('audit.read'::"text") AS "has_permission"));



ALTER TABLE "public"."calendar_event_types" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "calendar_event_types_operations_insert" ON "public"."calendar_event_types" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "calendar_event_types_operations_read" ON "public"."calendar_event_types" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "calendar_event_types_operations_update" ON "public"."calendar_event_types" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."calendar_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "calendar_events_calendar_manage_insert" ON "public"."calendar_events" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('calendar.manage'::"text") AS "has_permission"));



CREATE POLICY "calendar_events_calendar_manage_update" ON "public"."calendar_events" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('calendar.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('calendar.manage'::"text") AS "has_permission"));



CREATE POLICY "calendar_events_operations_read" ON "public"."calendar_events" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



ALTER TABLE "public"."distributions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "distributions_operations_insert" ON "public"."distributions" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "distributions_operations_read" ON "public"."distributions" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "distributions_operations_update" ON "public"."distributions" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "distributions_v1_read" ON "public"."distributions" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."expense_categories" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expense_categories_finance_insert" ON "public"."expense_categories" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



CREATE POLICY "expense_categories_finance_read" ON "public"."expense_categories" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('finance.read'::"text") AS "has_permission"));



CREATE POLICY "expense_categories_finance_update" ON "public"."expense_categories" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."expenses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "expenses_finance_insert" ON "public"."expenses" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



CREATE POLICY "expenses_finance_read" ON "public"."expenses" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('finance.read'::"text") AS "has_permission"));



CREATE POLICY "expenses_finance_update" ON "public"."expenses" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."import_batches" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "import_batches_operations_insert" ON "public"."import_batches" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "import_batches_operations_read" ON "public"."import_batches" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "import_batches_operations_update" ON "public"."import_batches" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."inventory_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "inventory_items_operations_insert" ON "public"."inventory_items" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "inventory_items_operations_read" ON "public"."inventory_items" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "inventory_items_operations_update" ON "public"."inventory_items" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "inventory_items_v1_insert" ON "public"."inventory_items" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "inventory_items_v1_read" ON "public"."inventory_items" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "inventory_items_v1_update" ON "public"."inventory_items" FOR UPDATE TO "authenticated" USING (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."inventory_movements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "inventory_movements_operations_insert" ON "public"."inventory_movements" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "inventory_movements_operations_read" ON "public"."inventory_movements" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "inventory_movements_operations_update" ON "public"."inventory_movements" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "inventory_movements_v1_read" ON "public"."inventory_movements" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."manufacturing_batches" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "manufacturing_batches_finance_insert" ON "public"."manufacturing_batches" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



CREATE POLICY "manufacturing_batches_finance_read" ON "public"."manufacturing_batches" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('finance.read'::"text") AS "has_permission"));



CREATE POLICY "manufacturing_batches_finance_update" ON "public"."manufacturing_batches" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."notifications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "notifications_select_own" ON "public"."notifications" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "notifications_update_own" ON "public"."notifications" FOR UPDATE TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."payment_methods" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "payment_methods_finance_insert" ON "public"."payment_methods" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



CREATE POLICY "payment_methods_finance_read" ON "public"."payment_methods" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('finance.read'::"text") AS "has_permission"));



CREATE POLICY "payment_methods_finance_update" ON "public"."payment_methods" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."payments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "payments_finance_insert" ON "public"."payments" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



CREATE POLICY "payments_finance_read" ON "public"."payments" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('finance.read'::"text") AS "has_permission"));



CREATE POLICY "payments_finance_update" ON "public"."payments" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('finance.manage'::"text") AS "has_permission"));



CREATE POLICY "permission_overrides_user_manager" ON "public"."user_permission_overrides" TO "authenticated" USING (( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission"));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_self_or_user_manager_select" ON "public"."profiles" FOR SELECT TO "authenticated" USING (((( SELECT "auth"."uid"() AS "uid") = "id") OR ( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission")));



CREATE POLICY "profiles_self_or_user_manager_update" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (((( SELECT "auth"."uid"() AS "uid") = "id") OR ( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission"))) WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "id") OR ( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission")));



ALTER TABLE "public"."rental_packages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "rental_packages_operations_insert" ON "public"."rental_packages" FOR INSERT TO "authenticated" WITH CHECK (("private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "rental_packages_operations_read" ON "public"."rental_packages" FOR SELECT TO "authenticated" USING (("private"."has_permission"('operations.read'::"text") OR "private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "rental_packages_operations_update" ON "public"."rental_packages" FOR UPDATE TO "authenticated" USING (("private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."rental_prices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "rental_prices_operations_insert" ON "public"."rental_prices" FOR INSERT TO "authenticated" WITH CHECK (("private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "rental_prices_operations_read" ON "public"."rental_prices" FOR SELECT TO "authenticated" USING (("private"."has_permission"('operations.read'::"text") OR "private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "rental_prices_operations_update" ON "public"."rental_prices" FOR UPDATE TO "authenticated" USING (("private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."rentals" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "rentals_operations_insert" ON "public"."rentals" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "rentals_operations_read" ON "public"."rentals" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "rentals_operations_update" ON "public"."rentals" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."returns" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "returns_operations_insert" ON "public"."returns" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "returns_operations_read" ON "public"."returns" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "returns_operations_update" ON "public"."returns" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "returns_v1_read" ON "public"."returns" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."role_permissions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "role_permissions_user_manager_read" ON "public"."role_permissions" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission"));



ALTER TABLE "public"."school_academic_years" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "school_academic_years_operations_insert" ON "public"."school_academic_years" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "school_academic_years_operations_read" ON "public"."school_academic_years" FOR SELECT TO "authenticated" USING (("private"."has_permission"('operations.read'::"text") OR "private"."has_permission"('operations.manage'::"text") OR "private"."has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "school_academic_years_operations_update" ON "public"."school_academic_years" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."school_sections" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "school_sections_insert" ON "public"."school_sections" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "school_sections_read" ON "public"."school_sections" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "school_sections_update" ON "public"."school_sections" FOR UPDATE TO "authenticated" USING (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."school_students" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "school_students_insert" ON "public"."school_students" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "school_students_read" ON "public"."school_students" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "school_students_update" ON "public"."school_students" FOR UPDATE TO "authenticated" USING (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."school_years" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "school_years_insert" ON "public"."school_years" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "school_years_read" ON "public"."school_years" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "school_years_update" ON "public"."school_years" FOR UPDATE TO "authenticated" USING (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."schools" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "schools_insert" ON "public"."schools" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "schools_operations_insert" ON "public"."schools" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "schools_operations_read" ON "public"."schools" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "schools_operations_update" ON "public"."schools" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "schools_read" ON "public"."schools" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "schools_update" ON "public"."schools" FOR UPDATE TO "authenticated" USING (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text"))) WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."sections" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "sections_operations_insert" ON "public"."sections" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "sections_operations_read" ON "public"."sections" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "sections_operations_update" ON "public"."sections" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."student_gown_size_history" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "student_gown_size_history_insert" ON "public"."student_gown_size_history" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "student_gown_size_history_read" ON "public"."student_gown_size_history" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."student_import_batches" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "student_import_batches_insert" ON "public"."student_import_batches" FOR INSERT TO "authenticated" WITH CHECK (("public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



CREATE POLICY "student_import_batches_read" ON "public"."student_import_batches" FOR SELECT TO "authenticated" USING (("public"."current_user_has_permission"('operations.read'::"text") OR "public"."current_user_has_permission"('operations.manage'::"text") OR "public"."current_user_has_permission"('system.manage_configuration'::"text")));



ALTER TABLE "public"."student_size_history" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "student_size_history_operations_insert" ON "public"."student_size_history" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "student_size_history_operations_read" ON "public"."student_size_history" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "student_size_history_operations_update" ON "public"."student_size_history" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."students" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "students_operations_insert" ON "public"."students" FOR INSERT TO "authenticated" WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



CREATE POLICY "students_operations_read" ON "public"."students" FOR SELECT TO "authenticated" USING (( SELECT "private"."has_permission"('operations.read'::"text") AS "has_permission"));



CREATE POLICY "students_operations_update" ON "public"."students" FOR UPDATE TO "authenticated" USING (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('operations.manage'::"text") AS "has_permission"));



ALTER TABLE "public"."user_permission_overrides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_roles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_roles_self_or_user_manager_select" ON "public"."user_roles" FOR SELECT TO "authenticated" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") OR ( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission")));



CREATE POLICY "user_roles_user_manager_write" ON "public"."user_roles" TO "authenticated" USING (( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission")) WITH CHECK (( SELECT "private"."has_permission"('system.manage_users'::"text") AS "has_permission"));



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."capture_academic_setup_activity_log"() TO "anon";
GRANT ALL ON FUNCTION "public"."capture_academic_setup_activity_log"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."capture_academic_setup_activity_log"() TO "service_role";



GRANT ALL ON FUNCTION "public"."capture_activity_log"() TO "anon";
GRANT ALL ON FUNCTION "public"."capture_activity_log"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."capture_activity_log"() TO "service_role";



GRANT ALL ON FUNCTION "public"."capture_school_student_activity_log"() TO "anon";
GRANT ALL ON FUNCTION "public"."capture_school_student_activity_log"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."capture_school_student_activity_log"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_academic_year_with_copy"("p_year" integer, "p_copy_from_year_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_academic_year_with_copy"("p_year" integer, "p_copy_from_year_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."create_academic_year_with_copy"("p_year" integer, "p_copy_from_year_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_academic_year_with_copy"("p_year" integer, "p_copy_from_year_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."create_academic_year_with_copy"("p_name" "text", "p_start_date" "date", "p_end_date" "date", "p_copy_from_year_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."create_academic_year_with_copy"("p_name" "text", "p_start_date" "date", "p_end_date" "date", "p_copy_from_year_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_academic_year_with_copy"("p_name" "text", "p_start_date" "date", "p_end_date" "date", "p_copy_from_year_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."create_manufacturing_batch_with_expense_v1"("p_batch_code" "text", "p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_quantity" integer, "p_unit_cost" numeric, "p_manufactured_on" "date", "p_notes" "text", "p_expense_category_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."create_manufacturing_batch_with_expense_v1"("p_batch_code" "text", "p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_quantity" integer, "p_unit_cost" numeric, "p_manufactured_on" "date", "p_notes" "text", "p_expense_category_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_manufacturing_batch_with_expense_v1"("p_batch_code" "text", "p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_quantity" integer, "p_unit_cost" numeric, "p_manufactured_on" "date", "p_notes" "text", "p_expense_category_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."current_user_has_permission"("requested_permission" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."current_user_has_permission"("requested_permission" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_user_has_permission"("requested_permission" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."guard_return_quantity_v1"() TO "anon";
GRANT ALL ON FUNCTION "public"."guard_return_quantity_v1"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."guard_return_quantity_v1"() TO "service_role";



GRANT ALL ON FUNCTION "public"."guard_school_payment_v1"() TO "anon";
GRANT ALL ON FUNCTION "public"."guard_school_payment_v1"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."guard_school_payment_v1"() TO "service_role";



GRANT ALL ON FUNCTION "public"."inventory_add_stock"("p_item_id" "uuid", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."inventory_add_stock"("p_item_id" "uuid", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."inventory_add_stock"("p_item_id" "uuid", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."inventory_adjust_stock"("p_item_id" "uuid", "p_quantity_delta" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."inventory_adjust_stock"("p_item_id" "uuid", "p_quantity_delta" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."inventory_adjust_stock"("p_item_id" "uuid", "p_quantity_delta" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."inventory_create_distribution"("p_rental_id" "uuid", "p_total_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."inventory_create_distribution"("p_rental_id" "uuid", "p_total_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."inventory_create_distribution"("p_rental_id" "uuid", "p_total_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."inventory_create_item"("p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_initial_quantity" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."inventory_create_item"("p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_initial_quantity" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."inventory_create_item"("p_item_type" "text", "p_gown_size" "text", "p_classification" "text", "p_initial_quantity" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."inventory_create_return"("p_distribution_id" "uuid", "p_returned_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."inventory_create_return"("p_distribution_id" "uuid", "p_returned_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."inventory_create_return"("p_distribution_id" "uuid", "p_returned_sets" integer, "p_items" "jsonb", "p_remarks" "text", "p_client_transaction_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."inventory_inspect_return"("p_return_id" "uuid", "p_items" "jsonb", "p_remarks" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."inventory_inspect_return"("p_return_id" "uuid", "p_items" "jsonb", "p_remarks" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."inventory_inspect_return"("p_return_id" "uuid", "p_items" "jsonb", "p_remarks" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."inventory_update_condition"("p_item_id" "uuid", "p_from_condition" "text", "p_to_condition" "text", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."inventory_update_condition"("p_item_id" "uuid", "p_from_condition" "text", "p_to_condition" "text", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."inventory_update_condition"("p_item_id" "uuid", "p_from_condition" "text", "p_to_condition" "text", "p_quantity" integer, "p_remarks" "text", "p_client_transaction_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_academic_setup_created_by"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_academic_setup_created_by"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_academic_setup_created_by"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_current_academic_year"("p_year_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."set_current_academic_year"("p_year_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_current_academic_year"("p_year_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_school_student_created_by"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_school_student_created_by"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_school_student_created_by"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_school_year_to_academic_year_link"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_school_year_to_academic_year_link"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_school_year_to_academic_year_link"() TO "service_role";



GRANT ALL ON TABLE "public"."academic_years" TO "anon";
GRANT ALL ON TABLE "public"."academic_years" TO "authenticated";
GRANT ALL ON TABLE "public"."academic_years" TO "service_role";



GRANT ALL ON TABLE "public"."activity_logs" TO "anon";
GRANT ALL ON TABLE "public"."activity_logs" TO "authenticated";
GRANT ALL ON TABLE "public"."activity_logs" TO "service_role";



GRANT ALL ON SEQUENCE "public"."activity_logs_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."activity_logs_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."activity_logs_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_event_types" TO "anon";
GRANT ALL ON TABLE "public"."calendar_event_types" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_event_types" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_events" TO "anon";
GRANT ALL ON TABLE "public"."calendar_events" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_events" TO "service_role";



GRANT ALL ON TABLE "public"."distributions" TO "anon";
GRANT ALL ON TABLE "public"."distributions" TO "authenticated";
GRANT ALL ON TABLE "public"."distributions" TO "service_role";



GRANT ALL ON TABLE "public"."expense_categories" TO "anon";
GRANT ALL ON TABLE "public"."expense_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."expense_categories" TO "service_role";



GRANT ALL ON TABLE "public"."expenses" TO "anon";
GRANT ALL ON TABLE "public"."expenses" TO "authenticated";
GRANT ALL ON TABLE "public"."expenses" TO "service_role";



GRANT ALL ON TABLE "public"."import_batches" TO "anon";
GRANT ALL ON TABLE "public"."import_batches" TO "authenticated";
GRANT ALL ON TABLE "public"."import_batches" TO "service_role";



GRANT ALL ON TABLE "public"."inventory_items" TO "anon";
GRANT ALL ON TABLE "public"."inventory_items" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_items" TO "service_role";



GRANT ALL ON TABLE "public"."inventory_movements" TO "anon";
GRANT ALL ON TABLE "public"."inventory_movements" TO "authenticated";
GRANT ALL ON TABLE "public"."inventory_movements" TO "service_role";



GRANT ALL ON TABLE "public"."manufacturing_batches" TO "anon";
GRANT ALL ON TABLE "public"."manufacturing_batches" TO "authenticated";
GRANT ALL ON TABLE "public"."manufacturing_batches" TO "service_role";



GRANT ALL ON TABLE "public"."notifications" TO "anon";
GRANT ALL ON TABLE "public"."notifications" TO "authenticated";
GRANT ALL ON TABLE "public"."notifications" TO "service_role";



GRANT ALL ON TABLE "public"."payment_methods" TO "anon";
GRANT ALL ON TABLE "public"."payment_methods" TO "authenticated";
GRANT ALL ON TABLE "public"."payment_methods" TO "service_role";



GRANT ALL ON TABLE "public"."payments" TO "anon";
GRANT ALL ON TABLE "public"."payments" TO "authenticated";
GRANT ALL ON TABLE "public"."payments" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."rental_packages" TO "anon";
GRANT ALL ON TABLE "public"."rental_packages" TO "authenticated";
GRANT ALL ON TABLE "public"."rental_packages" TO "service_role";



GRANT ALL ON TABLE "public"."rental_prices" TO "anon";
GRANT ALL ON TABLE "public"."rental_prices" TO "authenticated";
GRANT ALL ON TABLE "public"."rental_prices" TO "service_role";



GRANT ALL ON TABLE "public"."rentals" TO "anon";
GRANT ALL ON TABLE "public"."rentals" TO "authenticated";
GRANT ALL ON TABLE "public"."rentals" TO "service_role";



GRANT ALL ON TABLE "public"."returns" TO "anon";
GRANT ALL ON TABLE "public"."returns" TO "authenticated";
GRANT ALL ON TABLE "public"."returns" TO "service_role";



GRANT ALL ON TABLE "public"."role_permissions" TO "anon";
GRANT ALL ON TABLE "public"."role_permissions" TO "authenticated";
GRANT ALL ON TABLE "public"."role_permissions" TO "service_role";



GRANT ALL ON TABLE "public"."school_academic_years" TO "anon";
GRANT ALL ON TABLE "public"."school_academic_years" TO "authenticated";
GRANT ALL ON TABLE "public"."school_academic_years" TO "service_role";



GRANT ALL ON TABLE "public"."school_sections" TO "anon";
GRANT ALL ON TABLE "public"."school_sections" TO "authenticated";
GRANT ALL ON TABLE "public"."school_sections" TO "service_role";



GRANT ALL ON TABLE "public"."school_students" TO "anon";
GRANT ALL ON TABLE "public"."school_students" TO "authenticated";
GRANT ALL ON TABLE "public"."school_students" TO "service_role";



GRANT ALL ON TABLE "public"."school_years" TO "anon";
GRANT ALL ON TABLE "public"."school_years" TO "authenticated";
GRANT ALL ON TABLE "public"."school_years" TO "service_role";



GRANT ALL ON TABLE "public"."schools" TO "anon";
GRANT ALL ON TABLE "public"."schools" TO "authenticated";
GRANT ALL ON TABLE "public"."schools" TO "service_role";



GRANT ALL ON TABLE "public"."sections" TO "anon";
GRANT ALL ON TABLE "public"."sections" TO "authenticated";
GRANT ALL ON TABLE "public"."sections" TO "service_role";



GRANT ALL ON TABLE "public"."student_gown_size_history" TO "anon";
GRANT ALL ON TABLE "public"."student_gown_size_history" TO "authenticated";
GRANT ALL ON TABLE "public"."student_gown_size_history" TO "service_role";



GRANT ALL ON TABLE "public"."student_import_batches" TO "anon";
GRANT ALL ON TABLE "public"."student_import_batches" TO "authenticated";
GRANT ALL ON TABLE "public"."student_import_batches" TO "service_role";



GRANT ALL ON TABLE "public"."student_size_history" TO "anon";
GRANT ALL ON TABLE "public"."student_size_history" TO "authenticated";
GRANT ALL ON TABLE "public"."student_size_history" TO "service_role";



GRANT ALL ON TABLE "public"."students" TO "anon";
GRANT ALL ON TABLE "public"."students" TO "authenticated";
GRANT ALL ON TABLE "public"."students" TO "service_role";



GRANT ALL ON TABLE "public"."user_permission_overrides" TO "anon";
GRANT ALL ON TABLE "public"."user_permission_overrides" TO "authenticated";
GRANT ALL ON TABLE "public"."user_permission_overrides" TO "service_role";



GRANT ALL ON TABLE "public"."user_roles" TO "anon";
GRANT ALL ON TABLE "public"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_roles" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







