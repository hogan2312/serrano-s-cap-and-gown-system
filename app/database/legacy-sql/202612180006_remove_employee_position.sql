-- Remove the unused employee position field from the HR module.
-- Existing employee records and payroll history are preserved.
BEGIN;
ALTER TABLE public.employees DROP COLUMN IF EXISTS position;
COMMIT;
