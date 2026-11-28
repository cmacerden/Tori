-- An authenticated student registers an extension-generated hash for one ended attempt.
begin;

create table private.monitoring_recovery_grants (
  attempt_id uuid primary key references public.attempts(id) on delete cascade,
  id uuid unique not null,
  secret_hash text not null check (secret_hash ~ '^[0-9a-f]{64}$'),
  extension_id text not null check (extension_id ~ '^[a-p]{32}$'),
  issued_at timestamptz not null,
  expires_at timestamptz not null check (expires_at > issued_at)
);
alter table private.monitoring_recovery_grants enable row level security;
revoke all on private.monitoring_recovery_grants from public, anon, authenticated, service_role;

create function private.lock_ended_monitoring(target_attempt uuid, target_student uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  v_class uuid;
  v_binding jsonb;
begin
  select a.class_id into v_class from public.attempts a where a.id = target_attempt and a.student_id = target_student;
  if not found then raise exception 'Recovery unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = v_class for update;
  select jsonb_build_object('attemptId', a.id, 'activityId', a.activity_id, 'studentId', a.student_id,
    'monitoringSessionId', m.id, 'endedAt', least(m.ended_at, a.deadline_at))
    into v_binding
    from public.attempts a join public.monitoring_sessions m on m.attempt_id = a.id
    where a.id = target_attempt and a.class_id = v_class and a.student_id = target_student
      and a.state <> 'in_progress' and m.state = 'ended'
      and least(m.ended_at, a.deadline_at) > clock_timestamp() - interval '24 hours'
      and exists (select 1 from public.class_memberships e where e.class_id = v_class and e.student_id = a.student_id)
      and exists (select 1 from public.profiles p join auth.users u on u.id = p.id
        where p.id = a.student_id and p.role = 'student' and u.email_confirmed_at is not null)
    for update of a, m;
  if not found then raise exception 'Recovery unavailable' using errcode = '42501'; end if;
  return v_binding;
end $$;
revoke all on function private.lock_ended_monitoring(uuid,uuid) from public, anon, authenticated, service_role;

create function public.register_monitoring_recovery(
  grant_id uuid, secret_hash text, candidate_attempts uuid[], target_extension text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_attempt uuid;
  v_binding jsonb;
  v_now timestamptz;
  v_expiry timestamptz;
begin
  if grant_id is null or secret_hash is null or secret_hash !~ '^[0-9a-f]{64}$'
    or target_extension is null or target_extension !~ '^[a-p]{32}$'
    or coalesce(cardinality(candidate_attempts),0) not between 1 and 20 or not public.is_verified() then
    raise exception 'Recovery unavailable' using errcode = '42501';
  end if;
  select a.id into v_attempt from public.attempts a join public.monitoring_sessions m on m.attempt_id = a.id
    where a.id = any(candidate_attempts) and a.student_id = auth.uid() and a.state <> 'in_progress' and m.state = 'ended'
      and least(m.ended_at, a.deadline_at) > clock_timestamp() - interval '24 hours'
      and exists (select 1 from public.class_memberships e where e.class_id = a.class_id and e.student_id = a.student_id)
      and exists (select 1 from private.monitoring_credentials c where c.attempt_id = a.id and c.monitoring_session_id = m.id
        and c.student_id = a.student_id and c.activity_id = a.activity_id and c.extension_id = target_extension)
    order by array_position(candidate_attempts, a.id) limit 1;
  v_binding := private.lock_ended_monitoring(v_attempt, auth.uid());
  v_now := clock_timestamp();
  v_expiry := least(v_now + interval '15 minutes', (v_binding->>'endedAt')::timestamptz + interval '24 hours');
  if v_expiry <= v_now then raise exception 'Recovery unavailable' using errcode = '42501'; end if;
  insert into private.monitoring_recovery_grants as prior (attempt_id,id,secret_hash,extension_id,issued_at,expires_at)
    values (v_attempt,grant_id,secret_hash,target_extension,v_now,v_expiry)
    on conflict (attempt_id) do update set id=excluded.id, secret_hash=excluded.secret_hash,
      extension_id=excluded.extension_id, issued_at=excluded.issued_at, expires_at=excluded.expires_at
    where prior.issued_at <= v_now - interval '5 seconds';
  if not found then raise exception 'Recovery unavailable' using errcode = 'PT429'; end if;
  return v_binding || jsonb_build_object('connectionId', grant_id, 'expiresAt', v_expiry);
end $$;
revoke all on function public.register_monitoring_recovery(uuid,text,uuid[],text) from public, anon, service_role;
grant execute on function public.register_monitoring_recovery(uuid,text,uuid[],text) to authenticated;

create function public.recover_monitoring_observations(
  connection uuid, credential text, target_extension text, protocol_version integer, extension_version text, events jsonb,
  overflow jsonb default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_attempt uuid;
  v_student uuid;
  v_hash text;
  v_binding jsonb;
begin
  if protocol_version is distinct from 1 or extension_version is distinct from '0.1.0'
    or credential is null or credential !~ '^[0-9a-f]{64}$' then
    raise exception 'Recovery unavailable' using errcode = '42501';
  end if;
  v_hash := encode(extensions.digest(credential, 'sha256'), 'hex');
  select g.attempt_id, a.student_id into v_attempt, v_student
    from private.monitoring_recovery_grants g join public.attempts a on a.id=g.attempt_id
    where g.id=connection and g.secret_hash=v_hash and g.extension_id=target_extension and g.expires_at > clock_timestamp();
  if not found then raise exception 'Recovery unavailable' using errcode = '42501'; end if;
  v_binding := private.lock_ended_monitoring(v_attempt, v_student);
  -- Recheck the grant after acquiring domain locks; registration may have replaced it.
  perform 1 from private.monitoring_recovery_grants g
    where g.attempt_id=v_attempt and g.id=connection and g.secret_hash=v_hash and g.extension_id=target_extension
      and g.expires_at > clock_timestamp() for update;
  if not found then raise exception 'Recovery unavailable' using errcode = '42501'; end if;
  return private.store_monitoring_batch(connection, target_extension, events, overflow, v_binding, (v_binding->>'endedAt')::timestamptz);
end $$;
revoke all on function public.recover_monitoring_observations(uuid,text,text,integer,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.recover_monitoring_observations(uuid,text,text,integer,text,jsonb,jsonb) to service_role;
commit;
