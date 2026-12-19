-- Move new collections to a school + academic-year relationship.
-- Existing rental_id values and historical rental/payment records remain intact.
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS school_academic_year_id uuid
  REFERENCES public.school_academic_years(id) ON DELETE RESTRICT;

-- Backfill historical payments through their existing rental records.
UPDATE public.payments p
SET school_academic_year_id = r.school_academic_year_id
FROM public.rentals r
WHERE p.rental_id = r.id
  AND p.school_academic_year_id IS NULL;

-- New payments no longer require an individual rental transaction.
ALTER TABLE public.payments
  ALTER COLUMN rental_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS payments_school_academic_year_idx
  ON public.payments (school_academic_year_id, paid_at DESC);
