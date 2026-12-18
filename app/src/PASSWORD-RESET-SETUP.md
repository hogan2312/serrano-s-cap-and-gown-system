# SCAG Password Reset Flow

This update adds a self-service password recovery flow using Supabase Auth.

## Included changes

- Adds **Forgot your password?** to the sign-in screen.
- Adds an email request screen using `supabase.auth.resetPasswordForEmail`.
- Redirects recovery emails to `/?auth=reset-password` on the current site origin.
- Detects the Supabase recovery session and displays a new-password form.
- Validates a minimum of 8 characters and matching confirmation.
- Updates the password with `supabase.auth.updateUser`.
- Signs out the recovery session when the user chooses **Return to sign in**.
- Displays generic confirmation after requesting an email so the UI does not reveal whether an email address is registered.

## Installation

1. Back up the current project.
2. Extract this ZIP into the project root and merge the included `src` folder with the existing `src` folder.
3. Allow these included files to replace their existing versions:
   - `src/app/App.tsx`
   - `src/features/auth/SignInScreen.tsx`
   - `src/features/auth/ResetPasswordPage.tsx`
   - `src/styles/app.css`
4. Add the new file `src/features/auth/ForgotPasswordPage.tsx`.
5. No database migration or service-role key is required for this flow.

## Required Supabase configuration

In the Supabase Dashboard, open **Authentication → URL Configuration**.

Add the exact redirect URLs used by your environments to **Redirect URLs**, for example:

- Local Vite: `http://localhost:5173/?auth=reset-password`
- Production: `https://YOUR-PRODUCTION-DOMAIN/?auth=reset-password`

Replace the production example with the real deployed domain. If your local Vite server uses a different port, use that exact origin instead.

Set the **Site URL** to the production application URL. The redirect URLs list should include each development/production reset callback you intend to use.

Under **Authentication → Email Templates → Reset Password**, make sure the template uses Supabase's confirmation URL (normally `{{ .ConfirmationURL }}`) so the recovery token is verified by Supabase before redirecting to the app.

For production use, configure a reliable custom SMTP provider in Supabase Auth rather than relying on the default email service's testing limits.

## Test procedure

1. Run the app and open the sign-in page.
2. Select **Forgot your password?**.
3. Enter an email address belonging to a test account.
4. Confirm the generic success message appears.
5. Open the email and follow the reset link in the same environment where the redirect URL is allow-listed.
6. Confirm the **Choose a new password** screen appears.
7. Test a password shorter than 8 characters and mismatched confirmation; both should be rejected.
8. Enter a valid new password and submit.
9. Select **Return to sign in** and sign in with the new password.
10. Confirm the old password no longer works.
11. Test an expired/used link; the app should ask the user to request a new link.

## Notes

- This is a self-service email recovery flow. It does not let an administrator view or set another user's password.
- Password reset is handled by Supabase Auth; no plaintext password is stored in SCAG tables.
- If the link returns to the app but says it is invalid/expired, check that the exact callback URL is allow-listed and that the email template is using `{{ .ConfirmationURL }}`.
- The app-side syntax of the changed TSX files was checked. A complete project build was not run because the supplied project archive does not include all referenced TypeScript build configuration files (such as `tsconfig.app.json` and `tsconfig.node.json`).
