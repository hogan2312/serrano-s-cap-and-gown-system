-- SCAG Inventory UI alignment:
-- * No movement-history screen (movement rows remain as an internal audit trail).
-- * No low-stock threshold.
-- * Separate gown and cap entry with initial quantities.
-- * Resolve gown_classification enum labels from the database instead of assuming uppercase values.

DROP INDEX IF EXISTS public.inventory_items_active_low_stock_idx;
ALTER TABLE public.inventory_items DROP COLUMN IF EXISTS minimum_quantity;

CREATE OR REPLACE FUNCTION public.inventory_create_item(
  p_item_type text,
  p_gown_size text DEFAULT NULL,
  p_classification text DEFAULT NULL,
  p_initial_quantity integer DEFAULT 0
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
$$;

GRANT EXECUTE ON FUNCTION public.inventory_create_item(text, text, text, integer) TO authenticated;
