# SCAG System UI/UX Standardization Plan

**Project:** Serrano's Cap and Gown Management System (SCAG)  
**Plan version:** 1.0  
**Status:** In progress  
**Scope:** Frontend presentation, navigation, responsive behavior, and reusable UI patterns.  
**Non-goal:** This plan does not authorize database schema changes, Supabase policy changes, or changes to rental, inventory, finance, or student business rules.

---

## 1. Objective

Establish one coherent, professional administrative application rather than a collection of independently styled modules. Every page should share the same application shell, spacing rules, typography, colors, component behavior, and responsive standards while retaining its existing workflows and data behavior.

## 2. Design principles

1. **Consistency:** A component should look and behave the same wherever it appears.
2. **Clarity:** Visual hierarchy should make page purpose, current context, actions, and status obvious.
3. **Responsive by design:** Layouts must work at desktop, tablet, and mobile widths without relying on browser zoom.
4. **Accessibility:** Keyboard focus, semantic controls, readable contrast, and reduced-motion preferences are required.
5. **Data safety:** UI refactoring must not alter Supabase queries, permissions, database records, or business rules unless separately approved.
6. **Progressive standardization:** Replace duplicated styles incrementally and verify each module before moving to the next.

## 3. Global application shell standard

### Desktop (greater than 1024px)
- Sidebar is fixed to the left edge and fills the viewport height.
- Sidebar target width: 260px.
- Workspace begins immediately after the sidebar; no overlap or gap.
- Header is sticky at the top of the workspace, full workspace width, target height 72px.
- Header and sidebar do not overlap; header is not a floating card.
- Main content scrolls naturally in the workspace/document flow.
- Sidebar navigation may scroll independently if its items exceed the viewport.

### Tablet and mobile (1024px and below)
- Sidebar becomes an off-canvas drawer; it does not reserve horizontal layout space.
- Header spans the full viewport width and shows a menu trigger.
- Drawer slides from the left over a dimmed backdrop.
- Drawer closes on backdrop click, Escape, and navigation selection.
- Background scrolling is locked while the drawer is open and restored on close.
- Mobile header target height: 60–64px.
- Controls must remain tappable and must not collide at 320px viewport width.

### Header content order
1. Navigation trigger (tablet/mobile only).
2. Compact SCAG brand mark/wordmark.
3. Current page label.
4. Notification control.
5. Account/profile control.

The page label may truncate gracefully; essential controls must remain visible.

## 4. Shared design tokens

Use the existing `styles/variables.css` and `styles/design-system.css` as the source of truth. Consolidate rather than create parallel token sets.

| Token area | Standard |
|---|---|
| Brand | Deep plum/navy navigation, restrained gold accent |
| Canvas | Soft neutral page background |
| Surface | White cards and panels |
| Text | High-contrast dark navy/slate; muted secondary text |
| Borders | Subtle neutral borders, consistent across modules |
| Radius | Small controls 8–10px; cards/modals 12–16px |
| Shadows | Subtle elevation only; avoid stacked heavy shadows |
| Spacing | 4px base rhythm; common gaps 8, 12, 16, 20, 24, 32px |
| Typography | DM Sans for interface; display serif only for selected page titles/brand moments |

Any future token changes should be made centrally and documented here.

## 5. Page layout standard

Every module should use the same outer content gutter and follow this hierarchy:

1. Page heading: eyebrow (optional), title, short description, primary action.
2. Summary metrics (when applicable).
3. Filters, tabs, or contextual toolbar.
4. Main content: table, cards, calendar, or workflow panels.
5. Secondary content and supporting information.

Target content padding:
- Desktop: 28–36px horizontal, 28px top.
- Tablet: 20–24px.
- Mobile: 12–16px.

Page content should use available workspace width with a sensible maximum width; avoid fixed widths that cause horizontal overflow.

## 6. Module-by-module standardization backlog

### Phase 1 — Application shell (implemented in this refresh; verify on device)
- [x] Fixed desktop sidebar with full-height navigation.
- [x] Sticky, full-width workspace header.
- [x] Tablet/mobile off-canvas navigation drawer.
- [x] Drawer backdrop, Escape close, navigation close, and scroll lock.
- [x] Shared responsive workspace content container.
- [ ] Verify keyboard focus handling and focus return to menu trigger.
- [ ] Verify at 320px, 375px, 768px, 1024px, 1366px, and wide desktop.

