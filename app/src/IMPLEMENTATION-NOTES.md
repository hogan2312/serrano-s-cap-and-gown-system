# SCAG Inventory and Employee Payroll Update

## Included changes

- Inventory remains a single page (`/inventory`) with three segmented button views: **Ready-to-Use**, **Needs Repair**, and **Damaged**. Only the selected category table is rendered.
- Each inventory view filters rows by the corresponding available, needs-repair, or damaged quantity and retains the existing inspect/condition workflow.
- Added **Employee Payroll** (`/payroll`) with employee directory, graduation-season periods, gross salary records, direct salary-advance recording, and partial/final salary payments.
- Salary advances have no pending/approval status: saving an advance records it as released immediately.
- Advances and final payments are deducted from the payroll balance. Database triggers prevent total advances/payments from exceeding gross salary less other deductions.
- Finance overview includes gross payroll in expenses and includes actual advance/final salary cash releases in the actual cash balance.
- Added mobile card layouts and responsive actions for payroll.

## Database migration

Apply `supabase/migrations/202612180005_employee_payroll_and_advances.sql` to the SCAG production project using the normal migration workflow:

```powershell
supabase migration list --remote
supabase db push --remote
```

Review the migration list and confirm only the expected new migration is pending before confirming the push. Do not run `supabase db reset --remote`.

The migration creates `employees`, `payroll_periods`, `payroll_records`, `salary_advances`, and `payroll_payments`, enables RLS, and uses the existing `finance.read` / `finance.manage` permission checks. It does not modify existing inventory, rentals, student, distribution, return, payment, or expense records.

## Payroll workflow

1. Add employees (they do not need SCAG login accounts).
2. Add a graduation season/payroll period.
3. Set each employee's gross salary and any other deductions for that season.
4. Record each advance when money is released. It immediately reduces the remaining payable amount.
5. Record one or more final salary payments. Partial settlements are supported.

A payroll record is unique per employee per season. Advances and final payments are retained as separate transaction records with date, payment method, optional reference, remarks, and recorder.

## Human Resources navigation update

- Reorganized the sidebar into a dedicated **Human Resources** group with three separate destinations: **Employees** (`/employees`), **Payroll** (`/payroll`), and **Salary Advances** (`/salary-advances`).
- All three destinations reuse the existing payroll data and transaction logic, but open directly to their relevant view. This avoids duplicating employee/payroll records or creating parallel workflows.
- Employees provides the employee directory and employee registration action.
- Payroll provides graduation-season setup, salary records, deductions, and final/partial settlement tracking.
- Salary Advances provides the released-advance ledger and a direct Record Advance action. No pending or approval status is used.
- No attendance, leave, or performance-management features are included.
- Existing responsive card layouts and mobile-friendly action controls are retained.


## Mobile PWA integration increment — 2026-12-19

- Wired the More menu's Notification Preferences entry to open the existing top-bar Notification Center using the `scag:open-notifications` browser event.
- The notification center refreshes its data when opened through this entry point.
- Existing notification access and database policies remain unchanged.
- Build verification is pending: this source-only ZIP does not include the project-root `tsconfig.json` (and does not include the full Vite project root), so `npm run build` cannot complete from this archive alone.


## Mobile PWA release hardening — Increment 10

- Hardened network-state tracking for browser resume, page restore, and visibility changes. The hook remains a browser connectivity hint only; API/database operations must still handle real request failures.
- Improved PWA update prompt accessibility, touch target sizes, safe-area placement, and duplicate-click protection while an update is applying.
- Improved install prompt handling for iPadOS desktop-style Safari user agents and made dismissal temporary (7 days) rather than permanent.
- Added responsive styling for update prompts without changing desktop application navigation.
- No offline write queue was introduced. SCAG continues to treat offline mode as read-only; financial, student, inventory, and administrative mutations require a successful online request.

### Release verification still required

The provided source archive contains the `src` folder and a `package.json` inside it, but does not contain the project root `index.html`, `tsconfig*.json`, Vite configuration, or the service-worker/manifest build configuration. Therefore a complete production build and real PWA install/update/offline test cannot be truthfully marked as passed from this archive alone. Restore these files from the full project root before running the release checklist.
