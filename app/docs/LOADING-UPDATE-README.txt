SCAG Loading States - Syntax Fix

This package corrects accidental literal backslash-n sequences that were inserted into five TypeScript/TSX files in the previous loading-state update:
- src/components/ui/AsyncState.tsx
- src/components/ui/DataTable.tsx
- src/features/activity/ActivityLogs.tsx
- src/features/shared/CalendarPage.tsx
- src/features/shared/ReportsPage.tsx

The actual line breaks have been restored. The existing loading-state changes are preserved.

The project configuration includes tsconfig.app.json and tsconfig.node.json to satisfy the root tsconfig.json references.

Install/build locally:
  npm install
  npm run build
  npm run dev

No Supabase migrations or database data are changed by this patch.
