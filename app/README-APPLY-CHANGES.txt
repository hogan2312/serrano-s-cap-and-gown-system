SCAG Students Page UX Refinements

Apply by extracting the src folder into your existing SCAG app directory and allowing it to merge/overwrite files.

Changes:
1. Removed the Last Updated column from the Students table. Change history remains available in Activity Logs.
2. Kept the Students page as a traditional table on mobile, but removed horizontal scrolling. The three columns are sized to fit the viewport.
3. Replaced the row-level Edit/Archive buttons with a compact three-dot action menu. Clicking it reveals the available actions.
4. Consolidated the toolbar into a More actions dropdown containing:
   - Import Lists
   - Download Labels (PDF)
   - Download Labels (Word)
   The Add Student button remains visible as the primary action.
5. Changed the label layout to a real four-column table grid. Each student label occupies an individual table cell, with eight rows per A4 page.
6. PDF download now generates an actual .pdf file directly in the browser. It does not open a print dialog and does not rely on browser Print / Save as PDF.
7. Word download uses the same four-column table layout.

No database, Supabase, package, lockfile, or TypeScript configuration changes are included.

After applying, run:
  npm run build
  npm run dev

Please test the Students page at 320px, 375px, 390px, and desktop widths. Confirm that the table fits without horizontal scrolling and that both label downloads open as expected.
