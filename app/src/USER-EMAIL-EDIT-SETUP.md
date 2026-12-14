# User email editing (no database schema change)

The frontend does not read or write `profiles.email`. User profile listing and updates use only the existing `profiles` columns. The email field in Edit User is optional: enter a new email to change the account's Supabase Auth email, or leave it blank to update only the profile name/username.

Email changes are sent to the existing `manage-user` Supabase Edge Function using `action: "update-email"`. That function must perform the change with the Supabase Admin API on the server and enforce the existing user-management authorization. Do not expose a service-role key in the frontend.

The Edge Function source was not included in this project archive. If the deployed function does not already support `update-email`, that server-side function action must be added/deployed separately. No SQL migration or database column is required for the frontend fix.
