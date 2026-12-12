# SCAG — Change Password in User Management

## What's included
- A **Change Password** action on each user row in User Management.
- A form that requires a new password and confirmation (minimum 8 characters).
- A secure Supabase Edge Function action using the server-side admin client. The service-role credential is never sent to the browser.
- Permission checks using the existing `system.manage_users` permission.
- Protection against changing your own password from User Management; use the existing Forgot Password/self-service flow for your own account.
- A Super Admin account's password can only be changed by another Super Admin.
- An activity log entry (`USER_PASSWORD_CHANGED`) that never stores the password.

## Install
1. Back up your project.
2. Merge the included `src/` and `supabase/` folders into your project root.
3. Deploy the updated Edge Function:
   ```bash
   supabase functions deploy manage-user
   ```
4. Apply the migration to the linked remote Supabase project:
   ```bash
   supabase db push --remote
   ```
5. Restart the frontend:
   ```bash
   npm run dev
   ```

## Test
1. Sign in as an account with `system.manage_users` permission.
2. Open User Management.
3. Choose **Change Password** for another user.
4. Try a password shorter than 8 characters and mismatched confirmation; both should be rejected before submission.
5. Set a valid password and confirm.
6. Verify the target user can sign in with the new password and the previous password no longer works.
7. Open Activity Logs and verify a `USER_PASSWORD_CHANGED` event exists. Confirm no password value appears in the log.
8. Verify a non-Super Admin cannot change a Super Admin's password, and the current user cannot use this action on their own account.

## Notes
- No service-role key or password is added to frontend environment variables.
- This action immediately replaces the target user's password. Notify the user securely of the new credential, or have them use the self-service reset flow afterward.
- A full frontend build and live Supabase test must still be run in your project environment.
