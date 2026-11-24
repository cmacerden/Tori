-- Pairing is capability-based. Only server-only service-role RPCs redeem/use
-- credentials; website callers can issue challenges for their own enrollment.
begin;

create table private.pairing_challenges (
  challenge_hash text primary key check (challenge_hash ~ '^[0-9a-f]{64}$'),
  student_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  extension_id text not null check (extension_id ~ '^[a-p]{32}$'),
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  check (expires_at = issued_at + interval '60 seconds')
);
create index pairing_challenges_student_time on private.pairing_challenges(student_id, issued_at);
alter table private.pairing_challenges enable row level security;
revoke all on private.pairing_challenges from public, anon, authenticated, service_role;

create table private.monitoring_credentials (
  id uuid primary key default gen_random_uuid(),
  readiness_id uuid not null unique references private.extension_readiness(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  extension_id text not null check (extension_id ~ '^[a-p]{32}$'),
  issued_at timestamptz not null,
  expires_at timestamptz not null,
  attempt_id uuid references public.attempts(id) on delete cascade,
  monitoring_session_id uuid references public.monitoring_sessions(id) on delete cascade,
  revoked_at timestamptz,
  check ((attempt_id is null) = (monitoring_session_id is null)),
  check (expires_at > issued_at)
);
create index monitoring_credentials_binding on private.monitoring_credentials(student_id, activity_id);
alter table private.monitoring_credentials enable row level security;
revoke all on private.monitoring_credentials from public, anon, authenticated, service_role;

create function public.issue_pairing_challenge(target_class uuid, target_activity uuid, target_extension text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz;
  v_challenge text;
begin
  perform 1 from public.classes where id = target_class for update;
  perform 1 from public.activities where id = target_activity and class_id = target_class for update;
  if not found or not public.is_verified() or not exists (
    select 1 from public.profiles where id = auth.uid() and role = 'student'
  ) or not exists (
    select 1 from public.class_memberships where class_id = target_class and student_id = auth.uid()
  ) or not exists (
    select 1 from public.activities a where a.id = target_activity and (
      (a.state = 'published' and a.published_version_id is not null) or exists (
        select 1 from public.attempts t where t.activity_id = a.id and t.student_id = auth.uid() and t.state = 'in_progress'
      )
    )
  ) or target_extension is null or target_extension !~ '^[a-p]{32}$' then
    raise exception 'Pairing unavailable' using errcode = '42501';
  end if;
  -- Serialize the per-student budget even across different classes.
  perform 1 from public.profiles where id = auth.uid() for update;
  v_now := clock_timestamp();
  delete from private.pairing_challenges where student_id = auth.uid() and issued_at < v_now - interval '1 day';
  if (select count(*) from private.pairing_challenges where student_id = auth.uid() and issued_at > v_now - interval '1 minute') >= 5 then
    raise exception 'Pairing unavailable' using errcode = '42501';
  end if;
  update private.pairing_challenges set consumed_at = v_now
    where student_id = auth.uid() and activity_id = target_activity and consumed_at is null;
  v_challenge := encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.pairing_challenges(challenge_hash, student_id, activity_id, extension_id, issued_at, expires_at)
    values(encode(extensions.digest(v_challenge, 'sha256'), 'hex'), auth.uid(), target_activity, target_extension, v_now, v_now + interval '60 seconds');
  return jsonb_build_object(
    'challenge', v_challenge, 'studentId', auth.uid(), 'classId', target_class, 'activityId', target_activity,
    'expiresAt', v_now + interval '60 seconds', 'protocolVersion', 1, 'extensionVersion', '0.1.0'
  );
end $$;
revoke all on function public.issue_pairing_challenge(uuid,uuid,text) from public, anon, service_role;
grant execute on function public.issue_pairing_challenge(uuid,uuid,text) to authenticated;

create function public.redeem_pairing_challenge(
  challenge text, target_student uuid, target_activity uuid, target_extension text,
  protocol_version integer, extension_version text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid;
  v_pair private.pairing_challenges;
  v_now timestamptz;
  v_readiness uuid;
  v_connection uuid;
  v_token text;
begin
  if protocol_version is distinct from 1 or extension_version is distinct from '0.1.0' or
    challenge is null or challenge !~ '^[0-9a-f]{64}$' then
    raise exception 'Pairing unavailable' using errcode = '42501';
  end if;
  select class_id into v_class from public.activities where id = target_activity;
  perform 1 from public.classes where id = v_class for update;
  perform 1 from public.activities where id = target_activity for update;
  select * into v_pair from private.pairing_challenges p
    where p.challenge_hash = encode(extensions.digest(challenge, 'sha256'), 'hex') for update;
  v_now := clock_timestamp();
  if not found or v_pair.student_id is distinct from target_student or v_pair.activity_id is distinct from target_activity or
    v_pair.extension_id is distinct from target_extension or v_pair.consumed_at is not null or v_pair.expires_at <= v_now or
    not exists (select 1 from public.class_memberships where class_id = v_class and student_id = target_student) or
    not exists (select 1 from public.profiles p join auth.users u on u.id = p.id
      where p.id = target_student and p.role = 'student' and u.email_confirmed_at is not null) then
    raise exception 'Pairing unavailable' using errcode = '42501';
  end if;
  update private.pairing_challenges set consumed_at = v_now where challenge_hash = v_pair.challenge_hash;
  insert into private.extension_readiness(student_id, activity_id, issued_at, last_contact_at, expires_at)
    values(target_student, target_activity, v_now, v_now, v_now + interval '60 seconds') returning id into v_readiness;
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into private.monitoring_credentials(readiness_id, student_id, activity_id, token_hash, extension_id, issued_at, expires_at)
    values(v_readiness, target_student, target_activity, encode(extensions.digest(v_token, 'sha256'), 'hex'),
      target_extension, v_now, v_now + interval '60 seconds') returning id into v_connection;
  return jsonb_build_object(
    'connectionId', v_connection, 'readinessId', v_readiness, 'credential', v_token,
    'studentId', target_student, 'activityId', target_activity, 'expiresAt', v_now + interval '60 seconds',
    'protocolVersion', 1, 'extensionVersion', '0.1.0'
  );
end $$;
revoke all on function public.redeem_pairing_challenge(text,uuid,uuid,text,integer,text) from public, anon, authenticated;
grant execute on function public.redeem_pairing_challenge(text,uuid,uuid,text,integer,text) to service_role;

-- Preserve the tested reservation transaction; add credential binding under
-- the same class/activity locks without changing callers or response fields.
alter function public.start_quiz_attempt(uuid,uuid,uuid) set schema private;
alter function private.start_quiz_attempt(uuid,uuid,uuid) rename to reserve_quiz_attempt;
revoke all on function private.reserve_quiz_attempt(uuid,uuid,uuid) from public, anon, authenticated, service_role;
create function public.start_quiz_attempt(target_class uuid, target_activity uuid, readiness uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_result jsonb;
  v_connection private.monitoring_credentials;
  v_now timestamptz;
begin
  v_result := private.reserve_quiz_attempt(target_class, target_activity, readiness);
  select * into v_connection from private.monitoring_credentials c where c.readiness_id = readiness for update;
  if found then
    v_now := clock_timestamp();
    if v_connection.revoked_at is not null or v_connection.expires_at <= v_now or
      v_connection.student_id <> auth.uid() or v_connection.activity_id <> target_activity then
      raise exception 'Pairing unavailable' using errcode = '42501';
    end if;
    update private.monitoring_credentials set revoked_at = v_now
      where student_id = auth.uid() and activity_id = target_activity and id <> v_connection.id and revoked_at is null;
    update private.monitoring_credentials set
      attempt_id = (v_result->>'attemptId')::uuid,
      monitoring_session_id = (v_result->>'monitoringSessionId')::uuid,
      expires_at = v_now + interval '15 minutes'
      where id = v_connection.id;
  end if;
  return v_result;
end $$;
revoke all on function public.start_quiz_attempt(uuid,uuid,uuid) from public, anon;
grant execute on function public.start_quiz_attempt(uuid,uuid,uuid) to authenticated;

create function public.contact_monitoring_connection(
  connection uuid, credential text, target_extension text, protocol_version integer, extension_version text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_connection private.monitoring_credentials;
  v_class uuid;
  v_activity uuid;
  v_readiness uuid;
  v_now timestamptz;
  v_state text;
begin
  if protocol_version is distinct from 1 or extension_version is distinct from '0.1.0' or
    credential is null or credential !~ '^[0-9a-f]{64}$' then
    raise exception 'Connection unavailable' using errcode = '42501';
  end if;
  select a.class_id, c.activity_id, c.readiness_id into v_class, v_activity, v_readiness
    from private.monitoring_credentials c join public.activities a on a.id = c.activity_id
    where c.id = connection and c.token_hash = encode(extensions.digest(credential, 'sha256'), 'hex')
      and c.extension_id = target_extension;
  if not found then raise exception 'Connection unavailable' using errcode = '42501'; end if;
  -- Consistent with reservation/closure; contact cannot race an ended session.
  perform 1 from public.classes where id = v_class for update;
  perform 1 from public.activities where id = v_activity for update;
  perform 1 from private.extension_readiness where id = v_readiness for update;
  select * into v_connection from private.monitoring_credentials c where c.id = connection for update;
  v_now := clock_timestamp();
  if not found or v_connection.revoked_at is not null or v_connection.expires_at <= v_now or
    not exists (select 1 from public.class_memberships where class_id = v_class and student_id = v_connection.student_id) or
    not exists (select 1 from public.profiles p join auth.users u on u.id = p.id
      where p.id = v_connection.student_id and p.role = 'student' and u.email_confirmed_at is not null) then
    raise exception 'Connection unavailable' using errcode = '42501';
  end if;
  if v_connection.attempt_id is null then
    update private.extension_readiness set last_contact_at = v_now where id = v_readiness
      and consumed_at is null and expires_at > v_now;
    if not found then raise exception 'Connection unavailable' using errcode = '42501'; end if;
    v_state := 'ready';
  else
    perform 1 from public.attempts a join public.monitoring_sessions m on m.attempt_id = a.id
      where a.id = v_connection.attempt_id and a.student_id = v_connection.student_id and a.activity_id = v_activity
        and a.state = 'in_progress' and (a.deadline_at is null or a.deadline_at > v_now)
        and m.id = v_connection.monitoring_session_id and m.state = 'active'
      for update of a, m;
    if not found then raise exception 'Connection unavailable' using errcode = '42501'; end if;
    update public.monitoring_sessions set last_contact_at = v_now where id = v_connection.monitoring_session_id;
    v_state := 'active';
  end if;
  return jsonb_build_object(
    'connectionId', v_connection.id, 'readinessId', v_readiness,
    'studentId', v_connection.student_id, 'activityId', v_activity, 'expiresAt', v_connection.expires_at,
    'state', v_state, 'attemptId', v_connection.attempt_id, 'monitoringSessionId', v_connection.monitoring_session_id,
    'protocolVersion', 1, 'extensionVersion', '0.1.0'
  );
end $$;
revoke all on function public.contact_monitoring_connection(uuid,text,text,integer,text) from public, anon, authenticated;
grant execute on function public.contact_monitoring_connection(uuid,text,text,integer,text) to service_role;
commit;
