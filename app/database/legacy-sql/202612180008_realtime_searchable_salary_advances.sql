-- Allow advances to be recorded during the graduation season before gross salary is set.
-- Once payroll is created, historical advances are linked and validated against gross salary.
BEGIN;

ALTER TABLE public.salary_advances
  ADD COLUMN IF NOT EXISTS employee_id uuid REFERENCES public.employees(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS payroll_period_id uuid REFERENCES public.payroll_periods(id) ON DELETE RESTRICT;

UPDATE public.salary_advances sa
SET employee_id = pr.employee_id,
    payroll_period_id = pr.payroll_period_id
FROM public.payroll_records pr
WHERE sa.payroll_record_id = pr.id
  AND (sa.employee_id IS NULL OR sa.payroll_period_id IS NULL);

ALTER TABLE public.salary_advances ALTER COLUMN payroll_record_id DROP NOT NULL;
ALTER TABLE public.salary_advances ALTER COLUMN employee_id SET NOT NULL;
ALTER TABLE public.salary_advances ALTER COLUMN payroll_period_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS salary_advances_employee_period_idx
  ON public.salary_advances(employee_id, payroll_period_id, released_at);

CREATE OR REPLACE FUNCTION public.validate_salary_advance_workflow()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_record public.payroll_records%ROWTYPE;
  v_advances numeric(12,2);
  v_payments numeric(12,2);
BEGIN
  SELECT * INTO v_record
  FROM public.payroll_records
  WHERE employee_id = NEW.employee_id
    AND payroll_period_id = NEW.payroll_period_id
  FOR UPDATE;

  IF FOUND THEN
    NEW.payroll_record_id := v_record.id;
    SELECT COALESCE(sum(amount), 0) INTO v_advances
    FROM public.salary_advances
    WHERE employee_id = NEW.employee_id
      AND payroll_period_id = NEW.payroll_period_id
      AND id <> COALESCE(NEW.id, gen_random_uuid());
    SELECT COALESCE(sum(amount), 0) INTO v_payments
    FROM public.payroll_payments
    WHERE payroll_record_id = v_record.id;
    IF v_advances + v_payments + NEW.amount > v_record.gross_salary THEN
      RAISE EXCEPTION 'Advance exceeds the employee''s remaining gross salary. Remaining amount: %',
        v_record.gross_salary - v_advances - v_payments;
    END IF;
  ELSE
    NEW.payroll_record_id := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS salary_advances_validate_total ON public.salary_advances;
DROP TRIGGER IF EXISTS salary_advances_validate_workflow ON public.salary_advances;
CREATE TRIGGER salary_advances_validate_workflow
BEFORE INSERT OR UPDATE OF employee_id, payroll_period_id, amount
ON public.salary_advances
FOR EACH ROW EXECUTE FUNCTION public.validate_salary_advance_workflow();

-- Link advances already recorded for an employee/year when the final salary is entered.
CREATE OR REPLACE FUNCTION public.attach_employee_advances_to_payroll()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_advances numeric(12,2);
  v_payments numeric(12,2);
BEGIN
  SELECT COALESCE(sum(amount), 0) INTO v_advances
  FROM public.salary_advances
  WHERE employee_id = NEW.employee_id
    AND payroll_period_id = NEW.payroll_period_id;
  SELECT COALESCE(sum(amount), 0) INTO v_payments
  FROM public.payroll_payments
  WHERE payroll_record_id = NEW.id;
  IF v_advances + v_payments > NEW.gross_salary THEN
    RAISE EXCEPTION 'Gross salary is lower than advances already released. Advances: %, gross salary: %', v_advances, NEW.gross_salary;
  END IF;
  UPDATE public.salary_advances
  SET payroll_record_id = NEW.id
  WHERE employee_id = NEW.employee_id
    AND payroll_period_id = NEW.payroll_period_id;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS payroll_records_attach_advances ON public.payroll_records;
CREATE TRIGGER payroll_records_attach_advances
AFTER INSERT OR UPDATE OF gross_salary, employee_id, payroll_period_id
ON public.payroll_records
FOR EACH ROW EXECUTE FUNCTION public.attach_employee_advances_to_payroll();

-- Include unlinked advances when payroll salary is later edited.
CREATE OR REPLACE FUNCTION public.validate_payroll_record_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE v_paid numeric(12,2);
BEGIN
  SELECT
    COALESCE((SELECT sum(amount) FROM public.salary_advances WHERE employee_id = OLD.employee_id AND payroll_period_id = OLD.payroll_period_id), 0)
    + COALESCE((SELECT sum(amount) FROM public.payroll_payments WHERE payroll_record_id = OLD.id), 0)
  INTO v_paid;
  IF NEW.gross_salary < v_paid THEN
    RAISE EXCEPTION 'Gross salary cannot be reduced below advances and payments already recorded';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Realtime publication: add all existing application tables in public schema.
DO $$
DECLARE t record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    CREATE PUBLICATION supabase_realtime;
  END IF;
  FOR t IN
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename NOT LIKE 'spatial_%'
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t.tablename);
    EXCEPTION WHEN duplicate_object THEN NULL;
    END;
  END LOOP;
END;
$$;

COMMIT;
