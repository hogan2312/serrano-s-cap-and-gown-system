-- Store the school-specific rental rate with its academic-year assignment.
-- Existing rental records keep their own price_per_set snapshot.
ALTER TABLE public.school_years
  ADD COLUMN IF NOT EXISTS rental_price numeric(12,2);

ALTER TABLE public.school_years
  DROP CONSTRAINT IF EXISTS school_years_rental_price_nonnegative;
ALTER TABLE public.school_years
  ADD CONSTRAINT school_years_rental_price_nonnegative
  CHECK (rental_price IS NULL OR rental_price >= 0);

COMMENT ON COLUMN public.school_years.rental_price IS
  'Rental price per student for this school in this academic year. Shared across same-name graduation-level entries by the application.';

-- Preserve the latest configured legacy school/package rate as the initial
-- school-wide rate when a matching rental school-year link exists.
UPDATE public.school_years sy
SET rental_price = rp.price_per_set
FROM public.school_academic_years say
JOIN LATERAL (
  SELECT price_per_set
  FROM public.rental_prices
  WHERE school_academic_year_id = say.id
  ORDER BY effective_from DESC, created_at DESC
  LIMIT 1
) rp ON true
WHERE say.school_id = sy.school_id
  AND say.academic_year_id = sy.academic_year_id
  AND sy.rental_price IS NULL;
