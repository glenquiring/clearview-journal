-- ClearView Journal — Migration 017: the MCP server can change a task (edit_task)
-- Path: supabase/migrations/017_mcp_edit.sql   Change type: NEW
-- Additive only: one new function. No table, rule or earlier function is altered, and
-- no entry is touched by running this file.
--
-- It stays behind the switch from migration 011 (Settings → Connected apps), which is
-- checked first, and it is logged and counted toward the limit of 60 calls a minute.
-- There is still no way to delete or bulk-change through the server.
--
-- To undo: put the previous index.ts back, then run
--   drop function public.mcp_edit_task(uuid, text, text, jsonb, text);

-- ---------------------------------------------------------------
-- edit_task
-- args: title, area, priority, delegated_to, due_date, notes, clear.
--   * A field left out, or sent as null, keeps what is stored.
--   * A field is emptied only on purpose: priority "None", area "No area", and
--     clear ["due_date"] or clear ["notes"]. An empty text is refused, so a blank
--     sent by mistake cannot wipe anything.
-- As in the app: a task that stops being Delegated loses its delegated_to, and a task
-- moved to another area loses the subcategories that belong to a different area.
-- For a repeating task, only this one occurrence changes.
-- Returns the task as it now stands, the names of the fields that changed, and what
-- those fields held before, so that a change can be put back.
-- ---------------------------------------------------------------
create or replace function public.mcp_edit_task(owner uuid, client text, task_id text, args jsonb, tz text default 'America/Los_Angeles')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := coalesce(args, '{}'::jsonb);
  today date := (now() at time zone tz)::date;
  refusal jsonb; problem text; names text;
  wanted uuid; r public.commitments%rowtype;
  clears text[] := '{}';
  v_title text; v_area uuid; v_flag text; v_due date; v_notes text; v_delegated text;
  before_json jsonb; after_json jsonb;
  field text; changed text[] := '{}'; previous jsonb := '{}'::jsonb;
