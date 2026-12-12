# SCAG — Academic Years & Schools update

This patch adds Section 3 (Academic Years and Schools) to the latest uploaded SCAG source.

## Included
- Academic year creation with start/end date validation.
- Atomic "set current academic year" RPC; a partial unique index enforces one current, non-archived year.
- Optional copy from a previous year. Copies active school-year assignments, their OLD/NEW gown classifications, and active sections. It reuses school master records rather than duplicating them.
- School creation and editing: name, address, contact person, contact number.
- Reuse an existing school in another academic year.
- OLD/NEW gown classification stored on the school-year relationship, not on the school master record.
- Add, rename, archive, and restore school sections.
- Archive and restore academic years and schools.
- Activity-log triggers for academic years, schools, school-year assignments, and sections.
- RLS policies based on the existing `current_user_has_permission()` helper.

## Files
- `src/components/AppShell.tsx` — connects the Schools & Years navigation item to the module.
- `src/features/schools/AcademicYearsSchoolsPage.tsx` — module UI and Supabase operations.
- `src/features/schools/schools.css` — responsive module styling.
- `supabase/migrations/202612120003_academic_years_schools.sql` — schema, RLS, RPCs, and audit logging.

## Apply
1. Back up your current project.
2. Merge the `src/` folder from this patch into your project root. It updates `src/components/AppShell.tsx` and adds `src/features/schools/`.
3. Copy the migration into your project's `supabase/migrations/` folder.
4. From the project root, run:

```bash
supabase db push --remote
```

5. Run the frontend:

```bash
npm run dev
```

## Permission requirements
The page allows changes when the signed-in user has either:
- `operations.manage`, or
- `system.manage_configuration`.

Read policies permit `operations.read` or either management permission. The migration uses the existing `public.current_user_has_permission(text)` function already called by the current frontend permissions hook. If the deployed project does not have that helper or these permission codes configured, do not bypass RLS; first add the appropriate permission codes to the existing role-permission setup.

## Suggested test sequence
1. Create an academic year with valid dates.
2. Set it as current; confirm the current-year indicator changes.
3. Create a school with all contact fields and assign OLD.
4. Add sections to that school.
5. Create a second academic year and copy from the first.
6. Confirm the second year has the same school assignment, classification, and active sections.
7. Change the classification in the second year and confirm the first year remains unchanged.
8. Archive and restore a section, school, and academic year.
9. Review Activity Logs for the corresponding `ACADEMIC_YEAR_*`, `SCHOOL_*`, `SCHOOL_YEAR_*`, and `SCHOOL_SECTION_*` actions.

## Notes
- Archiving a school archives the school master record globally, so it becomes archived across all academic years. Restoring it makes that same school record available again.
- Gown classification is per school per academic year, preserving historical values.
- Copying a year copies active school assignments and active sections only; archived entries are intentionally not copied.
- The frontend and SQL migration are prepared from the uploaded source. The migration has not been applied to your live Supabase project, and live end-to-end tests have not yet been run.
