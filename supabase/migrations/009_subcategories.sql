-- ClearView Journal — Migration 009: subcategories
-- Path: supabase/migrations/009_subcategories.sql   Change type: NEW
-- A third kind of label beside categories and tags. A subcategory belongs to
-- one area (for example, the kinds of work inside Work) and is offered only on
-- entries in that area. Like the others it lives in `tags`, so an entry can
-- carry several and every list can be narrowed to one. Additive.

alter table public.tags drop constraint tags_kind_check;
alter table public.tags
  add constraint tags_kind_check check (kind in ('tag', 'category', 'subcategory')),
  add column area_id uuid references public.areas (id) on delete cascade,
  add constraint tags_area_only_for_subcategory check (area_id is null or kind = 'subcategory');
create index tags_area_idx on public.tags (area_id) where area_id is not null;
