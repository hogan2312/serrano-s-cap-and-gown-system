# SCAG Slice 5J — Production Readiness & `manage-user` Security Audit

## Scope
Reviewed the supplied `manage-user` Supabase Edge Function and the supplied SQL privilege listing. Added the function source to `supabase/functions/manage-user/` and applied targeted authorization hardening. No live database changes or migrations were executed.

## Findings and changes

### Edge Function
1. Authentication and permission gate retained: the function requires a user session, an active profile, and `system.manage_users` permission (or the `super_admin` role).
2. Added target-role checks so only a Super Admin can inspect or modify another Super Admin account. Applied to email lookup, email updates, password changes, activation, and deactivation.
3. Only a Super Admin can create an `admin` account. Existing allowed roles (`admin`, `staff`, `finance_staff`) are retained.
4. Role assignment is now verified. If the requested role row is not actually updated, the operation is treated as a failure and the existing Auth-user rollback runs.
5. The endpoint accepts POST only.
6. Existing audit behavior is retained; password values are not written to audit logs.

### SQL privilege export — critical follow-up
The supplied listing shows `anon` has table-level `DELETE`, `INSERT`, `SELECT`, and `UPDATE` privileges (along with other privileges) on public tables. For example, `accounts` lists these grants to `anon`; `authenticated` also has broad table-level grants. fileciteturn1file0L3-L16

Table grants alone do not prove that rows are publicly readable or writable when RLS is enabled and policies are restrictive. However, these grants make the tables reachable by the `anon` role at the SQL privilege layer, so actual RLS policies and any permissive `anon` policies must be inspected. Do not assume RLS alone makes this safe.

No blanket `REVOKE` was applied. A broad revoke could break intentional public endpoints or application behavior. Run the read-only verification queries in `SCAG-Production-Security-Verification.sql`, review each policy and intended public access, then prepare a targeted migration.

## Verification status
- Supplied `manage-user.zip` inspected.
- Static source review and targeted patch applied.
- Deno runtime was not available; Edge Function type-check/deploy was not run.
- No live Supabase connection was used; live RLS behavior, grants, Auth actions, and audit writes remain unverified.
- No database migration was applied.
- Frontend production build was not newly verified in this slice.

## Deployment notes
Deploy only after reviewing permission assumptions and testing in a staging Supabase project. Verify that:
- staff without `system.manage_users` cannot call the function;
- a non-Super-Admin cannot inspect or modify a Super Admin;
- only a Super Admin can create an `admin`;
- role assignment failure rolls back the newly created Auth user;
- all actions create expected activity log entries;
- deactivated users cannot continue accessing protected data through existing sessions (this requires RLS/app authorization checks, not merely hiding routes).
