# SCAG reusable tables and pagination update

## What's included

- `src/components/ui/DataTable.tsx` — reusable, typed table component with client-side pagination, selectable page sizes, loading and empty states, and responsive horizontal scrolling.
- `src/features/users/UsersPage.tsx` — User Management now uses the shared table and paginates the filtered user list.
- `src/features/activity/ActivityLogs.tsx` — Activity Logs now uses the same table and pagination controls. It requests the activity rows in descending timestamp order.
- `src/styles/app.css` — shared table and pagination styling aligned with the application's navy, gold, and slate design.
- `src/types/permissions.ts` — ActivityLog.id supports the database's bigint identity value.

## Installation

1. Back up your current project.
2. Extract this ZIP.
3. Merge its `src` folder into your existing project's `src` folder, allowing the listed files to be replaced.
4. Run `npm run build` from the project root.
5. Run `npm run dev` and inspect User Management and Activity Logs.

## Pagination behavior

- Default: 10 rows per page.
- Available page sizes: 5, 10, 20, and 50.
- Search on User Management applies before pagination.
- Pagination is client-side: each page operates on the rows already fetched by the page. Activity Logs currently loads the rows returned by the Supabase query before paginating them in the browser.

The reusable component can also be used by future module tables by passing column definitions, row data, a stable row key, and optional loading/empty-state text.

## Validation

The three changed TSX files passed TypeScript transpilation syntax checks. A full project build was not run because this archive does not contain the project's installed dependencies or the referenced `tsconfig.app.json` and `tsconfig.node.json` files.
