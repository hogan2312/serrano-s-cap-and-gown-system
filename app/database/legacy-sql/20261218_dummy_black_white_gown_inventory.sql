-- OPTIONAL DEVELOPMENT SEED ONLY.
-- Creates sample BLACK and WHITE gown stock for sizes 20, 22, ... 60,
-- for both existing OLD and NEW gown classifications. Existing stock is never overwritten.
INSERT INTO public.inventory_items (
  item_type, gown_size, classification, gown_color,
  total_quantity, available_quantity, rented_quantity,
  awaiting_inspection_quantity, needs_repair_quantity, damaged_quantity
)
SELECT
  'gown'::public.inventory_item_type,
  sizes.size::text,
  classifications.classification::public.gown_classification,
  colors.gown_color,
  CASE WHEN classifications.classification = 'new' THEN 12 ELSE 6 END,
  CASE WHEN classifications.classification = 'new' THEN 12 ELSE 6 END,
  0, 0, 0, 0
FROM generate_series(20, 60, 1) AS sizes(size)
CROSS JOIN (VALUES ('BLACK'), ('WHITE')) AS colors(gown_color)
CROSS JOIN (VALUES ('new'), ('old')) AS classifications(classification)
WHERE NOT EXISTS (
  SELECT 1 FROM public.inventory_items existing
  WHERE existing.item_type = 'gown'::public.inventory_item_type
    AND existing.gown_size = sizes.size::text
    AND existing.classification = classifications.classification::public.gown_classification
    AND existing.gown_color = colors.gown_color
);

-- Optional sample BLACK and WHITE cap stock. Existing color records are left untouched.
INSERT INTO public.inventory_items (
  item_type, gown_size, classification, gown_color,
  total_quantity, available_quantity, rented_quantity,
  awaiting_inspection_quantity, needs_repair_quantity, damaged_quantity
)
SELECT
  'cap'::public.inventory_item_type, NULL, NULL, colors.gown_color,
  25, 25, 0, 0, 0, 0
FROM (VALUES ('BLACK'), ('WHITE')) AS colors(gown_color)
WHERE NOT EXISTS (
  SELECT 1 FROM public.inventory_items existing
  WHERE existing.item_type = 'cap'::public.inventory_item_type
    AND existing.gown_color = colors.gown_color
);
