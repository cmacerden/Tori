-- Server-side grading context and safe student grade projection.
-- Keys are returned only to the owning teacher's server call, never to students.
begin;
create function public.read_grading_context(target_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; pub jsonb; keys jsonb; answers jsonb;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null or not public.owns_class(target_class) then
    raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select v.public_snapshot into pub from public.quiz_versions v where v.id = attempt_row.version_id;
  select k.private_snapshot->'answerKeys' into keys from private.quiz_version_keys k where k.version_id = attempt_row.version_id;
  if pub is null or keys is null then raise exception 'Grading context unavailable' using errcode = '55000'; end if;
  select f.answers into answers from private.final_answers f where f.attempt_id = target_attempt;
  if answers is null then raise exception 'Final answers unavailable' using errcode = '55000'; end if;
  return jsonb_build_object('state',attempt_row.state,'publicSnapshot',pub,
    'answerKeys',keys,'answers',coalesce(answers,'{}'::jsonb));
end $$;

-- Idempotent: existing manual decisions are preserved; only missing rows are added.
create function public.save_question_grades(target_attempt uuid, grades jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; pub jsonb; entry jsonb; inserted integer := 0;
  valid boolean; server_now timestamptz; question_count integer;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  if attempt_row.state not in ('submitted','timed_out') then
    raise exception 'Only finalized attempts can be graded' using errcode = '55000'; end if;
  if jsonb_typeof(grades) is distinct from 'array' or jsonb_array_length(grades) > 500 then
    raise exception 'Invalid grades' using errcode = '22023'; end if;
  select v.public_snapshot into pub from public.quiz_versions v where v.id = attempt_row.version_id;
  if pub is null then raise exception 'Publication unavailable' using errcode = '55000'; end if;
  select count(*) into question_count from jsonb_array_elements(pub->'sections') s,
    jsonb_array_elements(s->'items') i;
  if jsonb_array_length(grades) <> question_count or
    (select count(distinct g->>'questionId') from jsonb_array_elements(grades) g) <> question_count then
    raise exception 'All questions required exactly once' using errcode = '22023'; end if;
  for entry in select * from jsonb_array_elements(grades) loop
    if not private.quiz_shape(entry,array['questionId','status','earned','possible']) or
      jsonb_typeof(entry->'questionId') is distinct from 'string' or
      (entry->>'questionId') !~ '^[A-Za-z0-9_-]{1,64}$' or
      coalesce(entry->>'status','') not in ('final','pending','excluded') or
      not private.quiz_integer(entry->'possible',0,9007199254740991) or
      (entry->'earned') <> 'null'::jsonb and not private.quiz_integer(entry->'earned',0,9007199254740991) then
      raise exception 'Invalid grade row' using errcode = '22023'; end if;
    if entry->>'status' = 'final' and ((entry->'earned') = 'null'::jsonb or (entry->>'earned')::numeric > (entry->>'possible')::numeric) then
      raise exception 'Invalid final grade' using errcode = '22023'; end if;
    if entry->>'status' in ('pending','excluded') and (entry->'earned') <> 'null'::jsonb then
      raise exception 'Non-final grades carry no points' using errcode = '22023'; end if;
    if entry->>'status' = 'excluded' and (entry->>'possible')::numeric <> 0 then
      raise exception 'Excluded grades have no possible points' using errcode = '22023'; end if;
    select exists (
      select 1 from jsonb_array_elements(coalesce(pub->'sections','[]'::jsonb)) as s(value),
        jsonb_array_elements(coalesce(s.value->'items','[]'::jsonb)) as i(value)
      where i.value->'question'->>'id' = entry->>'questionId'
        and (i.value->>'points')::bigint = (entry->>'possible')::bigint
    ) into valid;
    if not valid then raise exception 'Question or frozen points mismatch' using errcode = '22023'; end if;
  end loop;
  server_now := clock_timestamp();
  for entry in select * from jsonb_array_elements(grades) loop
    insert into public.question_grades(attempt_id,question_id,status,earned,possible)
      values (target_attempt,entry->>'questionId',entry->>'status',
        case when (entry->'earned') = 'null'::jsonb then null else (entry->>'earned')::bigint end,
        (entry->>'possible')::bigint)
      on conflict (attempt_id,question_id) do nothing;
    if found then inserted := inserted + 1; end if;
  end loop;
  if inserted > 0 then delete from public.grade_releases where attempt_id = target_attempt; end if;
  return jsonb_build_object('attemptId',target_attempt,'inserted',inserted,'gradedAt',server_now);
end $$;

-- Students receive only their own released totals; no keys, answers or other students.
-- One row per activity: the highest released finalized score survives a lower retake.
create function public.student_grades() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'activityId', best.activity_id, 'title', best.title, 'className', best.class_name,
    'attemptId', best.attempt_id, 'releasedAt', best.released_at,
    'earned', best.earned, 'possible', best.possible
  ) order by best.released_at desc), '[]'::jsonb)
  into result
  from (
    select distinct on (r.activity_id)
      r.activity_id, a.title, c.name as class_name, r.attempt_id, r.released_at,
      coalesce(g.earned, 0) as earned, coalesce(g.possible, 0) as possible
    from public.grade_releases r
    join public.attempts attempt on attempt.id = r.attempt_id and attempt.state in ('submitted','timed_out')
    join public.activities a on a.id = r.activity_id
    join public.classes c on c.id = a.class_id
    left join lateral (
      select sum(q.earned)::bigint as earned, sum(q.possible)::bigint as possible
      from public.question_grades q
      where q.attempt_id = r.attempt_id and q.released and q.status = 'final'
    ) g on true
    where r.student_id = auth.uid()
      and not exists(select 1 from public.question_grades q where q.attempt_id = r.attempt_id and (q.status = 'pending' or not q.released))
      and (select count(*) from public.question_grades q where q.attempt_id = r.attempt_id) =
        (select count(*) from public.quiz_versions v,jsonb_array_elements(v.public_snapshot->'sections') s,
          jsonb_array_elements(s->'items') i where v.id = attempt.version_id)
    order by r.activity_id, coalesce(g.earned, 0) desc, r.released_at desc
  ) best;
  return jsonb_build_object('grades',result);
end $$;

revoke all on function public.read_grading_context(uuid), public.save_question_grades(uuid,jsonb), public.student_grades() from public, anon;
grant execute on function public.read_grading_context(uuid), public.save_question_grades(uuid,jsonb), public.student_grades() to authenticated;
commit;
