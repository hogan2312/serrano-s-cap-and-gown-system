-- SCAG: White cap support.
-- The color-aware inventory implementation is maintained in migration 004.
-- This migration ensures both BLACK and WHITE are supported.

ALTER TABLE public.inventory_items
  DROP CONSTRAINT IF EXISTS inventory_items_gown_color_check;

ALTER TABLE public.inventory_items
  ADD CONSTRAINT inventory_items_gown_color_check
  CHECK (
    (
      item_type = 'gown'::public.inventory_item_type
      AND gown_color IN ('BLACK', 'WHITE')
    )
    OR
    (
      item_type = 'cap'::public.inventory_item_type
      AND gown_color IN ('BLACK', 'WHITE')
    )
  );

CREATE OR REPLACE FUNCTION public.set_inventory_item_color()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.gown_color := upper(trim(COALESCE(NEW.gown_color, 'BLACK')));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_inventory_item_color
ON public.inventory_items;

CREATE TRIGGER trg_set_inventory_item_color
BEFORE INSERT OR UPDATE OF item_type, gown_color
ON public.inventory_items
FOR EACH ROW
EXECUTE FUNCTION public.set_inventory_item_color();

COMMENT ON COLUMN public.inventory_items.gown_color IS
  'Physical color classification for gowns and caps: BLACK or WHITE.';