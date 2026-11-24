-- Stage 2 reserves attempts. Stage 3 must issue readiness after authenticated
-- extension pairing; no application or Data API path can mint it yet.
create table private.extension_readiness (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id),
  activity_id uuid not null references public.activities(id) on delete cascade,
  issued_at timestamptz not null,
  last_contact_at timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  check (expires_at > issued_at and expires_at <= issued_at + interval '60 seconds'),
  check (last_contact_at >= issued_at and last_contact_at <= expires_at)
);
create index extension_readiness_student_activity on private.extension_readiness(student_id,activity_id);
alter table private.extension_readiness enable row level security;
revoke all on private.extension_readiness from public, anon, authenticated;

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  student_id uuid not null references public.profiles(id),
  version_id uuid not null,
  attempt_number integer not null check (attempt_number > 0),
  state text not null default 'in_progress' check (state in ('in_progress','submitted','timed_out','student_stopped','teacher_ended')),
  started_at timestamptz not null,
  deadline_at timestamptz,
  ended_at timestamptz,
  unique(activity_id,student_id,attempt_number),
  foreign key(activity_id,version_id) references public.quiz_versions(activity_id,id),
  check ((state = 'in_progress') = (ended_at is null)),
  check (deadline_at is null or deadline_at > started_at)
);
create unique index one_active_attempt on public.attempts(activity_id,student_id) where state = 'in_progress';
create index attempts_class_student on public.attempts(class_id,student_id);
create table public.monitoring_sessions (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.attempts(id) on delete cascade,
  state text not null default 'active' check (state in ('active','ended')),
  started_at timestamptz not null,
  ended_at timestamptz,
  last_contact_at timestamptz,
  check ((state = 'active') = (ended_at is null))
);
alter table public.attempts enable row level security;
alter table public.monitoring_sessions enable row level security;
revoke all on public.attempts, public.monitoring_sessions from public, anon, authenticated;
grant select on public.attempts, public.monitoring_sessions to authenticated;
create policy visible_attempt on public.attempts for select to authenticated using (
  public.is_verified() and (student_id = auth.uid() or public.owns_class(class_id))
);
create policy visible_monitoring_session on public.monitoring_sessions for select to authenticated using (
  exists (select 1 from public.attempts a where a.id = attempt_id and
    public.is_verified() and (a.student_id = auth.uid() or public.owns_class(a.class_id)))
);

create function public.start_quiz_attempt(target_class uuid, target_activity uuid, readiness uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare activity public.activities; active_attempt public.attempts; existing_session uuid;
  ready private.extension_readiness; published public.quiz_versions;
  current_time timestamptz; next_number integer; duration integer; limit_count integer;
begin
  -- Same lock order as publication and closure. Removal also locks class.
  perform 1 from public.classes where id = target_class for update;
  select * into activity from public.activities where id = target_activity and class_id = target_class for update;
  if not found or not public.is_verified() or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'student'
  ) or not exists (
    select 1 from public.class_memberships where class_id = target_class and student_id = auth.uid()
  ) then raise exception 'Exam unavailable' using errcode = '42501'; end if;

  current_time := clock_timestamp();
  select * into ready from private.extension_readiness where id = readiness for update;
  if not found or ready.student_id <> auth.uid() or ready.activity_id <> target_activity or
    ready.consumed_at is not null or ready.issued_at > current_time or
    ready.last_contact_at < current_time - interval '20 seconds' or
    ready.last_contact_at > current_time or ready.expires_at <= current_time then
    raise exception 'Connected extension readiness required' using errcode = '42501';
  end if;

  select * into active_attempt from public.attempts
    where activity_id = target_activity and student_id = auth.uid() and state = 'in_progress';
  if found then
    if active_attempt.deadline_at is not null and active_attempt.deadline_at <= current_time then
      raise exception 'Attempt deadline elapsed' using errcode = '55000'; end if;
    select id into existing_session from public.monitoring_sessions where attempt_id = active_attempt.id and state = 'active';
    if existing_session is null then raise exception 'Monitoring session unavailable' using errcode = '55000'; end if;
    select * into published from public.quiz_versions where id = active_attempt.version_id;
    update private.extension_readiness set consumed_at = current_time where id = readiness;
    return jsonb_build_object('attemptId',active_attempt.id,'monitoringSessionId',existing_session,
      'versionId',active_attempt.version_id,'attemptNumber',active_attempt.attempt_number,'resumed',true,
      'startedAt',active_attempt.started_at,'deadlineAt',active_attempt.deadline_at,'snapshot',published.public_snapshot);
  end if;

  if activity.state <> 'published' or activity.published_version_id is null then
    raise exception 'Exam is not open' using errcode = '55000'; end if;
  select * into published from public.quiz_versions where id = activity.published_version_id and activity_id = target_activity;
  if not found then raise exception 'Publication unavailable' using errcode = '55000'; end if;
  duration := (published.public_snapshot->>'durationMinutes')::integer;
  limit_count := (published.public_snapshot->>'attemptLimit')::integer;
  select coalesce(max(attempt_number),0) + 1 into next_number from public.attempts
    where activity_id = target_activity and student_id = auth.uid();
  if next_number > limit_count then raise exception 'Attempt limit reached' using errcode = '55000'; end if;
  insert into public.attempts(class_id,activity_id,student_id,version_id,attempt_number,started_at,deadline_at)
    values(target_class,target_activity,auth.uid(),published.id,next_number,current_time,
      case when duration is null then null else current_time + make_interval(mins => duration) end)
    returning * into active_attempt;
  insert into public.monitoring_sessions(attempt_id,started_at,last_contact_at)
    values(active_attempt.id,current_time,ready.last_contact_at) returning id into existing_session;
  update private.extension_readiness set consumed_at = current_time where id = readiness;
  update public.activities set first_started_at = coalesce(first_started_at,current_time) where id = target_activity;
  return jsonb_build_object('attemptId',active_attempt.id,'monitoringSessionId',existing_session,
    'versionId',active_attempt.version_id,'attemptNumber',active_attempt.attempt_number,'resumed',false,
    'startedAt',active_attempt.started_at,'deadlineAt',active_attempt.deadline_at,'snapshot',published.public_snapshot);
end $$;
revoke all on function public.start_quiz_attempt(uuid,uuid,uuid) from public, anon;
grant execute on function public.start_quiz_attempt(uuid,uuid,uuid) to authenticated;

create or replace function public.remove_class_student(target uuid, student uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.classes where id = target for update;
  if not public.owns_class(target) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  if exists (select 1 from public.attempts where class_id = target and student_id = student and state = 'in_progress') then
    raise exception 'End active attempts before removing this student' using errcode = '55000'; end if;
  delete from public.class_memberships where class_id = target and student_id = student;
end $$;
