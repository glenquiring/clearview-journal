-- ClearView Journal — Migration 016: areas that don't ask for purpose or activity
-- Path: supabase/migrations/016_area_asks.sql   Change type: NEW
-- Additive only. Every area keeps asking until it is turned off in Settings.

alter table public.areas
  -- Whether entries in this area are asked for a purpose, a part of my job and an activity.
  add column asks_purpose boolean not null default true;
