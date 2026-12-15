# SCAG Phase 3.5 — Frontend Search Performance

## Changes
- Added `src/hooks/useDebouncedValue.ts`, a reusable 250 ms debounce hook.
- Applied debounced filtering to Students, Users, and Activity Logs.
- Student and user filtering now waits briefly after the user stops typing, reducing repeated full-list filtering while preserving immediate input responsiveness.
- Activity Logs resets pagination when the debounced search or other filters change.
- Users table remounts only when the debounced query changes, rather than on every keystroke.

## Scope and safety
- No database schema, Supabase query, authentication, permissions, or business rules were changed.
- Excel and image/OCR import flows were not changed.
- This phase does not introduce virtualization or change page sizes.

## Validation
- Source changes were inspected after editing.
- A local production build could not be run in this environment because dependency installation did not complete before timeout. Run `npm run build` in the existing Windows project before deployment.
