# SCAG Academic Year `starts_on` Fix

## Cause
The original `public.academic_years` table still has a legacy `starts_on` column with a NOT NULL constraint. The year-only create function inserts only `year`, `name`, and `is_current`, so PostgreSQL rejects the insert because `starts_on` is omitted.

## Apply
From the SCAG project root, run:

```powershell
supabase db push --remote
```

This applies migration `202612120005_legacy_academic_year_dates_nullable.sql`. It only removes NOT NULL constraints from legacy date columns if they exist. It does not delete date data, change the year records, or modify schools/sections.

Then retry creating the academic year.

## Optional verification
Run in Supabase SQL Editor:

```sql
SELECT column_name, is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'academic_years'
  AND column_name IN ('starts_on', 'ends_on', 'start_date', 'end_date')
ORDER BY column_name;
```

Any returned legacy date columns should show `YES` under `is_nullable`.
