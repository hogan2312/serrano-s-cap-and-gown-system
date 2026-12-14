-- Finance accepts only Cash and GCash for new payment records.
-- Ensure existing Cash and GCash rows are active.
UPDATE public.payment_methods
SET is_active = true
WHERE lower(trim(name)) IN ('cash', 'gcash');

-- Add the two supported methods if they are not already present.
INSERT INTO public.payment_methods (name, is_active)
SELECT seed.name, true
FROM (VALUES ('Cash'), ('GCash')) AS seed(name)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.payment_methods existing
  WHERE lower(trim(existing.name)) = lower(seed.name)
);

-- Add Foods as an available expense category without duplicating existing data.
INSERT INTO public.expense_categories (name, is_active)
SELECT 'Foods', true
WHERE NOT EXISTS (
  SELECT 1
  FROM public.expense_categories existing
  WHERE lower(trim(existing.name)) = 'foods'
);

NOTIFY pgrst, 'reload schema';
