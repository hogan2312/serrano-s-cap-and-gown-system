-- Provide a useful starter list for Finance > Record Expense.
-- Idempotent: existing categories and expense records are preserved.
INSERT INTO public.expense_categories (name, is_active)
SELECT seed.name, true
FROM (VALUES
  ('Materials & Supplies'),
  ('Transportation'),
  ('Labor'),
  ('Utilities'),
  ('Equipment'),
  ('Maintenance'),
  ('Printing & Documentation'),
  ('Other')
) AS seed(name)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.expense_categories existing
  WHERE lower(existing.name) = lower(seed.name)
);

NOTIFY pgrst, 'reload schema';
