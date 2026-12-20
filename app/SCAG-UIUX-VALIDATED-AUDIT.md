# SCAG UI/UX Validated Audit

## Scope and method

This is a read-only validation of `ui-ux-report.html` against the current SCAG source tree. No application code, business logic, Supabase integration, database contract, or existing design direction was changed.

The report contains **2,880 located findings**. Its scanner included both the live `src` tree and `archive/loose-duplicates`, and it evaluates individual declarations rather than the rendered CSS cascade. The active application imports `src/index.css` from `src/main.tsx`; its ordered imports are the basis for the cascade conclusions below.

| Scope | Located findings | Validation disposition |
| --- | ---: | --- |
| Active `src` files | 1,473 | Normalized below; most are repeated static-rule observations, not independently actionable defects. |
| `archive/loose-duplicates` | 1,407 | Archived duplicate/outdated implementation; not imported by the application. |
| `archive/source-snapshots` | 0 | ZIP/TGZ snapshots; not application input. |

## Executive result

There are **no verified P0 defects** from this report. The report's 55 “Critical” entries should not be treated as 55 production-critical issues: every critical entry is either a dark-surface contrast calculation using a white background, an obsolete/overridden declaration, a dormant selector, or an advisory contrast issue that is lower priority than the report states.

The highest-value work is a small, controlled accessibility pass: fix the few live light-surface secondary-text and placeholder colors that remain below the intended AA target, then verify representative desktop and mobile views in a browser. Do this centrally using the existing token layer, not by applying every suggested literal replacement.

## Complete normalized finding register

The following accounts for every finding in the generated report. Repeated occurrences of the same rule/property are intentionally grouped; the report counts a declaration and its variants separately.

| Audit family | Active count | Archived count | Validated result |
| --- | ---: | ---: | --- |
| Off-scale spacing | 892 | 856 | P3 / mostly false-positive heuristic. The project deliberately uses 1–3, 5–7, 9–15, 18, 22, and responsive `clamp()` values. They form component-level rhythm and cannot be deemed defects from a numeric scale check. Consolidate only as part of a planned token refactor. |
| Text too small | 322 | 289 | Mostly P2/P3. The scanner flags caption, metadata, labels, navigation, and compact-table text without assessing viewport, role, zoom, or responsive rules. Review only user-critical text at real breakpoints; do not bulk-increase all font sizes. |
| Low text contrast | 123 | 115 | See the validated contrast register. Many are cascade/background false positives; a limited set of light-surface muted/placeholder text merits P1 remediation. |
| Touch target too small | 53 | 41 | P2. The report applies the optional 44×44 enhanced target to desktop controls and inline table actions. The final responsive layer already raises general workspace controls to `min-height:44px`; remaining compact targets need a task-by-task mobile check. |
| Invisible surface boundary | 14 | 11 | P2. Visual refinement only; inspect in browser before changing intentional card/dialog boundaries. |
| Missing accessible label | 69 | 58 | Mostly false positives caused by JSX wrappers and shared `Input`/`Select` components. See form-label validation. |
| Near-duplicate colors | 0 | 37 | Archived only; no live action. |

Counts may differ slightly from the source-file total because a single static finding can contain multiple values/selectors. They nevertheless cover all 2,880 records by report family and scope.

## Verified active findings and priorities

### P0 — Critical

None verified. No report finding demonstrated a production-blocking accessibility or usability failure after the final active CSS cascade and component markup were considered.

### P1 — Major visual and UX problems

