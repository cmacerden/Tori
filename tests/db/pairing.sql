-- Run the whole file after 202611190007 on the selected development project.
-- All accounts, challenges, credentials and attempts below roll back.
begin;
create function pg_temp.assert_pairing(ok boolean, description text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %', description; end if; end $$;
create function pg_temp.reject_pairing(statement text, expected_state text default '42501') returns boolean language plpgsql as $$
begin execute statement; return false;
exception when others then
  if sqlstate <> expected_state then raise exception 'Expected %, got %: %', expected_state, sqlstate, sqlerrm; end if;
  return true;
end $$;
create temporary table pairing_state (name text primary key, payload jsonb not null) on commit drop;
grant select, insert, update on pairing_state to authenticated, service_role;

insert into auth.users(id,email,email_confirmed_at) values
('a0310000-0000-4000-8000-000000000001','p03-pair-teacher@example.invalid',now()),
('a0310000-0000-4000-8000-000000000002','p03-pair-student@example.invalid',now()),
('a0310000-0000-4000-8000-000000000003','p03-pair-other@example.invalid',now()),
('a0310000-0000-4000-8000-000000000004','p03-pair-unverified@example.invalid',null);
insert into public.profiles(id,role,display_name) values
('a0310000-0000-4000-8000-000000000001','teacher','Synthetic pairing teacher'),
('a0310000-0000-4000-8000-000000000002','student','Synthetic pairing student'),
('a0310000-0000-4000-8000-000000000003','student','Synthetic other student'),
('a0310000-0000-4000-8000-000000000004','student','Synthetic unverified student');
insert into public.classes(id,teacher_id,name) values
('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000001','Synthetic pairing class');
insert into public.class_memberships(class_id,student_id) values
('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000002'),
('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000004');
insert into public.activities(id,class_id,title,state,revision) values
('a0310000-0000-4000-8000-000000000021','a0310000-0000-4000-8000-000000000011','Synthetic pairing quiz','draft',1);
insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values
('a0310000-0000-4000-8000-000000000031','a0310000-0000-4000-8000-000000000021',1,
'{"title":"Synthetic pairing quiz","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":20,"attemptLimit":1,"sections":[{"id":"s1","heading":"Basics","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}');
update public.activities set published_version_id = 'a0310000-0000-4000-8000-000000000031', state = 'published'
where id = 'a0310000-0000-4000-8000-000000000021';

set local role anon;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop')$q$),'anonymous issuer denied');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0310000-0000-4000-8000-000000000001',true);
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop')$q$),'teacher issuer denied');
select set_config('request.jwt.claim.sub','a0310000-0000-4000-8000-000000000003',true);
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop')$q$),'non-enrolled student denied');
select set_config('request.jwt.claim.sub','a0310000-0000-4000-8000-000000000004',true);
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop')$q$),'unverified student denied');
select set_config('request.jwt.claim.sub','a0310000-0000-4000-8000-000000000002',true);
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000099','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop')$q$),'wrong class denied');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','bad')$q$),'invalid extension ID denied');
insert into pairing_state values ('challenge',public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop'));
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select * from private.pairing_challenges$q$),'student cannot read challenge hashes');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select * from private.monitoring_credentials$q$),'student cannot read credentials');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(repeat('a',64),'a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0')$q$),'student cannot bypass extension endpoint');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.contact_monitoring_connection('a0310000-0000-4000-8000-000000000099',repeat('a',64),'abcdefghijklmnopabcdefghijklmnop',1,'0.1.0')$q$),'student cannot bypass contact endpoint');
reset role;

set local role service_role;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000003','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='challenge'$q$),'wrong student denied');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000099','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='challenge'$q$),'wrong activity denied');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021',repeat('a',32),1,'0.1.0') from pairing_state where name='challenge'$q$),'wrong extension denied');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',2,'0.1.0') from pairing_state where name='challenge'$q$),'wrong protocol denied');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',1,'0.0.1') from pairing_state where name='challenge'$q$),'unsupported version denied');
insert into pairing_state select 'credential',public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='challenge';
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='challenge'$q$),'challenge replay denied');
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.contact_monitoring_connection((payload->>'connectionId')::uuid,repeat('a',64),'abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='credential'$q$),'guessed credential denied');
select pg_temp.assert_pairing((select contact.result->>'state' = 'ready' and contact.result->>'expiresAt' = s.payload->>'expiresAt'
  from pairing_state s cross join lateral (select public.contact_monitoring_connection(
    (s.payload->>'connectionId')::uuid,s.payload->>'credential','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') as result) contact
  where s.name='credential'),'valid provisional contact does not extend expiry');
reset role;
select pg_temp.assert_pairing((select c.token_hash = encode(extensions.digest(s.payload->>'credential','sha256'),'hex') and c.token_hash <> s.payload->>'credential'
  from private.monitoring_credentials c join pairing_state s on c.id = (s.payload->>'connectionId')::uuid where s.name='credential'),'only credential hash stored');
insert into public.class_memberships(class_id,student_id)
  values('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000003');

set local role authenticated;
select set_config('request.jwt.claim.sub','a0310000-0000-4000-8000-000000000003',true);
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.start_quiz_attempt('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021',(payload->>'readinessId')::uuid) from pairing_state where name='credential'$q$),'another account cannot consume readiness');
select set_config('request.jwt.claim.sub','a0310000-0000-4000-8000-000000000002',true);
insert into pairing_state select 'attempt',public.start_quiz_attempt('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021',(payload->>'readinessId')::uuid) from pairing_state where name='credential';
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.start_quiz_attempt('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021',(payload->>'readinessId')::uuid) from pairing_state where name='credential'$q$),'readiness replay denied');
reset role;
select pg_temp.assert_pairing((select c.attempt_id = (a.payload->>'attemptId')::uuid and c.monitoring_session_id = (a.payload->>'monitoringSessionId')::uuid
  and c.expires_at > clock_timestamp() + interval '14 minutes'
  from private.monitoring_credentials c cross join pairing_state a where a.name='attempt' and c.student_id='a0310000-0000-4000-8000-000000000002'),'start atomically binds and extends scoped credential');
