SCAG Student + Inventory UX Fixes

Apply this patch by extracting the ZIP into your existing SCAG app folder and allowing it to merge/overwrite the src folder.

Included changes:
1. Students remain a real table on mobile. The table is horizontally scrollable within its own container instead of switching to record cards.
2. Removed the per-student Size History button and modal from Students.
3. Removed frontend writes to student_gown_size_history. The existing school_students activity-log trigger records inserts and updates, including gown_size changes, in activity_logs.
4. Activity Logs now includes a Details column that summarizes student additions, name changes, gown-size changes, archive, and restore actions.
5. Fixed Inventory mobile records: the mobile summary list now renders in the normal loaded state (it previously existed only in the loading branch). Mobile users see stock totals, ready-to-use, needs-repair, and damaged counts, with an Inspect / update action when permitted.
6. Added mobile inventory loading placeholders.

No Supabase schema or migration changes are included. The Phase 3 database migration already defines the school_students activity-log trigger.

IMPORTANT:
- This is a source-only patch. It intentionally does not include package.json, package-lock.json, tsconfig files, node_modules, or the local SheetJS tarball.
- Keep the package.json/package-lock.json and xlsx-0.20.3.tgz setup from your working local project so the fixed SheetJS dependency is not reverted.
- After applying, run: npm run build
