# Phase 2.5 — Students and Academic Management Query Cache

## Scope
This phase incrementally standardizes server-state reads for the Academic Years & Schools directory and Students directory using the existing TanStack Query client.

## Changes
- Academic Years & Schools directory data (academic years, schools, and school-year assignments) is loaded through one shared query key: `['academic-management', 'directory']`.
- Academic directory sections are cached by school-year ID under `['academic-management', 'sections', schoolYearId]`.
- Existing Students directory reads continue to use stable TanStack Query keys for setup, sections, student records, and gown-size history.
- Existing write operations, Supabase table/column selections, permissions, import behavior, gown-size validation, archive/restore behavior, and UI state were intentionally left in place.
- Directory refreshes invalidate the relevant cached directory query so post-write reads do not use stale data.

## Notes
- This is an incremental cache migration, not a rewrite of every local component state into React Query state.
- No database migrations or schema changes are included.
- Keep the existing `.env` file; it is not included in this archive.

## Local verification
Run from the project root:

```powershell
npm install
npm run build
npm run dev
```

The build was attempted in the preparation environment but could not start because the installed TypeScript launcher invokes `node.exe`, which is unavailable in that environment. Run the build on the Windows development machine before deploying.

## Regression checks
1. Academic years load and default to the current active year.
2. Creating, editing, archiving, and restoring academic years refreshes the directory.
3. School-year assignments display the correct school and academic year.
4. Sections load for the selected school-year and refresh after section changes.
5. Student create/edit/archive/restore still works.
6. Excel/image import and batch entry retain existing validation, including numeric gown sizes 20–60.
7. Student gown-size history still loads and refreshes after a size change.
8. Permission-restricted actions remain unavailable to unauthorized users.
