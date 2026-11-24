-- Review and manual grade release. Completion, grading, monitoring and release
-- stay separate: a released grade is an explicit teacher action.
begin;
create table public.question_grades (
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id text not null check (question_id ~ '^[A-Za-z0-9_-]{1,64}$'),
  status text not null check (status in ('final','pending','excluded')),
  earned bigint,
  possible bigint not null check (possible >= 0),
  released boolean not null default false,
  held_confirmed boolean not null default false,
  adjusted_by uuid references public.profiles(id),
  adjusted_at timestamptz,
  primary key (attempt_id, question_id),
  check ((status = 'final' and earned is not null and earned between 0 and possible) or
         (status in ('pending','excluded') and earned is null)),
  check (status <> 'excluded' or possible = 0)
);
create table public.grade_releases (
  activity_id uuid not null references public.activities(id) on delete cascade,
  student_id uuid not null references public.profiles(id),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  released_at timestamptz not null,
  released_by uuid not null references public.profiles(id),
  primary key (activity_id, student_id, attempt_id)
);
create index grade_releases_activity on public.grade_releases(activity_id);
alter table public.question_grades enable row level security;
alter table public.grade_releases enable row level security;
revoke all on public.question_grades, public.grade_releases from public, anon, authenticated;
grant select on public.question_grades, public.grade_releases to authenticated;
create policy visible_question_grade on public.question_grades for select to authenticated using (
  public.is_verified() and exists (select 1 from public.attempts a where a.id = attempt_id and
    (a.student_id = auth.uid() or public.owns_class(a.class_id)))
);
create policy visible_grade_release on public.grade_releases for select to authenticated using (
  public.is_verified() and (student_id = auth.uid() or exists (
    select 1 from public.activities a where a.id = activity_id and public.owns_class(a.class_id)))
);

-- Teacher review projection for one activity. Students never receive keys.
create function public.review_grades(target_activity uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; target_class uuid;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.activities where id = target_activity;
  if target_class is null or not public.owns_class(target_class) then
    raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'attemptId', a.id, 'studentId', a.student_id, 'attemptNumber', a.attempt_number,
    'state', a.state, 'versionId', a.version_id, 'released', exists (
      select 1 from public.grade_releases r where r.attempt_id = a.id))), '[]'::jsonb)
    into result from public.attempts a where a.activity_id = target_activity;
  return jsonb_build_object('activityId', target_activity, 'attempts', result);
end $$;

-- Release one attempt's finalized grade. Pending grades cannot be released.
create function public.release_grade(target_attempt uuid, confirm_held boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; has_pending boolean; server_now timestamptz;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  if attempt_row.state not in ('submitted','timed_out') then
    raise exception 'Only finalized attempts can be released' using errcode = '55000'; end if;
  select exists (select 1 from public.question_grades q where q.attempt_id = target_attempt and q.status = 'pending') into has_pending;
  if has_pending and not coalesce(confirm_held,false) then
    raise exception 'Confirm held points before releasing' using errcode = '55000'; end if;
  server_now := clock_timestamp();
  insert into public.grade_releases(activity_id, student_id, attempt_id, released_at, released_by)
    values (attempt_row.activity_id, attempt_row.student_id, target_attempt, server_now, auth.uid())
    on conflict (activity_id, student_id, attempt_id) do update set released_at = excluded.released_at, released_by = excluded.released_by;
  update public.question_grades set released = true where attempt_id = target_attempt;
  return jsonb_build_object('attemptId', target_attempt, 'released', true, 'releasedAt', server_now);
end $$;

create function public.release_grades(target_activity uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare target_class uuid; released integer := 0; entry uuid;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.activities where id = target_activity;
  if target_class is null or not public.owns_class(target_class) then
    raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  for entry in select id from public.attempts where activity_id = target_activity and state in ('submitted','timed_out') loop
    perform public.release_grade(entry, true);
    released := released + 1;
  end loop;
  return jsonb_build_object('activityId', target_activity, 'released', released);
end $$;

create function public.review_attempt(target_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare target_class uuid; result jsonb;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null or not public.owns_class(target_class) then
    raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  select jsonb_build_object('attemptId', target_attempt,
    'grades', coalesce(jsonb_agg(jsonb_build_object(
      'questionId', q.question_id, 'status', q.status, 'earned', q.earned,
      'possible', q.possible, 'released', q.released, 'heldConfirmed', q.held_confirmed
    ) order by q.question_id), '[]'::jsonb),
    'released', exists (select 1 from public.grade_releases r where r.attempt_id = target_attempt))
    into result from public.question_grades q where q.attempt_id = target_attempt;
  return result;
end $$;

-- A teacher edit (held confirmation or bounded adjustment) invalidates release.
create function public.confirm_held_points(target_attempt uuid, target_question text, earned bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; grade_row public.question_grades; server_now timestamptz;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  if confirm_held_points.earned is null or confirm_held_points.earned < 0 then raise exception 'Invalid points' using errcode = '22023'; end if;
  select * into grade_row from public.question_grades where attempt_id = target_attempt and question_id = target_question for update;
  if not found or grade_row.status <> 'pending' then raise exception 'Grade unavailable' using errcode = '55000'; end if;
  if confirm_held_points.earned > grade_row.possible then raise exception 'Points exceed possible' using errcode = '22023'; end if;
  server_now := clock_timestamp();
  update public.question_grades set status = 'final', earned = confirm_held_points.earned, held_confirmed = true,
    released = false, adjusted_by = auth.uid(), adjusted_at = server_now
    where attempt_id = target_attempt and question_id = target_question;
  delete from public.grade_releases where attempt_id = target_attempt;
  return jsonb_build_object('attemptId', target_attempt, 'questionId', target_question, 'earned', earned);
end $$;

create function public.adjust_grade(target_attempt uuid, target_question text, earned bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; grade_row public.question_grades; server_now timestamptz;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  if adjust_grade.earned is null or adjust_grade.earned < 0 then raise exception 'Invalid points' using errcode = '22023'; end if;
  select * into grade_row from public.question_grades where attempt_id = target_attempt and question_id = target_question for update;
  if not found or grade_row.status <> 'final' then raise exception 'Grade unavailable' using errcode = '55000'; end if;
  if adjust_grade.earned > grade_row.possible then raise exception 'Points exceed possible' using errcode = '22023'; end if;
  server_now := clock_timestamp();
  update public.question_grades set earned = adjust_grade.earned, released = false,
    adjusted_by = auth.uid(), adjusted_at = server_now
    where attempt_id = target_attempt and question_id = target_question;
  delete from public.grade_releases where attempt_id = target_attempt;
  return jsonb_build_object('attemptId', target_attempt, 'questionId', target_question, 'earned', earned);
end $$;

revoke all on function public.review_grades(uuid), public.review_attempt(uuid), public.release_grade(uuid,boolean),
  public.release_grades(uuid), public.confirm_held_points(uuid,text,bigint), public.adjust_grade(uuid,text,bigint)
  from public, anon;
grant execute on function public.review_grades(uuid), public.review_attempt(uuid), public.release_grade(uuid,boolean),
  public.release_grades(uuid), public.confirm_held_points(uuid,text,bigint), public.adjust_grade(uuid,text,bigint)
  to authenticated;
commit;
