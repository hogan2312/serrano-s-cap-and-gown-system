-- SCAG calendar reminders: one notification per active user at 7, 3, and 1 day before an event.
-- Run this migration in Supabase SQL Editor or through the project's migration workflow.

ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS reminder_key text;

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_reminder_key_uidx
  ON public.notifications (user_id, reminder_key)
  WHERE reminder_key IS NOT NULL;

CREATE OR REPLACE FUNCTION public.create_calendar_event_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  inserted_count integer := 0;
BEGIN
  WITH reminder_offsets(days_before) AS (
    VALUES (7), (3), (1)
  ), due_events AS (
    SELECT
      e.id AS event_id,
      e.title,
      e.event_date,
      e.status,
      COALESCE(s.name, 'A registered school') AS school_name,
      r.days_before
    FROM public.calendar_events e
    JOIN public.school_academic_years say ON say.id = e.school_academic_year_id
    JOIN public.schools s ON s.id = say.school_id
    CROSS JOIN reminder_offsets r
    WHERE e.event_date = CURRENT_DATE + r.days_before
      AND e.status IN ('planned'::public.event_status, 'confirmed'::public.event_status)
  ), inserted AS (
    INSERT INTO public.notifications
      (user_id, title, message, notification_type, reference_type, reference_id, reminder_key)
    SELECT
      p.id,
      CASE d.days_before
        WHEN 7 THEN 'Upcoming event in 7 days'
        WHEN 3 THEN 'Upcoming event in 3 days'
        ELSE 'Upcoming event tomorrow'
      END,
      format('%s — %s is scheduled for %s.', d.school_name, d.title,
        to_char(d.event_date, 'FMDay, FMMonth DD, YYYY')),
      'info', 'calendar_event', d.event_id,
      d.event_id::text || ':' || d.days_before::text || ':' || d.event_date::text
    FROM due_events d
    CROSS JOIN public.profiles p
    WHERE p.is_active = true
    ON CONFLICT (user_id, reminder_key) WHERE reminder_key IS NOT NULL DO NOTHING
    RETURNING id
  )
  SELECT count(*) INTO inserted_count FROM inserted;

  RETURN inserted_count;
END;
$$;

REVOKE ALL ON FUNCTION public.create_calendar_event_reminders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_calendar_event_reminders() TO service_role;

-- Ensure the notifications table publishes changes for the live notification bell.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END;
$$;

-- Supabase projects support pg_cron. Run once daily at 00:00 UTC (08:00 Philippines time).
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'scag-calendar-event-reminders') THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'scag-calendar-event-reminders';
  END IF;

  PERFORM cron.schedule(
    'scag-calendar-event-reminders',
    '0 0 * * *',
    $job$SELECT public.create_calendar_event_reminders();$job$
  );
END;
$$;
