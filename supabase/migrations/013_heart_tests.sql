-- ClearView Journal — Migration 013: heart recovery tests
-- Path: supabase/migrations/013_heart_tests.sql   Change type: NEW
-- Additive only: nothing from earlier migrations is altered or removed.
--
-- One row per test at the gym: the heart rate at the end of the effort and again one
-- and two minutes after stopping. The drops are worked out from these each time they
-- are shown; they are not stored.

create table public.health_heart_tests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  tested_on       date not null,
  -- What the effort was done on, in the owner's words, such as Treadmill.
  machine         text not null check (length(trim(machine)) between 1 and 60),
  effort_minutes  numeric(4,1) check (effort_minutes > 0 and effort_minutes <= 300),
  -- How the effort ended. It changes the result, so tests are compared like with like.
  stop_style      text not null check (stop_style in ('standing', 'walking')),
  resting_hr      smallint check (resting_hr between 25 and 250),
  peak_hr         smallint not null check (peak_hr between 40 and 250),
  hr_1min         smallint not null check (hr_1min between 25 and 250),
  hr_2min         smallint check (hr_2min between 25 and 250),
  effort_felt     smallint check (effort_felt between 1 and 10),
  note            text check (note is null or length(note) <= 2000),
  created_at      timestamptz not null default now()
);
create index health_heart_tests_user_day_idx on public.health_heart_tests (user_id, tested_on);

alter table public.health_heart_tests enable row level security;

create policy health_heart_tests_owner on public.health_heart_tests
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The same rule every table carries: a connected app's token opens nothing here.
create policy health_heart_tests_no_connected_apps on public.health_heart_tests
  as restrictive for all to authenticated
  using ((select public.signed_in_directly()))
  with check ((select public.signed_in_directly()));
