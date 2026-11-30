-- Run only as a complete query on the selected development project after migrations 008–010.
-- Fixtures, credentials, observations and gaps below all roll back.
begin;
create function pg_temp.assert_monitoring(ok boolean, description text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %', description; end if; end $$;
create function pg_temp.reject_monitoring(statement text, expected_state text) returns boolean language plpgsql as $$
begin execute statement; return false;
exception when others then
  if sqlstate <> expected_state then raise exception 'Expected %, got %: %', expected_state, sqlstate, sqlerrm; end if;
  return true;
end $$;

insert into auth.users(id,email,email_confirmed_at) values
('a0330000-0000-4000-8000-000000000001','p03-ingest-teacher@example.invalid',now()),
('a0330000-0000-4000-8000-000000000002','p03-ingest-student@example.invalid',now()),
('a0330000-0000-4000-8000-000000000003','p03-ingest-peer@example.invalid',now());
insert into public.profiles(id,role,display_name) values
('a0330000-0000-4000-8000-000000000001','teacher','Synthetic ingestion teacher'),
('a0330000-0000-4000-8000-000000000002','student','Synthetic ingestion student'),
('a0330000-0000-4000-8000-000000000003','student','Synthetic ingestion peer');
insert into public.classes(id,teacher_id,name) values
('a0330000-0000-4000-8000-000000000011','a0330000-0000-4000-8000-000000000001','Synthetic ingestion class');
insert into public.class_memberships(class_id,student_id) values
('a0330000-0000-4000-8000-000000000011','a0330000-0000-4000-8000-000000000002'),
('a0330000-0000-4000-8000-000000000011','a0330000-0000-4000-8000-000000000003');
insert into public.activities(id,class_id,title,state,revision) values
('a0330000-0000-4000-8000-000000000021','a0330000-0000-4000-8000-000000000011','Synthetic ingestion quiz','draft',1);
insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values
('a0330000-0000-4000-8000-000000000031','a0330000-0000-4000-8000-000000000021',1,
 '{"title":"Synthetic ingestion quiz","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":20,"attemptLimit":1,"sections":[{"id":"s1","heading":"Basics","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}');
update public.activities set published_version_id='a0330000-0000-4000-8000-000000000031', state='published'
  where id='a0330000-0000-4000-8000-000000000021';
insert into public.attempts(id,class_id,activity_id,student_id,version_id,attempt_number,started_at,deadline_at) values
('a0330000-0000-4000-8000-000000000051','a0330000-0000-4000-8000-000000000011','a0330000-0000-4000-8000-000000000021',
 'a0330000-0000-4000-8000-000000000002','a0330000-0000-4000-8000-000000000031',1,now()-interval '10 minutes',now()+interval '10 minutes');
insert into public.monitoring_sessions(id,attempt_id,started_at,last_contact_at) values
('a0330000-0000-4000-8000-000000000052','a0330000-0000-4000-8000-000000000051',now()-interval '10 minutes',now()-interval '450 seconds');
insert into private.extension_readiness(id,student_id,activity_id,issued_at,last_contact_at,expires_at,consumed_at)
  select r,'a0330000-0000-4000-8000-000000000002','a0330000-0000-4000-8000-000000000021',now()-interval '10 seconds',now(),
    now()+interval '50 seconds',now()
  from unnest(array['a0330000-0000-4000-8000-000000000041','a0330000-0000-4000-8000-000000000042']::uuid[]) r;
insert into private.monitoring_credentials
  (id,readiness_id,student_id,activity_id,token_hash,extension_id,issued_at,expires_at,attempt_id,monitoring_session_id)
  select c.id,c.readiness,'a0330000-0000-4000-8000-000000000002','a0330000-0000-4000-8000-000000000021',
    encode(extensions.digest(repeat(c.token,64),'sha256'),'hex'),'abcdefghijklmnopabcdefghijklmnop',now()-interval '10 seconds',
    now()+interval '15 minutes','a0330000-0000-4000-8000-000000000051','a0330000-0000-4000-8000-000000000052'
  from (values
    ('a0330000-0000-4000-8000-000000000061'::uuid,'a0330000-0000-4000-8000-000000000041'::uuid,'a'),
    ('a0330000-0000-4000-8000-000000000062'::uuid,'a0330000-0000-4000-8000-000000000042'::uuid,'b')
  ) c(id,readiness,token);

create function pg_temp.observation(event_id uuid, sequence bigint) returns jsonb language sql as $$
  select jsonb_build_object(
    'id',event_id,'sequence',sequence,'kind','departure','observedAt',now(),'departureAt',now(),
    'departureId','a0330000-0000-4000-8000-000000000071','durationMs',0,'signals',jsonb_build_array('window-blurred'),
    'recovered',false,'clockAnomaly',false,'warning',null,
    'connectionId','a0330000-0000-4000-8000-000000000061','attemptId','a0330000-0000-4000-8000-000000000051',
    'monitoringSessionId','a0330000-0000-4000-8000-000000000052','activityId','a0330000-0000-4000-8000-000000000021',
    'studentId','a0330000-0000-4000-8000-000000000002'
  );
$$;
create function pg_temp.upload(events jsonb, use_new boolean default false, overflow jsonb default null) returns jsonb language sql as $$
  select public.ingest_monitoring_observations(
    case when use_new then 'a0330000-0000-4000-8000-000000000062'::uuid else 'a0330000-0000-4000-8000-000000000061'::uuid end,
    repeat(case when use_new then 'b' else 'a' end,64),'abcdefghijklmnopabcdefghijklmnop',1,'0.1.0',events,overflow
  );
$$;
create function pg_temp.renewal_contact() returns jsonb language sql as $$
  select public.contact_monitoring_connection('a0330000-0000-4000-8000-000000000062',repeat('b',64),
    'abcdefghijklmnopabcdefghijklmnop',1,'0.1.0');
$$;
create function pg_temp.register_recovery() returns jsonb language sql as $$
  select public.register_monitoring_recovery('a0330000-0000-4000-8000-000000000099',
    'add5b41fc5a881fc87ef4640581ed5ff7fe5eab39640b3a3e6e8b90f0aa71730',
    array['a0330000-0000-4000-8000-000000000051']::uuid[],
    'abcdefghijklmnopabcdefghijklmnop');
$$;
create function pg_temp.recover(events jsonb, bearer text default repeat('e',64), overflow jsonb default null)
returns jsonb language sql as $$
  select public.recover_monitoring_observations('a0330000-0000-4000-8000-000000000099',bearer,
    'abcdefghijklmnopabcdefghijklmnop',1,'0.1.0',events,overflow);
$$;

update public.monitoring_sessions set last_contact_at=now()-interval '420 seconds'
  where id='a0330000-0000-4000-8000-000000000052';
select pg_temp.assert_monitoring(not exists(select 1 from private.monitoring_transport_gaps
  where monitoring_session_id='a0330000-0000-4000-8000-000000000052'),'30000 ms is not a gap');
update public.monitoring_sessions set last_contact_at=now()-interval '389.999 seconds'
  where id='a0330000-0000-4000-8000-000000000052';
select pg_temp.assert_monitoring((select count(*)=1 and bool_and(gap_end_at-gap_start_at=interval '30.001 seconds' and closed_by='contact')
  from private.monitoring_transport_gaps where monitoring_session_id='a0330000-0000-4000-8000-000000000052'),'30001 ms is a transport gap');

set local role authenticated;
select set_config('request.jwt.claim.sub','a0330000-0000-4000-8000-000000000002',true);
select pg_temp.assert_monitoring(pg_temp.reject_monitoring('select pg_temp.register_recovery()','42501'),'in-progress attempt cannot register a recovery grant');
select pg_temp.assert_monitoring(pg_temp.reject_monitoring($q$select pg_temp.upload(
  jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000081',1)))$q$,'42501'),'browser role cannot call ingestion RPC');
select pg_temp.assert_monitoring(pg_temp.reject_monitoring($q$select * from private.monitoring_observations$q$,'42501')
  and pg_temp.reject_monitoring($q$select * from private.monitoring_transport_gaps$q$,'42501')
  and pg_temp.reject_monitoring($q$select * from private.monitoring_queue_overflow$q$,'42501'),'no direct detailed monitoring reads');
reset role;

set local role service_role;
do $$
declare
  v_first jsonb := pg_temp.observation('a0330000-0000-4000-8000-000000000081',1);
  v_second jsonb := pg_temp.observation('a0330000-0000-4000-8000-000000000082',2);
begin
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.upload(%L)', jsonb_build_array(
    v_first,v_second || '{"studentId":"a0330000-0000-4000-8000-000000000001"}'::jsonb)),'42501'),'foreign binding rejects whole batch');
  perform pg_temp.assert_monitoring(pg_temp.upload(jsonb_build_array(v_second))->'acceptedIds' = jsonb_build_array(v_second->'id'),'later sequence accepted first');
  perform pg_temp.assert_monitoring(pg_temp.upload(jsonb_build_array(v_first,v_second))->'acceptedIds' =
    jsonb_build_array(v_first->'id',v_second->'id'),'out-of-order and exact retry accepted');
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.upload(%L)', jsonb_build_array(
    v_second || '{"durationMs":7}'::jsonb)),'PT409'),'same ID with changed payload rejected');
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.upload(%L)', jsonb_build_array(
    v_second || '{"id":"a0330000-0000-4000-8000-000000000083"}'::jsonb)),'PT409'),'same source/sequence with changed ID rejected');
