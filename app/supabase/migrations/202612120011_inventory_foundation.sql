-- SCAG Inventory v1.0: physical stock and condition tracking only.
-- Rental deliveries/returns intentionally do not deduct or restore inventory.
-- Existing inventory and movement rows are preserved.

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS needs_repair_quantity integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS damaged_quantity integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS minimum_quantity integer NOT NULL DEFAULT 0;

ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_check,
  DROP CONSTRAINT IF EXISTS inventory_items_stock_total_check,
  DROP CONSTRAINT IF EXISTS inventory_items_needs_repair_quantity_check,
  DROP CONSTRAINT IF EXISTS inventory_items_damaged_quantity_check,
  DROP CONSTRAINT IF EXISTS inventory_items_minimum_quantity_check;
ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_needs_repair_quantity_check CHECK (needs_repair_quantity >= 0),
  ADD CONSTRAINT inventory_items_damaged_quantity_check CHECK (damaged_quantity >= 0),
  ADD CONSTRAINT inventory_items_minimum_quantity_check CHECK (minimum_quantity >= 0),
  ADD CONSTRAINT inventory_items_stock_total_check CHECK (available_quantity + rented_quantity + awaiting_inspection_quantity + needs_repair_quantity + damaged_quantity <= total_quantity);

ALTER TABLE public.inventory_movements
  ADD COLUMN IF NOT EXISTS quantity_delta integer,
  ADD COLUMN IF NOT EXISTS condition_from text,
  ADD COLUMN IF NOT EXISTS condition_to text;
ALTER TABLE public.inventory_movements
  DROP CONSTRAINT IF EXISTS inventory_movements_condition_from_check,
  DROP CONSTRAINT IF EXISTS inventory_movements_condition_to_check;
ALTER TABLE public.inventory_movements
  ADD CONSTRAINT inventory_movements_condition_from_check CHECK (condition_from IS NULL OR condition_from IN ('good','needs_repair','damaged')),
  ADD CONSTRAINT inventory_movements_condition_to_check CHECK (condition_to IS NULL OR condition_to IN ('good','needs_repair','damaged'));

