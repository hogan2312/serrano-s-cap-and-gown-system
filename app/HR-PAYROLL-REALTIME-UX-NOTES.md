# HR, Payroll, Realtime and Interaction Updates

## Salary advances
- Search the salary advances register by employee name or employee code.
- The Record Advance action is in the Salary Advances section heading.
- Employee selection in the advance form is searchable.
- Recorded By displays the profile display name (username fallback), not the raw UUID.
- Advances can be recorded against an employee and academic year before the final gross salary exists. When the payroll record is created after graduation, the database links those advances and validates that their total does not exceed gross salary.

## Realtime
- The app subscribes to Supabase Postgres Changes for the app's public tables and invalidates React Query caches after changes, so other active sessions refresh without a manual reload.
- Migration 202612180008 adds the current public application tables to the `supabase_realtime` publication.
- Realtime requires the migration to be applied and the relevant tables to be included in the publication. Supabase RLS still controls which rows a signed-in user can receive.

## Responsive and motion system
- Global overflow clipping and fixed-layout/wrapping tables prevent page-level horizontal scrolling.
- Touch targets are enlarged; buttons use restrained hover lift and press compression.
- Panels enter with origin-aware overshoot; summary cards stagger; focused inputs use a subtle rubber-band response.
- Reduced-motion preferences disable animation and transforms.

## Migration
Apply `src/supabase/migrations/202612180008_realtime_searchable_salary_advances.sql` after the previous HR/payroll migrations. Back up the database first and test on development before production.
