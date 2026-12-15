# SCAG Phase 3.7 — Server-Side Student Pagination

## Implemented

- Student list retrieval now uses Supabase `range()` with an exact filtered count.
- Student search (`full_name`), gown-size filtering, and archived visibility are applied in the database query.
- The shared `DataTable` now supports externally controlled/server-side pagination while retaining its existing client-side behavior for other modules.
- School/academic-year/section student totals now use count-only (`head: true`) queries rather than downloading every student ID just to calculate counts.
- Duplicate detection for Excel/OCR imports and batch additions retrieves only active student names in bounded 1,000-row pages, rather than relying on the currently visible table page.
- Label generation retrieves all active students in bounded pages, so labels are not limited to the currently displayed page.
- Existing CRUD, archive/restore, size-history, import, and label workflows remain connected to the same tables.

## Database

No schema changes or RPC functions are required. Existing `school_students` columns and RLS policies are used.

For larger datasets, consider adding indexes after checking existing indexes and query plans:

```sql
create index concurrently if not exists idx_school_students_section_active_name
on public.school_students (school_section_id, full_name)
where archived_at is null;

create index concurrently if not exists idx_school_students_section_archived_name
on public.school_students (school_section_id, archived_at, full_name);
```

Run index creation outside a transaction (for example, in the SQL editor as separate statements) and only if equivalent indexes do not already exist.

## Verification

The source archive was updated, but a production build could not be completed in this environment because dependency installation timed out. Run `npm run build` locally before deployment, then test:

1. Student pagination and changing page size.
2. Search and gown-size filtering across pages.
3. Show archived toggle and restore/archive actions.
4. Excel and OCR duplicate detection against students not on the current page.
5. Batch-add duplicate detection.
6. Word/PDF labels with more than one page of students.
7. Student counts on school and section cards.

## Notes

- Count summaries issue one count-only request per active section. This avoids downloading all student records, but a future SQL aggregate RPC could reduce request count if the number of sections becomes very large.
- Search uses `ilike` and may require a trigram index for very large sections if query plans show slow scans.
