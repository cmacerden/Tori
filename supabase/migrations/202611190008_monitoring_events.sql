-- Extension observations, queue overflow and transport gaps are separate private records.
begin;

create table private.monitoring_observations (
  monitoring_session_id uuid not null references public.monitoring_sessions(id) on delete cascade,
  event_id uuid not null,
  source_connection_id uuid not null,
  sequence bigint not null check (sequence between 1 and 9007199254740991),
  payload jsonb not null,
  received_at timestamptz not null,
  recovered_connection boolean not null,
  received_after_end boolean not null,
  primary key (monitoring_session_id, event_id),
  unique (monitoring_session_id, source_connection_id, sequence)
);

create table private.monitoring_transport_gaps (
  monitoring_session_id uuid not null references public.monitoring_sessions(id) on delete cascade,
  gap_start_at timestamptz not null,
  gap_end_at timestamptz not null check (gap_end_at - gap_start_at > interval '30 seconds'),
  closed_by text not null check (closed_by in ('contact', 'session_end')),
  primary key (monitoring_session_id, gap_start_at)
);

create table private.monitoring_queue_overflow (
  monitoring_session_id uuid not null references public.monitoring_sessions(id) on delete cascade,
  report_id uuid not null,
  source_connection_id uuid not null,
  evicted_count bigint not null check (evicted_count between 1 and 9007199254740991),
  received_at timestamptz not null,
  received_after_end boolean not null,
  primary key (monitoring_session_id, report_id)
);

create table private.monitoring_ingest_budget (
  monitoring_session_id uuid primary key references public.monitoring_sessions(id) on delete cascade,
  minute_started_at timestamptz not null,
  request_count integer not null check (request_count between 1 and 12)
);

alter table private.monitoring_observations enable row level security;
alter table private.monitoring_transport_gaps enable row level security;
alter table private.monitoring_queue_overflow enable row level security;
alter table private.monitoring_ingest_budget enable row level security;
revoke all on private.monitoring_observations, private.monitoring_transport_gaps,
  private.monitoring_queue_overflow, private.monitoring_ingest_budget
  from public, anon, authenticated, service_role;

create function private.record_monitoring_transport_gap()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_start timestamptz := greatest(old.started_at, old.last_contact_at);
  v_end timestamptz;
begin
  if new.state = 'ended' then
    select least(new.ended_at, deadline_at) into v_end from public.attempts where id = new.attempt_id;
  else
    new.last_contact_at := greatest(old.last_contact_at, new.last_contact_at);
    v_end := new.last_contact_at;
  end if;
  if v_end - v_start > interval '30 seconds' then
    insert into private.monitoring_transport_gaps(monitoring_session_id, gap_start_at, gap_end_at, closed_by)
      values (old.id, v_start, v_end, case when new.state = 'ended' then 'session_end' else 'contact' end);
  end if;
  return new;
end $$;
revoke all on function private.record_monitoring_transport_gap() from public, anon, authenticated, service_role;
create trigger record_monitoring_transport_gap before update of last_contact_at, state on public.monitoring_sessions
  for each row when (old.state = 'active') execute function private.record_monitoring_transport_gap();

create function private.monitoring_source_matches(payload jsonb, binding jsonb, target_extension text)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from private.monitoring_credentials c
    where c.id = (payload->>'connectionId')::uuid and c.extension_id = target_extension
      and c.monitoring_session_id = (payload->>'monitoringSessionId')::uuid
      and c.monitoring_session_id = (binding->>'monitoringSessionId')::uuid
      and c.attempt_id = (payload->>'attemptId')::uuid and c.attempt_id = (binding->>'attemptId')::uuid
      and c.student_id = (payload->>'studentId')::uuid and c.student_id = (binding->>'studentId')::uuid
      and c.activity_id = (payload->>'activityId')::uuid and c.activity_id = (binding->>'activityId')::uuid
  );
$$;
revoke all on function private.monitoring_source_matches(jsonb,jsonb,text) from public, anon, authenticated, service_role;

create function private.store_monitoring_batch(
  connection uuid, target_extension text, events jsonb, overflow jsonb, binding jsonb, late_before timestamptz default null
) returns jsonb language plpgsql set search_path = '' as $$
declare
  v_session uuid := (binding->>'monitoringSessionId')::uuid;
  v_now timestamptz := clock_timestamp();
  v_event jsonb;
  v_source uuid;
  v_id uuid;
  v_sequence bigint;
  v_payload jsonb;
  v_ids text[] := '{}';
  v_evicted bigint;
  v_ack jsonb;
