-- ClearView Journal — Migration 008: a doorway for an assistant
-- Path: supabase/migrations/008_agent_doorway.sql   Change type: NEW
--
-- The journal's owner works with an AI assistant that reaches the database
-- directly (through a database connection, not through the app). These
-- functions give it one safe way in: whole lists in one call, every item
-- checked, names matched to the owner's own areas, categories and tags, and a
-- stable id on each item so sending a list twice updates instead of
-- duplicating.
--
-- They are for the database owner's connection only. Sign-ins through the app
-- (and anyone without a sign-in) cannot call them. Additive.
-- Run after 009_subcategories.sql: the functions read tags.area_id.

alter table public.commitments
  add column source text check (source is null or length(source) between 1 and 40);
comment on column public.commitments.source is 'Who added the entry when it was not typed into the app, such as duet. Null for entries made in the app.';

-- The journal has one owner. Refuses to guess if that is ever not true.
create or replace function public.journal_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare owner uuid; n integer;
begin
  select count(*) into n from public.settings;
  if n <> 1 then raise exception 'journal_owner: expected one journal owner, found %', n; end if;
  select user_id into owner from public.settings;
  return owner;
end $$;

-- Names to ids, for one kind ('category' or 'tag'). Unknown names are returned, not created.
create or replace function public.journal_match_tags(owner uuid, names jsonb, tag_kind text, out ids uuid[], out unknown text[])
language plpgsql stable security definer set search_path = '' as $$
declare n text; found uuid;
begin
  ids := '{}'; unknown := '{}';
  if names is null or jsonb_typeof(names) <> 'array' then return; end if;
  for n in select jsonb_array_elements_text(names) loop
    select t.id into found from public.tags t where t.user_id = owner and t.kind = tag_kind and lower(t.name) = lower(trim(n));
    if found is null then unknown := unknown || trim(n); else ids := ids || found; end if;
  end loop;
end $$;

-- The owner's areas, categories and tags: what an item may name.
create or replace function public.journal_lists() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'areas', (select coalesce(jsonb_agg(a.name order by a.sort_order), '[]') from public.areas a where a.user_id = public.journal_owner()),
    'categories', (select coalesce(jsonb_agg(t.name order by t.name), '[]') from public.tags t where t.user_id = public.journal_owner() and t.kind = 'category'),
    'subcategories', (select coalesce(jsonb_agg(jsonb_build_object('name', t.name, 'area', a.name) order by a.sort_order, t.name), '[]')
                      from public.tags t left join public.areas a on a.id = t.area_id where t.user_id = public.journal_owner() and t.kind = 'subcategory'),
    'tags', (select coalesce(jsonb_agg(t.name order by t.name), '[]') from public.tags t where t.user_id = public.journal_owner() and t.kind = 'tag'),
    'priorities', jsonb_build_array('executive_directive', 'hard_deadline', 'strategic_investment', 'annual_plan', 'delegated'),
    'contact_types', jsonb_build_array('call', 'visit', 'meeting', 'meal'),
    'outcomes', jsonb_build_array('connected', 'left_message', 'no_answer', 'rescheduled'));
$$;

-- Add or update tasks and milestones, a whole list at once.
--
-- items: a JSON array. Each item:
--   id          required. The sender's own stable id for the item. Sending the
--               same id again updates that entry.
--   title       required when adding.
--   kind        'task' (default) or 'milestone'.
--   due_date    'YYYY-MM-DD' or null. Required for a milestone and for priority hard_deadline.
--   priority    one of journal_lists().priorities, or null.
--   delegated_to, person, notes: text or null.
--   area        an area name; defaults to the owner's first area when adding.
--   categories, subcategories, tags: arrays of names. Each replaces the entry's own of that kind.
--               A subcategory must belong to the entry's area.
--   done        true or false.
-- When updating, only the keys present in the item change; the rest is kept.
-- Returns counts, and for each item that could not be saved, why.
create or replace function public.journal_upsert_tasks(items jsonb, src text default 'duet') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := public.journal_owner();
  item jsonb; ext text; uid text; row public.commitments%rowtype; is_new boolean;
  new_kind text; new_title text; new_due date; new_flag text; new_area uuid; new_done boolean;
  cat record; sub record; tg record; problem text; wrong text;
  added integer := 0; updated integer := 0; adopted integer := 0;
  errors jsonb := '[]'; unknown_names jsonb := '[]';