end $$;
reset role;
select pg_temp.assert_monitoring((select count(*)=2 and not bool_or(recovered_connection) from private.monitoring_observations
  where monitoring_session_id='a0330000-0000-4000-8000-000000000052'),'two unique observations after retry');
update private.monitoring_credentials set revoked_at=clock_timestamp() where id='a0330000-0000-4000-8000-000000000061';
set local role service_role;
select pg_temp.assert_monitoring(pg_temp.reject_monitoring($q$select pg_temp.upload(
  jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000083',3)))$q$,'42501'),'revoked bearer rejected');
select pg_temp.assert_monitoring(pg_temp.upload(jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000083',3)),true)
  ->'acceptedIds' = '["a0330000-0000-4000-8000-000000000083"]'::jsonb,'new connection can deliver same-attempt prior observations');
reset role;
select pg_temp.assert_monitoring((select recovered_connection from private.monitoring_observations
  where monitoring_session_id='a0330000-0000-4000-8000-000000000052' and event_id='a0330000-0000-4000-8000-000000000083'),
  'recovered connection remains distinct from local observation metadata');

set local role service_role;
do $$
declare
  v_report jsonb := (pg_temp.observation('a0330000-0000-4000-8000-000000000091',1) -
    array['sequence','kind','observedAt','departureAt','departureId','durationMs','signals','recovered','clockAnomaly','warning'])
    || '{"evictedCount":2}'::jsonb;
begin
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.upload(''[]'',true,%L)',
    v_report || '{"attemptId":"a0330000-0000-4000-8000-000000000099"}'::jsonb),'42501'),'wrong-attempt overflow is denied');
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.upload(''[]'',true,%L)',
    v_report || '{"evictedCount":0}'::jsonb),'PT400'),'invalid overflow count is denied');
  perform pg_temp.assert_monitoring(pg_temp.upload('[]',true,v_report)->'acceptedOverflow' =
    jsonb_build_object('id',v_report->>'id','evictedCount',2),'loss-only batch acknowledges the prior connection under a fresh bearer');
  perform pg_temp.assert_monitoring(pg_temp.upload('[]',true,v_report || '{"evictedCount":5}'::jsonb)
    ->'acceptedOverflow'->>'evictedCount' = '5','growing report is acknowledged');
  perform pg_temp.assert_monitoring(pg_temp.upload('[]',true,v_report)->'acceptedOverflow'->>'evictedCount' = '2',
    'delayed snapshot is acknowledged without regressing the stored count');
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.upload(''[]'',true,%L)',
    v_report || '{"connectionId":"a0330000-0000-4000-8000-000000000062"}'::jsonb),'PT409'),'report ID cannot move to another source');
