-- ClearView Journal — Migration 011: the MCP server's Phase 2 (add, complete, reopen)
-- Path: supabase/migrations/011_mcp_write.sql   Change type: NEW
-- Additive only: nothing from earlier migrations is altered or removed, except that
-- mcp_task_json gains one field (delegated_to).
--
-- Supabase cannot issue a "write" scope, so the owner's permission is a switch kept
-- here: one row per connected app, off until the owner turns it on in the app under
-- Settings → Connected apps. The three functions below refuse while it is off.
-- There is still no way to delete, edit or bulk-change through the server.

-- ---------------------------------------------------------------
-- The switch
-- ---------------------------------------------------------------
create table public.mcp_permissions (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  client_id   text not null check (length(client_id) between 1 and 200),
  can_write   boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (user_id, client_id)
);

create trigger mcp_permissions_touch
  before update on public.mcp_permissions
  for each row execute function public.cj_touch_updated_at();

alter table public.mcp_permissions enable row level security;
revoke all on public.mcp_permissions from anon, authenticated;
grant select, insert, update, delete on public.mcp_permissions to authenticated;
-- Only the owner, signed in to the app itself, may read or flip the switch.
-- A connected app's own token can do neither.
create policy mcp_permissions_owner on public.mcp_permissions
  for all to authenticated
  using (user_id = (select auth.uid()) and (select public.signed_in_directly()))
  with check (user_id = (select auth.uid()) and (select public.signed_in_directly()));

