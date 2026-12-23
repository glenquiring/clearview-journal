-- ClearView Journal — Migration 014: today's list, steps and counting
-- Path: supabase/migrations/014_today_steps.sql   Change type: NEW
-- Additive only: nothing from earlier migrations is altered or removed.
--
-- A star puts a task on today's list. A task can be broken into steps, or can count
-- toward a number. Progress, the 14-day movement strip and "No movement for 9 days"
-- are all worked out from the dates below each time they are shown; none is stored.

alter table public.commitments
  -- The day the task was put on today's list. It stays there until done or taken off.
  add column starred_on   date,
  -- For repeated work, such as 107 calls: the number to reach.
  add column count_target integer check (count_target between 1 and 100000);

-- One step inside a task.
create table public.task_steps (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  commitment_id  uuid not null references public.commitments (id) on delete cascade,
  title          text not null check (length(trim(title)) between 1 and 200),
  sort_order     integer not null default 0,
  -- When it was finished; null while it is still to do.
  done_at        timestamptz,
  created_at     timestamptz not null default now()
);
create index task_steps_commitment_idx on public.task_steps (commitment_id, sort_order);
create index task_steps_user_idx on public.task_steps (user_id);

-- One addition to a task's count: how many, and when.
create table public.task_counts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  commitment_id  uuid not null references public.commitments (id) on delete cascade,
  amount         integer not null default 1 check (amount between 1 and 100000),
  counted_at     timestamptz not null default now()
);
create index task_counts_commitment_idx on public.task_counts (commitment_id, counted_at);
create index task_counts_user_idx on public.task_counts (user_id);

alter table public.task_steps  enable row level security;
alter table public.task_counts enable row level security;

-- Owner only, and only on a task the same person owns.
create policy task_steps_owner on public.task_steps
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.commitments c where c.id = commitment_id and c.user_id = (select auth.uid()))
  );
create policy task_counts_owner on public.task_counts
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.commitments c where c.id = commitment_id and c.user_id = (select auth.uid()))
  );

-- The same rule every table carries: a connected app's token opens nothing here.
create policy task_steps_no_connected_apps on public.task_steps
  as restrictive for all to authenticated
  using ((select public.signed_in_directly()))
  with check ((select public.signed_in_directly()));
create policy task_counts_no_connected_apps on public.task_counts
  as restrictive for all to authenticated
  using ((select public.signed_in_directly()))
  with check ((select public.signed_in_directly()));

revoke all on public.task_steps, public.task_counts from anon;
grant select, insert, update, delete on public.task_steps, public.task_counts to authenticated;