end $$;
reset role;
select pg_temp.assert_monitoring((select count(*)=1 and sum(evicted_count)=5 from private.monitoring_queue_overflow
  where monitoring_session_id='a0330000-0000-4000-8000-000000000052'),'overflow retries neither inflate nor regress the stored count');

-- The active row is already locked/authorized by contact before renewal can touch it.
update private.monitoring_credentials set expires_at=now()+interval '10 minutes'
  where id='a0330000-0000-4000-8000-000000000062';
set local role service_role;
select pg_temp.assert_monitoring((pg_temp.renewal_contact()->>'expiresAt')::timestamptz=now()+interval '10 minutes',
  'early contact does not extend the expiry');
reset role;
update private.monitoring_credentials set expires_at=clock_timestamp()+interval '30 seconds'
  where id='a0330000-0000-4000-8000-000000000062';
set local role service_role;
select pg_temp.assert_monitoring((pg_temp.renewal_contact()->>'expiresAt')::timestamptz > clock_timestamp()+interval '14 minutes',
  'active contact within the renewal window extends the expiry');
reset role;
select pg_temp.assert_monitoring((select c.expires_at > clock_timestamp()+interval '14 minutes'
  and c.token_hash=encode(extensions.digest(repeat('b',64),'sha256'),'hex')
  and a.deadline_at=now()+interval '10 minutes'
  from private.monitoring_credentials c join public.attempts a on a.id=c.attempt_id
  where c.id='a0330000-0000-4000-8000-000000000062'),'renewal preserves the bearer binding and exam deadline');
