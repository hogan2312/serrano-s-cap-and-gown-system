# Serrano's Cap and Gown Management System

The application is a React and TypeScript frontend for the management system. It connects to Supabase for authentication and the PostgreSQL database.

## Local setup

1. Create a Supabase project and apply the migration in `../supabase/migrations/` through the Supabase CLI or SQL Editor.
2. In this folder, copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` from the project’s Connect dialog.
4. Install and run the app:

   ```powershell
   npm install
   npm run dev
   ```

## First administrator

The migration creates a profile and assigns the `staff` role when a Supabase Auth user is created. Before a normal user can administer the system, promote the intended owner to `super_admin` from the Supabase SQL Editor after that person has registered:

```sql
update public.user_roles
set role = 'super_admin'
where user_id = (
  select id from auth.users where email = 'owner@example.com'
);
```

Replace the sample email with the owner’s real account email. Do this only for the intended business owner. The app will later provide an administrator account-management screen.

## Notes

- The frontend currently uses Supabase email/password authentication. The business-facing username field is modeled in the database; a username sign-in endpoint will be added after account administration is implemented.
- The initial migration establishes the core schema, Row Level Security, audit records, and return-quantity protection. The next migration will add controlled inventory transaction functions after the school-level distribution / size-level inventory reconciliation rule is confirmed.
