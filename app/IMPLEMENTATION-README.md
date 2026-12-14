# SCAG — School-Based Finance Payment Fix

## What changed

- Updated the payment guard trigger so a payment with `rental_id = NULL` can be saved when it has a valid `school_academic_year_id`.
- Kept the original rental-based validation for legacy payments that still have a `rental_id`.
- Kept historical rental records and payment rows intact; no tables or historical records are deleted.
- The Finance page already inserts new payments using `school_academic_year_id` and `rental_id: null`.

## Apply the database migration

From the project root, run:

```powershell
supabase db push
```

Make sure the CLI is linked to the intended SCAG Supabase project before pushing. The migration added by this update is:

`supabase/migrations/202612140006_allow_school_based_payments.sql`

If you manage migrations manually, run that SQL file in the Supabase SQL Editor instead. Do not do both unless you know the migration has not already been applied.

## Then

1. Restart the Vite development server.
2. Refresh the SCAG application.
3. Try recording a payment against a school and academic year again.
4. If it still fails, share the new Supabase error object (code, message, details, hint).

The `tesseract.js` optional postinstall warning from npm is unrelated to this Finance payment issue.
