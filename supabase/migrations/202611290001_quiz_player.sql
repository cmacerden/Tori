-- Safe student projections and durable full-answer save revisions for the gated player.
begin;

alter table public.attempts add column answer_revision integer not null default 0 check (answer_revision >= 0);
update public.attempts a set answer_revision = coalesce(
  (select max(revision) from public.answers where attempt_id = a.id), 0
);

create function public.list_student_quizzes(target_class uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_verified() or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'student'
  ) or not exists (
    select 1 from public.class_memberships where class_id = target_class and student_id = auth.uid()
  ) then raise exception 'Class unavailable' using errcode = '42501'; end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'classId', a.class_id, 'activityId', a.id, 'title', a.title, 'state', a.state,
    'durationMinutes', v.public_snapshot->'durationMinutes',
    'actualItemCount', v.public_snapshot->'actualItemCount',
    'attemptLimit', v.public_snapshot->'attemptLimit',
    'attemptsUsed', (select count(*) from public.attempts t where t.activity_id = a.id and t.student_id = auth.uid()),
    'activeAttemptId', (select t.id from public.attempts t where t.activity_id = a.id and t.student_id = auth.uid() and t.state = 'in_progress'),
    'latestAttemptId', (select t.id from public.attempts t where t.activity_id = a.id and t.student_id = auth.uid() order by t.attempt_number desc limit 1)
  ) order by a.created_at, a.id), '[]'::jsonb) into result
  from public.activities a join public.quiz_versions v on v.id = a.published_version_id and v.activity_id = a.id
  where a.class_id = target_class and a.kind = 'quiz' and (
    a.state = 'published' or (a.state = 'closed' and exists (
      select 1 from public.attempts t where t.activity_id = a.id and t.student_id = auth.uid()
    ))
  );
  return result;
end $$;

create function public.read_student_attempt(target_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.attempts; m public.monitoring_sessions; target_class uuid; server_now timestamptz;
begin
  if not public.is_verified() or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'student'
  ) then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt and student_id = auth.uid();
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not exists (
    select 1 from public.class_memberships where class_id = target_class and student_id = auth.uid()
  ) then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select * into a from public.attempts where id = target_attempt and student_id = auth.uid() for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  server_now := clock_timestamp();
  if a.state = 'in_progress' and a.deadline_at is not null and a.deadline_at <= server_now then
    perform private.finish_attempt(a.id, 'timed_out', server_now);
    select * into a from public.attempts where id = target_attempt;
  end if;
  select * into strict m from public.monitoring_sessions where attempt_id = a.id;
  return jsonb_build_object(
    'attemptId', a.id, 'classId', a.class_id, 'activityId', a.activity_id, 'studentId', a.student_id,
    'monitoringSessionId', m.id, 'attemptNumber', a.attempt_number, 'state', a.state,
    'startedAt', a.started_at, 'deadlineAt', a.deadline_at, 'endedAt', a.ended_at,
    'serverNow', server_now, 'lastContactAt', m.last_contact_at, 'revision', a.answer_revision,
    'answers', (select coalesce(jsonb_object_agg(question_id, answer),'{}'::jsonb) from public.answers where attempt_id = a.id),
    'snapshot', (select public_snapshot from public.quiz_versions where id = a.version_id)
  );
end $$;

