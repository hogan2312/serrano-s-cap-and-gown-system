# SCAG Activity Logging Setup

## Included changes

- `supabase/migrations/202612120001_activity_logging.sql`
  - Creates/ensures `activity_logs` and indexes.
  - Adds read access for active users with `audit.read` (including super admins).
  - Adds database triggers for profile, role, and permission-override changes.
  - Captures before/after values and the authenticated actor for direct client-side changes.
- `supabase/functions/manage-user/index.ts`
  - Records `USER_CREATED`, `USER_ACTIVATED`, and `USER_DEACTIVATED` from the trusted Edge Function.
  - Rolls back account creation/status changes if the corresponding audit insert fails.
- `src/`
  - Preserves the current frontend and permission-management integration.

## Deployment order

1. Back up the database.
2. Apply the migration to the linked Supabase project:
   `supabase db push`
3. Deploy the updated Edge Function:
   `supabase functions deploy manage-user`
4. Deploy/restart the frontend.
5. Test with an authorized admin account:
   - Create a user.
   - Change an existing user's role.
   - Change a profile's username/display name.
   - Grant a permission, deny a permission, and restore role default.
   - Activate and deactivate a different user.
6. Open Activity Logs and refresh the page.

## Expected actions

- `USER_CREATED`
- `ROLE_CHANGED` (or `ROLE_ASSIGNED` for a direct role insert)
- `USER_PROFILE_UPDATED`
- `USER_ACTIVATED`
- `USER_DEACTIVATED`
- `PERMISSION_GRANTED`
- `PERMISSION_DENIED`
- `PERMISSION_OVERRIDE_REMOVED`

## Important notes

- The database triggers intentionally skip writes executed with the service role because those requests have no `auth.uid()`. The `manage-user` Edge Function writes those audit records explicitly using the authenticated caller ID.
- Normal authenticated users do not receive direct INSERT/UPDATE/DELETE permissions on `activity_logs`.
- This migration assumes the existing `profiles`, `user_roles`, `role_permissions`, and `user_permission_overrides` tables and their columns match the current SCAG frontend/Edge Function.
- The supplied archive did not include the existing database migrations, so review this migration against your live schema and take a backup before applying it.