| Finding | Active file / selector | Selector applied? / cascade result | Recommendation | Complexity | Dependencies |
| --- | --- | --- | --- | --- | --- |
| Low-contrast secondary text on light surfaces | `src/styles/components.css` — `.activity-time`, `.activity-empty`, `.notification-item__content time`; `src/styles/consistency.css` — `.sign-in-footnote` | `activity-*` is instantiated in `ActivityLogs.tsx`; `sign-in-footnote` requires route-level visual confirmation. The `!important` on `.activity-empty` prevents the later consistency color from winning. Notification time is present in the shared notification UI but its initial value is duplicated in `layout.css` and `components.css`. | Set a single accessible muted text token for light surfaces and remove/replace the hard-coded values where those selectors are actually rendered. Keep the hierarchy but target normal-text AA where text is required to read. | Low–medium | Establish token ownership first; test Activity Logs, notifications, and auth screens. |
| Placeholder text below the desired contrast level | `src/styles/design-system.css:37`, `src/styles/components.css:12`, `src/styles/login.css:217` | The generic placeholder rules apply to native fields. `quality-polish.css` is **not imported**, so its later placeholder rule is dormant and has no runtime effect. Auth placeholder is a real selector in `SignInScreen.tsx`. | Define an accessible placeholder token, apply it in the design system, then preserve an auth-specific value only if it also passes on its actual field background. Do not use placeholder text as the sole label. | Low | Coordinate with the label audit and check disabled fields separately. |
| Light-surface disabled form control text | `src/styles/components.css:389`, `src/styles/polish.css:57` | Both rules are active. Disabled controls also receive global opacity, so computed appearance must be checked in a browser. WCAG contrast requirements generally do not apply to disabled controls, but information should remain legible when it is needed. | Treat as usability enhancement: improve only disabled values users must read; otherwise retain the intentional disabled affordance. The report's unconditional 4.5:1 fix is not automatically appropriate. | Low | Requires visual regression check of forms. |

### P2 — Design consistency improvements

| Finding group | Active source | Validation | Recommendation | Complexity | Dependencies |
| --- | --- | --- | --- | --- | --- |
| Compact mobile and inline controls | `components.css`, `modules.css`, `mobile-shell.css`, `responsive.css`, `responsive-overrides.css`, `polish.css`, `final-ux-overrides.css`, `labels.css`, `login.css` | The final layer at `responsive-overrides.css:399` already sets general workspace controls to 44px. The scanner still reports earlier 30–42px rules and applies AAA to desktop pagination, tabs, close buttons, and dense actions. | Audit only touch-first routes at ≤760px. Increase physical hit area (not necessarily visible button size) for controls users tap frequently; keep dense desktop table actions compact where pointer use is expected. | Medium | Must follow responsive visual testing; coordinate shared Button, pagination, calendar, OCR, and mobile shell behavior. |
| Color-token duplication / palette consistency | Live CSS uses both tokenized and literal color layers | The report's near-duplicate-color entries are archive-only. Live contrast findings reveal genuine fragmentation: repeated muted text literals and older `--text-muted` / `--scag-muted` aliases coexist. | Add/normalize semantic tokens only when changing a validated live state. Do not mechanically replace all colors; dark sidebar/hero/mobile surfaces use intentionally different palettes. | Medium | Should precede broad contrast remediation. |
| Repeated legacy CSS declarations | `app.css`, `components.css`, `layout.css`, `modules.css`, `polish.css`, `final-ux-overrides.css`, `mobile-shell.css` | Active import order has later compatibility/override layers. Earlier rules are often present but do not determine the rendered result. Examples: notification styles occur in more than one file; sidebar labels are restyled later; topbar styles are redefined for mobile. | Plan a separate stylesheet-consolidation change with screenshot coverage. Do not make piecemeal scanner-driven edits. | High | Token decisions and regression coverage required. |
| Small text / surface-boundary rules | All active style modules listed in the source inventory | Automated rules cannot assess semantic role, browser zoom, background, or mobile breakpoint. | Review as grouped design-system work, prioritizing only labels/captions essential to completing tasks. | Medium | Needs visual QA; no data-contract dependency. |

### P3 — Minor polish and optional enhancements

| Finding group | Result | Recommendation |
| --- | --- | --- |
| 892 off-scale-spacing records | False-positive-prone style heuristic, not a defect register. Responsive and component-specific spacing is intentionally non-uniform. | Retain current values unless a concrete layout problem is observed. Establish spacing tokens only during a deliberate refactor. |
| “Near duplicate” archived colors | Archive-only. | No runtime action. |
| Optional 44px target-size upgrades | Valuable enhancement, but not a blanket WCAG AA defect. | Address alongside the P2 touch-first review. |

## Critical findings: individual validation

All 28 active “Critical” report entries were checked against the relevant selector, import order, and known rendered surface.

