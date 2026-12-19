-- ClearView Journal — Migration 003: the expense journal (Phase 3)
-- Path: supabase/migrations/003_expenses.sql   Change type: NEW
-- Additive only: nothing from migrations 001 or 002 is altered or removed.
--
-- Ledger rules enforced here:
--   * An expense line holds either an amount, or miles and the rate in force
--     that day. Never both.
--   * A line's total is worked out by the database (total_cents) and cannot
--     be typed in, so no report can disagree with the lines.
--   * Lines paid on an organization card carry no reimbursement status.
--   * Every row, and every photo file, is visible only to its owner.

-- ---------------------------------------------------------------
-- settings — the mileage rate Glen sets (dollars per mile)
-- ---------------------------------------------------------------
alter table public.settings
  add column mileage_rate numeric(6, 4) check (mileage_rate is null or mileage_rate > 0);

-- ---------------------------------------------------------------
-- expense_categories — Glen's own list
-- ---------------------------------------------------------------
create table public.expense_categories (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);
create unique index expense_categories_user_name_idx on public.expense_categories (user_id, lower(name));

-- ---------------------------------------------------------------
-- expense_lines — the only place money is recorded
-- ---------------------------------------------------------------
create table public.expense_lines (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  spent_on       date not null,
  -- Who was paid; for mileage, a description of the trip.
  payee          text not null check (length(trim(payee)) between 1 and 200),
  category_id    uuid references public.expense_categories (id) on delete set null,
  area_id        uuid references public.areas (id) on delete set null,
  commitment_id  uuid references public.commitments (id) on delete set null,
  paid_with      text not null default 'own_card'
                 check (paid_with in ('own_card', 'own_cash', 'org_card')),
  -- An ordinary expense: the amount, in cents.
  amount_cents   integer check (amount_cents > 0),
  -- A mileage line: miles driven and the rate in force when it was entered.
  miles          numeric(7, 1) check (miles > 0),
  rate_per_mile  numeric(6, 4) check (rate_per_mile > 0),
  total_cents    integer generated always as (
                   coalesce(amount_cents, round(miles * rate_per_mile * 100)::integer)
                 ) stored,
  status         text check (status in ('to_submit', 'submitted', 'reimbursed')),
  submitted_on   date,
  reimbursed_on  date,
  note           text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Either an amount, or miles with a rate.
  check ((amount_cents is not null and miles is null and rate_per_mile is null)
      or (amount_cents is null and miles is not null and rate_per_mile is not null)),
  -- Organization-card lines are recorded, not reimbursed.
  check ((paid_with = 'org_card') = (status is null))
);

create index expense_lines_user_date_idx on public.expense_lines (user_id, spent_on desc);
create index expense_lines_user_status_idx on public.expense_lines (user_id, status);
create index expense_lines_commitment_idx on public.expense_lines (commitment_id);
create index expense_lines_category_idx on public.expense_lines (category_id);
create index expense_lines_area_idx on public.expense_lines (area_id);

create trigger expense_lines_touch
  before update on public.expense_lines
  for each row execute function public.cj_touch_updated_at();

-- ---------------------------------------------------------------
-- expense_photos — photos of paper receipts, one row per stored file
-- ---------------------------------------------------------------
create table public.expense_photos (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  expense_id    uuid not null references public.expense_lines (id) on delete cascade,
  storage_path  text not null unique,
  file_name     text not null,
  mime_type     text not null,
  size_bytes    integer not null check (size_bytes > 0),
  created_at    timestamptz not null default now()
);
create index expense_photos_expense_idx on public.expense_photos (expense_id);
create index expense_photos_user_idx on public.expense_photos (user_id);

-- ---------------------------------------------------------------
-- Row Level Security — owner only
-- ---------------------------------------------------------------
alter table public.expense_categories  enable row level security;
alter table public.expense_lines       enable row level security;
alter table public.expense_photos      enable row level security;

create policy expense_categories_owner on public.expense_categories
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- A line may only point at a category, area and commitment the same person owns.
create policy expense_lines_owner on public.expense_lines
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (category_id is null or exists (select 1 from public.expense_categories x
           where x.id = category_id and x.user_id = (select auth.uid())))
    and (area_id is null or exists (select 1 from public.areas a
           where a.id = area_id and a.user_id = (select auth.uid())))
    and (commitment_id is null or exists (select 1 from public.commitments c
           where c.id = commitment_id and c.user_id = (select auth.uid())))
  );

-- A photo row must sit on the owner's own line, with the file in the owner's own folder.
create policy expense_photos_owner on public.expense_photos
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.expense_lines e
                where e.id = expense_id and e.user_id = (select auth.uid()))
    and split_part(storage_path, '/', 1) = (select auth.uid())::text
  );

revoke all on public.expense_categories, public.expense_lines, public.expense_photos from anon;
grant select, insert, update, delete
  on public.expense_categories, public.expense_lines, public.expense_photos to authenticated;

-- ---------------------------------------------------------------
-- Private storage for the photo files: 5 MB each, images and PDFs,
-- each person limited to the folder named for their own user id.
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('expense-photos', 'expense-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'])
on conflict (id) do nothing;

create policy expense_photos_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'expense-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy expense_photos_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'expense-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy expense_photos_files_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'expense-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
