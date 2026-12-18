-- Allow legacy employee records with old/invalid contact numbers to be deactivated.
-- Active employees must still use the required XXXX-XXX-XXXX format (e.g. 0912-345-6789).
-- Inactive legacy records retain their existing contact value; reactivation requires
-- correcting the contact number first.

ALTER TABLE public.employees
  DROP CONSTRAINT IF EXISTS employees_contact_number_format;

ALTER TABLE public.employees
  ADD CONSTRAINT employees_contact_number_format
  CHECK (
    is_active IS FALSE
    OR contact_number IS NULL
    OR contact_number ~ '^[0-9]{4}-[0-9]{3}-[0-9]{4}$'
  );
