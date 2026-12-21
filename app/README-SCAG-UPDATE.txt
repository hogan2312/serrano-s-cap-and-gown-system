SCAG School Directory + Mobile Navigation Update

Changed:
- src/features/schools/AcademicYearsSchoolsPage.tsx
  * School directory cards now navigate directly to the school detail page.
  * Removed the expandable card details and the separate Open action.
  * Added School Info modal on the school detail page with contact person, contact number, gown and rental price.
  * Modal includes Edit School and Archive/Restore actions using existing handlers.
  * Desktop school name is clickable and the redundant Open action was removed.
- src/components/layout/MobileBottomNav.tsx
  * Added a shared active indicator element whose position tracks the active tab.
- src/index.css
  * Imports the new refinement stylesheet.
- src/styles/schools-and-mobile-nav-refinement.css (NEW)
  * Tightens school page side spacing and card padding.
  * Refines the search field and school cards.
  * Styles the School Info modal.
  * Restyles mobile bottom navigation in SCAG purple claymorphism and animates the active bubble between tabs.

Merge instructions:
1. Extract this ZIP into your existing project root (the folder containing src).
2. Allow the four files to merge/overwrite their matching paths.
3. The new stylesheet must be included at src/styles/schools-and-mobile-nav-refinement.css.
4. Do not delete any existing files.

No database schema or backend changes are included.

Validation:
- Changes were checked for expected JSX hooks, route navigation, modal action wiring, stylesheet import, and navigation indicator presence.
- A full npm build was not run here because this upload contains src only, not the full app package/dependencies. Run npm run build after merging.