begin
  if jsonb_typeof(events) is distinct from 'array' then
    raise exception 'Invalid monitoring batch' using errcode = 'PT400';
  end if;
  if jsonb_array_length(events) > 100 or (jsonb_array_length(events) = 0 and overflow is null) or
     octet_length(events::text) + coalesce(octet_length(overflow::text), 0) > 65536 then
    raise exception 'Invalid monitoring batch' using errcode = 'PT400';
  end if;

  insert into private.monitoring_ingest_budget as budget(monitoring_session_id, minute_started_at, request_count)
    values (v_session, date_trunc('minute', v_now), 1)
    on conflict (monitoring_session_id) do update set
      minute_started_at = greatest(budget.minute_started_at, excluded.minute_started_at),
      request_count = case when budget.minute_started_at < excluded.minute_started_at then 1 else budget.request_count + 1 end
    where budget.minute_started_at < excluded.minute_started_at or budget.request_count < 12;
  if not found then raise exception 'Monitoring batch budget reached' using errcode = 'PT429'; end if;

  for v_event in select value from jsonb_array_elements(events) loop
    v_source := (v_event->>'connectionId')::uuid;
    v_id := (v_event->>'id')::uuid;
    v_sequence := (v_event->>'sequence')::bigint;
    if v_id is null or v_sequence is null or v_sequence not between 1 and 9007199254740991 then
      raise exception 'Invalid observation ID or sequence' using errcode = 'PT400';
    end if;
    if not private.monitoring_source_matches(v_event, binding, target_extension) then
      raise exception 'Observation binding rejected' using errcode = '42501';
    end if;
    if late_before is not null and ((v_event->>'observedAt')::timestamptz <= late_before) is distinct from true then
      raise exception 'Observation past monitoring end' using errcode = 'PT400';
    end if;

    v_payload := jsonb_build_object(
      'kind', v_event->'kind', 'observedAt', v_event->'observedAt', 'departureId', v_event->'departureId',
      'departureAt', v_event->'departureAt', 'durationMs', v_event->'durationMs', 'signals', v_event->'signals',
      'recovered', v_event->'recovered', 'clockAnomaly', v_event->'clockAnomaly', 'warning', v_event->'warning'
    );
    insert into private.monitoring_observations
      (monitoring_session_id, event_id, source_connection_id, sequence, payload, received_at, recovered_connection, received_after_end)
      values (v_session, v_id, v_source, v_sequence, v_payload, v_now, late_before is null and v_source <> connection, late_before is not null)
      on conflict do nothing;
    if not found and not exists (select 1 from private.monitoring_observations o where
      o.monitoring_session_id = v_session and o.event_id = v_id and o.source_connection_id = v_source and
      o.sequence = v_sequence and o.payload = v_payload) then
      raise exception 'Observation ID or sequence conflict' using errcode = 'PT409';
    end if;
    v_ids := array_append(v_ids, v_event->>'id');
  end loop;
  v_ack := jsonb_build_object('connectionId', connection, 'acceptedIds', v_ids);
  if overflow is null then return v_ack; end if;

  if jsonb_typeof(overflow->'evictedCount') is distinct from 'number' or
    overflow->>'evictedCount' !~ '^[1-9][0-9]{0,15}$' or overflow->>'id' is null then
    raise exception 'Invalid overflow report' using errcode = 'PT400';
  end if;
  v_evicted := (overflow->>'evictedCount')::bigint;
  if v_evicted > 9007199254740991 then raise exception 'Invalid overflow count' using errcode = 'PT400'; end if;
  if not private.monitoring_source_matches(overflow, binding, target_extension) then
    raise exception 'Overflow binding rejected' using errcode = '42501';
  end if;
  v_id := (overflow->>'id')::uuid;
  v_source := (overflow->>'connectionId')::uuid;
  -- A growing snapshot is cumulative; exact or delayed retries never add counts.
  insert into private.monitoring_queue_overflow as prior
    (monitoring_session_id, report_id, source_connection_id, evicted_count, received_at, received_after_end)
    values (v_session, v_id, v_source, v_evicted, v_now, late_before is not null)
    on conflict (monitoring_session_id, report_id) do update
      set evicted_count = excluded.evicted_count, received_at = excluded.received_at,
          received_after_end = excluded.received_after_end
      where prior.source_connection_id = excluded.source_connection_id and prior.evicted_count < excluded.evicted_count;
  if not found and not exists (select 1 from private.monitoring_queue_overflow q where
    q.monitoring_session_id = v_session and q.report_id = v_id and q.source_connection_id = v_source) then
    raise exception 'Overflow report ID conflict' using errcode = 'PT409';
  end if;
  return v_ack || jsonb_build_object('acceptedOverflow', jsonb_build_object('id', overflow->>'id', 'evictedCount', v_evicted));
end $$;

revoke all on function private.store_monitoring_batch(uuid,text,jsonb,jsonb,jsonb,timestamptz)
  from public, anon, authenticated, service_role;

create function public.ingest_monitoring_observations(
  connection uuid, credential text, target_extension text, protocol_version integer, extension_version text, events jsonb,
  overflow jsonb default null
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_contact jsonb;
begin
  -- Failed storage validation rolls back contact and any gap it would close.
  v_contact := public.contact_monitoring_connection(connection, credential, target_extension, protocol_version, extension_version);
  if v_contact->>'state' is distinct from 'active' then
    raise exception 'Monitoring unavailable' using errcode = '42501';
  end if;
  return private.store_monitoring_batch(connection, target_extension, events, overflow, v_contact);
end $$;

revoke all on function public.ingest_monitoring_observations(uuid,text,text,integer,text,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.ingest_monitoring_observations(uuid,text,text,integer,text,jsonb,jsonb) to service_role;
commit;
