# SCAG Phase 2.1 — Centralized Toast Notifications

## What changed
- Added `ToastProvider` and `useNotifications()` as the shared application-wide toast API.
- Added a single fixed toast region that can display up to four notifications.
- Added success, danger, info, and warning variants.
- Notifications auto-dismiss (4.5 seconds by default; errors use 6 seconds), can be dismissed manually, and identical active messages are not stacked.
- Migrated User Management and User Permission Overrides from page-local feedback to the shared provider.
- Kept the existing persistent notification bell/center separate; it reads database notifications and is not replaced by transient toast messages.

## Usage in other modules
```tsx
import { useNotifications } from "../../components/ui/ToastProvider";

const { notify } = useNotifications();
notify("Changes saved successfully.");
notify("Unable to save changes.", { type: "danger" });
notify("Please review the entered values.", { type: "warning" });
notify("Background sync completed.", { type: "info", duration: 3000 });
```

The hook must be called by components rendered inside the authenticated `AppShell`, where `ToastProvider` is mounted.

## Files changed
- `src/components/ui/Toast.tsx`
- `src/components/ui/ToastProvider.tsx` (new)
- `src/components/AppShell.tsx`
- `src/features/users/UsersPage.tsx`
- `src/features/users/UserPermissions.tsx`
- `src/styles/polish.css`

## Validation note
A production build could not be completed in this environment because the supplied `node_modules` contains Windows-specific TypeScript launchers and is missing the Linux native Rolldown binding. Run `npm install` and `npm run build` in the Windows project folder after applying the ZIP.
