-- SCAG Phase 3.8: query-supporting indexes
-- Review existing indexes before running to avoid equivalent duplicates.
-- Run in Supabase SQL Editor during a low-traffic period.
-- These indexes do not change rows, constraints, RLS policies, or application behavior.

-- Student directory: section-scoped active records ordered by name.
CREATE INDEX IF NOT EXISTS idx_scag_students_active_section_name
  ON public.school_students (school_section_id, full_name)
  WHERE archived_at IS NULL;

-- Student directory: active records filtered by section and gown size.
CREATE INDEX IF NOT EXISTS idx_scag_students_active_section_size_name
  ON public.school_students (school_section_id, gown_size, full_name)
  WHERE archived_at IS NULL;

-- Student count-only queries across all active students.
CREATE INDEX IF NOT EXISTS idx_scag_students_active_id
  ON public.school_students (id)
  WHERE archived_at IS NULL;

-- School section lookup and ordering within a school-year link.
CREATE INDEX IF NOT EXISTS idx_scag_sections_school_year_name
  ON public.school_sections (school_year_id, name);

-- Activity log timeline and dashboard recent-activity query.
CREATE INDEX IF NOT EXISTS idx_scag_activity_logs_occurred_at_desc
  ON public.activity_logs (occurred_at DESC);

-- Dashboard upcoming events and calendar/report date filtering.
CREATE INDEX IF NOT EXISTS idx_scag_calendar_events_event_date
  ON public.calendar_events (event_date);

CREATE INDEX IF NOT EXISTS idx_scag_calendar_events_starts_at
  ON public.calendar_events (starts_at);

-- Finance and rental aggregation joins.
CREATE INDEX IF NOT EXISTS idx_scag_payments_rental_id
  ON public.payments (rental_id);

CREATE INDEX IF NOT EXISTS idx_scag_returns_distribution_id
  ON public.returns (distribution_id);

-- Student gown-size history lookup, newest change first.
CREATE INDEX IF NOT EXISTS idx_scag_gown_size_history_student_changed
  ON public.student_gown_size_history (student_id, changed_at DESC);

-- Notification panel fetches newest notifications first.
CREATE INDEX IF NOT EXISTS idx_scag_notifications_created_at_desc
  ON public.notifications (created_at DESC);

-- Refresh planner statistics after creating indexes.
ANALYZE public.school_students;
ANALYZE public.school_sections;
ANALYZE public.activity_logs;
ANALYZE public.calendar_events;
ANALYZE public.payments;
ANALYZE public.returns;
ANALYZE public.student_gown_size_history;
ANALYZE public.notifications;
