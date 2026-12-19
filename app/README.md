# Serrano's Cap & Gown Management System (SCAG)

This repository is organized around one canonical React application source directory: `src/`. Do not merge loose component files into the project root.

## Project structure

```text
SCAG/
├── public/                 # PWA manifest, icons, offline page, static assets
├── src/                    # The only active React/TypeScript application source
│   ├── app/                # App routing
│   ├── components/         # Shared components and layout
│   ├── features/           # Feature modules (schools, students, finance, etc.)
│   ├── hooks/              # Shared React hooks
│   ├── lib/                # Supabase client, queries, helpers
│   ├── pwa/                # Service-worker registration
│   ├── styles/             # Application styles
│   └── types/              # Shared TypeScript types
├── supabase/
│   ├── functions/manage-user/ # Edge Function source and Deno import map
│   ├── migrations/         # Timestamped database migrations
│   └── config.toml         # Supabase local project configuration
├── database/
│   ├── snapshots/          # Schema snapshots (reference/backup; not migrations)
│   └── scripts/            # Manual diagnostic/maintenance SQL scripts
├── scripts/                # Local maintenance scripts
├── docs/                   # Setup and implementation notes
├── package.json
├── package-lock.json
├── tsconfig*.json
├── vite.config.ts
└── index.html
```

## Run locally

1. Copy `.env.example` to `.env.local` and enter the correct Supabase URL and publishable key.
2. Install dependencies with `npm ci`.
3. Start the development server with `npm run dev`.
4. Run `npm run build` before committing or deploying.

## Important file-management rules

- Edit application code only inside `src/`.
- Add new database migrations only inside `supabase/migrations/`, using a unique timestamped filename.
- Keep schema dumps in `database/snapshots/`; do not apply them as migrations.
- Keep one copy of each source file. Do not keep `src.zip`, `src (2).zip`, or extracted duplicate `.tsx`/`.css` files in the project root.
- Never commit `.env.local`, service-role keys, database passwords, or real student/finance backups.
- The `manage-user` Edge Function source is in `supabase/functions/manage-user/`.

## Notes

The original incremental ZIPs are not included inside this clean project archive. Keep them separately as historical backups, not merged into the active source tree.
