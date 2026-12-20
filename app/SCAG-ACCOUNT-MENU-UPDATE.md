# SCAG Account Menu Update

## Changes
- Added a compact circular profile/initials icon beside the notification control in the application top bar.
- Clicking the profile icon opens an account popover showing the signed-in identity and the existing confirmed Sign out action.
- Removed the duplicate profile control from the sidebar footer.
- Removed Log Out and its confirmation dialog from the mobile More page.
- Reused the existing `UserProfile` sign-out confirmation and existing `onSignOut` handler; authentication behavior and logout destination remain unchanged.

## Files
- `src/components/AppShell.tsx`
- `src/components/layout/AppTopBar.tsx`
- `src/components/layout/Sidebar.tsx`
- `src/components/layout/UserProfile.tsx`
- `src/components/layout/MobileMoreMenu.tsx`
- `src/styles/components.css`

## Validation
- Source-level review completed.
- No Supabase queries, database contracts, route definitions, or permission rules changed.
- Production build and browser interaction checks should be run locally after merging.
