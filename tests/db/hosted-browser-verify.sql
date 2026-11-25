-- Run the WHOLE file in the hosted SQL Editor as postgres, NOT as anon/authenticated.
-- Preparation: paste this file into a new SQL tab; leave it ready to Run.
-- Then in Chrome, pair the synthetic activity again and immediately click
-- Check extension. Return here and Run within 15 seconds.
-- Readiness expires after 60 seconds and start requires contact within 20 seconds.
-- This uses the real browser-created readiness, NOT fabricated readiness.
-- All starts, resumption, submission and test capabilities below ROLL BACK.
-- Never select/log the temporary payload column: it holds synthetic capabilities.
begin;
set local statement_timeout = '15s';

create or replace function pg_temp.assert_hosted(ok boolean, label text)
returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %', label; end if; end $$;
create or replace function pg_temp.reject_hosted(statement text)
returns boolean language plpgsql as $$
begin execute statement; return false;
exception when others then
  if sqlstate <> '42501' then raise; end if;
  return true;
end $$;

create temporary table hosted_check on commit drop as
select r.id as readiness_id, c.id as connection_id, r.student_id
from private.extension_readiness r
join private.monitoring_credentials c on c.readiness_id = r.id
join auth.users u on u.id = r.student_id
where lower(u.email) = 'p03-hosted-student@example.com'
  and r.activity_id = 'a0410000-0000-4000-8000-000000000021'
  and c.activity_id = r.activity_id and c.student_id = r.student_id
  and c.extension_id = 'micnaegjnmkjgfgfamcnbhiakoibppba'
  and r.consumed_at is null and c.revoked_at is null
  and r.expires_at > clock_timestamp() and c.expires_at > clock_timestamp()
  and r.last_contact_at > clock_timestamp() - interval '20 seconds'
order by r.issued_at desc, r.id
limit 1;
select pg_temp.assert_hosted((select count(*) = 1 from hosted_check),
  'fresh browser pairing required: pair again, Check extension, then Run within 15 seconds');
select pg_temp.assert_hosted(not exists(
  select 1 from public.attempts a join hosted_check h on h.student_id = a.student_id
  where a.activity_id = 'a0410000-0000-4000-8000-000000000021'
), 'fixture must have no previous attempts');

create temporary table hosted_results(name text primary key, payload jsonb not null) on commit drop;
grant select on hosted_check to authenticated, service_role;
grant select, insert on hosted_results to authenticated, service_role;

-- Capture the subject BEFORE switching role: authenticated cannot read auth.users.
do $$ begin perform set_config('request.jwt.claim.sub',
  (select student_id::text from hosted_check), true); end $$;
set local role authenticated;
insert into hosted_results values ('start', public.start_quiz_attempt(
  'a0410000-0000-4000-8000-000000000011',
  'a0410000-0000-4000-8000-000000000021',
  (select readiness_id from hosted_check)));
select pg_temp.assert_hosted((select (payload->>'resumed')::boolean = false
  from hosted_results where name = 'start'), 'first start reserves a new attempt');
select pg_temp.assert_hosted(pg_temp.reject_hosted($q$
  select public.start_quiz_attempt(
    'a0410000-0000-4000-8000-000000000011',
    'a0410000-0000-4000-8000-000000000021',
    (select readiness_id from hosted_check))$q$), 'readiness replay denied');
reset role;

select pg_temp.assert_hosted((select
  c.attempt_id = (s.payload->>'attemptId')::uuid
  and c.monitoring_session_id = (s.payload->>'monitoringSessionId')::uuid
  and c.expires_at > clock_timestamp() + interval '14 minutes'
  and r.consumed_at is not null
from hosted_check h
join private.monitoring_credentials c on c.id = h.connection_id
join private.extension_readiness r on r.id = h.readiness_id
cross join hosted_results s where s.name = 'start'),
  'start atomically consumes readiness, binds attempt/session and extends credential');

-- Issue/redeem fresh scoped readiness using the same RPCs; do not fake SQL rows.
set local role authenticated;
insert into hosted_results values ('challenge', public.issue_pairing_challenge(
  'a0410000-0000-4000-8000-000000000011',
  'a0410000-0000-4000-8000-000000000021',
  'micnaegjnmkjgfgfamcnbhiakoibppba'));
reset role;
set local role service_role;
insert into hosted_results
select 'credential', public.redeem_pairing_challenge(
  payload->>'challenge', (select student_id from hosted_check),
  'a0410000-0000-4000-8000-000000000021',
  'micnaegjnmkjgfgfamcnbhiakoibppba', 1, '0.1.0')
from hosted_results where name = 'challenge';
reset role;

set local role authenticated;
insert into hosted_results
select 'resume', public.start_quiz_attempt(
  'a0410000-0000-4000-8000-000000000011',
  'a0410000-0000-4000-8000-000000000021',
  (payload->>'readinessId')::uuid)
from hosted_results where name = 'credential';
select pg_temp.assert_hosted((select (r.payload->>'resumed')::boolean
  and r.payload->>'attemptId' = s.payload->>'attemptId'
  and r.payload->>'monitoringSessionId' = s.payload->>'monitoringSessionId'
from hosted_results r cross join hosted_results s
where r.name = 'resume' and s.name = 'start'), 're-pair resumes the same attempt/session');
reset role;
select pg_temp.assert_hosted((select count(*) = 1
from public.attempts a join hosted_check h on h.student_id = a.student_id
where a.activity_id = 'a0410000-0000-4000-8000-000000000021'),
  'resumption does not consume a second attempt');
select pg_temp.assert_hosted((select c.revoked_at is not null
from private.monitoring_credentials c join hosted_check h on h.connection_id = c.id),
  'resumption revokes previous connection');

set local role service_role;
select pg_temp.assert_hosted((select public.contact_monitoring_connection(
  (payload->>'connectionId')::uuid, payload->>'credential',
  'micnaegjnmkjgfgfamcnbhiakoibppba', 1, '0.1.0')->>'state' = 'active'
from hosted_results where name = 'credential'), 'resumed connection has active contact');
reset role;
set local role authenticated;
do $$ begin
  perform public.submit_attempt((payload->>'attemptId')::uuid, 'submit')
  from hosted_results where name = 'start';
end $$;
reset role;
set local role service_role;
select pg_temp.assert_hosted(pg_temp.reject_hosted($q$
  select public.contact_monitoring_connection(
    (payload->>'connectionId')::uuid, payload->>'credential',
    'micnaegjnmkjgfgfamcnbhiakoibppba', 1, '0.1.0')
  from hosted_results where name = 'credential'$q$), 'ended attempt rejects contact');
reset role;

select 'PASS: start, replay denial, atomic binding, resume, revocation, active contact and ended-contact denial. All test mutations roll back.' as result;
rollback;
