# SCAG Slice 2 — Core UI Primitives

**Status:** Implemented; runtime and production-build verification remain blocked by unavailable dependencies.

## Scope

Updated shared UI primitives only. No feature page, database migration, Supabase query, route, permission, or business workflow was intentionally changed.

## Files changed

- `src/components/ui/Button.tsx`
- `src/components/ui/Select.tsx`
- `src/components/ui/Modal.tsx`
- `src/components/ui/Toast.tsx`
- `src/components/ui/ToastProvider.tsx`
- `src/styles/components.css`

`ConfirmDialog.tsx`, `Input.tsx`, `AsyncState.tsx`, and `Skeleton.tsx` were inspected and retained without modification because their current contracts did not require a safe change in this slice. Existing callers and feature forms were inspected for shared Select usage.

## Implemented

### Button
- Added an explicit loading data state while preserving the existing `loading`, `loadingText`, disabled, variant, and magnetic-button contracts.
- Added restrained press compression and stronger keyboard focus treatment through shared CSS.
- Kept magnetic behavior opt-in; no dense table, toolbar, or navigation buttons were changed to magnetic buttons.

### Select / Combobox
- Changed the default search behavior to the agreed global threshold: 1–5 options render without a search input; 6+ options render an instant-filter search input.
- An explicit `searchable` prop can still force a caller-specific behavior when necessary.
- Preserved the existing controlled/uncontrolled value and synthetic `onChange` event shape used by current callers.
- Added placeholder support, hidden form-value serialization when `name` is supplied, empty-list and no-match states, disabled-option handling, keyboard movement, Home/End, Escape, active option tracking, and active-option scrolling.
- Added listbox/option semantics, expanded/controls/selected states, and accessible labels/descriptions on the trigger.
- Option count is calculated from the actual option children passed to the component, so upstream permission and dependency filtering is naturally reflected.

### Modal and ConfirmDialog
- Preserved the existing portal, focus trap, focus restoration, scroll lock, Escape, backdrop, and prevent-close behavior.
- Routed backdrop close through the current close callback and disabled the close button while `preventClose` is active.
- Added restrained origin-centred entrance feedback and consistent close-button hit area/focus treatment.
- ConfirmDialog was inspected; its existing soft/hard confirmation and loading safeguards remain unchanged.

### Toast and async feedback
- Added a labelled notification region and atomic announcement semantics to each toast.
- Preserved existing durations, duplicate-message suppression, queue cap, manual dismissal, and danger/error announcement priority.

### Motion and accessibility
- Added transform-only press feedback, subtle popover/modal entrance motion, visible focus rings, and reduced-motion overrides.
- Did not add rubber-banding or staggering to controls that do not have a suitable bounded/collection interaction.

## Business logic and contracts

- Supabase queries/schema/RPCs: unchanged.
- Routes and navigation: unchanged.
- Role/permission checks: unchanged.
- Feature workflows and payloads: unchanged.
- Existing Select `onChange` shape: preserved.
- Existing Button and Modal public props: preserved; Select adds optional `placeholder` and makes `searchable` automatic by default.

## Verification

- Source files and existing Select call sites inspected.
- CSS additions are in `src/styles/components.css`, which is imported by `src/index.css`.
- `npm ci --ignore-scripts --offline`: blocked because the npm cache does not contain the required `zlibjs` package tarball.
- `tsc -b --pretty false`: cannot complete because project dependencies and React type declarations are absent; output is dominated by missing-module/JSX-type errors. No successful TypeScript or production build is claimed.
- Browser interaction, screen-reader, mobile, and reduced-motion testing still need to be performed in an environment with dependencies installed.

## Remaining verification before marking the slice fully done

1. Install dependencies with the project's lockfile in a network-enabled environment.
2. Run `npm run build` and resolve any genuine TypeScript/build errors.
3. Test dropdown thresholds at 5 and 6 options, keyboard navigation, filtering, disabled options, and form submission.
4. Test modal focus trap/restoration, Escape/backdrop behavior, and pending-submit close prevention.
5. Test toast announcements/dismissal and reduced-motion behavior on desktop and mobile.
