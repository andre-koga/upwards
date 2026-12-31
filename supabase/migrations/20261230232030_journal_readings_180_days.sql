-- Match the 180-day limit already used by the app and journal reading Edge Function.
-- Widen the check without rewriting, discarding, or regenerating existing readings.
ALTER TABLE public.journal_readings
  DROP CONSTRAINT journal_readings_days_limit,
  ADD CONSTRAINT journal_readings_days_limit CHECK (days_read BETWEEN 1 AND 180);
