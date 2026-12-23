-- ClearView Journal — Migration 015: daily steps in the health check-in
-- Path: supabase/migrations/015_daily_steps.sql   Change type: NEW
-- Additive only. The check-in now asks for steps instead of minutes of movement.
-- Minutes already logged stay in movement_minutes and are not converted.

alter table public.health_days
  add column daily_steps integer check (daily_steps between 0 and 200000);
