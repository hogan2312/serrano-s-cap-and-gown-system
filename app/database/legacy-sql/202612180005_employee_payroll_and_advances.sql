-- Employee payroll for graduation seasons.
-- Every salary advance is a released cash transaction and is deducted immediately.
-- No approval/pending workflow is used.

BEGIN;

CREATE TABLE IF NOT EXISTS public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code text UNIQUE,
  full_name text NOT NULL,
  position text,
  contact_number text,
  is_active boolean NOT NULL DEFAULT true,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT employees_full_name_nonempty CHECK (length(trim(full_name)) > 0)
);

CREATE TABLE IF NOT EXISTS public.payroll_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL,
  remarks text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payroll_periods_dates_check CHECK (end_date >= start_date),
  CONSTRAINT payroll_periods_name_nonempty CHECK (length(trim(name)) > 0)
);

CREATE TABLE IF NOT EXISTS public.payroll_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE RESTRICT,
  payroll_period_id uuid NOT NULL REFERENCES public.payroll_periods(id) ON DELETE RESTRICT,
  gross_salary numeric(12,2) NOT NULL,
  other_deductions numeric(12,2) NOT NULL DEFAULT 0,
  remarks text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payroll_records_salary_positive CHECK (gross_salary > 0),
  CONSTRAINT payroll_records_deductions_valid CHECK (other_deductions >= 0 AND other_deductions <= gross_salary),
  CONSTRAINT payroll_records_employee_period_unique UNIQUE (employee_id, payroll_period_id)
);

CREATE TABLE IF NOT EXISTS public.salary_advances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_record_id uuid NOT NULL REFERENCES public.payroll_records(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  released_at date NOT NULL DEFAULT current_date,
  payment_method text NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash','GCash','Bank Transfer','Other')),
  reference_number text,
  remarks text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payroll_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_record_id uuid NOT NULL REFERENCES public.payroll_records(id) ON DELETE RESTRICT,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  paid_at date NOT NULL DEFAULT current_date,
  payment_method text NOT NULL DEFAULT 'Cash' CHECK (payment_method IN ('Cash','GCash','Bank Transfer','Other')),
  reference_number text,
  remarks text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS salary_advances_record_idx ON public.salary_advances(payroll_record_id, released_at);
CREATE INDEX IF NOT EXISTS payroll_payments_record_idx ON public.payroll_payments(payroll_record_id, paid_at);
CREATE INDEX IF NOT EXISTS payroll_records_period_idx ON public.payroll_records(payroll_period_id);

-- A transaction cannot exceed the salary remaining after deductions, previous
-- advances, and previous final salary payments. This is enforced in the DB too.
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

  IF v_advance_total + v_payment_total + NEW.amount > v_record.gross_salary - v_record.other_deductions THEN
    RAISE EXCEPTION 'Transaction exceeds the employee''s remaining salary. Remaining amount: %',
      (v_record.gross_salary - v_record.other_deductions - v_advance_total - v_payment_total);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS salary_advances_validate_total ON public.salary_advances;
CREATE TRIGGER salary_advances_validate_total
BEFORE INSERT OR UPDATE OF payroll_record_id, amount ON public.salary_advances
FOR EACH ROW EXECUTE FUNCTION public.validate_payroll_cash_transaction();

DROP TRIGGER IF EXISTS payroll_payments_validate_total ON public.payroll_payments;
CREATE TRIGGER payroll_payments_validate_total
BEFORE INSERT OR UPDATE OF payroll_record_id, amount ON public.payroll_payments
FOR EACH ROW EXECUTE FUNCTION public.validate_payroll_cash_transaction();

-- Do not allow salary/deduction edits to reduce a balance below cash already
-- released or paid. Historical cash transactions remain immutable in the UI.
CREATE OR REPLACE FUNCTION public.validate_payroll_record_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_paid numeric(12,2);
BEGIN
  SELECT
    COALESCE((SELECT sum(amount) FROM public.salary_advances WHERE payroll_record_id = OLD.id), 0)
    + COALESCE((SELECT sum(amount) FROM public.payroll_payments WHERE payroll_record_id = OLD.id), 0)
  INTO v_paid;
  IF NEW.gross_salary - NEW.other_deductions < v_paid THEN
    RAISE EXCEPTION 'Salary cannot be reduced below advances and payments already recorded';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS payroll_records_validate_update ON public.payroll_records;
CREATE TRIGGER payroll_records_validate_update
BEFORE UPDATE OF gross_salary, other_deductions ON public.payroll_records
FOR EACH ROW EXECUTE FUNCTION public.validate_payroll_record_update();

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['employees','payroll_periods','payroll_records','salary_advances','payroll_payments'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_finance_read', t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_finance_manage', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (public.current_user_has_permission(''finance.read'') OR public.current_user_has_permission(''finance.manage''))',
      t || '_finance_read', t
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.current_user_has_permission(''finance.manage'')) WITH CHECK (public.current_user_has_permission(''finance.manage''))',
      t || '_finance_manage', t
    );
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('GRANT ALL ON public.%I TO service_role', t);
  END LOOP;
END;
$$;

COMMENT ON TABLE public.salary_advances IS 'Released employee salary advances; every row is immediately deducted from the linked payroll record.';
COMMENT ON TABLE public.payroll_payments IS 'Final/settlement payments made against employee payroll records; partial payments are supported.';

COMMIT;
