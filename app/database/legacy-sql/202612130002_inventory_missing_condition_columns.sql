-- SCAG Inventory compatibility fix.
-- The frontend and inventory RPCs read/write these condition counters, but
-- this database is missing them. Safe to run more than once.

ALTER TABLE public.inventory_items
  ADD COLUMN IF NOT EXISTS needs_repair_quantity integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS damaged_quantity integer NOT NULL DEFAULT 0;

-- Rebuild the aggregate check so condition buckets are included.
ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_stock_total_check,
  DROP CONSTRAINT IF EXISTS inventory_items_check;

ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_stock_total_check
  CHECK (
    available_quantity >= 0
    AND rented_quantity >= 0
    AND awaiting_inspection_quantity >= 0
    AND needs_repair_quantity >= 0
    AND damaged_quantity >= 0
    AND total_quantity >= 0
    AND available_quantity + rented_quantity + awaiting_inspection_quantity
        + needs_repair_quantity + damaged_quantity <= total_quantity
  );

NOTIFY pgrst, 'reload schema';
