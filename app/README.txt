SCAG Students Page – Gown Size Filter and Desktop Actions

Files to merge into your existing app:
- src/features/students/StudentsPage.tsx
- src/styles/responsive-overrides.css

Changes:
1. Replaced the gown-size dropdown with a numeric search input.
2. Added a Clear filter button whenever a gown-size filter is active.
3. Desktop now shows Edit and Archive/Restore buttons directly in each row.
4. Mobile retains the compact three-dot action menu to avoid crowding.
5. Existing student table presentation, search, server pagination, and Supabase query behavior are preserved.

After merging, run:
  npm run build

Then test the Students page at desktop width and at a mobile viewport.
