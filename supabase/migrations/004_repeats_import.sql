-- ClearView Journal — Migration 004: repeating entries and Outlook import (Phase 7)
-- Path: supabase/migrations/004_repeats_import.sql   Change type: NEW
-- Additive only: nothing from earlier migrations is altered or removed.

-- ---------------------------------------------------------------
-- repeats — the rule behind a repeating entry. Each occurrence is an
-- ordinary commitment, created ahead of time, that points back here.
-- ---------------------------------------------------------------
create table public.repeats (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind               text not null check (kind in ('appointment', 'task', 'milestone')),
  title              text not null check (length(trim(title)) between 1 and 200),
  area_id            uuid references public.areas (id) on delete set null,
  person             text,
  location           text,
  notes              text,
  priority_flag      text check (priority_flag in
                       ('executive_directive', 'hard_deadline', 'strategic_investment',
                        'annual_plan', 'delegated')),
  delegated_to       text,
  tag_ids            uuid[] not null default '{}',
  -- Appointments only: the time of day, in the device's own time zone.
  start_time         time,
  end_time           time,
  frequency          text not null check (frequency in ('daily', 'weekdays', 'weekly', 'monthly', 'yearly')),
  every              integer not null default 1 check (every between 1 and 12),
  starts_on          date not null,
  ends_on            date,
  -- Occurrences have been created up to and including this date.
  generated_through  date,
  created_at         timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  check ((kind = 'appointment') = (start_time is not null and end_time is not null)),
  check (kind <> 'appointment' or end_time > start_time)
);
create index repeats_user_idx on public.repeats (user_id);
create index repeats_area_idx on public.repeats (area_id);

alter table public.commitments
  add column repeat_id     uuid references public.repeats (id) on delete set null,
  add column repeat_on     date,
  -- The identifier of an event imported from a calendar file.
  add column external_uid  text,
  add check ((repeat_id is null) or (repeat_on is not null));

-- One occurrence per rule per date, so two devices cannot create it twice.
create unique index commitments_repeat_once_idx on public.commitments (repeat_id, repeat_on);
-- An imported event is never imported twice.
create unique index commitments_external_uid_idx on public.commitments (user_id, external_uid);

alter table public.repeats enable row level security;

create policy repeats_owner on public.repeats
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (area_id is null or exists (select 1 from public.areas a
           where a.id = area_id and a.user_id = (select auth.uid())))
  );

revoke all on public.repeats from anon;
grant select, insert, update, delete on public.repeats to authenticated;
