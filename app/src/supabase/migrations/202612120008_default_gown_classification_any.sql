-- Make ANY the default gown classification for newly created school-year assignments.
-- Existing assignments are intentionally left unchanged.
ALTER TABLE public.school_years
  ALTER COLUMN gown_classification SET DEFAULT 'ANY';
