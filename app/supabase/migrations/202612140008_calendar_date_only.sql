-- Convert calendar events to date-only scheduling.
-- Existing event dates are preserved from the date portion of starts_at.
ALTER TABLE public.calendar_events
  ADD COLUMN IF NOT EXISTS event_date date;

UPDATE public.calendar_events
SET event_date = starts_at::date
WHERE event_date IS NULL AND starts_at IS NOT NULL;

-- Keep legacy rows that may have had no start timestamp from being lost;
-- they receive today's date only when no previous date was available.
UPDATE public.calendar_events
SET event_date = CURRENT_DATE
WHERE event_date IS NULL;

ALTER TABLE public.calendar_events
  ALTER COLUMN event_date SET NOT NULL;

ALTER TABLE public.calendar_events
  DROP COLUMN IF EXISTS starts_at,
  DROP COLUMN IF EXISTS ends_at;

CREATE INDEX IF NOT EXISTS idx_calendar_events_event_date
  ON public.calendar_events (event_date);
