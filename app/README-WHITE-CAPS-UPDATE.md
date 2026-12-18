# SCAG: White Caps Support

This update makes cap color configurable, so the inventory supports all four combinations:

- Black gowns
- White gowns
- Black caps
- White caps

## Frontend changes

- The Add Stock form now offers `Cap` or `Gown` as the item type.
- A color selector is shown for both item types.
- Cap labels and quantities reflect the selected color.
- Existing cap stock is matched by both item type and color, so adding white caps cannot increase black-cap stock.
- The inventory color filter already applies to gowns and caps, so selecting White now includes white caps as well.

## Database migration

New migration:

`supabase/migrations/202612180003_white_caps_inventory.sql`

It:

- Allows `BLACK` and `WHITE` for cap records.
- Preserves existing cap rows as BLACK.
- Updates the color-normalizing trigger to preserve an explicitly selected color and default NULL to BLACK.
- Updates the five-argument `inventory_create_item` RPC to persist the selected color for caps and gowns.
- Preserves the existing permission checks and inventory movement creation.

## Optional dummy data

The seed file now inserts one sample row for each cap color only when that color does not already exist:

`supabase/seeds/20261218_dummy_black_white_gown_inventory.sql`

The seed is optional. It adds 25 sample units per missing color. Do not run it against production unless those sample quantities are intended.

## Apply

1. Back up the hosted database.
2. Preview pending migrations:

   ```powershell
   supabase db push --dry-run --remote
   ```

3. Confirm the preview includes the intended migration(s), then apply:

   ```powershell
   supabase db push --remote
   ```

4. Merge the included `src/` directory into the application.
5. Run:

   ```powershell
   npm run build
   ```

The migration has not been applied to the hosted Supabase project from this package. Run it only after reviewing the CLI preview.
