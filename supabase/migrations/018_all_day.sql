-- ClearView Journal — Migration 018: all-day appointments that repeat
-- Path: supabase/migrations/018_all_day.sql   Change type: NEW
-- Rules only; no data changes. An all-day appointment is an appointment with a date
-- (commitments.due_date) and no planned time, which commitments already allow. A repeat
-- rule insisted that every appointment have a start and an end: now it has both or neither.

alter table public.repeats
  drop constraint repeats_check1,
  add constraint repeats_times_together
    check ((start_time is null) = (end_time is null) and (kind = 'appointment' or start_time is null));