-- Null when the call may go ahead; otherwise the refusal to return.
create or replace function public.mcp_write_gate(owner uuid, tool_name text, client text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not public.mcp_gate(owner, tool_name, client) then
    return jsonb_build_object('error', 'Too many requests. The limit is 60 a minute. Wait a minute and try again.', 'outcome', 'rate_limited');
  end if;
  if not exists (select 1 from public.mcp_permissions p where p.user_id = owner and p.client_id = client and p.can_write) then
    perform public.mcp_note(owner, tool_name, client, 'write_off');
    return jsonb_build_object(
      'error', 'Adding and completing tasks is switched off for this app. The journal''s owner can switch it on in ClearView Journal under Settings, Connected apps. Reading tasks still works.',
      'outcome', 'write_off');
  end if;
  return null;
end $$;

-- ---------------------------------------------------------------
-- One task as the server returns it: now also says who a delegated task was handed to.
-- ---------------------------------------------------------------
create or replace function public.mcp_task_json(c public.commitments, tz text, today date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', c.id,
    'title', c.title,
    'status', case when c.done then 'done' else 'open' end,
    'area', (select a.name from public.areas a where a.id = c.area_id),
    'priority', case c.priority_flag
                  when 'executive_directive' then 'Directive'
                  when 'hard_deadline' then 'Hard deadline'
                  when 'strategic_investment' then 'Invest'
                  when 'annual_plan' then 'Annual plan'
                  when 'delegated' then 'Delegated' end,
    'delegated_to', c.delegated_to,
    'due_date', c.due_date,
    'overdue', (not c.done and c.due_date is not null and c.due_date < today),
    'repeats', coalesce((select case
                    when r.frequency = 'daily' and r.every = 1 then 'Every day'
                    when r.frequency = 'weekdays' and r.every = 1 then 'Every weekday'
                    when r.frequency = 'weekly' and r.every = 1 then 'Every week'
                    when r.frequency = 'weekly' and r.every = 2 then 'Every 2 weeks'
                    when r.frequency = 'monthly' and r.every = 1 then 'Every month'
                    when r.frequency = 'monthly' and r.every = 3 then 'Every 3 months'
                    when r.frequency = 'yearly' and r.every = 1 then 'Every year'
                    else 'Repeats' end
                  from public.repeats r where r.id = c.repeat_id), 'Does not repeat'),
    'categories', coalesce((select jsonb_agg(t.name order by t.name) from public.commitment_tags ct join public.tags t on t.id = ct.tag_id
                            where ct.commitment_id = c.id and t.kind = 'category'), '[]'),
    'subcategories', coalesce((select jsonb_agg(t.name order by t.name) from public.commitment_tags ct join public.tags t on t.id = ct.tag_id
                            where ct.commitment_id = c.id and t.kind = 'subcategory'), '[]'),
    'tags', coalesce((select jsonb_agg(t.name order by t.name) from public.commitment_tags ct join public.tags t on t.id = ct.tag_id
                            where ct.commitment_id = c.id and t.kind = 'tag'), '[]'),
    'notes', c.notes,
    'added_by', c.source,
    'completed_at', public.mcp_iso(case when c.done then c.done_at end, tz),
    'updated_at', public.mcp_iso(c.updated_at, tz));
$$;

-- ---------------------------------------------------------------
-- complete_task and reopen_task
-- Doing either twice changes nothing the second time. A repeating task's other
-- occurrences already exist as their own tasks, so nothing else moves.
-- ---------------------------------------------------------------
create or replace function public.mcp_set_done(owner uuid, client text, task_id text, make_done boolean, tz text default 'America/Los_Angeles')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  tool_name text := case when make_done then 'complete_task' else 'reopen_task' end;
  refusal jsonb; wanted uuid; r public.commitments%rowtype; changed boolean := false;
begin
  refusal := public.mcp_write_gate(owner, tool_name, client);
  if refusal is not null then return refusal; end if;
  begin
    wanted := task_id::uuid;
  exception when others then wanted := null;
  end;
  if wanted is not null then
    select * into r from public.commitments c where c.id = wanted and c.user_id = owner and c.kind = 'task' for update;
  end if;
  if wanted is null or r.id is null then
    perform public.mcp_note(owner, tool_name, client, 'not_found');
    return jsonb_build_object('error', 'Task not found', 'outcome', 'not_found');
  end if;
  if r.done is distinct from make_done then
    update public.commitments c
      set done = make_done, done_at = case when make_done then now() end
      where c.id = r.id
      returning * into r;
    changed := true;
  end if;
  perform public.mcp_note(owner, tool_name, client, case when changed then 'ok' else 'no_change' end);
  return jsonb_build_object('changed', changed, 'task', public.mcp_task_json(r, tz, (now() at time zone tz)::date));
end $$;

-- ---------------------------------------------------------------
-- add_task
-- args: title (required), area, priority, delegated_to, due_date, categories, subcategories,
-- tags, notes, repeats, request_key. The same request_key never adds a second task.
-- ---------------------------------------------------------------
create or replace function public.mcp_add_task(owner uuid, client text, args jsonb, tz text default 'America/Los_Angeles')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := coalesce(args, '{}'::jsonb);
  refusal jsonb; problem text; names text; wrong text;
  v_title text := trim(coalesce(a->>'title', ''));
  v_area uuid; v_flag text; v_due date;
  v_notes text := nullif(trim(coalesce(a->>'notes', '')), '');
  v_delegated text := nullif(trim(coalesce(a->>'delegated_to', '')), '');
  v_key text := nullif(trim(coalesce(a->>'request_key', '')), '');
  uid text;
  cat record; sub record; tg record;
  kind_key text;
  r public.commitments%rowtype;
begin
  refusal := public.mcp_write_gate(owner, 'add_task', client);
  if refusal is not null then return refusal; end if;

  if v_title = '' then
    problem := 'title is required';
  elsif length(v_title) > 200 then
    problem := 'title must be 200 characters or fewer';
  end if;

  if problem is null and lower(trim(coalesce(a->>'repeats', 'does not repeat'))) not in ('does not repeat', '') then
    problem := 'add_task cannot make a repeating task yet. Add it without repeats; it can be set to repeat in the app';
  end if;

  if problem is null then
    if a->>'area' is null then
      select ar.id into v_area from public.areas ar where ar.user_id = owner order by ar.sort_order, ar.created_at limit 1;
    elsif lower(trim(a->>'area')) <> 'no area' then
      select ar.id into v_area from public.areas ar where ar.user_id = owner and lower(ar.name) = lower(trim(a->>'area'));
      if v_area is null then
        select string_agg(ar.name, ', ' order by ar.sort_order) into names from public.areas ar where ar.user_id = owner;
        problem := 'area must be one of: No area' || coalesce(', ' || names, '');
      end if;
    end if;
  end if;

  if problem is null and a->>'priority' is not null then
    v_flag := case lower(trim(a->>'priority'))
                when 'none' then null
                when 'directive' then 'executive_directive'
                when 'hard deadline' then 'hard_deadline'
                when 'invest' then 'strategic_investment'
                when 'annual plan' then 'annual_plan'
                when 'delegated' then 'delegated'
                else 'unknown' end;
    if v_flag = 'unknown' then
      problem := 'priority must be one of: None, Directive, Hard deadline, Invest, Annual plan, Delegated';
    end if;
  end if;

  if problem is null and a->>'due_date' is not null then
    begin
      if a->>'due_date' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad date'; end if;
      v_due := (a->>'due_date')::date;
    exception when others then problem := 'due_date must be a date written as YYYY-MM-DD';
    end;
  end if;

  if problem is null and v_flag = 'hard_deadline' and v_due is null then
    problem := 'a Hard deadline task needs a due_date';
  end if;
  if problem is null and v_flag = 'delegated' and v_delegated is null then
    problem := 'a Delegated task needs delegated_to, the person it was handed to';
  end if;
  if problem is null and v_delegated is not null and v_flag is distinct from 'delegated' then
    problem := 'delegated_to is only for a task whose priority is Delegated';
  end if;
  if problem is null and length(v_delegated) > 120 then
    problem := 'delegated_to must be 120 characters or fewer';
  end if;
  if problem is null and length(v_notes) > 5000 then
    problem := 'notes must be 5,000 characters or fewer';
  end if;
  if problem is null and length(v_key) > 100 then
    problem := 'request_key must be 100 characters or fewer';
  end if;

  if problem is null then
    foreach kind_key in array array['categories', 'subcategories', 'tags'] loop
      if a->kind_key is not null and jsonb_typeof(a->kind_key) not in ('array', 'null') then
        problem := kind_key || ' must be a list of names';
        exit;
      end if;
    end loop;
  end if;

  if problem is null then
    select * into cat from public.journal_match_tags(owner, a->'categories', 'category');
    select * into sub from public.journal_match_tags(owner, a->'subcategories', 'subcategory');
    select * into tg from public.journal_match_tags(owner, a->'tags', 'tag');
    if cardinality(cat.unknown) > 0 then
      select string_agg(t.name, ', ' order by t.name) into names from public.tags t where t.user_id = owner and t.kind = 'category';
      problem := 'categories has a name the journal does not use (' || array_to_string(cat.unknown, ', ') || '). Use only: ' || coalesce(names, '(the journal has no categories)');
    elsif cardinality(sub.unknown) > 0 then
      select string_agg(t.name, ', ' order by t.name) into names from public.tags t where t.user_id = owner and t.kind = 'subcategory';
      problem := 'subcategories has a name the journal does not use (' || array_to_string(sub.unknown, ', ') || '). Use only: ' || coalesce(names, '(the journal has no subcategories)');
    elsif cardinality(tg.unknown) > 0 then
      select string_agg(t.name, ', ' order by t.name) into names from public.tags t where t.user_id = owner and t.kind = 'tag';
      problem := 'tags has a name the journal does not use (' || array_to_string(tg.unknown, ', ') || '). Use only: ' || coalesce(names, '(the journal has no tags)');
    else
      select t.name into wrong from public.tags t where t.id = any(sub.ids) and t.area_id is not null and t.area_id is distinct from v_area limit 1;
      if wrong is not null then
        problem := 'subcategory ' || wrong || ' belongs to a different area than this task';
      end if;
    end if;
  end if;

  if problem is not null then
    perform public.mcp_note(owner, 'add_task', client, 'bad_input');
    return jsonb_build_object('error', problem, 'outcome', 'bad_input');
  end if;

  -- A retry with the same request_key gets the task that is already there.
  if v_key is not null then
    uid := 'mcp:' || v_key;
    select * into r from public.commitments c where c.user_id = owner and c.external_uid = uid;
    if r.id is not null then
      perform public.mcp_note(owner, 'add_task', client, 'already_added');
      return jsonb_build_object('already_added', true, 'task', public.mcp_task_json(r, tz, (now() at time zone tz)::date));
    end if;
  end if;

  begin
    insert into public.commitments (user_id, kind, title, area_id, notes, due_date, priority_flag, delegated_to, source, external_uid)
    values (owner, 'task', v_title, v_area, v_notes, v_due, v_flag, v_delegated, 'claude', uid)
    returning * into r;
  exception when unique_violation then
    -- Two copies of the same request arrived together; the other one won.
    select * into r from public.commitments c where c.user_id = owner and c.external_uid = uid;
    perform public.mcp_note(owner, 'add_task', client, 'already_added');
    return jsonb_build_object('already_added', true, 'task', public.mcp_task_json(r, tz, (now() at time zone tz)::date));
  end;

  insert into public.commitment_tags (user_id, commitment_id, tag_id)
  select owner, r.id, x from unnest(cat.ids || sub.ids || tg.ids) x
  on conflict do nothing;

  perform public.mcp_note(owner, 'add_task', client, 'ok');
  return jsonb_build_object('already_added', false, 'task', public.mcp_task_json(r, tz, (now() at time zone tz)::date));
end $$;

-- Only the server may call these.
do $$
declare f text;
begin
  foreach f in array array[
    'public.mcp_write_gate(uuid, text, text)',
    'public.mcp_task_json(public.commitments, text, date)',
    'public.mcp_set_done(uuid, text, text, boolean, text)',
    'public.mcp_add_task(uuid, text, jsonb, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