update private.monitoring_credentials set expires_at=clock_timestamp()-interval '1 second'
  where id='a0330000-0000-4000-8000-000000000062';
set local role service_role;
select pg_temp.assert_monitoring(pg_temp.reject_monitoring('select pg_temp.renewal_contact()','42501'),'expired credential cannot be renewed');
reset role;
update private.monitoring_credentials set expires_at=clock_timestamp()+interval '30 seconds'
  where id='a0330000-0000-4000-8000-000000000062';

update private.monitoring_ingest_budget set request_count=12, minute_started_at=date_trunc('minute',clock_timestamp())+interval '1 minute'
  where monitoring_session_id='a0330000-0000-4000-8000-000000000052';
set local role service_role;
select pg_temp.assert_monitoring(pg_temp.reject_monitoring($q$select pg_temp.upload(
  jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000084',4)),true)$q$,'PT429'),'batch budget is enforced across connections');
reset role;

-- Model timeout reconciliation running after the exam's actual deadline.
update public.attempts a set state='timed_out', deadline_at=s.last_contact_at+interval '30.001 seconds',
  ended_at=s.last_contact_at+interval '60 seconds' from public.monitoring_sessions s
  where a.id='a0330000-0000-4000-8000-000000000051' and s.attempt_id=a.id;
update public.monitoring_sessions s set state='ended',ended_at=a.ended_at from public.attempts a
  where s.id='a0330000-0000-4000-8000-000000000052' and a.id=s.attempt_id;
select pg_temp.assert_monitoring((select count(*)=1 and bool_and(gap_end_at-gap_start_at=interval '30.001 seconds')
  from private.monitoring_transport_gaps where monitoring_session_id='a0330000-0000-4000-8000-000000000052'
  and closed_by='session_end'),'terminal gap ends at deadline, not reconciliation time');
set local role service_role;
select pg_temp.assert_monitoring(pg_temp.reject_monitoring($q$select pg_temp.upload(
  jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000084',4)),true)$q$,'42501'),'active ingestion cannot reopen ended session');
select pg_temp.assert_monitoring(pg_temp.reject_monitoring('select pg_temp.renewal_contact()','42501'),'ended session cannot renew');
reset role;

-- The gap boundary above deliberately uses relative synthetic times. Set a real past cutoff for this case.
update public.attempts set deadline_at=now(), ended_at=now()
  where id='a0330000-0000-4000-8000-000000000051';
update public.monitoring_sessions set ended_at=now(), last_contact_at=now()-interval '20 seconds'
  where id='a0330000-0000-4000-8000-000000000052';
insert into private.final_answers(attempt_id, answers, finalized_at, source)
  values ('a0330000-0000-4000-8000-000000000051','{"q1":true}',now(),'timed_out');
delete from private.monitoring_ingest_budget where monitoring_session_id='a0330000-0000-4000-8000-000000000052';
set local role authenticated;
select set_config('request.jwt.claim.sub','a0330000-0000-4000-8000-000000000001',true);
select pg_temp.assert_monitoring(pg_temp.reject_monitoring('select pg_temp.register_recovery()','42501'),'teacher cannot recover another student’s attempt');
select set_config('request.jwt.claim.sub','a0330000-0000-4000-8000-000000000003',true);
select pg_temp.assert_monitoring(pg_temp.reject_monitoring('select pg_temp.register_recovery()','42501'),'enrolled peer cannot recover another student’s attempt');
select set_config('request.jwt.claim.sub','a0330000-0000-4000-8000-000000000002',true);
select pg_temp.assert_monitoring((pg_temp.register_recovery()->>'endedAt')::timestamptz=now(),'verified same student registers a bound recovery grant');
select pg_temp.assert_monitoring(pg_temp.reject_monitoring('select pg_temp.register_recovery()','PT429'),'immediate re-registration is rate limited');
select pg_temp.assert_monitoring(pg_temp.reject_monitoring(
  $q$select pg_temp.recover(jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000084',4)))$q$,
  '42501'),'browser role cannot call privileged recovery RPC');
reset role;
set local role service_role;
do $$
declare
  v_event jsonb := pg_temp.observation('a0330000-0000-4000-8000-000000000084',4);
  v_report jsonb := (v_event - array['sequence','kind','observedAt','departureAt','departureId',
    'durationMs','signals','recovered','clockAnomaly','warning'])
    || '{"id":"a0330000-0000-4000-8000-000000000091","evictedCount":6}'::jsonb;
begin
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.recover(%L,repeat(''b'',64))',
    jsonb_build_array(v_event)),'42501'),'active bearer cannot substitute for a recovery grant');
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.recover(%L)',
    jsonb_build_array(v_event || '{"attemptId":"a0330000-0000-4000-8000-000000000999"}'::jsonb)),
    '42501'),'late batch cannot cross attempts');
  perform pg_temp.assert_monitoring(pg_temp.reject_monitoring(format('select pg_temp.recover(%L)',
    jsonb_build_array(v_event || jsonb_build_object('observedAt',now()+interval '1 millisecond'))),
    'PT400'),'post-end observations cannot be recovered');
  perform pg_temp.assert_monitoring(pg_temp.recover(jsonb_build_array(v_event))->'acceptedIds'=jsonb_build_array(v_event->'id'),
    'late observation is accepted at the effective end boundary');
  perform pg_temp.assert_monitoring(pg_temp.recover(jsonb_build_array(v_event,
    pg_temp.observation('a0330000-0000-4000-8000-000000000081',1)))->'acceptedIds'=
    '["a0330000-0000-4000-8000-000000000084","a0330000-0000-4000-8000-000000000081"]'::jsonb,
    'late retries and previously committed active events are deduplicated');
  perform pg_temp.assert_monitoring(pg_temp.recover('[]', overflow => v_report)->'acceptedOverflow' =
    jsonb_build_object('id',v_report->>'id','evictedCount',6),'late overflow-only batch is acknowledged');
  perform pg_temp.assert_monitoring(pg_temp.recover('[]', overflow => v_report || '{"evictedCount":5}'::jsonb)
    ->'acceptedOverflow'->>'evictedCount' = '5','late retry acknowledges the older snapshot without regressing it');
end $$;
reset role;
select pg_temp.assert_monitoring((select count(*)=4 and count(*) filter (where received_after_end)=1
  from private.monitoring_observations where monitoring_session_id='a0330000-0000-4000-8000-000000000052'),
  'late receipt is separate and an active record keeps its original receipt');
select pg_temp.assert_monitoring((select count(*)=1 and sum(evicted_count)=6 and bool_and(received_after_end)
  from private.monitoring_queue_overflow where monitoring_session_id='a0330000-0000-4000-8000-000000000052'),
  'late overflow preserves a single cumulative count and records the late receipt');
select pg_temp.assert_monitoring((select count(*)=3 from private.monitoring_transport_gaps
  where monitoring_session_id='a0330000-0000-4000-8000-000000000052'),'recovery does not add or remove transport gaps');
select pg_temp.assert_monitoring((select a.state='timed_out' and a.deadline_at=now() and m.state='ended'
    and m.last_contact_at=now()-interval '20 seconds' and f.answers='{"q1":true}'::jsonb
  from public.attempts a join public.monitoring_sessions m on m.attempt_id=a.id
    join private.final_answers f on f.attempt_id=a.id where a.id='a0330000-0000-4000-8000-000000000051'),
  'late recovery never updates contact, timing, completion or final answers');

delete from public.class_memberships where class_id='a0330000-0000-4000-8000-000000000011'
  and student_id='a0330000-0000-4000-8000-000000000002';
set local role service_role;
select pg_temp.assert_monitoring(pg_temp.reject_monitoring(
  $q$select pg_temp.recover(jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000084',4)))$q$,
  '42501'),'recovery grant does not outlive class enrollment');
reset role;
insert into public.class_memberships(class_id,student_id) values
  ('a0330000-0000-4000-8000-000000000011','a0330000-0000-4000-8000-000000000002');

update private.monitoring_recovery_grants set issued_at=now()-interval '16 minutes', expires_at=now()-interval '1 minute'
  where id='a0330000-0000-4000-8000-000000000099';
set local role service_role;
select pg_temp.assert_monitoring(pg_temp.reject_monitoring(
  $q$select pg_temp.recover(jsonb_build_array(pg_temp.observation('a0330000-0000-4000-8000-000000000084',4)))$q$,
  '42501'),'expired grant cannot upload');
reset role;
update public.attempts set started_at=now()-interval '25 hours', deadline_at=now()-interval '23 hours 59 minutes',
  ended_at=now()-interval '23 hours 59 minutes' where id='a0330000-0000-4000-8000-000000000051';
update public.monitoring_sessions set started_at=now()-interval '25 hours', ended_at=now()-interval '23 hours 59 minutes'
  where id='a0330000-0000-4000-8000-000000000052';
set local role authenticated;
select pg_temp.assert_monitoring((pg_temp.register_recovery()->>'expiresAt')::timestamptz=now()+interval '1 minute',
  'new grant expires at the recovery cutoff when less than 15 minutes remain');
reset role;
update public.attempts set started_at=now()-interval '25 hours', deadline_at=now()-interval '24 hours',
  ended_at=now()-interval '24 hours' where id='a0330000-0000-4000-8000-000000000051';
update public.monitoring_sessions set started_at=now()-interval '25 hours', ended_at=now()-interval '24 hours'
  where id='a0330000-0000-4000-8000-000000000052';
set local role authenticated;
select pg_temp.assert_monitoring(pg_temp.reject_monitoring('select pg_temp.register_recovery()','42501'),'24-hour cutoff denies registration');
reset role;
select 'PASS: monitoring ingestion, overflow, gaps, renewal and after-end recovery' as result;
rollback;