begin
  if items is null or jsonb_typeof(items) <> 'array' then raise exception 'journal_upsert_tasks: items must be a JSON array'; end if;
  if jsonb_array_length(items) > 500 then raise exception 'journal_upsert_tasks: send at most 500 items in one call'; end if;
  if src is null or length(trim(src)) = 0 or length(src) > 40 then raise exception 'journal_upsert_tasks: src must be 1 to 40 characters'; end if;

  for item in select * from jsonb_array_elements(items) loop
    begin
      problem := null;
      ext := nullif(trim(item->>'id'), '');
      if ext is null then raise exception 'needs an id'; end if;
      uid := src || ':' || ext;

      select * into row from public.commitments c where c.user_id = owner and c.external_uid = uid;
      is_new := not found;
      -- An entry the same sender added before ids were kept: adopt it by its title rather than add a twin.
      if is_new and nullif(trim(item->>'title'), '') is not null then
        select * into row from public.commitments c
          where c.user_id = owner and c.source = src and c.external_uid is null and lower(c.title) = lower(trim(item->>'title'))
          order by c.created_at limit 1;
        if found then is_new := false; adopted := adopted + 1; end if;
      end if;

      new_kind := coalesce(item->>'kind', case when is_new then 'task' else row.kind end);
      if new_kind not in ('task', 'milestone') then raise exception 'kind must be task or milestone'; end if;
      if not is_new and row.kind not in ('task', 'milestone') then raise exception 'that id belongs to a % entry, which this function does not change', row.kind; end if;
      new_title := case when item ? 'title' then trim(item->>'title') else row.title end;
      if new_title is null or length(new_title) = 0 then
        raise exception '%', case when is_new then 'no entry has that id yet, and a new one needs a title' else 'the title cannot be empty' end;
      end if;
      if length(new_title) > 200 then raise exception 'title is over 200 characters'; end if;
      new_due := case when item ? 'due_date' then (item->>'due_date')::date else row.due_date end;
      new_flag := case when item ? 'priority' then item->>'priority' else row.priority_flag end;
      if new_flag is not null and new_flag not in ('executive_directive', 'hard_deadline', 'strategic_investment', 'annual_plan', 'delegated') then
        raise exception 'priority % is not one the journal uses', new_flag; end if;
      if new_kind = 'milestone' and new_due is null then raise exception 'a milestone needs a due_date'; end if;
      if new_kind = 'milestone' then new_flag := null; end if;
      if new_flag = 'hard_deadline' and new_due is null then raise exception 'a hard deadline needs a due_date'; end if;
      if new_flag = 'delegated' and nullif(trim(case when item ? 'delegated_to' then item->>'delegated_to' else row.delegated_to end), '') is null then
        raise exception 'a delegated task needs delegated_to'; end if;

      if item ? 'area' and item->>'area' is not null then
        select a.id into new_area from public.areas a where a.user_id = owner and lower(a.name) = lower(trim(item->>'area'));
        if new_area is null then raise exception 'area % is not one of the journal''s areas', item->>'area'; end if;
      elsif is_new then
        select a.id into new_area from public.areas a where a.user_id = owner order by a.sort_order, a.created_at limit 1;
      else
        new_area := row.area_id;
      end if;

      select * into cat from public.journal_match_tags(owner, item->'categories', 'category');
      select * into sub from public.journal_match_tags(owner, item->'subcategories', 'subcategory');
      select * into tg from public.journal_match_tags(owner, item->'tags', 'tag');
      select t.name into wrong from public.tags t where t.id = any(sub.ids) and t.area_id is not null and t.area_id is distinct from new_area limit 1;
      if wrong is not null then raise exception 'subcategory % belongs to a different area than this entry', wrong; end if;
      if cardinality(cat.unknown) > 0 or cardinality(sub.unknown) > 0 or cardinality(tg.unknown) > 0 then
        unknown_names := unknown_names || jsonb_build_object('id', ext, 'categories', to_jsonb(cat.unknown), 'subcategories', to_jsonb(sub.unknown), 'tags', to_jsonb(tg.unknown));
      end if;

      new_done := case when item ? 'done' then coalesce((item->>'done')::boolean, false) else coalesce(row.done, false) end;

      if is_new then
        insert into public.commitments (user_id, kind, title, area_id, person, notes, due_date, priority_flag, delegated_to, done, done_at, source, external_uid)
        values (owner, new_kind, new_title, new_area, nullif(trim(item->>'person'), ''), nullif(trim(item->>'notes'), ''), new_due, new_flag,
                case when new_flag = 'delegated' then nullif(trim(item->>'delegated_to'), '') end,
                new_done, case when new_done then now() end, src, uid)
        returning * into row;
        added := added + 1;
      else
        update public.commitments c set
          kind = new_kind, title = new_title, area_id = new_area, due_date = new_due, priority_flag = new_flag,
          person = case when item ? 'person' then nullif(trim(item->>'person'), '') else c.person end,
          notes = case when item ? 'notes' then nullif(trim(item->>'notes'), '') else c.notes end,
          delegated_to = case when new_flag = 'delegated' then nullif(trim(case when item ? 'delegated_to' then item->>'delegated_to' else c.delegated_to end), '') end,
          done = new_done,
          done_at = case when new_done and not c.done then now() when new_done then c.done_at end,
          external_uid = uid
        where c.id = row.id;
        updated := updated + 1;
      end if;

      -- Categories and tags named in the item replace the entry's own, kind by kind. Unknown names change nothing.
      if item ? 'categories' and cardinality(cat.unknown) = 0 then
        delete from public.commitment_tags ct using public.tags t where ct.commitment_id = row.id and ct.tag_id = t.id and t.kind = 'category';
        insert into public.commitment_tags (user_id, commitment_id, tag_id) select owner, row.id, x from unnest(cat.ids) x on conflict do nothing;
      end if;
      if item ? 'subcategories' and cardinality(sub.unknown) = 0 then
        delete from public.commitment_tags ct using public.tags t where ct.commitment_id = row.id and ct.tag_id = t.id and t.kind = 'subcategory';
        insert into public.commitment_tags (user_id, commitment_id, tag_id) select owner, row.id, x from unnest(sub.ids) x on conflict do nothing;
      end if;
      if item ? 'tags' and cardinality(tg.unknown) = 0 then
        delete from public.commitment_tags ct using public.tags t where ct.commitment_id = row.id and ct.tag_id = t.id and t.kind = 'tag';
        insert into public.commitment_tags (user_id, commitment_id, tag_id) select owner, row.id, x from unnest(tg.ids) x on conflict do nothing;
      end if;
    exception when others then
      errors := errors || jsonb_build_object('id', coalesce(item->>'id', '(none)'), 'problem', sqlerrm);
    end;
  end loop;

  return jsonb_build_object('added', added, 'updated', updated, 'matched_by_title', adopted, 'not_saved', errors, 'unknown_names', unknown_names,
    'note', case when jsonb_array_length(unknown_names) > 0 then 'Items with unknown category or tag names were saved, but those labels were left as they were. Use names from journal_lists(), or ask the owner to add the new name in Settings.' end);
