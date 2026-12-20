# SCAG Routing Update

## What changed

- All primary modules now have stable browser URLs and continue to use React Router navigation.
- Finance subpages retain distinct URLs for overview, payment records, and expense records.
- Recognized nested school, student, inventory, calendar, reports, and HR record URLs resolve to their owning module.
- Unknown URLs now render a branded SCAG 404 page instead of silently redirecting to the dashboard.
- The 404 page shows the requested path and offers Dashboard and Back actions.
- Direct links, refreshes, and browser Back/Forward navigation are supported by the existing `BrowserRouter` setup.
- Direct links opened while signed out are retained as a post-login redirect, so the user returns to the requested page after signing in.
- Route-level permission checks mirror the permissions already used to show navigation items. Restricted pages redirect to the dashboard rather than being exposed by manually entering a URL.

## Main routes

| Module | URL |
|---|---|
| Dashboard | `/dashboard` |
| Schools | `/schools` |
| Students | `/students` |
| Inventory | `/inventory` |
| Finance overview | `/finance` |
| Payment records | `/finance/payments` |
| Expense records | `/finance/expenses` |
| Calendar | `/calendar` |
| Reports | `/reports` |
| Employees | `/employees` |
| Employee salary setup | `/salary-setup` |
| Payroll | `/payroll` |
| Salary advances | `/salary-advances` |
| User management | `/users` |
| Roles & permissions | `/role-permissions` |
| Activity logs | `/activity-logs` |

## Cleanup

The supplied archive contained a `src/node_modules` directory with only empty package directories and two TypeScript build-cache files. It was removed from the deliverable. Dependencies should be installed from `package.json` in the complete application project. No source modules were deleted based on guesses about whether they are used.

## Build note

The supplied ZIP contains the `src` tree and `package.json`, but not the complete application root (including `index.html`, Vite configuration, and TypeScript project configuration). A full production build therefore cannot be verified from this source-only archive. Apply the updated `src` folder to the complete SCAG project and run `npm run build` there.
