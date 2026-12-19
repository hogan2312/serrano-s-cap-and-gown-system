-- HR and payroll workflow updates:
-- 1) Generate employee IDs automatically (EMP-0001, EMP-0002, ...).
-- 2) Enforce the contact number format 0000-000-0000 for new/updated values.
-- 3) Remove payroll deductions; advances and final payments both count as paid.
-- 4) Validate total advances + final payments against gross salary.

BEGIN;

-- Automatic employee code sequence. Preserve all existing employee codes.
CREATE SEQUENCE IF NOT EXISTS public.employee_code_seq;
DO $$
DECLARE v_next bigint;
BEGIN
  SELECT COALESCE(MAX((substring(employee_code from '([0-9]+)$'))::bigint), 0) + 1
    INTO v_next
  FROM public.employees
  WHERE employee_code ~ '^EMP-[0-9]+$';
  PERFORM setval('public.employee_code_seq', GREATEST(v_next, 1), false);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_employee_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.employee_code IS NULL OR btrim(NEW.employee_code) = '' THEN
    NEW.employee_code := 'EMP-' || lpad(nextval('public.employee_code_seq')::text, 4, '0');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS employees_set_employee_code ON public.employees;
CREATE TRIGGER employees_set_employee_code
BEFORE INSERT OR UPDATE OF employee_code ON public.employees
FOR EACH ROW EXECUTE FUNCTION public.set_employee_code();

-- Backfill IDs for any existing employee rows that do not have a code yet.
UPDATE public.employees
SET employee_code = 'EMP-' || lpad(nextval('public.employee_code_seq')::text, 4, '0')
WHERE employee_code IS NULL OR btrim(employee_code) = '';

-- Existing employee status is retained; explicitly ensure the column/default.
ALTER TABLE public.employees
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- The constraint is NOT VALID so legacy phone values are preserved, while all
-- new/changed rows must use exactly four-three-four digits separated by hyphens.
ALTER TABLE public.employees DROP CONSTRAINT IF EXISTS employees_contact_number_format;
ALTER TABLE public.employees
  ADD CONSTRAINT employees_contact_number_format
  CHECK (contact_number IS NULL OR contact_number ~ '^[0-9]{4}-[0-9]{3}-[0-9]{4}$') NOT VALID;

-- Remove deductions from the data model. Payroll entitlement is gross salary.
-- Remove the old trigger before dropping the column it references.
DROP TRIGGER IF EXISTS payroll_records_validate_update
ON public.payroll_records;

-- Remove deductions from payroll.
ALTER TABLE public.payroll_records
DROP CONSTRAINT IF EXISTS payroll_records_deductions_valid;

ALTER TABLE public.payroll_records
DROP COLUMN IF EXISTS other_deductions;
CREATE OR REPLACE FUNCTION public.validate_payroll_cash_transaction()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_record public.payroll_records%ROWTYPE;
  v_advance_total numeric(12,2);
  v_payment_total numeric(12,2);
BEGIN
  SELECT * INTO v_record
  FROM public.payroll_records
  WHERE id = NEW.payroll_record_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll record not found'; END IF;

  SELECT COALESCE(sum(amount), 0) INTO v_advance_total
  FROM public.salary_advances
  WHERE payroll_record_id = NEW.payroll_record_id
    AND (TG_TABLE_NAME <> 'salary_advances' OR id <> NEW.id);
  SELECT COALESCE(sum(amount), 0) INTO v_payment_total
  FROM public.payroll_payments
  WHERE payroll_record_id = NEW.payroll_record_id
    AND (TG_TABLE_NAME <> 'payroll_payments' OR id <> NEW.id);

  IF v_advance_total + v_payment_total + NEW.amount > v_record.gross_salary THEN
    RAISE EXCEPTION 'Transaction exceeds the employee''s remaining gross salary. Remaining amount: %',
      (v_record.gross_salary - v_advance_total - v_payment_total);
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_payroll_record_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE v_paid numeric(12,2);
BEGIN
  SELECT
    COALESCE((SELECT sum(amount) FROM public.salary_advances WHERE payroll_record_id = OLD.id), 0)
    + COALESCE((SELECT sum(amount) FROM public.payroll_payments WHERE payroll_record_id = OLD.id), 0)
  INTO v_paid;
  IF NEW.gross_salary < v_paid THEN
    RAISE EXCEPTION 'Gross salary cannot be reduced below advances and payments already recorded';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payroll_records_validate_update ON public.payroll_records;
CREATE TRIGGER payroll_records_validate_update
BEFORE UPDATE OF gross_salary ON public.payroll_records
FOR EACH ROW EXECUTE FUNCTION public.validate_payroll_record_update();

COMMIT;
