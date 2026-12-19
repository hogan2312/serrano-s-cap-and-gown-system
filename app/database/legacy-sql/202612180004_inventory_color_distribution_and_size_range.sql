-- SCAG: Black/White inventory integration and gown sizes 10–70.
-- Safe to run after the inventory color columns/indexes have been added.
-- Existing stock quantities and historical transactions are not rewritten.

BEGIN;

-- Enforce the expanded size range for student records.
ALTER TABLE public.school_students
  DROP CONSTRAINT IF EXISTS school_students_gown_size_10_70_check;
ALTER TABLE public.school_students
  ADD CONSTRAINT school_students_gown_size_10_70_check
  CHECK (
    gown_size ~ '^[0-9]+$'
    AND gown_size::numeric BETWEEN 10 AND 70
  ) NOT VALID;
ALTER TABLE public.school_students
  VALIDATE CONSTRAINT school_students_gown_size_10_70_check;

-- Keep the legacy students table consistent if it is still used by any workflow.
DO $$
BEGIN
  IF to_regclass('public.students') IS NOT NULL THEN
    ALTER TABLE public.students
      DROP CONSTRAINT IF EXISTS students_gown_size_10_70_check;
    ALTER TABLE public.students
      ADD CONSTRAINT students_gown_size_10_70_check
      CHECK (
        gown_size ~ '^[0-9]+$'
        AND gown_size::numeric BETWEEN 10 AND 70
      ) NOT VALID;
    ALTER TABLE public.students
      VALIDATE CONSTRAINT students_gown_size_10_70_check;
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.inventory_create_item(
  text, text, text, integer, text
);
-- Color-aware inventory item creation. Keep the existing 4-argument function
-- for backwards compatibility; the frontend uses this 5-argument overload.
CREATE OR REPLACE FUNCTION public.inventory_create_item(
  p_item_type text,
  p_gown_size text,
  p_classification text,
  p_gown_color text,
  p_initial_quantity integer
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_item_id uuid;
  v_enum_label text;
  v_color text := upper(trim(coalesce(p_gown_color, 'BLACK')));
  v_qty integer := coalesce(p_initial_quantity, 0);
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF NOT (
    public.current_user_has_permission('operations.manage')
    OR public.current_user_has_permission('system.manage_configuration')
  ) THEN
    RAISE EXCEPTION 'You do not have permission to manage inventory';
  END IF;
  IF v_qty < 0 THEN RAISE EXCEPTION 'Initial quantity cannot be negative'; END IF;
  IF v_color NOT IN ('BLACK', 'WHITE') THEN
    RAISE EXCEPTION 'Color must be BLACK or WHITE';
  END IF;

  IF lower(p_item_type) = 'gown' THEN
    IF nullif(trim(coalesce(p_gown_size, '')), '') IS NULL
       OR trim(p_gown_size) !~ '^[0-9]+$'
       OR trim(p_gown_size)::numeric NOT BETWEEN 10 AND 70 THEN
      RAISE EXCEPTION 'Gown size must be a whole number from 10 to 70';
    END IF;

    SELECT e.enumlabel INTO v_enum_label
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE n.nspname = 'public'
      AND t.typname = 'gown_classification'
      AND lower(e.enumlabel) = lower(trim(coalesce(p_classification, '')))
    LIMIT 1;
    IF v_enum_label IS NULL THEN
      RAISE EXCEPTION 'Unsupported gown classification: %', p_classification;
    END IF;

    INSERT INTO public.inventory_items (
      item_type, gown_size, classification, gown_color,
      total_quantity, available_quantity, rented_quantity,
      awaiting_inspection_quantity, damaged_quantity, needs_repair_quantity
    ) VALUES (
      'gown'::public.inventory_item_type,
      trim(p_gown_size),
      v_enum_label::public.gown_classification,
      v_color,
      v_qty, v_qty, 0, 0, 0, 0
    ) RETURNING id INTO v_item_id;

  ELSIF lower(p_item_type) = 'cap' THEN
    INSERT INTO public.inventory_items (
      item_type, gown_size, classification, gown_color,
      total_quantity, available_quantity, rented_quantity,
      awaiting_inspection_quantity, damaged_quantity, needs_repair_quantity
    ) VALUES (
      'cap'::public.inventory_item_type,
      NULL, NULL, v_color,
      v_qty, v_qty, 0, 0, 0, 0
    ) RETURNING id INTO v_item_id;
  ELSE
    RAISE EXCEPTION 'Item type must be gown or cap';
  END IF;

  IF v_qty > 0 THEN
    INSERT INTO public.inventory_movements (
      inventory_item_id, movement_type, quantity, quantity_delta,
      remarks, recorded_by, client_transaction_id
    ) VALUES (
      v_item_id, 'stock_add', v_qty, v_qty,
      'Initial physical stock', v_user, gen_random_uuid()
    );
  END IF;
  RETURN v_item_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.inventory_create_item(text, text, text, text, integer)
  TO authenticated;

-- Distributions are inventory transactions. The selected item must match the
-- school's assigned color and, for gowns, OLD/NEW classification (or ANY).
CREATE OR REPLACE FUNCTION public.inventory_create_distribution(
  p_rental_id uuid,
  p_total_sets integer,
  p_items jsonb,
  p_remarks text DEFAULT NULL,
  p_client_transaction_id uuid DEFAULT gen_random_uuid()
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_distribution uuid;
  v_line jsonb;
  v_item_id uuid;
  v_qty integer;
  v_item public.inventory_items%ROWTYPE;
  v_school_color text;
  v_school_classification text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (
    public.current_user_has_permission('operations.manage')
    OR public.current_user_has_permission('system.manage_configuration')
  ) THEN RAISE EXCEPTION 'You do not have permission to manage inventory'; END IF;
  IF p_total_sets IS NULL OR p_total_sets <= 0 THEN
    RAISE EXCEPTION 'Distributed sets must be greater than zero';
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one inventory item';
  END IF;

  SELECT upper(coalesce(sy.gown_color, say.gown_color, 'BLACK')),
         upper(coalesce(sy.gown_classification::text, say.gown_classification::text, 'ANY'))
    INTO v_school_color, v_school_classification
  FROM public.rentals r
  JOIN public.school_academic_years say ON say.id = r.school_academic_year_id
  LEFT JOIN LATERAL (
    SELECT y.gown_color, y.gown_classification
    FROM public.school_years y
    WHERE y.school_id = say.school_id
      AND y.academic_year_id = say.academic_year_id
      AND y.archived_at IS NULL
    ORDER BY y.created_at DESC
    LIMIT 1
  ) sy ON true
  WHERE r.id = p_rental_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Rental record or linked school year not found'; END IF;
  IF v_school_color NOT IN ('BLACK', 'WHITE') THEN
    RAISE EXCEPTION 'The school has an invalid gown color assignment';
  END IF;

  INSERT INTO public.distributions (
    rental_id, total_sets, remarks, recorded_by, client_transaction_id
  ) VALUES (
    p_rental_id, p_total_sets, p_remarks, v_user, p_client_transaction_id
  ) RETURNING id INTO v_distribution;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    v_item_id := (v_line->>'inventory_item_id')::uuid;
    v_qty := (v_line->>'quantity')::integer;
    IF v_item_id IS NULL OR v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Each distributed item needs a valid item and positive whole-number quantity';
    END IF;

    SELECT * INTO v_item
    FROM public.inventory_items
    WHERE id = v_item_id AND archived_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'An inventory item was not found or is archived'; END IF;
    IF upper(coalesce(v_item.gown_color, '')) <> v_school_color THEN
      RAISE EXCEPTION 'Selected inventory color does not match the school color assignment';
    END IF;
    IF v_item.item_type = 'gown'::public.inventory_item_type
       AND v_school_classification <> 'ANY'
       AND upper(v_item.classification::text) <> v_school_classification THEN
      RAISE EXCEPTION 'Selected gown classification does not match the school assignment';
    END IF;
    IF v_item.available_quantity < v_qty THEN
      RAISE EXCEPTION 'Insufficient available stock for %', v_item.gown_color || ' ' || v_item.item_type::text;
    END IF;

    UPDATE public.inventory_items
    SET available_quantity = available_quantity - v_qty,
        rented_quantity = rented_quantity + v_qty,
        updated_at = now()
    WHERE id = v_item_id;

    INSERT INTO public.inventory_movements (
      inventory_item_id, movement_type, quantity, quantity_delta,
      distribution_id, remarks, recorded_by
    ) VALUES (
      v_item_id, 'distribution', v_qty, -v_qty,
      v_distribution, p_remarks, v_user
    );
  END LOOP;
  RETURN v_distribution;
END;
$$;

GRANT EXECUTE ON FUNCTION public.inventory_create_distribution(uuid, integer, jsonb, text, uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.inventory_create_return(uuid, integer, jsonb, text, uuid)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.inventory_inspect_return(uuid, jsonb, text)
  TO authenticated;

COMMIT;

-- inventory_create_return() and inventory_inspect_return() are already present
-- in the supplied SCAG schema snapshot. The frontend calls inventory_create_return
-- so returned quantities are moved to awaiting_inspection_quantity; inspection
-- then releases good units or records damaged units against the same item id.
