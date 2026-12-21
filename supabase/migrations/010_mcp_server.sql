-- ClearView Journal — Migration 010: what the MCP server needs
-- Path: supabase/migrations/010_mcp_server.sql   Change type: NEW
-- Additive only: nothing from earlier migrations is altered or removed.
--
-- The MCP server (supabase/functions/mcp) lets Claude read tasks after the
-- owner signs in once through Supabase's OAuth server. This migration adds:
--   1. A rule on every table that refuses a connected app's token. Supabase
--      has no narrow scopes, so such a token would otherwise carry the
--      owner's full rights. With this rule the only thing it opens is the
--      MCP server, which reads tasks through the functions below.
--   2. A log of calls (time, tool, result; never titles or notes), which
--      also enforces a limit of 60 calls a minute.
--   3. Two read-only functions, callable only by the server.
-- Any table added later needs the same rule as in part 1.

-- ---------------------------------------------------------------
-- 1. Refuse connected-app tokens everywhere
-- A token issued through the OAuth server carries a client_id claim.
-- An ordinary sign-in from the app does not.
-- ---------------------------------------------------------------
create or replace function public.signed_in_directly() returns boolean
language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'client_id', '') = '';
$$;

do $$
declare t text;
begin
  foreach t in array array[
    'areas', 'commitments', 'commitment_tags', 'time_blocks', 'tags', 'settings', 'repeats',
    'documents', 'expense_categories', 'expense_lines', 'expense_photos'] loop
    execute format(
      'create policy %I on public.%I as restrictive for all to authenticated
         using ((select public.signed_in_directly()))
         with check ((select public.signed_in_directly()))',
      t || '_no_connected_apps', t);
  end loop;
end $$;

create policy files_no_connected_apps on storage.objects
  as restrictive for all to authenticated
  using ((select public.signed_in_directly()))
  with check ((select public.signed_in_directly()));

-- ---------------------------------------------------------------
-- 2. The call log
-- ---------------------------------------------------------------
create table public.mcp_calls (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  called_at  timestamptz not null default now(),
  tool       text not null check (length(tool) between 1 and 60),
  outcome    text not null check (length(outcome) between 1 and 60),
  client_id  text check (client_id is null or length(client_id) <= 200)
);
create index mcp_calls_user_time_idx on public.mcp_calls (user_id, called_at desc);

alter table public.mcp_calls enable row level security;
revoke all on public.mcp_calls from anon, authenticated;
grant select on public.mcp_calls to authenticated;
-- The owner may read the log in the app. Nobody writes to it except the functions below.
create policy mcp_calls_owner_read on public.mcp_calls
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.signed_in_directly()));

-- True when the call may go ahead. A refused call is logged as rate_limited.
create or replace function public.mcp_gate(owner uuid, tool_name text, client text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare recent integer;
begin
  delete from public.mcp_calls m where m.user_id = owner and m.called_at < now() - interval '90 days';
  select count(*) into recent from public.mcp_calls m where m.user_id = owner and m.called_at > now() - interval '60 seconds';
  if recent >= 60 then
    insert into public.mcp_calls (user_id, tool, outcome, client_id) values (owner, tool_name, 'rate_limited', left(client, 200));
    return false;
  end if;
  return true;
end $$;

create or replace function public.mcp_note(owner uuid, tool_name text, client text, result text) returns void
language sql security definer set search_path = '' as $$
  insert into public.mcp_calls (user_id, tool, outcome, client_id) values (owner, tool_name, result, left(client, 200));
$$;

-- ---------------------------------------------------------------
-- 3. Reading tasks
-- ---------------------------------------------------------------

-- A moment written with the time zone's own offset, such as 2026-12-21T08:47:00-08:00.
create or replace function public.mcp_iso(ts timestamptz, tz text) returns text
language sql stable set search_path = '' as $$
  select case when ts is null then null else
    to_char(ts at time zone tz, 'YYYY-MM-DD"T"HH24:MI:SS')
    || case when o.secs < 0 then '-' else '+' end
    || to_char(abs(o.secs) / 3600, 'FM00') || ':' || to_char((abs(o.secs) % 3600) / 60, 'FM00')
  end
  from (select extract(epoch from ((ts at time zone tz) - (ts at time zone 'UTC')))::integer as secs) o;
$$;

-- One task as the server returns it. The wording matches the app's screens.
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

-- list_tasks. args holds the tool's inputs: status, area, priority, category, subcategory,
-- due_from, due_to, search, limit, and after ({due, title, id} of the last task on the previous page).
-- A bad input comes back as {"error": "..."} naming the input and the allowed values.
create or replace function public.mcp_list_tasks(owner uuid, client text, args jsonb, tz text default 'America/Los_Angeles')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone tz)::date;
  a jsonb := coalesce(args, '{}'::jsonb);
  v_status text := coalesce(a->>'status', 'open');
  by_area boolean := false; v_area uuid;
  by_priority boolean := false; v_flag text;
  v_category uuid; v_subcategory uuid;
  v_from date; v_to date;
  v_search text := nullif(a->>'search', '');
  v_limit integer := 100;
  after_due date; after_title text; after_id uuid;
  problem text; names text;
  total integer; taken integer := 0; has_more boolean := false;
  tasks jsonb := '[]'::jsonb; next_after jsonb;
  r public.commitments%rowtype;
