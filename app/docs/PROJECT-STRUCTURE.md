# SCAG project organization

## Canonical locations

| Content | Location |
|---|---|
| React/TypeScript components and pages | `src/` |
| Styles | `src/styles/` |
| Public icons and PWA files | `public/` |
| Supabase Edge Function | `supabase/functions/manage-user/` |
| Database migrations | `supabase/migrations/` |
| Schema snapshots | `database/snapshots/` |
| Manual SQL diagnostics | `database/scripts/` |
| Backup script | `scripts/` |
| Setup and implementation docs | `docs/` |

## Cleanup decisions

The source archive contained many root-level `.tsx`, `.ts`, and `.css` files that duplicated files already present under `src/`. Some copies differed, but the application entry point imports `src/main.tsx`, so the active `src/` tree is retained as the single source of truth. The root-level copies and nested `src.zip` archives were excluded from this clean package; the original archive remains a separate backup.

The root SQL migrations were moved into `supabase/migrations/`. The two full schema dumps were separated into `database/snapshots/`, while manual diagnostic SQL was placed in `database/scripts/`. The Edge Function entrypoint and Deno import map were placed under the path referenced by `supabase/config.toml`.

This is a file-organization pass. It does not claim to resolve outstanding application, database, RLS, OCR, or device-testing checklist items.
