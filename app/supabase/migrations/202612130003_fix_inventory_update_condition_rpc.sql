-- Fix the inventory condition RPC signature expected by the current frontend.
-- The argument names matter to PostgREST because Supabase RPC calls use named JSON parameters.

DROP FUNCTION IF EXISTS public.inventory_update_condition(uuid, text, text, integer, text, uuid);

CREATE FUNCTION public.inventory_update_condition(
  p_item_id uuid,
  p_from_condition text,
  p_to_condition text,
  p_quantity integer,
  p_remarks text DEFAULT NULL,
  p_client_transaction_id uuid DEFAULT gen_random_uuid()
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

GRANT EXECUTE ON FUNCTION public.inventory_update_condition(uuid, text, text, integer, text, uuid)
TO authenticated;

NOTIFY pgrst, 'reload schema';
