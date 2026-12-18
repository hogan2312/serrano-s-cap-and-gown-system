# SCAG Black / White Gown Classification Update

This update introduces a separate `gown_color` dimension. It does **not** replace the existing `gown_classification` (`OLD` / `NEW` / `ANY`).

## What changes

- Schools: each school-year assignment can be configured for a BLACK or WHITE gown.
- Inventory: gown stock is separated by color, size, and existing OLD/NEW classification. A black size 30 item and a white size 30 item are distinct stock records.
- Inventory filters: filter gowns by color as well as OLD/NEW classification.
- Student directory: the selected school-year gown color is visible in the school context and printed labels.
- Reports and section assignment choices include gown color.
- Academic-year copy preserves the school's gown color.
- Inventory gown sizes are validated as whole numbers from 20 through 60.

## Apply the database migration first

From the repository root, with the correct Supabase project linked:

```powershell
supabase db push
```

Or open `supabase/migrations/202612180001_black_white_gown_color.sql` in the Supabase SQL Editor and execute it.

The migration adds `gown_color` to `inventory_items` and `school_years`, updates the inventory identity index, adds validation, updates the inventory creation RPC, and preserves gown color when copying an academic year.

### Important legacy-data note

Existing inventory gown rows and existing school-year assignments are defaulted to **BLACK** so current records continue to work without becoming unclassified. If any existing stock or school assignment actually uses WHITE gowns, review and change those records after applying the migration. Do not treat the default as proof that the physical stock is black.

## Optional development dummy data

After the migration, you may run:

`supabase/seeds/20261218_dummy_black_white_gown_inventory.sql`

This creates sample stock records for sizes 20–60, both BLACK and WHITE, and both existing NEW and OLD gown classifications. It only inserts missing identities and does not overwrite quantities already in inventory.

This seed is optional and intended for development/testing. Do not run it in production unless you intentionally want the sample quantities added to live stock.

## Frontend update

Merge the included `src/` folder into the existing project, preserving your root `package.json`, `package-lock.json`, `.env` files, and TypeScript configuration.

Then run:

```powershell
npm run build
npm run dev
```

## Inventory identity

A gown stock record is now identified by:

`Gown type + gown color + gown size + OLD/NEW classification`

Caps remain a single inventory item and do not have a gown color or size.