| Report selector(s) | Outcome | Why the proposed literal fix is / is not appropriate |
| --- | --- | --- |
| `.metric-card span` | **Unused/outdated selector.** No live TSX instantiates `metric-card`; the declaration remains in `app.css`. | Do not change just for the audit. Remove or consolidate only in a dedicated legacy-CSS cleanup. |
| `.dashboard-hero__eyebrow`; `.dashboard-redesign .dashboard-hero__eyebrow, .dashboard-redesign .dashboard-today` | **False-positive measurement; selector is active.** `Dashboard.tsx` uses the redesign class, and `app.css:571` supplies a dark purple gradient. The later `final-ux-overrides.css:162` rule wins. | Do not substitute the suggested dark gray, which would be wrong on the dark hero. Verify actual contrast over the gradient; tune a light lavender/white value only if needed. |
| `.ui-input::placeholder, .ui-textarea::placeholder`; `input::placeholder, textarea::placeholder`; `.scg-auth__field input::placeholder` | **Active, advisory P1.** Generic and auth rules apply; the final active generic rule depends on specificity and component class. | A central semantic placeholder color is appropriate, but the report's background assumption and per-rule literal changes should not be applied independently. |
| `.ops-no-records` (components/modules) | **Active, but duplicated and cascade-conflicted.** It is used by Finance, Payroll, and Operations. Its `!important` color remains dominant over later non-important consistency styling. | Consolidate the selector and choose one accessible muted token; do not edit both duplicate declarations independently. |
| `.notification-item__content time` (components/layout) | **Active selector, duplicate source implementation.** Layout and components define the same notification block; final winner depends on import order/specificity. | Fix only after identifying the retained notification rule in a cleanup; then use an accessible muted token. |
| `.activity-time`, `.activity-empty` | **Active and verified.** Used by `ActivityLogs.tsx`; `activity-empty` uses `!important`. | Appropriate to improve, but centralize under the muted-text token and preserve empty-state hierarchy. |
| `.ui-form-field :is(input, select, textarea):disabled`; `.workspace-content :is(input, select, textarea):disabled` | **Active but not a strict AA failure.** Disabled elements have opacity applied elsewhere. | The report’s 4.5:1 requirement is not automatically applicable. Improve only information-bearing disabled fields after UI review. |
| `.sign-in-footnote` | **Potentially active; route-level confirmation required.** Rule is live, but the audit did not prove the current sign-in flow renders it. | If rendered, use the shared muted token; otherwise treat as outdated CSS. |
| `.app-nav-accordion__chevron` | **Active, false-positive background.** `Sidebar.tsx` uses it inside the dark sidebar. | Do not change to the suggested dark value; assess light-on-dark contrast on the real sidebar. |
| `.app-profile__text small`; `.app-profile-menu--sidebar .app-profile__text small` | **Earlier values overridden.** Later `components.css` and `polish.css` rules set the active presentation; sidebar is a dark surface. | Do not edit the old `layout.css` / `modules.css` values in isolation. |
| `.scag-mobile-more-page__eyebrow`, intro `p`, intro `small` | **Active, false-positive background.** The parent has a dark purple gradient at `mobile-shell.css:285`. | Do not apply dark-gray-on-white suggestion. Verify light-on-gradient contrast instead. |
| `.app-topbar`; `.app-topbar .notification-trigger` | **Mobile-only, false-positive background.** The flagged values are within a mobile media rule that supplies a dark gradient at `mobile-shell.css:333`. | Do not change white foreground to gray; it would reduce contrast on the actual surface. |
| `.school-management-flow i` | **Outdated/unverified selector.** It uses the older `--text-muted` alias; no current component use was found. | No isolated change. Resolve during token/legacy-style consolidation if the flow returns. |
| `.app-sidebar__brand span`, `.app-nav-group-label`, sidebar profile small | **Outdated or overridden.** Current Sidebar markup uses `app-sidebar__brand-header`; later polish rules also supersede the reported label color. | Do not apply report fixes to stale selectors. |
| `.workspace-content :where(input, select, textarea)::placeholder` in `quality-polish.css` | **Unused source file.** `quality-polish.css` is not imported from `index.css` or any TS/TSX module. | No runtime fix. If the file is intentionally reintroduced, reassess its rules then. |