begin
  if not public.mcp_gate(owner, 'list_tasks', client) then
    return jsonb_build_object('error', 'Too many requests. The limit is 60 a minute. Wait a minute and try again.', 'outcome', 'rate_limited');
  end if;

  if v_status not in ('open', 'done', 'all') then
    problem := 'status must be one of: open, done, all';
  end if;

  if problem is null and a->>'area' is not null then
    by_area := true;
    if lower(trim(a->>'area')) <> 'no area' then
      select ar.id into v_area from public.areas ar where ar.user_id = owner and lower(ar.name) = lower(trim(a->>'area'));
      if v_area is null then
        select string_agg(ar.name, ', ' order by ar.sort_order) into names from public.areas ar where ar.user_id = owner;
        problem := 'area must be one of: No area' || coalesce(', ' || names, '');
      end if;
    end if;
  end if;

  if problem is null and a->>'priority' is not null then
    by_priority := true;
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

  if problem is null and a->>'category' is not null then
    select t.id into v_category from public.tags t where t.user_id = owner and t.kind = 'category' and lower(t.name) = lower(trim(a->>'category'));
    if v_category is null then
      select string_agg(t.name, ', ' order by t.name) into names from public.tags t where t.user_id = owner and t.kind = 'category';
      problem := 'category must be one of: ' || coalesce(names, '(the journal has no categories)');
    end if;
  end if;

  if problem is null and a->>'subcategory' is not null then
    select t.id into v_subcategory from public.tags t where t.user_id = owner and t.kind = 'subcategory' and lower(t.name) = lower(trim(a->>'subcategory'));
    if v_subcategory is null then
      select string_agg(t.name, ', ' order by t.name) into names from public.tags t where t.user_id = owner and t.kind = 'subcategory';
      problem := 'subcategory must be one of: ' || coalesce(names, '(the journal has no subcategories)');
    end if;
  end if;

  if problem is null then
    begin
      if a->>'due_from' is not null then
        if a->>'due_from' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad date'; end if;
        v_from := (a->>'due_from')::date;
      end if;
    exception when others then problem := 'due_from must be a date written as YYYY-MM-DD';
    end;
  end if;
  if problem is null then
    begin
      if a->>'due_to' is not null then
        if a->>'due_to' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad date'; end if;
        v_to := (a->>'due_to')::date;
      end if;
    exception when others then problem := 'due_to must be a date written as YYYY-MM-DD';
    end;
  end if;

  if problem is null and a->>'limit' is not null then
    if a->>'limit' !~ '^\d{1,3}$' or (a->>'limit')::integer not between 1 and 200 then
      problem := 'limit must be a whole number from 1 to 200';
    else
      v_limit := (a->>'limit')::integer;
    end if;
  end if;

  if problem is null and length(v_search) > 200 then
    problem := 'search must be 200 characters or fewer';
  end if;

  if problem is null and a->'after' is not null and jsonb_typeof(a->'after') = 'object' then
    begin
      after_due := coalesce((a->'after'->>'due')::date, 'infinity'::date);
      after_title := a->'after'->>'title';
      after_id := (a->'after'->>'id')::uuid;
      if after_title is null or after_id is null then raise exception 'bad cursor'; end if;
    exception when others then problem := 'cursor is not one this server issued. Leave it out to start from the first page';
    end;
  end if;

  if problem is not null then
    perform public.mcp_note(owner, 'list_tasks', client, 'bad_input');
    return jsonb_build_object('error', problem, 'outcome', 'bad_input');
  end if;

  select count(*) into total
  from public.commitments c
  where c.user_id = owner and c.kind = 'task'
    and (v_status = 'all' or c.done = (v_status = 'done'))
    and (not by_area or c.area_id is not distinct from v_area)
    and (not by_priority or c.priority_flag is not distinct from v_flag)
    and (v_category is null or exists (select 1 from public.commitment_tags ct where ct.commitment_id = c.id and ct.tag_id = v_category))
    and (v_subcategory is null or exists (select 1 from public.commitment_tags ct where ct.commitment_id = c.id and ct.tag_id = v_subcategory))
    and (v_from is null or c.due_date >= v_from)
    and (v_to is null or c.due_date <= v_to)
    and (v_search is null or position(lower(v_search) in lower(c.title)) > 0 or position(lower(v_search) in lower(coalesce(c.notes, ''))) > 0);

  -- Due date first (earliest first, tasks with none last), then title, then id. The id makes the order
  -- total, so a page never skips or repeats a task.
  for r in
    select c.*
    from public.commitments c
    where c.user_id = owner and c.kind = 'task'
      and (v_status = 'all' or c.done = (v_status = 'done'))
      and (not by_area or c.area_id is not distinct from v_area)
      and (not by_priority or c.priority_flag is not distinct from v_flag)
      and (v_category is null or exists (select 1 from public.commitment_tags ct where ct.commitment_id = c.id and ct.tag_id = v_category))
      and (v_subcategory is null or exists (select 1 from public.commitment_tags ct where ct.commitment_id = c.id and ct.tag_id = v_subcategory))
      and (v_from is null or c.due_date >= v_from)
      and (v_to is null or c.due_date <= v_to)
      and (v_search is null or position(lower(v_search) in lower(c.title)) > 0 or position(lower(v_search) in lower(coalesce(c.notes, ''))) > 0)
      and (after_id is null
           or (coalesce(c.due_date, 'infinity'::date), c.title collate "C", c.id) > (after_due, after_title collate "C", after_id))
    order by coalesce(c.due_date, 'infinity'::date), c.title collate "C", c.id
    limit v_limit + 1
  loop
    if taken = v_limit then
      has_more := true;
      exit;
    end if;
    tasks := tasks || public.mcp_task_json(r, tz, today);
    next_after := jsonb_build_object('due', r.due_date, 'title', r.title, 'id', r.id);
    taken := taken + 1;
  end loop;

  perform public.mcp_note(owner, 'list_tasks', client, 'ok');
  return jsonb_build_object(
    'as_of', public.mcp_iso(now(), tz),
    'time_zone', tz,
    'total_matching', total,
    'next_after', case when has_more then next_after end,
    'tasks', tasks);