set local role service_role;
select pg_temp.assert_pairing((select public.contact_monitoring_connection((payload->>'connectionId')::uuid,payload->>'credential','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0')->>'state' = 'active' from pairing_state where name='credential'),'valid active contact');
reset role;

-- Fresh authenticated pairing resumes the same reservation and revokes the old connection.
set local role authenticated;
insert into pairing_state values ('challenge2',public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop'));
reset role;
set local role service_role;
insert into pairing_state select 'credential2',public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='challenge2';
reset role;
update private.monitoring_credentials set expires_at=issued_at+interval '1 microsecond'
  where id=(select (payload->>'connectionId')::uuid from pairing_state where name='credential2');
set local role service_role;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.contact_monitoring_connection((payload->>'connectionId')::uuid,payload->>'credential','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='credential2'$q$),'expired credential denied');
reset role;
set local role authenticated;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.start_quiz_attempt('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021',(payload->>'readinessId')::uuid) from pairing_state where name='credential2'$q$),'expired credential cannot bind');
reset role;
select pg_temp.assert_pairing((select consumed_at is null from private.extension_readiness where id=(select (payload->>'readinessId')::uuid from pairing_state where name='credential2')),'failed binding rolls back readiness consumption');
update private.monitoring_credentials set expires_at=(select (payload->>'expiresAt')::timestamptz from pairing_state where name='credential2')
  where id=(select (payload->>'connectionId')::uuid from pairing_state where name='credential2');
set local role authenticated;
select pg_temp.assert_pairing((select (public.start_quiz_attempt('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021',(payload->>'readinessId')::uuid)->>'resumed')::boolean from pairing_state where name='credential2'),'re-pair resumes');
reset role;
set local role service_role;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.contact_monitoring_connection((payload->>'connectionId')::uuid,payload->>'credential','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='credential'$q$),'old connection revoked');
reset role;
set local role authenticated;
select public.submit_attempt((payload->>'attemptId')::uuid,'submit') from pairing_state where name='attempt';
reset role;
set local role service_role;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.contact_monitoring_connection((payload->>'connectionId')::uuid,payload->>'credential','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='credential2'$q$),'ended monitoring rejects active contact');
reset role;
select pg_temp.assert_pairing((select count(*)=1 and bool_and(state='submitted') from public.attempts where student_id='a0310000-0000-4000-8000-000000000002'),'contact cannot reopen or consume another attempt');

-- Synthetic expiry and rate cases do not rely on waiting for wall-clock time.
set local role authenticated;
insert into pairing_state values ('expired',public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop'));
reset role;
update private.pairing_challenges set issued_at=now()-interval '61 seconds',expires_at=now()-interval '1 second'
  where challenge_hash=(select encode(extensions.digest(payload->>'challenge','sha256'),'hex') from pairing_state where name='expired');
set local role service_role;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.redeem_pairing_challenge(payload->>'challenge','a0310000-0000-4000-8000-000000000002','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop',1,'0.1.0') from pairing_state where name='expired'$q$),'expired challenge denied');
reset role;
delete from private.pairing_challenges where student_id='a0310000-0000-4000-8000-000000000002';
set local role authenticated;
do $$ begin
  for i in 1..5 loop
    perform public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop');
  end loop;
end $$;
select pg_temp.assert_pairing(pg_temp.reject_pairing($q$select public.issue_pairing_challenge('a0310000-0000-4000-8000-000000000011','a0310000-0000-4000-8000-000000000021','abcdefghijklmnopabcdefghijklmnop')$q$),'sixth challenge in a minute denied');
reset role;
rollback;