-- Keep left IDs separate from matching option IDs when validating multiple rows.
create or replace function private.validate_answers(snapshot jsonb, answers jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare section jsonb; item jsonb; question jsonb; key text; value jsonb; subkey text; subvalue jsonb;
  allowed text[] := '{}'; ids text[]; right_ids text[]; qtype text;
begin
  -- JSONB text includes whitespace; leave headroom over the web's compact 512 KiB budget.
  if jsonb_typeof(answers) is distinct from 'object' or octet_length(answers::text) > 1048576
    or (select count(*) from jsonb_object_keys(answers)) > 500 then
    raise exception 'Invalid answers' using errcode = '22023';
  end if;
  for section in select * from jsonb_array_elements(snapshot->'sections') loop
    for item in select * from jsonb_array_elements(section->'items') loop
      allowed := array_append(allowed, item->'question'->>'id');
    end loop;
  end loop;
  if cardinality(allowed) > 500 then raise exception 'Invalid answer count' using errcode = '22023'; end if;
  for key, value in select * from jsonb_each(answers) loop
    if not (key = any(allowed)) then raise exception 'Unknown question ID' using errcode = '22023'; end if;
    select entry->'question' into question
      from jsonb_array_elements(snapshot->'sections') s,
      lateral jsonb_array_elements(s->'items') entry
      where entry->'question'->>'id' = key;
    if value = 'null'::jsonb then continue; end if;
    qtype := question->>'type';
    if qtype = 'boolean' then
      if jsonb_typeof(value) <> 'boolean' then raise exception 'Invalid boolean' using errcode = '22023'; end if;
    elsif qtype = 'choice' then
      select array_agg(o->>'id') into ids from jsonb_array_elements(question->'options') o;
      if jsonb_typeof(value) <> 'string' or not (value #>> '{}' = any(ids)) then
        raise exception 'Unknown option ID' using errcode = '22023'; end if;
    elsif qtype in ('short','long') then
      if jsonb_typeof(value) <> 'string' or char_length(value #>> '{}') > 100000 then
        raise exception 'Invalid text answer' using errcode = '22023'; end if;
    elsif qtype in ('blanks','matching') then
      if jsonb_typeof(value) <> 'object' or (select count(*) from jsonb_object_keys(value)) > 100 then
        raise exception 'Invalid answer map' using errcode = '22023'; end if;
      if qtype = 'blanks' then select array_agg(b #>> '{}') into ids from jsonb_array_elements(question->'blanks') b;
      else
        select array_agg(o->>'id') into ids from jsonb_array_elements(question->'left') o;
        select array_agg(o->>'id') into right_ids from jsonb_array_elements(question->'right') o;
      end if;
      for subkey, subvalue in select * from jsonb_each(value) loop
        if not (subkey = any(ids)) or jsonb_typeof(subvalue) <> 'string'
          or char_length(subvalue #>> '{}') > 100000 then
          raise exception 'Invalid answer map entry' using errcode = '22023'; end if;
        if qtype = 'matching' and not (subvalue #>> '{}' = any(right_ids)) then
          raise exception 'Unknown matching option ID' using errcode = '22023'; end if;
      end loop;
    else raise exception 'Unsupported question type' using errcode = '22023';
    end if;
  end loop;
end $$;

create or replace function public.save_answers(target_attempt uuid, expected_revision integer, answers jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.attempts; snapshot jsonb; current_answers jsonb; server_now timestamptz; target_class uuid;
begin
  if not public.is_verified() or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'student'
  ) then raise exception 'Verified student required' using errcode = '42501'; end if;
  if target_attempt is null or expected_revision is null or expected_revision < 0 or expected_revision >= 2147483647 then
    raise exception 'Invalid save' using errcode = '22023'; end if;
  select class_id into target_class from public.attempts where id = target_attempt and student_id = auth.uid();
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not exists (select 1 from public.class_memberships where class_id = target_class and student_id = auth.uid()) then
    raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select * into a from public.attempts where id = target_attempt and student_id = auth.uid() for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select public_snapshot into strict snapshot from public.quiz_versions where id = a.version_id;
  perform private.validate_answers(snapshot, answers);
  server_now := clock_timestamp();
  if a.deadline_at is not null and a.deadline_at <= server_now then
    if not exists (
      select 1 from private.recovered_drafts d where d.attempt_id = target_attempt
        and d.expected_revision = save_answers.expected_revision and d.answers = save_answers.answers
    ) then
      insert into private.recovered_drafts(attempt_id, received_at, expected_revision, answers)
        values(target_attempt, server_now, expected_revision, answers);
    end if;
    return jsonb_build_object('revision', a.answer_revision, 'savedAt', server_now, 'late', true);
  end if;
  if a.state <> 'in_progress' then raise exception 'Attempt has ended' using errcode = '55000'; end if;
  select coalesce(jsonb_object_agg(question_id, answer),'{}'::jsonb) into current_answers
    from public.answers where attempt_id = target_attempt;
  -- Lost acknowledgements can safely retry the exact preceding full-answer save.
  if expected_revision = a.answer_revision - 1 and current_answers = answers then
    return jsonb_build_object('revision', a.answer_revision, 'savedAt', server_now, 'late', false);
  end if;
  if expected_revision <> a.answer_revision then
    raise exception 'Answers changed; review server copy' using errcode = 'PT409'; end if;
  delete from public.answers where attempt_id = target_attempt;
  insert into public.answers(attempt_id, question_id, answer, revision, saved_at)
    select target_attempt, key, value, a.answer_revision + 1, server_now from jsonb_each(answers);
  update public.attempts set answer_revision = answer_revision + 1 where id = target_attempt;
  return jsonb_build_object('revision', a.answer_revision + 1, 'savedAt', server_now, 'late', false);
end $$;

revoke all on function public.list_student_quizzes(uuid), public.read_student_attempt(uuid) from public, anon;
grant execute on function public.list_student_quizzes(uuid), public.read_student_attempt(uuid) to authenticated;
commit;