### Phase 2 — Shared page structure
- [x] Standardize page heading visual treatment and action alignment across modules.
- [x] Standardize page-level content width and vertical rhythm.
- [x] Remove conflicting legacy outer padding from operational module roots; retain module-specific inner spacing.
- [ ] Standardize empty, loading, error, and success states (scheduled for Phase 3 shared-state components).

### Phase 3 — Shared components
- [x] Buttons: primary, secondary, outline, danger, ghost, loading, disabled.
- [x] Shared card surface, spacing, border, and shadow baseline.
- [x] Shared DataTable header, row spacing, empty state, pagination, and overflow baseline.
- [x] Shared form-field label, hint, error, required indicator, and disabled-state baseline.
- [x] Shared modal sizing, scroll containment, sticky header, and responsive action placement; unique modal title IDs.
- [x] Status badge visual baseline and existing toast duration/alert behavior retained.
- [ ] Tabs, filter bars, dropdowns, and date controls (module-specific patterns still need audit).

### Phase 4 — Module audit

| Module | Audit focus | Status |
|---|---|---|
| Dashboard | Page heading, metrics, setup panels, activity area | Phase 2 layout standardized |
| Schools & Years | School cards, academic-year context, detail panels, actions | Phase 2 layout standardized |
| Students & Labels | Breadcrumbs, school/section cards, student table, batch/import flows | Phase 2 layout standardized |
| Inventory | Separate gown/cap sections, metrics, tables, filters, forms | Phase 2 layout standardized |
| Rentals | Rental setup, distribution and return records, balances, tabs | Phase 2 layout standardized |
| Finance | Summary cards, payment methods, school payments, expenses, manufacturing | Phase 2 layout standardized |
| Calendar | Calendar grid/list, event details, event forms | Phase 2 layout standardized |
| User Management | User table, role controls, create/edit forms | Phase 2 layout standardized |
| Roles & Permissions | Permission matrix and responsive controls | Phase 2 layout standardized |
| Activity Logs | Filters, audit table, details | Phase 2 layout standardized |

### Phase 5 — Responsive and accessibility QA
- [ ] No page-level horizontal overflow at supported widths.
- [ ] Tables scroll within their own containers when necessary.
- [ ] Forms and modals fit within mobile viewport and safe areas.
- [ ] Buttons and icon controls have accessible names and visible focus.
- [ ] Text and status colors meet readable contrast targets.
- [ ] Keyboard navigation works for menus, dialogs, dropdowns, and tabs.
- [ ] Reduced-motion preference is respected.
- [ ] Verify browser zoom at 200% for key workflows.

### Phase 6 — CSS cleanup and regression
- [ ] Inventory all CSS imports and remove obsolete duplicate declarations safely.
- [ ] Consolidate repeated values into design tokens.
- [ ] Remove dead selectors only after confirming no runtime use.
- [ ] Keep module-specific styles scoped to module class names.
- [ ] Run full TypeScript/Vite production build.
- [ ] Regression-test authentication, navigation, CRUD, import/export, rentals, returns, payments, and role permissions.

## 7. Responsive test matrix

| Viewport | Expected behavior |
|---|---|
| 320 × 640 | Compact header; drawer navigation; single-column forms/cards; no page overflow |
| 375 × 667 | Mobile layout; readable page actions; contained table scrolling |
| 768 × 1024 | Drawer navigation; two-column metrics where practical; adaptive forms |
| 1024 × 768 | Drawer navigation; full-width workspace |
| 1280 × 800 | Fixed 260px sidebar; sticky 72px header; desktop content gutters |
| 1440 × 900 | Same desktop shell; content width remains balanced |
| 1920 × 1080 | Content does not stretch excessively; sensible maximum width |

## 8. Implementation and change-control rules

- Work from the latest user-provided source archive, not an earlier patch archive.
- Preserve all existing route names, component behavior, API calls, Supabase queries, and permissions.
- Do not modify migrations or database schema as part of visual standardization.
- Do not add new CSS files unless explicitly justified; prefer existing shared stylesheets and module-scoped styles.
- Avoid broad element selectors that unintentionally change unrelated pages.
- Prefer shared components and CSS tokens over repeated one-off declarations.
- Deliver changes in reviewable phases with a concise changelog and test notes.
- If a module needs business-logic changes to support a visual change, stop and separate that work from the UI task.

## 9. Definition of done

The standardization effort is complete when all modules use the same application shell and shared design language, all key workflows remain functional, responsive tests pass at the matrix widths, the production build succeeds, and no database/business logic has been changed unintentionally.

## 10. Current refresh notes

