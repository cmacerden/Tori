-- Reconcile the hosted 202611190005 apply: jsonb_object_length is not a
-- PostgreSQL function, the validator's lateral subquery did not resolve,
-- submit_attempt and teacher_close_attempt shadowed columns with variables,
-- and the deadline job's student guard blocked the owner, so it now relies on
-- the function ACL.
begin;
create or replace function private.validate_answers(snapshot jsonb, answers jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare section jsonb; item jsonb; question jsonb; entry jsonb; key text; value jsonb; ids text[]; allowed text[]; qtype text;
begin
  if jsonb_typeof(answers) is distinct from 'object' or (select count(*) from jsonb_object_keys(answers)) > 500 then
    raise exception 'Invalid answers' using errcode = '22023';
  end if;
  for section in select * from jsonb_array_elements(coalesce(snapshot->'sections','[]'::jsonb)) loop
    for item in select * from jsonb_array_elements(coalesce(section->'items','[]'::jsonb)) loop
      allowed := array_append(allowed, item->'question'->>'id');
    end loop;
  end loop;
  if coalesce(cardinality(allowed),0) > 500 then raise exception 'Invalid answer count' using errcode = '22023'; end if;
  for key, value in select * from jsonb_each(answers) loop
    if not (key = any(coalesce(allowed,'{}'::text[]))) then raise exception 'Unknown question ID' using errcode = '22023'; end if;
    question := null;
    for section in select * from jsonb_array_elements(coalesce(snapshot->'sections','[]'::jsonb)) loop
      for item in select * from jsonb_array_elements(coalesce(section->'items','[]'::jsonb)) loop
        if item->'question'->>'id' = key then
          question := item->'question';
          exit;
        end if;
      end loop;
      exit when question is not null;
    end loop;
    if question is null then raise exception 'Unknown question ID' using errcode = '22023'; end if;
    qtype := question->>'type';
    if jsonb_typeof(value) = 'null' then continue; end if;
    if qtype = 'boolean' then
      if jsonb_typeof(value) <> 'boolean' then raise exception 'Invalid boolean answer' using errcode = '22023'; end if;
    elsif qtype = 'choice' then
      if jsonb_typeof(value) <> 'string' then raise exception 'Invalid choice answer' using errcode = '22023'; end if;
      select array_agg(option->>'id') into ids from jsonb_array_elements(question->'options') option;
      if not (value #>> '{}' = any(coalesce(ids,'{}'::text[]))) then raise exception 'Unknown option ID' using errcode = '22023'; end if;
    elsif qtype in ('short','long') then
      if jsonb_typeof(value) <> 'string' or char_length(value #>> '{}') > 100000 then
        raise exception 'Invalid text answer' using errcode = '22023';
      end if;
    elsif qtype in ('blanks','matching') then
      if jsonb_typeof(value) <> 'object' or (select count(*) from jsonb_object_keys(value)) > 100 then
        raise exception 'Invalid answer map' using errcode = '22023';
      end if;
      if qtype = 'blanks' then select array_agg(blank #>> '{}') into ids from jsonb_array_elements(question->'blanks') blank;
      else select array_agg(option->>'id') into ids from jsonb_array_elements(question->'left') option; end if;
      for entry in select * from jsonb_each(value) loop
        if not (entry.key = any(coalesce(ids,'{}'::text[]))) or jsonb_typeof(entry.value) <> 'string' then
          raise exception 'Unknown answer ID' using errcode = '22023';
        end if;
        if qtype = 'matching' then
          select array_agg(option->>'id') into ids from jsonb_array_elements(question->'right') option;
          if not (entry.value #>> '{}' = any(coalesce(ids,'{}'::text[]))) then
            raise exception 'Unknown matching option ID' using errcode = '22023';
          end if;
        end if;
      end loop;
    else
      raise exception 'Unsupported question type' using errcode = '22023';
    end if;
  end loop;
end $$;
revoke all on function private.validate_answers(jsonb,jsonb) from public, anon, authenticated;

create or replace function public.submit_attempt(target_attempt uuid, intent text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.attempts; server_now timestamptz; final_state text; attempt_class uuid;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  if intent not in ('submit','student_stop') then raise exception 'Invalid submission' using errcode = '22023'; end if;
  select class_id into attempt_class from public.attempts where id = target_attempt;
  if attempt_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = attempt_class for update;
  select * into a from public.attempts where id = target_attempt for update;
  if not found or a.student_id <> auth.uid() then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  server_now := clock_timestamp();
  if a.state <> 'in_progress' then return private.finish_attempt(target_attempt, a.state, server_now); end if;
  if intent = 'student_stop' then
    if a.deadline_at is not null then raise exception 'Timed attempts cannot be stopped' using errcode = '55000'; end if;
    final_state := 'student_stopped';
  elsif a.deadline_at is not null and a.deadline_at <= server_now then
    final_state := 'timed_out';
  else
    final_state := 'submitted';
  end if;
  return private.finish_attempt(target_attempt, final_state, server_now);
end $$;
revoke all on function public.submit_attempt(uuid,text) from public, anon;
grant execute on function public.submit_attempt(uuid,text) to authenticated;

create or replace function public.teacher_close_attempt(target_attempt uuid, expected_revision integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; server_now timestamptz; final_state text; was_active boolean;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  if target_attempt is null or expected_revision is null then raise exception 'Invalid closure' using errcode = '22023'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  server_now := clock_timestamp();
  if attempt_row.state <> 'in_progress' then return private.finish_attempt(target_attempt, attempt_row.state, server_now); end if;
  if expected_revision <> (select revision from public.activities where id = attempt_row.activity_id) then
    raise exception 'Quiz changed; reload before closing' using errcode = '40001';
  end if;
  select exists(select 1 from public.monitoring_sessions where attempt_id = attempt_row.id and state = 'active') into was_active;
  if attempt_row.deadline_at is not null and attempt_row.deadline_at <= server_now then final_state := 'timed_out';
  else final_state := 'teacher_ended'; end if;
  if was_active then
    insert into public.monitoring_events(attempt_id, monitoring_session_id, type, severity, observed_at)
      select attempt_row.id, s.id, 'unclosed_session', 'critical', server_now
      from public.monitoring_sessions s where s.attempt_id = attempt_row.id and s.state = 'active' limit 1;
  end if;
  return private.finish_attempt(target_attempt, final_state, server_now);
end $$;
revoke all on function public.teacher_close_attempt(uuid,integer) from public, anon;
grant execute on function public.teacher_close_attempt(uuid,integer) to authenticated;

create or replace function public.reconcile_deadlines(batch_size integer default 100) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare targets uuid[]; server_now timestamptz; entry uuid; done integer := 0; remaining integer;
begin
  if batch_size is null or batch_size < 1 or batch_size > 100 then raise exception 'Invalid batch' using errcode = '22023'; end if;
  -- EXECUTE is withheld from authenticated, so only the owner/service role
  -- reaches this; the ACL is the job authorization.
  server_now := clock_timestamp();
  select coalesce(array_agg(id),'{}'::uuid[]) into targets from (
    select id from public.attempts where state = 'in_progress' and deadline_at is not null
      and deadline_at <= server_now order by deadline_at limit batch_size for update skip locked
  ) due;
  foreach entry in array coalesce(targets,'{}'::uuid[]) loop
    perform private.finish_attempt(entry, 'timed_out', server_now);
    done := done + 1;
  end loop;
  select count(*) into remaining from public.attempts where state = 'in_progress' and deadline_at is not null and deadline_at <= server_now;
  return jsonb_build_object('reconciled', done, 'remaining', remaining);
end $$;
revoke all on function public.reconcile_deadlines(integer) from public, anon, authenticated;
commit;
