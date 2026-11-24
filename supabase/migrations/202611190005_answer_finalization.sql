-- Saves, locked transitions and bounded deadline reconciliation.
-- Client clocks and client revision/state claims are never trusted.
begin;
create table public.answers (
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id text not null check (question_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  answer jsonb not null,
  revision integer not null default 1 check (revision > 0),
  saved_at timestamptz not null,
  primary key (attempt_id, question_id)
);
create table private.recovered_drafts (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  received_at timestamptz not null,
  expected_revision integer not null,
  answers jsonb not null
);
create table private.final_answers (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  answers jsonb not null,
  finalized_at timestamptz not null,
  source text not null check (source in ('submitted','timed_out','student_stopped','teacher_ended'))
);
create table public.monitoring_events (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  monitoring_session_id uuid references public.monitoring_sessions(id) on delete set null,
  type text not null check (type = 'unclosed_session'),
  severity text not null check (severity = 'critical'),
  observed_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique(attempt_id, type)
);
alter table public.answers enable row level security;
alter table public.monitoring_events enable row level security;
revoke all on public.answers, public.monitoring_events from public, anon, authenticated;
revoke all on private.recovered_drafts, private.final_answers from public, anon, authenticated;
grant select on public.answers, public.monitoring_events to authenticated;
create policy visible_answer on public.answers for select to authenticated using (
  public.is_verified() and exists (select 1 from public.attempts a where a.id = attempt_id and
    (a.student_id = auth.uid() or public.owns_class(a.class_id)))
);
create policy visible_monitoring_event on public.monitoring_events for select to authenticated using (
  public.is_verified() and exists (select 1 from public.attempts a where a.id = attempt_id and
    (a.student_id = auth.uid() or public.owns_class(a.class_id)))
);

create function private.validate_answers(snapshot jsonb, answers jsonb) returns void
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

-- One locked transition for submission, timeout and teacher closure.
create function private.finish_attempt(target uuid, final_state text, server_time timestamptz)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare a public.attempts; source text;
begin
  select * into a from public.attempts where id = target for update;
  if not found or a.state <> 'in_progress' then
    return jsonb_build_object('attemptId', target, 'state', coalesce(a.state,'in_progress'),
      'monitoringEnded', not exists (select 1 from public.monitoring_sessions where attempt_id = target and state = 'active'),
      'completed', a.state in ('submitted','timed_out'));
  end if;
  source := case final_state when 'submitted' then 'submitted' when 'timed_out' then 'timed_out'
    when 'student_stopped' then 'student_stopped' when 'teacher_ended' then 'teacher_ended' end;
  if source is null then raise exception 'Invalid transition' using errcode = '22023'; end if;
  update public.attempts set state = final_state, ended_at = server_time where id = target;
  update public.monitoring_sessions set state = 'ended', ended_at = server_time where attempt_id = target and state = 'active';
  insert into private.final_answers(attempt_id, answers, finalized_at, source)
    select target, coalesce(jsonb_object_agg(question_id, answer),'{}'::jsonb), server_time, source
    from public.answers where attempt_id = target
    on conflict (attempt_id) do nothing;
  return jsonb_build_object('attemptId', target, 'state', final_state, 'monitoringEnded', true,
    'completed', final_state in ('submitted','timed_out'));
end $$;

create function public.save_answers(target_attempt uuid, expected_revision integer, answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.attempts; version public.quiz_versions; server_now timestamptz; current_revision integer;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  if target_attempt is null or expected_revision is null or expected_revision < 0 then
    raise exception 'Invalid save' using errcode = '22023';
  end if;
  select * into a from public.attempts where id = target_attempt for update;
  if not found or a.student_id <> auth.uid() then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select * into version from public.quiz_versions where id = a.version_id;
  if not found then raise exception 'Publication unavailable' using errcode = '55000'; end if;
  server_now := clock_timestamp();
  if a.deadline_at is not null and a.deadline_at <= server_now then
    insert into private.recovered_drafts(attempt_id, received_at, expected_revision, answers)
      values(target_attempt, server_now, expected_revision, answers);
    return jsonb_build_object('revision', expected_revision, 'savedAt', server_now, 'late', true);
  end if;
  if a.state <> 'in_progress' then raise exception 'Attempt has ended' using errcode = '55000'; end if;
  select coalesce(max(revision),0) into current_revision from public.answers where attempt_id = target_attempt;
  if expected_revision <> current_revision then raise exception 'Answers changed; reload the exam' using errcode = 'PT409'; end if;
  perform private.validate_answers(version.public_snapshot, answers);
  delete from public.answers where attempt_id = target_attempt;
  insert into public.answers(attempt_id, question_id, answer, revision, saved_at)
    select target_attempt, key, value, expected_revision + 1, server_now from jsonb_each(answers);
  return jsonb_build_object('revision', expected_revision + 1, 'savedAt', server_now, 'late', false);
end $$;

create function public.submit_attempt(target_attempt uuid, intent text) returns jsonb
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

create function public.teacher_close_attempt(target_attempt uuid, expected_revision integer) returns jsonb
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

create function public.reconcile_deadlines(batch_size integer default 100) returns jsonb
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

revoke all on function private.validate_answers(jsonb,jsonb), private.finish_attempt(uuid,text,timestamptz) from public, anon, authenticated;
revoke all on function public.save_answers(uuid,integer,jsonb), public.submit_attempt(uuid,text), public.teacher_close_attempt(uuid,integer), public.reconcile_deadlines(integer) from public, anon;
grant execute on function public.save_answers(uuid,integer,jsonb), public.submit_attempt(uuid,text), public.teacher_close_attempt(uuid,integer) to authenticated;
commit;
