# SCAG Calendar Table Hydration Fix

## Issue

React reported that a `<td>` element was rendered as a child of a `<div>` in the mobile-card representation of the shared operations table. This invalid HTML nesting can trigger browser DOM correction and a React hydration warning. The Calendar Events table exposed the issue, but the shared component could affect other modules using the same table.

## Fix

Updated `src/features/shared/OperationsShared.tsx` so mobile table cards render the contents of each supplied `<td>` rather than rendering the `<td>` element inside the mobile value `<div>`.

## Preserved

- Desktop table markup and semantics.
- Table pagination and page-size behavior.
- Existing cell contents, buttons, and event handlers.
- Supabase queries, database contracts, routing, authentication, and permissions.
- Existing responsive table/card layout and styling.

## Validation

- Source-level inspection: passed.
- Confirmed the mobile-card renderer no longer places a native `<td>` inside a `<div>`.
- Production build and browser hydration verification: pending in the local project environment.

## Merge instructions

Extract the ZIP into the existing SCAG project directory and allow the modified file to overwrite the existing copy. This is a merge update, not a full source replacement.
