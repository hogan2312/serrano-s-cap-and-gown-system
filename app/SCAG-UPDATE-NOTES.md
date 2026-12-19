# SCAG UI and Section Archive Update

## Section archive / restore
- `school_sections.archived_by` is UUID and references `auth.users(id)` in the checked-in schema (`supabase/current_schema.sql`).
- Both section archive/restore flows now obtain the current authenticated user and update `archived_at` and `archived_by` together.
- Both flows request the updated row with `select(...).maybeSingle()` and show a useful error if RLS or a missing row causes a no-op.
- No database migration or live Supabase changes were made.

## Visual system
- Updated shared design tokens to a purple-led palette: deep purple primary, quiet lavender and warm off-white surfaces, restrained gold accent.
- Expanded component-level entrance selectors for dashboard, schools, calendar, finance, inventory, HR/payroll, students, users, reports, tables, forms and empty states.
- Kept the application shell stationary and honored `prefers-reduced-motion`.

## Verification
- Source and schema were inspected and edited.
- A full local build could not be completed in this environment because dependencies are not installed in the project root (`react`, `vite`, and their type packages were unavailable). Run `npm install` then `npm run build` locally.
- Archive behavior still needs to be tested against the live Supabase project using an account with `operations.manage` or `system.manage_configuration`.
