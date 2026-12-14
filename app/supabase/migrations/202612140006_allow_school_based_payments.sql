-- Allow Finance to record collections directly against a school + academic year.
-- Historical rental payments keep their original validation and rental_id values.
-- New school-based payments use rental_id = NULL and must reference a valid
-- school_academic_years row.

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

-- Ensure the trigger is present and uses the updated function definition.
DROP TRIGGER IF EXISTS trg_guard_school_payment_v1 ON public.payments;
CREATE TRIGGER trg_guard_school_payment_v1
BEFORE INSERT ON public.payments
FOR EACH ROW
EXECUTE FUNCTION public.guard_school_payment_v1();

NOTIFY pgrst, 'reload schema';
