# User email editing

- The User Accounts table no longer displays email addresses.
- The Edit Profile modal loads the current sign-in email from Supabase Auth and allows it to be changed.
- Emails are not read from or written to `public.profiles`; no database migration is needed.

## Deploy the Edge Function

Deploy the included `src/supabase/functions/manage-user/index.ts` as the `manage-user` Supabase Edge Function using your normal Supabase deployment workflow. The function supports `get-email` and `update-email`, checks the existing `system.manage_users` permission, uses the Supabase Admin Auth API, and writes an activity log for email changes.

Do not put a service-role key in the frontend. The Edge Function uses the privileged `ctx.supabaseAdmin` client already provided by the function runtime.
