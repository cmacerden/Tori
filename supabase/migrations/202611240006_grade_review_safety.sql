-- Grade visibility, review conflicts and audit history for the teacher/student pages.
begin;
alter table public.question_grades add column revision integer not null default 0 check (revision >= 0);

-- Students use the released-total RPC, not raw per-question grading rows.
drop policy visible_question_grade on public.question_grades;
create policy visible_question_grade on public.question_grades for select to authenticated using (
  public.is_verified() and exists (
    select 1 from public.attempts a where a.id = attempt_id and public.owns_class(a.class_id)
  )
);

create table public.grade_adjustments (
  id bigint generated always as identity primary key,
  attempt_id uuid not null,
  question_id text not null,
  revision integer not null,
  previous_status text not null,
  previous_earned bigint,
  status text not null,
  earned bigint not null,
  adjusted_by uuid not null references public.profiles(id),
  adjusted_at timestamptz not null,
  foreign key(attempt_id,question_id) references public.question_grades(attempt_id,question_id) on delete cascade,
  unique(attempt_id,question_id,revision)
);
alter table public.grade_adjustments enable row level security;
revoke all on public.grade_adjustments from public, anon, authenticated;
grant select on public.grade_adjustments to authenticated;
create policy owner_grade_adjustments on public.grade_adjustments for select to authenticated using (
  public.is_verified() and exists (select 1 from public.attempts a where a.id = attempt_id and public.owns_class(a.class_id))
);

-- Only these RPCs edit points; expected revisions make simultaneous reviews fail closed.
drop function public.confirm_held_points(uuid,text,bigint);
drop function public.adjust_grade(uuid,text,bigint);
create function public.adjust_grade(target_attempt uuid, target_question text, earned bigint, expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; grade_row public.question_grades; server_now timestamptz;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if attempt_row.state not in ('submitted','timed_out') then
    raise exception 'Only finalized attempts can be reviewed' using errcode = '55000'; end if;
  select * into grade_row from public.question_grades where attempt_id = target_attempt and question_id = target_question for update;
  if not found or grade_row.status = 'excluded' then raise exception 'Grade unavailable' using errcode = '55000'; end if;
  if expected_revision is null or expected_revision <> grade_row.revision then
    raise exception 'Stale grade revision' using errcode = 'PT409'; end if;
  if adjust_grade.earned is null or adjust_grade.earned < 0 or adjust_grade.earned > grade_row.possible then
    raise exception 'Points outside frozen bounds' using errcode = '22023'; end if;
  server_now := clock_timestamp();
  update public.question_grades set status = 'final', earned = adjust_grade.earned,
    held_confirmed = held_confirmed or grade_row.status = 'pending', released = false,
    adjusted_by = auth.uid(), adjusted_at = server_now, revision = revision + 1
    where attempt_id = target_attempt and question_id = target_question;
  insert into public.grade_adjustments(attempt_id,question_id,revision,previous_status,previous_earned,status,earned,adjusted_by,adjusted_at)
    values(target_attempt,target_question,grade_row.revision+1,grade_row.status,grade_row.earned,'final',adjust_grade.earned,auth.uid(),server_now);
  delete from public.grade_releases where attempt_id = target_attempt;
  update public.question_grades set released = false where attempt_id = target_attempt;
  return jsonb_build_object('attemptId',target_attempt,'questionId',target_question,'earned',adjust_grade.earned,'revision',grade_row.revision+1);
end $$;
create function public.confirm_held_points(target_attempt uuid, target_question text, earned bigint, expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  -- adjust_grade repeats authorization and performs the locked, audited transition.
  return public.adjust_grade(target_attempt,target_question,earned,expected_revision);
end $$;

create or replace function public.review_attempt(target_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; context jsonb;
begin
  select public.read_grading_context(target_attempt) into context;
  select jsonb_build_object('attemptId',target_attempt,
    'publicSnapshot',context->'publicSnapshot','answers',context->'answers',
    'grades',coalesce(jsonb_agg(jsonb_build_object(
      'questionId',q.question_id,'status',q.status,'earned',q.earned,'possible',q.possible,
      'released',q.released,'heldConfirmed',q.held_confirmed,'revision',q.revision
    ) order by q.question_id),'[]'::jsonb),
    'released',exists(select 1 from public.grade_releases r where r.attempt_id = target_attempt))
  into result from public.question_grades q where q.attempt_id = target_attempt;
  return result;
end $$;

-- confirm_held remains only for wire compatibility; it can never bypass pending points.
create or replace function public.release_grade(target_attempt uuid, confirm_held boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; question_count integer; server_now timestamptz;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if attempt_row.state not in ('submitted','timed_out') then
    raise exception 'Only finalized attempts can be released' using errcode = '55000'; end if;
  select count(*) into question_count from public.quiz_versions v,
    jsonb_array_elements(v.public_snapshot->'sections') s,jsonb_array_elements(s->'items') i
    where v.id = attempt_row.version_id;
  if question_count = 0 or exists (
    select 1 from public.quiz_versions v,jsonb_array_elements(v.public_snapshot->'sections') s,
      jsonb_array_elements(s->'items') i
    left join public.question_grades q on q.attempt_id = target_attempt and q.question_id = i->'question'->>'id'
    where v.id = attempt_row.version_id and
      (q.question_id is null or q.status = 'pending' or q.possible <> (i->>'points')::bigint)
  ) or (select count(*) from public.question_grades where attempt_id = target_attempt) <> question_count then
    raise exception 'Complete finalized grades required' using errcode = '55000'; end if;
  server_now := clock_timestamp();
  insert into public.grade_releases(activity_id,student_id,attempt_id,released_at,released_by)
    values(attempt_row.activity_id,attempt_row.student_id,target_attempt,server_now,auth.uid())
    on conflict(activity_id,student_id,attempt_id) do update set released_at = excluded.released_at,released_by = excluded.released_by;
  update public.question_grades set released = true where attempt_id = target_attempt;
  return jsonb_build_object('attemptId',target_attempt,'released',true,'releasedAt',server_now);
end $$;
create or replace function public.release_grades(target_activity uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare target_class uuid; released integer := 0; entry uuid;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.activities where id = target_activity;
  if target_class is null then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  for entry in select a.id from public.attempts a where a.activity_id = target_activity and a.state in ('submitted','timed_out') loop
    begin
      perform public.release_grade(entry,false);
      released := released + 1;
    exception when sqlstate '55000' then null; -- Pending or unprepared attempts remain hidden.
    end;
  end loop;
  return jsonb_build_object('activityId',target_activity,'released',released);
end $$;

revoke all on function public.adjust_grade(uuid,text,bigint,integer),public.confirm_held_points(uuid,text,bigint,integer) from public,anon;
grant execute on function public.adjust_grade(uuid,text,bigint,integer),public.confirm_held_points(uuid,text,bigint,integer) to authenticated;
commit;
