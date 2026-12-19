-- ClearView Journal — Migration 006: categories
-- Path: supabase/migrations/006_categories.sql   Change type: NEW
-- A category says what an entry's time serves (a lever, a campaign, a special
-- project); a tag says what kind of activity it was. Both are kept in `tags`
-- and linked through `commitment_tags`, told apart by `kind`, so an entry can
-- carry several of each. Existing rows become tags. Additive.
-- (Number 005 is reserved for promises.)

alter table public.tags
  add column kind text not null default 'tag' check (kind in ('tag', 'category'));
