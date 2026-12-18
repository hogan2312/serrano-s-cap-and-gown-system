# SCAG dashboard and payroll header update

## Frontend
- Dashboard redesigned with a clear welcome hero, quick actions for payments, expenses, calendar, and salary advances, a business snapshot, finance summary, upcoming activities, and recent activity.
- Payroll academic-year selector moved into the Payroll page header action area.

## Database migration
Apply `supabase/migrations/202612180009_fix_employee_contact_constraint.sql` to the intended Supabase project.

The revised contact constraint allows an employee with a legacy invalid contact number to be deactivated without changing or deleting that number. Active employees must still have a null contact number or a number matching `XXXX-XXX-XXXX`. To reactivate a legacy record, correct its contact number first.

This migration changes only the `employees_contact_number_format` check constraint. It does not alter employee records or payroll data.

## Build
Run `npm install`, then `npm run build` in the project root. The source bundle excludes `node_modules`; use the project's package lock for dependency installation.
