# SCAG Calendar Event Reminders

## Behavior

SCAG creates persistent, per-user notifications for active profiles when a planned or confirmed calendar event is:

- 7 days away
- 3 days away
- 1 day away

The daily job runs at 08:00 Philippines time (00:00 UTC). Cancelled and completed events are excluded. A unique reminder key prevents duplicate reminders if the job is run more than once.

The notification bell listens for changes to the signed-in user's `notifications` rows through Supabase Realtime. Existing row-level security continues to restrict users to their own notifications.

## Apply

1. Merge the included `src/components/layout/NotificationCenter.tsx` into the existing source tree.
2. Apply `supabase/migrations/202612210001_calendar_event_reminders.sql` to the linked Supabase project (SQL Editor or normal migration workflow).
3. Confirm the `scag-calendar-event-reminders` job exists in Supabase Cron and that `notifications` is included in `supabase_realtime`.

## Notes

- The migration uses the current SCAG schema: `calendar_events.event_date`, `calendar_events.status`, `school_academic_years`, `schools`, and `profiles`.
- Every active profile receives the event reminder. Existing RLS ensures each user can read only their own notifications.
- No calendar event, school, payment, or other business data is modified.
- If the project does not permit enabling `pg_cron` from SQL, enable the Cron extension in Supabase Dashboard, then rerun the migration.
