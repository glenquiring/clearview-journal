-- ClearView Journal — Migration 007: contact log and reference documents
-- Path: supabase/migrations/007_contacts_documents.sql   Change type: NEW
-- 1. A journal entry can be a contact (a call, a visit, a meeting, a coffee or
--    lunch) with an outcome. Both are optional columns on commitments.
-- 2. Reference documents: files kept for reference, such as the current case
--    document, in a private bucket. One row per file. Additive.

alter table public.commitments
  add column contact_type text check (contact_type in ('call', 'visit', 'meeting', 'meal')),
  add column outcome      text check (outcome in ('connected', 'left_message', 'no_answer', 'rescheduled')),
  add constraint commitments_outcome_needs_contact check (outcome is null or contact_type is not null);

create index commitments_contact_idx on public.commitments (user_id, contact_type) where contact_type is not null;

create table public.documents (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null check (length(trim(title)) between 1 and 120),
  -- The period the document covers, such as "FY26-27". Free text.
  period        text check (period is null or length(period) <= 40),
  note          text,
  storage_path  text not null unique,
  file_name     text not null,
  mime_type     text not null,
  size_bytes    integer not null check (size_bytes > 0),
  created_at    timestamptz not null default now(),
  -- The file lives in the owner's own folder.
  check (storage_path like user_id::text || '/%')
);
create index documents_user_idx on public.documents (user_id, created_at desc);

alter table public.documents enable row level security;
create policy documents_owner on public.documents
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
revoke all on public.documents from anon;
grant select, insert, update, delete on public.documents to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 26214400,
        array['application/pdf', 'application/msword',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'text/plain', 'text/markdown'])
on conflict (id) do nothing;

create policy documents_files_select on storage.objects
  for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy documents_files_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy documents_files_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = (select auth.uid())::text);
