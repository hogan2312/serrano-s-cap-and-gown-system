# SCAG School Duplicate Handling + ANY Default

## Frontend
Replace `src/features/schools/AcademicYearsSchoolsPage.tsx` with the included file.

When adding a school, the page now checks whether the exact school name already exists. If it exists and is active, SCAG reuses that school record and links it to the selected academic year instead of attempting a duplicate insert. If it exists but is archived, the page displays a clear instruction to restore it first.

The default gown classification in the Add School form is now `ANY`.

## Supabase migration
Apply `202612120008_default_gown_classification_any.sql` in the Supabase SQL Editor or through your normal migration workflow.

This changes the database default for future school-year records to `ANY`. Existing school-year classifications are not changed.
