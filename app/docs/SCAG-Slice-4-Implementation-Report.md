# SCAG Slice 4 — Navigation and Application Shell

## Status

Implemented in source; production build and browser regression remain unverified because this working environment does not contain `node_modules` and dependency installation was not run.

## Source and structure work

- Promoted the loose, root-level shell source files into their canonical `src/components` and `src/components/layout` locations where matching source paths existed.
- Kept `src/` as the sole active application source tree.
- Moved project notes and implementation reports into `docs/`.
- Moved SQL migration files into `supabase/migrations/` without editing their contents.
- Moved schema snapshots and diagnostics into `supabase/reference/`.
- Moved previous source ZIPs and loose duplicate files into `archive/`; these are not imported by the application.
- Kept Vite/package configuration and public assets at the project root.
- Aligned `package.json` with the existing lockfile by declaring the already-locked `vite-plugin-pwa` dev dependency used by `vite.config.ts`.

## Navigation and shell changes

- Promoted the latest AppShell and mobile navigation components into canonical source paths.
- Preserved the five-destination mobile navigation model, with Finance shown only when the existing `finance.read` permission is present.
- Preserved the More sheet, including notification access and permission-aware destinations.
- Kept desktop sidebar navigation and active route handling.
- Added safe-area-aware bottom navigation sizing, active/pressed/focus states, and responsive visibility.
- Kept the header fixed while the page scrolls and added a translucent blurred surface.
- Preserved modal portal/backdrop layering; the existing modal backdrop already blurs the application shell behind it.
- Retained reduced-motion alternatives.

## Permission and business logic

No Supabase schema, query, RPC, business workflow, or permission definition was intentionally changed. Existing navigation checks for Finance and other restricted destinations were preserved. Admin/Staff access still requires runtime verification against real accounts.

## Static checks performed

- Relative TypeScript/TSX imports: no unresolved local imports found.
- CSS `@import` paths: no unresolved local imports found.
- Project root: one Vite package manifest and lockfile; active app source is under `src/`.
- Package manifest: `vite-plugin-pwa` declaration now matches the existing lockfile and Vite config usage.

## Not verified

- `npm ci` and production build (`npm run build`).
- Browser testing at phone, tablet, and desktop breakpoints.
- Keyboard, screen-reader, and real Admin/Staff permission regression.

Do not mark Slice 4 fully verified until those checks are run.
