# Serrano's Cap & Gown Management System (SCAG)

## Development

1. Install the Node.js version compatible with the Vite toolchain.
2. Run `npm ci` from this directory.
3. Copy `.env.example` to `.env` and add the required Supabase public URL and anon key. Never commit real secrets.
4. Run `npm run dev`.
5. Run `npm run build` before deployment.

## Repository layout

```text
SCAG-Project/
├── src/                    # Active React + TypeScript application
│   ├── app/                # App composition and routing
│   ├── assets/             # Application assets
│   ├── audit/              # Audit logging utilities
│   ├── components/         # Shared UI and layout components
│   ├── features/           # Feature modules (students, schools, finance, etc.)
│   ├── hooks/              # Shared React hooks
│   ├── lib/                # Supabase, query, and domain utilities
│   ├── pages/              # Page-level components
│   ├── pwa/                # PWA registration
│   ├── styles/             # Application stylesheets
│   └── types/              # Shared TypeScript types
├── supabase/
│   ├── migrations/         # Ordered database migrations
│   └── reference/          # Schema snapshots and diagnostic SQL (not migrations)
├── docs/                   # Project notes and implementation reports
├── scripts/                # Local maintenance scripts
├── archive/                # Preserved historical snapshots; not imported at runtime
├── package.json
├── package-lock.json
├── vite.config.ts
└── README.md
```

## Important conventions

- Keep active application source inside `src/`.
- Keep ordered SQL migrations inside `supabase/migrations/`; schema snapshots belong in `supabase/reference/`.
- Keep project notes and implementation reports inside `docs/`.
- Do not commit `.env` or service-role credentials.
- Do not edit database schemas or permission rules as part of visual-only refactoring unless a separate migration/change is explicitly approved.

## Current refactoring progress

See `docs/SCAG-Slice-*-Implementation-Report.md` for slice-by-slice changes and verification limits. The current incremental work covers the design system, core UI primitives, motion, application shell, and the first Students/Labels adoption increment.
