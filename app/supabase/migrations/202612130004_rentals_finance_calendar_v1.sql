-- SCAG V1.0: rental, finance and calendar safeguards/defaults.
-- Existing feature tables are retained; this migration only adds safe defaults
-- and database-enforced transaction guards.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.rental_packages WHERE lower(name) = lower('Gown + Cap')) THEN
    INSERT INTO public.rental_packages (name, includes_gown, includes_cap, is_active)
    VALUES ('Gown + Cap', true, true, true);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.calendar_event_types WHERE lower(name) = 'graduation') THEN
    INSERT INTO public.calendar_event_types (name, is_system) VALUES ('Graduation', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.calendar_event_types WHERE lower(name) = 'distribution') THEN
    INSERT INTO public.calendar_event_types (name, is_system) VALUES ('Distribution', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.calendar_event_types WHERE lower(name) = 'fitting') THEN
    INSERT INTO public.calendar_event_types (name, is_system) VALUES ('Fitting', true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.calendar_event_types WHERE lower(name) = 'return') THEN
    INSERT INTO public.calendar_event_types (name, is_system) VALUES ('Return', true);
  END IF;
END $$;

-- Prevent multiple returns from exceeding the distribution total, even when
-- two staff members submit return transactions at nearly the same time.
CREATE OR REPLACE FUNCTION public.guard_return_quantity_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

DROP TRIGGER IF EXISTS trg_guard_return_quantity_v1 ON public.returns;
CREATE TRIGGER trg_guard_return_quantity_v1
BEFORE INSERT ON public.returns
FOR EACH ROW EXECUTE FUNCTION public.guard_return_quantity_v1();

-- Prevent overpayments; Version 1.0 deliberately excludes refunds and
-- overpayment credit balances.
CREATE OR REPLACE FUNCTION public.guard_school_payment_v1()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_charge numeric(12,2);
  v_paid numeric(12,2);
BEGIN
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

DROP TRIGGER IF EXISTS trg_guard_school_payment_v1 ON public.payments;
CREATE TRIGGER trg_guard_school_payment_v1
BEFORE INSERT ON public.payments
FOR EACH ROW EXECUTE FUNCTION public.guard_school_payment_v1();

NOTIFY pgrst, 'reload schema';

-- Record a manufacturing batch and its corresponding expense atomically.
CREATE OR REPLACE FUNCTION public.create_manufacturing_batch_with_expense_v1(
  p_batch_code text,
  p_item_type text,
  p_gown_size text,
  p_classification text,
  p_quantity integer,
  p_unit_cost numeric,
  p_manufactured_on date,
  p_notes text,
  p_expense_category_id uuid
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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
