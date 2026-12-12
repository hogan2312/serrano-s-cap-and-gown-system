# SCAG Section 3 — Academic Years & Schools (year-only update)

This update replaces the date-range academic year UI with a year-number workflow and separates the module into dedicated tabs.

## What changed

- Academic years store a single integer year (for example, `2026`); no start or end dates are requested.
- The first suggested year is the current calendar year. Later suggestions use the next year after the latest existing year.
- **Create Next Year** creates the suggested year and copies the most recent active year's school assignments, gown classifications, and sections.
- Academic Years and Schools are separated into tabs instead of one long page.
- The Schools tab filters by year. Sections are managed in a focused modal for the selected school/year.
- Loading now fetches the year list, school directory, and school-year assignments separately. This avoids relying on an embedded Supabase relationship and shows the actual database error code/details if a query fails.
- The load effect no longer depends on the selected year state, preventing repeated reloads.
- Existing date columns are retained as nullable legacy columns; existing date data is not deleted. New rows use the `year` column only.

## Files to merge

- `src/components/AppShell.tsx`
- `src/features/schools/AcademicYearsSchoolsPage.tsx`
- `src/features/schools/schools.css`
- `supabase/migrations/202612120003_academic_years_schools.sql`
- `supabase/migrations/202612120004_academic_years_year_only.sql`

The `003` migration is included because it was not present in the supplied Supabase ZIP. If it has already been applied remotely, the Supabase CLI should recognize its version and skip it. Keep the file in the local migrations folder so local and remote migration histories remain aligned.

## Apply

1. Back up your current project.
2. Extract this ZIP into the project root and merge the folders.
3. Confirm both migration files are in `supabase/migrations/`.
4. From the project root, run:

   ```powershell
   supabase migration list --remote
   supabase db push --remote
   ```

5. Restart the frontend:

   ```powershell
   npm run dev
   ```

## Important

- Do not manually delete academic years, schools, or sections. Use Archive/Restore.
- The `year` field is unique. A year can only be created once.
- Copying a year reuses the existing school records and copies each active school-year assignment, gown classification, and active section in one database transaction.
- Gown classification remains attached to `school_years`, so changing it in a later year does not alter earlier years.
- Access remains governed by the existing `operations.read`, `operations.manage`, and `system.manage_configuration` permissions.

## Validation performed

- Updated TSX files passed TypeScript transpilation syntax checks.
- A full `npm run build`, live Supabase migration, and browser end-to-end test have not been run in this environment. Run them in the project after applying the update.