end $$;

-- Log time already spent, a list at once. Each item: id (required), title (required), start and end as
-- timestamps with an offset, and optionally area, categories, tags, notes, person, contact_type, outcome.
-- Sending the same id again changes that entry and its time.
create or replace function public.journal_log_time(items jsonb, src text default 'duet') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  owner uuid := public.journal_owner();
  item jsonb; ext text; uid text; row public.commitments%rowtype; is_new boolean;
  t_start timestamptz; t_end timestamptz; new_area uuid; cat record; sub record; tg record; wrong text;
  added integer := 0; updated integer := 0; errors jsonb := '[]'; unknown_names jsonb := '[]';
begin
  if items is null or jsonb_typeof(items) <> 'array' then raise exception 'journal_log_time: items must be a JSON array'; end if;
  if jsonb_array_length(items) > 500 then raise exception 'journal_log_time: send at most 500 items in one call'; end if;
  for item in select * from jsonb_array_elements(items) loop
    begin
      ext := nullif(trim(item->>'id'), '');
      if ext is null then raise exception 'needs an id'; end if;
      uid := src || ':' || ext;
      if nullif(trim(item->>'title'), '') is null then raise exception 'needs a title'; end if;
      if (item->>'start') !~ '(Z|[+-]\d\d:?\d\d)$' or (item->>'end') !~ '(Z|[+-]\d\d:?\d\d)$' then
        raise exception 'start and end need a time zone offset, such as 2026-12-21T09:00:00-08:00'; end if;
      t_start := (item->>'start')::timestamptz; t_end := (item->>'end')::timestamptz;
      if t_end <= t_start then raise exception 'end must be after start'; end if;
      if t_end - t_start > interval '16 hours' then raise exception 'one entry cannot be longer than 16 hours'; end if;
      if item->>'outcome' is not null and item->>'contact_type' is null then raise exception 'an outcome needs a contact_type'; end if;

      if item ? 'area' and item->>'area' is not null then
        select a.id into new_area from public.areas a where a.user_id = owner and lower(a.name) = lower(trim(item->>'area'));
        if new_area is null then raise exception 'area % is not one of the journal''s areas', item->>'area'; end if;
      else
        select a.id into new_area from public.areas a where a.user_id = owner order by a.sort_order, a.created_at limit 1;
      end if;
      select * into cat from public.journal_match_tags(owner, item->'categories', 'category');
      select * into sub from public.journal_match_tags(owner, item->'subcategories', 'subcategory');
      select * into tg from public.journal_match_tags(owner, item->'tags', 'tag');
      select t.name into wrong from public.tags t where t.id = any(sub.ids) and t.area_id is not null and t.area_id is distinct from new_area limit 1;
      if wrong is not null then raise exception 'subcategory % belongs to a different area than this entry', wrong; end if;
      if cardinality(cat.unknown) > 0 or cardinality(sub.unknown) > 0 or cardinality(tg.unknown) > 0 then
        unknown_names := unknown_names || jsonb_build_object('id', ext, 'categories', to_jsonb(cat.unknown), 'subcategories', to_jsonb(sub.unknown), 'tags', to_jsonb(tg.unknown));
      end if;

      select * into row from public.commitments c where c.user_id = owner and c.external_uid = uid;
      is_new := not found;
      if is_new then
        insert into public.commitments (user_id, kind, title, area_id, person, notes, contact_type, outcome, done, done_at, source, external_uid)
        values (owner, 'log', trim(item->>'title'), new_area, nullif(trim(item->>'person'), ''), nullif(trim(item->>'notes'), ''),
                item->>'contact_type', item->>'outcome', true, t_end, src, uid)
        returning * into row;
        added := added + 1;
      else
        if row.kind <> 'log' then raise exception 'that id belongs to a % entry, not a time log', row.kind; end if;
        update public.commitments c set title = trim(item->>'title'), area_id = new_area,
          person = case when item ? 'person' then nullif(trim(item->>'person'), '') else c.person end,
          notes = case when item ? 'notes' then nullif(trim(item->>'notes'), '') else c.notes end,
          contact_type = case when item ? 'contact_type' then item->>'contact_type' else c.contact_type end,
          outcome = case when item ? 'outcome' then item->>'outcome' else c.outcome end
        where c.id = row.id;
        delete from public.time_blocks b where b.commitment_id = row.id and b.kind = 'actual';
        updated := updated + 1;
      end if;
      insert into public.time_blocks (user_id, commitment_id, kind, starts_at, ends_at) values (owner, row.id, 'actual', t_start, t_end);

      if (is_new or item ? 'categories') and cardinality(cat.unknown) = 0 then
        delete from public.commitment_tags ct using public.tags t where ct.commitment_id = row.id and ct.tag_id = t.id and t.kind = 'category';
        insert into public.commitment_tags (user_id, commitment_id, tag_id) select owner, row.id, x from unnest(cat.ids) x on conflict do nothing;
      end if;
      if (is_new or item ? 'subcategories') and cardinality(sub.unknown) = 0 then
        delete from public.commitment_tags ct using public.tags t where ct.commitment_id = row.id and ct.tag_id = t.id and t.kind = 'subcategory';
        insert into public.commitment_tags (user_id, commitment_id, tag_id) select owner, row.id, x from unnest(sub.ids) x on conflict do nothing;
      end if;
      if (is_new or item ? 'tags') and cardinality(tg.unknown) = 0 then
        delete from public.commitment_tags ct using public.tags t where ct.commitment_id = row.id and ct.tag_id = t.id and t.kind = 'tag';
        insert into public.commitment_tags (user_id, commitment_id, tag_id) select owner, row.id, x from unnest(tg.ids) x on conflict do nothing;
      end if;
    exception when others then
      errors := errors || jsonb_build_object('id', coalesce(item->>'id', '(none)'), 'problem', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('added', added, 'updated', updated, 'not_saved', errors, 'unknown_names', unknown_names);
end $$;

-- Open tasks and milestones, soonest first, with the ids needed to update them.
-- which: 'open' (default), 'overdue', 'due_soon' (next 7 days), 'done_recently' (last 7 days), 'all'.
create or replace function public.journal_tasks(which text default 'open', tz text default 'America/Los_Angeles', max_rows integer default 200)
returns table (entry_id uuid, id text, source text, kind text, title text, due_date date, priority text, done boolean, done_at timestamptz,
               area text, categories text[], subcategories text[], tags text[], person text, delegated_to text, notes text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with today as (select (now() at time zone tz)::date as d)
  select c.id, case when c.source is not null and c.external_uid like c.source || ':%' then substr(c.external_uid, length(c.source) + 2) end,
         c.source, c.kind, c.title, c.due_date, c.priority_flag, c.done, c.done_at, a.name,
         coalesce((select array_agg(t.name order by t.name) from public.commitment_tags ct join public.tags t on t.id = ct.tag_id where ct.commitment_id = c.id and t.kind = 'category'), '{}'),
         coalesce((select array_agg(t.name order by t.name) from public.commitment_tags ct join public.tags t on t.id = ct.tag_id where ct.commitment_id = c.id and t.kind = 'subcategory'), '{}'),
         coalesce((select array_agg(t.name order by t.name) from public.commitment_tags ct join public.tags t on t.id = ct.tag_id where ct.commitment_id = c.id and t.kind = 'tag'), '{}'),
         c.person, c.delegated_to, c.notes, c.updated_at
  from public.commitments c left join public.areas a on a.id = c.area_id, today
  where c.user_id = public.journal_owner() and c.kind in ('task', 'milestone')
    and case which
          when 'open' then not c.done
          when 'overdue' then not c.done and c.due_date < today.d
          when 'due_soon' then not c.done and c.due_date between today.d and today.d + 7
          when 'done_recently' then c.done and c.done_at >= now() - interval '7 days'
          when 'all' then true
          else false end
  order by c.done, c.due_date nulls last, c.created_at
  limit least(greatest(max_rows, 1), 1000);
$$;

-- A short picture of the journal for a morning brief.
create or replace function public.journal_summary(tz text default 'America/Los_Angeles') returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select public.journal_owner() as id, (now() at time zone tz)::date as today),
  tasks as (select c.* from public.commitments c, me where c.user_id = me.id and c.kind in ('task', 'milestone')),
  week as (select b.*, c.id as cid from public.time_blocks b join public.commitments c on c.id = b.commitment_id, me
           where b.user_id = me.id and b.kind = 'actual' and b.ends_at is not null
             and (b.starts_at at time zone tz)::date > me.today - 7),
  shares as (select coalesce(t.name, 'No category') as name,
                    sum(extract(epoch from (w.ends_at - w.starts_at)) / 60.0 / greatest(1, (select count(*) from public.commitment_tags ct2 join public.tags t2 on t2.id = ct2.tag_id where ct2.commitment_id = w.cid and t2.kind = 'category'))) as minutes
             from week w left join public.commitment_tags ct on ct.commitment_id = w.cid and exists (select 1 from public.tags k where k.id = ct.tag_id and k.kind = 'category')
                         left join public.tags t on t.id = ct.tag_id
             group by 1)
  select jsonb_build_object(
    'today', (select today from me),
    'open_tasks', (select count(*) from tasks where not done),
    'overdue', (select count(*) from tasks, me where not done and due_date < me.today),
    'due_today', (select count(*) from tasks, me where not done and due_date = me.today),
    'due_next_7_days', (select count(*) from tasks, me where not done and due_date > me.today and due_date <= me.today + 7),
    'done_last_7_days', (select count(*) from tasks where done and done_at >= now() - interval '7 days'),
    'appointments_today', (select count(*) from public.time_blocks b join public.commitments c on c.id = b.commitment_id, me
                           where b.user_id = me.id and b.kind = 'planned' and c.kind = 'appointment' and (b.starts_at at time zone tz)::date = me.today),
    'hours_logged_last_7_days', (select round(coalesce(sum(extract(epoch from (ends_at - starts_at))), 0) / 3600.0, 2) from week),
    'hours_by_category_last_7_days', (select coalesce(jsonb_object_agg(name, round(minutes / 60.0, 2)), '{}') from shares),
    'calls_and_visits_last_7_days', (select count(distinct w.cid) from week w join public.commitments c on c.id = w.cid where c.contact_type is not null));
$$;

-- Only the database owner's connection may call these. Not the app's sign-ins, not the public.
do $$
declare f text;
begin
  foreach f in array array[
    'public.journal_owner()', 'public.journal_match_tags(uuid, jsonb, text)', 'public.journal_lists()',
    'public.journal_upsert_tasks(jsonb, text)', 'public.journal_log_time(jsonb, text)',
    'public.journal_tasks(text, text, integer)', 'public.journal_summary(text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
  end loop;
end $$;