begin
  refusal := public.mcp_write_gate(owner, 'edit_task', client);
  if refusal is not null then return refusal; end if;

  begin
    wanted := task_id::uuid;
  exception when others then wanted := null;
  end;
  if wanted is not null then
    select * into r from public.commitments c where c.id = wanted and c.user_id = owner and c.kind = 'task' for update;
  end if;
  if wanted is null or r.id is null then
    perform public.mcp_note(owner, 'edit_task', client, 'not_found');
    return jsonb_build_object('error', 'Task not found', 'outcome', 'not_found');
  end if;

  -- Start from what is stored; only what was asked for replaces it.
  v_title := r.title; v_area := r.area_id; v_flag := r.priority_flag; v_due := r.due_date; v_notes := r.notes;

  if coalesce(jsonb_typeof(a->'clear'), 'null') <> 'null' then
    if jsonb_typeof(a->'clear') <> 'array' then
      problem := 'clear must be a list. It can hold due_date and notes';
    else
      select coalesce(array_agg(lower(trim(x))), '{}') into clears from jsonb_array_elements_text(a->'clear') x;
      if not coalesce(clears <@ array['due_date', 'notes'], false) then
        problem := 'clear can hold only due_date and notes. To remove a priority send priority "None"; to remove an area send area "No area"';
      end if;
    end if;
  end if;

  if problem is null and cardinality(clears) = 0
     and coalesce(a->>'title', a->>'area', a->>'priority', a->>'delegated_to', a->>'due_date', a->>'notes') is null then
    problem := 'say what to change: title, area, priority, delegated_to, due_date, notes or clear';
  end if;

  if problem is null and a->>'title' is not null then
    v_title := trim(a->>'title');
    if v_title = '' then
      problem := 'title cannot be empty';
    elsif length(v_title) > 200 then
      problem := 'title must be 200 characters or fewer';
    end if;
  end if;

  if problem is null and a->>'area' is not null then
    v_area := null;
    if lower(trim(a->>'area')) <> 'no area' then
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

  if problem is null and 'due_date' = any(clears) then
    if a->>'due_date' is not null then
      problem := 'due_date is both given and in clear. Send one or the other';
    end if;
    v_due := null;
  elsif problem is null and a->>'due_date' is not null then
    begin
      if a->>'due_date' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'bad date'; end if;
      v_due := (a->>'due_date')::date;
    exception when others then problem := 'due_date must be a date written as YYYY-MM-DD. To remove the due date, send clear ["due_date"]';
    end;
  end if;

  if problem is null and 'notes' = any(clears) then
    if a->>'notes' is not null then
      problem := 'notes is both given and in clear. Send one or the other';
    end if;
    v_notes := null;
  elsif problem is null and a->>'notes' is not null then
    v_notes := trim(a->>'notes');
    if v_notes = '' then
      problem := 'notes is empty. To remove the notes, send clear ["notes"]';
    elsif length(v_notes) > 5000 then
      problem := 'notes must be 5,000 characters or fewer';
    end if;
  end if;

  if problem is null and a->>'delegated_to' is not null then
    if trim(a->>'delegated_to') = '' then
      problem := 'delegated_to cannot be empty. To stop delegating the task, change its priority';
    elsif length(trim(a->>'delegated_to')) > 120 then
      problem := 'delegated_to must be 120 characters or fewer';
    elsif v_flag is distinct from 'delegated' then
      problem := 'delegated_to is only for a task whose priority is Delegated';
    end if;
  end if;
  v_delegated := case when v_flag = 'delegated' then coalesce(trim(a->>'delegated_to'), r.delegated_to) end;

  -- Checked only when the edit bears on them, so an unrelated edit is never refused
  -- for something the task already had.
  if problem is null and v_flag = 'hard_deadline' and v_due is null
     and (v_flag is distinct from r.priority_flag or v_due is distinct from r.due_date) then
    problem := 'a Hard deadline task needs a due_date. Give one, or change the priority too';
  end if;
  if problem is null and v_flag = 'delegated' and v_delegated is null and v_flag is distinct from r.priority_flag then
    problem := 'a Delegated task needs delegated_to, the person it was handed to';
  end if;

  if problem is not null then
    perform public.mcp_note(owner, 'edit_task', client, 'bad_input');
    return jsonb_build_object('error', problem, 'outcome', 'bad_input');
  end if;

  before_json := public.mcp_task_json(r, tz, today);
  if (v_title, v_area, v_flag, v_due, v_notes, v_delegated)
     is not distinct from (r.title, r.area_id, r.priority_flag, r.due_date, r.notes, r.delegated_to) then
    perform public.mcp_note(owner, 'edit_task', client, 'no_change');
    return jsonb_build_object('changed', to_jsonb(changed), 'previous', previous, 'task', before_json);
  end if;

  if v_area is distinct from r.area_id then
    delete from public.commitment_tags ct using public.tags t
      where ct.commitment_id = r.id and t.id = ct.tag_id
        and t.kind = 'subcategory' and t.area_id is not null and t.area_id is distinct from v_area;
  end if;
  update public.commitments c
    set title = v_title, area_id = v_area, priority_flag = v_flag, due_date = v_due, notes = v_notes, delegated_to = v_delegated
    where c.id = r.id
    returning * into r;

  after_json := public.mcp_task_json(r, tz, today);
  foreach field in array array['title', 'area', 'priority', 'delegated_to', 'due_date', 'notes', 'subcategories'] loop
    if before_json->field is distinct from after_json->field then
      changed := changed || field;
      previous := previous || jsonb_build_object(field, before_json->field);
    end if;
  end loop;

  perform public.mcp_note(owner, 'edit_task', client, 'ok');
  return jsonb_build_object('changed', to_jsonb(changed), 'previous', previous, 'task', after_json);
end $$;

-- Only the server may call it.
revoke all on function public.mcp_edit_task(uuid, text, text, jsonb, text) from public, anon, authenticated;
grant execute on function public.mcp_edit_task(uuid, text, text, jsonb, text) to service_role;