end $$;

-- get_task. Another user's task, a non-task entry and an unknown id all read as "Task not found".
create or replace function public.mcp_get_task(owner uuid, client text, task_id text, tz text default 'America/Los_Angeles')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone tz)::date;
  wanted uuid; r public.commitments%rowtype;
begin
  if not public.mcp_gate(owner, 'get_task', client) then
    return jsonb_build_object('error', 'Too many requests. The limit is 60 a minute. Wait a minute and try again.', 'outcome', 'rate_limited');
  end if;
  begin
    wanted := task_id::uuid;
  exception when others then wanted := null;
  end;
  if wanted is not null then
    select * into r from public.commitments c where c.id = wanted and c.user_id = owner and c.kind = 'task';
  end if;
  if wanted is null or r.id is null then
    perform public.mcp_note(owner, 'get_task', client, 'not_found');
    return jsonb_build_object('error', 'Task not found', 'outcome', 'not_found');
  end if;
  perform public.mcp_note(owner, 'get_task', client, 'ok');
  return jsonb_build_object('as_of', public.mcp_iso(now(), tz), 'time_zone', tz, 'task', public.mcp_task_json(r, tz, today));
end $$;

-- Only the server may call these. It runs with the service role after checking the caller's token.
do $$
declare f text;
begin
  foreach f in array array[
    'public.mcp_gate(uuid, text, text)', 'public.mcp_note(uuid, text, text, text)', 'public.mcp_iso(timestamptz, text)',
    'public.mcp_task_json(public.commitments, text, date)',
    'public.mcp_list_tasks(uuid, text, jsonb, text)', 'public.mcp_get_task(uuid, text, text, text)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