CREATE INDEX IF NOT EXISTS inventory_movements_item_occurred_idx ON public.inventory_movements (inventory_item_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS inventory_items_active_low_stock_idx ON public.inventory_items (available_quantity, minimum_quantity) WHERE archived_at IS NULL;

CREATE OR REPLACE FUNCTION public.inventory_add_stock(p_item_id uuid, p_quantity integer, p_remarks text DEFAULT NULL, p_client_transaction_id uuid DEFAULT gen_random_uuid())
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid(); v_movement uuid;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN RAISE EXCEPTION 'You do not have permission to manage inventory'; END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Quantity must be greater than zero'; END IF;
  UPDATE public.inventory_items SET total_quantity=total_quantity+p_quantity, available_quantity=available_quantity+p_quantity, updated_at=now() WHERE id=p_item_id AND archived_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inventory item not found or archived'; END IF;
  INSERT INTO public.inventory_movements(inventory_item_id,movement_type,quantity,quantity_delta,remarks,recorded_by,client_transaction_id)
  VALUES(p_item_id,'stock_add',p_quantity,p_quantity,p_remarks,v_user,p_client_transaction_id) RETURNING id INTO v_movement;
  RETURN v_movement;
END; $$;

CREATE OR REPLACE FUNCTION public.inventory_adjust_stock(p_item_id uuid, p_quantity_delta integer, p_remarks text, p_client_transaction_id uuid DEFAULT gen_random_uuid())
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid(); v_movement uuid; v_item public.inventory_items%ROWTYPE;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN RAISE EXCEPTION 'You do not have permission to manage inventory'; END IF;
  IF COALESCE(p_quantity_delta,0)=0 THEN RAISE EXCEPTION 'Adjustment cannot be zero'; END IF;
  IF NULLIF(trim(COALESCE(p_remarks,'')),'') IS NULL THEN RAISE EXCEPTION 'Please provide an adjustment reason'; END IF;
  SELECT * INTO v_item FROM public.inventory_items WHERE id=p_item_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inventory item not found or archived'; END IF;
  IF v_item.available_quantity+p_quantity_delta<0 OR v_item.total_quantity+p_quantity_delta<0 THEN RAISE EXCEPTION 'Adjustment would make available stock or total stock negative'; END IF;
  INSERT INTO public.inventory_movements(inventory_item_id,movement_type,quantity,quantity_delta,remarks,recorded_by,client_transaction_id)
  VALUES(p_item_id,'adjustment',abs(p_quantity_delta),p_quantity_delta,p_remarks,v_user,p_client_transaction_id) RETURNING id INTO v_movement;
  UPDATE public.inventory_items SET available_quantity=available_quantity+p_quantity_delta,total_quantity=total_quantity+p_quantity_delta,updated_at=now() WHERE id=p_item_id;
  RETURN v_movement;
END; $$;

CREATE OR REPLACE FUNCTION public.inventory_update_condition(p_item_id uuid,p_from_condition text,p_to_condition text,p_quantity integer,p_remarks text DEFAULT NULL,p_client_transaction_id uuid DEFAULT gen_random_uuid())
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid:=auth.uid(); v_item public.inventory_items%ROWTYPE; v_movement uuid; v_source integer; v_movement_type text;
BEGIN
  IF v_user IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF NOT (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) THEN RAISE EXCEPTION 'You do not have permission to manage inventory'; END IF;
  IF p_quantity IS NULL OR p_quantity<=0 THEN RAISE EXCEPTION 'Quantity must be greater than zero'; END IF;
  IF p_from_condition NOT IN ('good','needs_repair') OR p_to_condition NOT IN ('good','needs_repair','damaged') OR p_from_condition=p_to_condition THEN RAISE EXCEPTION 'Invalid condition change'; END IF;
  SELECT * INTO v_item FROM public.inventory_items WHERE id=p_item_id AND archived_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Inventory item not found or archived'; END IF;
  v_source:=CASE p_from_condition WHEN 'good' THEN v_item.available_quantity ELSE v_item.needs_repair_quantity END;
  IF v_source<p_quantity THEN RAISE EXCEPTION 'Quantity exceeds stock in the selected current condition'; END IF;
  IF p_from_condition='good' THEN
    UPDATE public.inventory_items SET available_quantity=available_quantity-p_quantity,needs_repair_quantity=needs_repair_quantity+CASE WHEN p_to_condition='needs_repair' THEN p_quantity ELSE 0 END,damaged_quantity=damaged_quantity+CASE WHEN p_to_condition='damaged' THEN p_quantity ELSE 0 END,updated_at=now() WHERE id=p_item_id;
  ELSE
    UPDATE public.inventory_items SET needs_repair_quantity=needs_repair_quantity-p_quantity,available_quantity=available_quantity+CASE WHEN p_to_condition='good' THEN p_quantity ELSE 0 END,damaged_quantity=damaged_quantity+CASE WHEN p_to_condition='damaged' THEN p_quantity ELSE 0 END,updated_at=now() WHERE id=p_item_id;
  END IF;
  v_movement_type:=CASE WHEN p_to_condition='good' THEN 'inspection_release' ELSE 'inspection_hold' END;
  INSERT INTO public.inventory_movements(inventory_item_id,movement_type,quantity,quantity_delta,condition_from,condition_to,remarks,recorded_by,client_transaction_id)
  VALUES(p_item_id,v_movement_type,p_quantity,0,p_from_condition,p_to_condition,p_remarks,v_user,p_client_transaction_id) RETURNING id INTO v_movement;
  RETURN v_movement;
END; $$;

GRANT EXECUTE ON FUNCTION public.inventory_add_stock(uuid,integer,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.inventory_adjust_stock(uuid,integer,text,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.inventory_update_condition(uuid,text,text,integer,text,uuid) TO authenticated;
GRANT SELECT,INSERT,UPDATE ON public.inventory_items TO authenticated;
GRANT SELECT,INSERT ON public.inventory_movements TO authenticated;
ALTER TABLE public.inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS inventory_items_v1_read ON public.inventory_items;
CREATE POLICY inventory_items_v1_read ON public.inventory_items FOR SELECT TO authenticated USING (public.current_user_has_permission('operations.read') OR public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
DROP POLICY IF EXISTS inventory_items_v1_insert ON public.inventory_items;
CREATE POLICY inventory_items_v1_insert ON public.inventory_items FOR INSERT TO authenticated WITH CHECK (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
DROP POLICY IF EXISTS inventory_items_v1_update ON public.inventory_items;
CREATE POLICY inventory_items_v1_update ON public.inventory_items FOR UPDATE TO authenticated USING (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration')) WITH CHECK (public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
DROP POLICY IF EXISTS inventory_movements_v1_read ON public.inventory_movements;
CREATE POLICY inventory_movements_v1_read ON public.inventory_movements FOR SELECT TO authenticated USING (public.current_user_has_permission('operations.read') OR public.current_user_has_permission('operations.manage') OR public.current_user_has_permission('system.manage_configuration'));