## Form-label validation

The report raises 69 active and 58 archive “missing label” findings. It is not reliable for this codebase because it checks JSX nodes without resolving component contracts, `htmlFor`/`id` pairs, `aria-label`, surrounding labels, modal labels, or hidden implementation inputs.

Verified false-positive patterns include:

- `src/components/ui/Input.tsx` is a generic forwarding component; it cannot itself supply a label. Its consumers provide the accessible name.
- `src/components/ui/Select.tsx` forwards `aria-label`, `aria-labelledby`, and `aria-describedby`; its search input has an `aria-label`.
- `ConfirmDialog.tsx` pairs the confirmation input with a generated `label htmlFor`.
- `DestructiveConfirmDialog.tsx` nests its inputs inside labels.
- `SignInScreen.tsx` pairs email and password inputs with generated IDs and labels.

Potential review candidates, not confirmed failures: each custom `Input`/`Select` consumer without a visible label or explicit `aria-label`, especially search/filter controls in Finance, Students, Inventory, Users, Academic Years, Reports, and Activity Logs. Validate these in the rendered DOM before edits. Do not add duplicate labels to controls that already have an accessible name.

## Archived, duplicate, unused, and outdated files

`archive/loose-duplicates` is not referenced by application imports, Vite configuration, or `src`. Its 1,407 findings are non-runtime findings. The folder contains old loose copies of the same domain components and styles (for example `app.css`, `components.css`, `modules.css`, `Dashboard.tsx`, `StudentsPage.tsx`, and auth/user pages), so these findings are categorized as **archived / duplicate / outdated** rather than fix targets.

`archive/source-snapshots` contains compressed snapshots (`src.zip`, `src (2).zip`, and `xlsx-0.20.3.tgz`) and is not part of the application bundle.

Among files under `src`, `styles/quality-polish.css` is **unused at runtime** because it is not imported. Several reported selectors in imported CSS are **outdated declarations**: they are present in earlier layers but have no matching current markup or are overridden by later imported layers. Retain them until a separately scoped cleanup because deletion needs visual regression verification.

## Active source inventory affected by report findings

### Active CSS imports

`src/index.css` imports: `variables.css`, `design-system.css`, `global.css`, `layers.css`, `app.css`, `components.css`, `layout.css`, `app-layout.css`, `modules.css`, `consistency.css`, `responsive.css`, `polish.css`, `responsive-overrides.css`, `final-ux-overrides.css`, `motion-and-responsive.css`, `labels.css`, and `mobile-shell.css`. The report cites all except the foundational files in the expected places. The final three responsive/polish layers are especially important when validating an earlier declaration.

### Active TSX sources cited by label findings

`components/layout/Sidebar.tsx`, `components/ui/ConfirmDialog.tsx`, `components/ui/Input.tsx`, `components/ui/Select.tsx`, `components/DestructiveConfirmDialog.tsx`, `pages/LoginPage.tsx`, and feature pages for activity, auth, inventory, roles, schools, shared finance/operations/payroll/reports, students, and users.

## Recommended implementation sequence

1. Establish ownership for semantic text tokens (`primary`, light-surface muted, dark-surface muted, placeholder, disabled). This is the prerequisite for safe contrast fixes.
2. Fix verified light-surface muted text and placeholders in the retained shared rules; remove conflicting `!important` only where cascade tests show it is safe.
3. Browser-test representative routes: Dashboard, Activity Logs, Finance/Payroll empty states, notifications, Sign In, sidebar, and mobile More menu. Test desktop plus ≤760px width, keyboard focus, and 200% zoom.
4. Perform a targeted accessible-name DOM audit of actual controls. Resolve only controls with no computed accessible name.
5. In a separate change, consolidate duplicated/outdated CSS layers and optionally introduce spacing tokens. This has the greatest regression risk and should not be mixed with accessibility color changes.

## Constraints preserved

No recommendations require changing SCAG business logic, Supabase calls, database schema/contracts, routing behavior, or the established purple/navy/gold design direction. The suggested approach preserves that direction by separating light-surface and dark-surface semantic tokens rather than applying the report’s context-blind literal substitutions.
