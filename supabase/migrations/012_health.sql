-- ClearView Journal — Migration 012: the health log
-- Path: supabase/migrations/012_health.sql   Change type: NEW
-- Additive only: nothing from earlier migrations is altered or removed.
--
-- One check-in a day (pain in three areas, sleep, energy, mood, movement, food and
-- drink) and dated weight and waist measurements. As everywhere in the journal,
-- nothing worked out from these is stored: counts, averages and trends are derived.

create table public.health_days (
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day               date not null,
  -- The worst of the day in each area.
  pain_liver        text check (pain_liver in ('none', 'small', 'medium', 'large')),
  pain_kidneys      text check (pain_kidneys in ('none', 'small', 'medium', 'large')),
  pain_back         text check (pain_back in ('none', 'small', 'medium', 'large')),
  sleep_hours       numeric(3,1) check (sleep_hours between 0 and 24),
  rested            smallint check (rested between 1 and 5),
  energy            smallint check (energy between 1 and 5),
  mood              smallint check (mood between 1 and 5),
  movement_minutes  integer check (movement_minutes between 0 and 1440),
  long_sitting      boolean,
  food_note         text check (food_note is null or length(food_note) <= 1000),
  alcohol_drinks    smallint check (alcohol_drinks between 0 and 50),
  water_glasses     smallint check (water_glasses between 0 and 50),
  note              text check (note is null or length(note) <= 2000),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  primary key (user_id, day)
);

create trigger health_days_touch
  before update on public.health_days
  for each row execute function public.cj_touch_updated_at();

create table public.health_measures (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on  date not null,
  -- Pounds and inches.
  weight       numeric(5,1) check (weight > 0 and weight < 1500),
  waist        numeric(4,1) check (waist > 0 and waist < 150),
  created_at   timestamptz not null default now(),
  unique (user_id, measured_on),
  check (weight is not null or waist is not null)
);

alter table public.health_days enable row level security;
alter table public.health_measures enable row level security;

create policy health_days_owner on public.health_days
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy health_measures_owner on public.health_measures
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- The same rule every table carries: a connected app's token opens nothing here.
create policy health_days_no_connected_apps on public.health_days
  as restrictive for all to authenticated
  using ((select public.signed_in_directly()))
  with check ((select public.signed_in_directly()));
create policy health_measures_no_connected_apps on public.health_measures
  as restrictive for all to authenticated
  using ((select public.signed_in_directly()))
  with check ((select public.signed_in_directly()));