This initial refresh updates the application shell and responsive foundation:
- `components/AppShell.tsx`: introduces a shared workspace content container and passes drawer state to the header.
- `components/layout/Sidebar.tsx`: locks background scrolling while the mobile drawer is open and retains Escape/navigation/backdrop close behavior.
- `components/layout/Sidebar.css`: fixed desktop sidebar and responsive off-canvas drawer.
- `components/layout/AppTopBar.tsx`: exposes the drawer state through `aria-expanded`.
- `styles/app.css`: resets conflicting legacy workspace sizing and establishes global content rhythm.
- `styles/components.css`: consolidates the shell header and shared responsive overrides.

This is a foundation pass, not a claim that every module has completed the full visual audit. The remaining backlog above is intentional and should guide future updates.


## 11. Phase 2 implementation notes (2026-12-14)

Phase 2 standardizes the page-level layout without changing data behavior:
- All primary modules now expose a consistent `page-container` root class.
- Dashboard, Schools & Years, Students & Labels, Inventory, Rentals, Finance, Calendar, User Management, Roles & Permissions, and Activity Logs share the same page-heading hierarchy and responsive action alignment.
- Operational pages no longer add a second outer padding layer on top of the workspace gutter.
- Rental, Finance, and Calendar headings use the shared page-header action wrapper.
- Summary cards, tabs, page actions, and admin tables receive consistent vertical rhythm and responsive wrapping.
- Existing module-specific inner layouts remain intact to avoid changing established workflows.

**Phase 2 validation status:** source-level edits completed. A full production build and viewport QA must be run in the user's complete project before marking the phase fully verified. No Supabase queries, database schema, routes, permissions, or business rules were intentionally changed.

## Phase 3 — Shared UI components and Activity Logs refinement

### Activity Logs page
- [x] Replace wide, ID-heavy table presentation with a compact audit table.
- [x] Resolve actor UUIDs to profile display names (username fallback; System for null actor).
- [x] Shorten linked record references to an eight-character readable reference.
- [x] Add free-text search across user, action, module, and record reference.
- [x] Add date filters: all time, today, last 7 days, last 30 days.
- [x] Add action and module filters, plus a clear-filters control.
- [x] Improve table overflow behavior and mobile filter layout.
- [ ] Verify profile lookup under production RLS policies.
- [ ] Verify date boundaries and search behavior with real production activity data.

### Remaining Phase 3 shared component work
- [ ] Audit and unify button variants and sizes.
- [ ] Audit card padding, borders, and headings.
- [ ] Standardize table density, empty states, loading states, and pagination.
- [ ] Standardize form fields, validation, and helper text.
- [ ] Standardize modal and confirmation dialog sizing and mobile behavior.
- [ ] Standardize status badges, tabs, toast notifications, and alert messages.


### Phase 3B — Shared component baseline (2026-12-14)
- Added opt-in loading state support to the shared Button component without changing existing call sites.
- Added an optional required marker to FormField; existing forms remain unchanged unless they opt in.
- Made Modal title/description IDs unique per instance to prevent duplicate accessible-name references when multiple dialogs are mounted.
- Consolidated shared card, form, table, pagination, modal, and button interaction styling in the existing components stylesheet.
- Added reduced-motion handling for the shared button spinner.

**Phase 3B validation status:** source-level changes only. No database, Supabase, route, permission, or business-rule changes. A full TypeScript build and visual QA must be completed in the full project before considering this phase verified.


## Phase 6 — Dashboard, reports, PWA shell, and backup operations (2026-12-14)

- [x] Replace dashboard placeholder metrics with live Supabase summaries.
- [x] Gate dashboard data requests by the relevant operations, finance, and audit permissions.
- [x] Add Reports to navigation and route handling.
- [x] Add CSV reports for inventory, rentals, students/schools, finance, calendar, and activity.
- [x] Require `reports.read` plus the source module permission for each report.
- [x] Add installable web app manifest and conservative offline shell caching.
- [x] Keep authenticated Supabase responses out of the service-worker cache.
- [x] Add a PowerShell backup export script and Windows Task Scheduler / staging restore guide.
- [ ] Run backup script against the linked remote project and verify all three dump files.
- [ ] Create and verify the daily Windows Task Scheduler job.
- [ ] Perform a staging restore drill.
- [ ] Implement offline write queue only after all write paths have consistent server-side idempotency and conflict handling.
- [ ] Complete live Supabase RLS tests and viewport QA.

**Phase 6 validation:** New TSX files passed syntax transpilation checks. Full dependency installation/build and live database tests remain to be run in the user's local environment. No database migration was added.
