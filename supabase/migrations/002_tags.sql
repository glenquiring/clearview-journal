-- ClearView Journal — Migration 002: tags (Phase 2)
-- Path: supabase/migrations/002_tags.sql   Change type: NEW
-- Additive only: nothing from migration 001 is altered or removed.

-- ---------------------------------------------------------------
-- tags — Glen's own free-form labels
-- ---------------------------------------------------------------
create table public.tags (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 40),
  color       text not null default 'sky'
              check (color in ('primary', 'accent', 'violet', 'amber', 'rose', 'sky')),
  created_at  timestamptz not null default now()
);
-- "Board" and "board" are the same tag.
create unique index tags_user_name_idx on public.tags (user_id, lower(name));

-- ---------------------------------------------------------------
-- commitment_tags — which tags are on which commitment
-- ---------------------------------------------------------------
create table public.commitment_tags (
  commitment_id  uuid not null references public.commitments (id) on delete cascade,
  tag_id         uuid not null references public.tags (id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  primary key (commitment_id, tag_id)
);
create index commitment_tags_tag_idx on public.commitment_tags (tag_id);
create index commitment_tags_user_idx on public.commitment_tags (user_id);

-- ---------------------------------------------------------------
-- Row Level Security — owner only
-- ---------------------------------------------------------------
alter table public.tags             enable row level security;
alter table public.commitment_tags  enable row level security;

create policy tags_owner on public.tags
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A link may only join a commitment and a tag the same person owns.
create policy commitment_tags_owner on public.commitment_tags
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.commitments c
                where c.id = commitment_id and c.user_id = (select auth.uid()))
    and exists (select 1 from public.tags t
                where t.id = tag_id and t.user_id = (select auth.uid()))
  );

revoke all on public.tags, public.commitment_tags from anon;
grant select, insert, update, delete on public.tags, public.commitment_tags to authenticated;
