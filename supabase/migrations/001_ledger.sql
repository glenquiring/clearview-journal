-- ClearView Journal — Migration 001: the ledger (Phase 1)
-- Path: supabase/migrations/001_ledger.sql   Change type: NEW
-- Run once in Supabase Dashboard → SQL Editor, or via the Supabase CLI.
--
-- Ledger rules enforced here:
--   * Hours are never stored as totals. Time lives only in time_blocks.
--   * Every time block belongs to exactly one commitment.
--   * Only one timer (an actual block with no end) can run at a time.
--   * Every row is visible and editable only to its owner.

-- ---------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------
create or replace function public.cj_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------
-- areas — Glen's own list (Work, Development Plan, Personal, Home…)
-- ---------------------------------------------------------------
create table public.areas (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  color       text not null default 'primary'
              check (color in ('primary', 'accent', 'violet', 'amber', 'rose', 'sky')),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  unique (user_id, name)
);

-- ---------------------------------------------------------------
-- commitments — the thing itself
-- ---------------------------------------------------------------
create table public.commitments (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind                text not null check (kind in ('appointment', 'task', 'milestone', 'log')),
  title               text not null check (length(trim(title)) between 1 and 200),
  area_id             uuid references public.areas (id) on delete set null,
  person              text,
  location            text,
  notes               text,
  -- A calendar date with no time: task due date or milestone date.
  due_date            date,
  -- Time Journal's priority flags; at most one applies.
  priority_flag       text check (priority_flag in
                        ('executive_directive', 'hard_deadline', 'strategic_investment',
                         'annual_plan', 'delegated')),
  delegated_to        text,
  done                boolean not null default false,
  done_at             timestamptz,
  sent_to_outlook_at  timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (kind <> 'milestone' or due_date is not null)
);

create index commitments_user_open_idx on public.commitments (user_id, done, due_date);
create index commitments_user_updated_idx on public.commitments (user_id, updated_at desc);
create index commitments_area_idx on public.commitments (area_id);

create trigger commitments_touch
  before update on public.commitments
  for each row execute function public.cj_touch_updated_at();

-- ---------------------------------------------------------------
-- time_blocks — the only place time is recorded
-- ---------------------------------------------------------------
create table public.time_blocks (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  commitment_id  uuid not null references public.commitments (id) on delete cascade,
  kind           text not null check (kind in ('planned', 'actual')),
  starts_at      timestamptz not null,
  -- Null only while a timer is running (actual blocks only).
  ends_at        timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (kind = 'actual' or ends_at is not null)
);

create index time_blocks_user_start_idx on public.time_blocks (user_id, starts_at);
create index time_blocks_commitment_idx on public.time_blocks (commitment_id);
-- One running timer per person.
create unique index time_blocks_one_running_idx
  on public.time_blocks (user_id) where ends_at is null;

create trigger time_blocks_touch
  before update on public.time_blocks
  for each row execute function public.cj_touch_updated_at();

-- ---------------------------------------------------------------
-- settings — one row per person
-- ---------------------------------------------------------------
create table public.settings (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme            text not null default 'navy'
                   check (theme in ('navy', 'slate', 'forest', 'plum', 'contrast')),
  hidden_area_ids  uuid[] not null default '{}',
  updated_at       timestamptz not null default now()
);

create trigger settings_touch
  before update on public.settings
  for each row execute function public.cj_touch_updated_at();

-- ---------------------------------------------------------------
-- Row Level Security — owner only, on every table
-- ---------------------------------------------------------------
alter table public.areas        enable row level security;
alter table public.commitments  enable row level security;
alter table public.time_blocks  enable row level security;
alter table public.settings     enable row level security;

create policy areas_owner on public.areas
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy commitments_owner on public.commitments
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A block can only be attached to a commitment the same person owns.
create policy time_blocks_owner on public.time_blocks
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.commitments c
      where c.id = commitment_id and c.user_id = (select auth.uid())
    )
  );

create policy settings_owner on public.settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Signed-out visitors get nothing.
revoke all on public.areas, public.commitments, public.time_blocks, public.settings from anon;
grant select, insert, update, delete
  on public.areas, public.commitments, public.time_blocks, public.settings to authenticated;
