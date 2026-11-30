-- Run only after 202611190005 on the selected development project.
-- All synthetic fixtures are rolled back, including recovered drafts.
begin;
create function pg_temp.assert_final(ok boolean, description text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',description; end if; end $$;
create function pg_temp.reject_final(statement text, expected_state text) returns boolean language plpgsql as $$
begin execute statement; return false;
exception when others then
  if sqlstate <> expected_state then raise exception 'Expected %, got %: %',expected_state,sqlstate,sqlerrm; end if;
  return true;
end $$;
insert into auth.users(id,email,email_confirmed_at) values
  ('a0300000-0000-4000-8000-000000000001','p02-final-teacher@example.invalid',now()),
  ('a0300000-0000-4000-8000-000000000002','p02-final-student@example.invalid',now()),
  ('a0300000-0000-4000-8000-000000000003','p02-final-other@example.invalid',now());
insert into public.profiles(id,role,display_name) values
  ('a0300000-0000-4000-8000-000000000001','teacher','Synthetic finalization teacher'),
  ('a0300000-0000-4000-8000-000000000002','student','Synthetic finalization student'),
  ('a0300000-0000-4000-8000-000000000003','student','Synthetic other student');
insert into public.classes(id,teacher_id,name) values('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000001','Synthetic finalization class');
insert into public.class_memberships(class_id,student_id) values
  ('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000002'),
  ('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000003');
insert into public.activities(id,class_id,title,state,revision) values
  ('a0300000-0000-4000-8000-000000000021','a0300000-0000-4000-8000-000000000011','Timed','draft',1),
  ('a0300000-0000-4000-8000-000000000022','a0300000-0000-4000-8000-000000000011','Untimed','draft',1),
  ('a0300000-0000-4000-8000-000000000023','a0300000-0000-4000-8000-000000000011','Close','draft',1),
  ('a0300000-0000-4000-8000-000000000024','a0300000-0000-4000-8000-000000000011','Late','draft',1);
insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values
  ('a0300000-0000-4000-8000-000000000031','a0300000-0000-4000-8000-000000000021',1,
    '{"title":"Timed","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":20,"attemptLimit":2,"sections":[{"id":"s1","heading":"B","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}'),
  ('a0300000-0000-4000-8000-000000000032','a0300000-0000-4000-8000-000000000022',1,
    '{"title":"Untimed","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":null,"attemptLimit":2,"sections":[{"id":"s1","heading":"B","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}'),
  ('a0300000-0000-4000-8000-000000000033','a0300000-0000-4000-8000-000000000023',1,
    '{"title":"Close","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":null,"attemptLimit":2,"sections":[{"id":"s1","heading":"B","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}'),
  ('a0300000-0000-4000-8000-000000000034','a0300000-0000-4000-8000-000000000024',1,
    '{"title":"Late","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":20,"attemptLimit":2,"sections":[{"id":"s1","heading":"B","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}');
update public.activities set published_version_id = 'a0300000-0000-4000-8000-000000000031', state = 'published' where id = 'a0300000-0000-4000-8000-000000000021';
update public.activities set published_version_id = 'a0300000-0000-4000-8000-000000000032', state = 'published' where id = 'a0300000-0000-4000-8000-000000000022';
update public.activities set published_version_id = 'a0300000-0000-4000-8000-000000000033', state = 'published' where id = 'a0300000-0000-4000-8000-000000000023';
update public.activities set published_version_id = 'a0300000-0000-4000-8000-000000000034', state = 'published' where id = 'a0300000-0000-4000-8000-000000000024';
insert into private.extension_readiness(id,student_id,activity_id,issued_at,last_contact_at,expires_at) values
  ('a0300000-0000-4000-8000-000000000041','a0300000-0000-4000-8000-000000000002','a0300000-0000-4000-8000-000000000021',now(),now(),now()+interval '60 seconds'),
  ('a0300000-0000-4000-8000-000000000045','a0300000-0000-4000-8000-000000000002','a0300000-0000-4000-8000-000000000021',now(),now(),now()+interval '60 seconds'),
  ('a0300000-0000-4000-8000-000000000042','a0300000-0000-4000-8000-000000000002','a0300000-0000-4000-8000-000000000022',now(),now(),now()+interval '60 seconds'),
  ('a0300000-0000-4000-8000-000000000043','a0300000-0000-4000-8000-000000000002','a0300000-0000-4000-8000-000000000023',now(),now(),now()+interval '60 seconds'),
  ('a0300000-0000-4000-8000-000000000046','a0300000-0000-4000-8000-000000000002','a0300000-0000-4000-8000-000000000023',now(),now(),now()+interval '60 seconds'),
  ('a0300000-0000-4000-8000-000000000044','a0300000-0000-4000-8000-000000000002','a0300000-0000-4000-8000-000000000024',now(),now(),now()+interval '60 seconds');

set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000002',true);
select public.start_quiz_attempt('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000021','a0300000-0000-4000-8000-000000000041');
select pg_temp.assert_final((select count(*) = 1 from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021'),'first attempt reserved');
select pg_temp.assert_final((public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),0,'{"q1":true}'::jsonb)->>'revision')::integer = 1,'first save increments revision');
select pg_temp.assert_final((public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),0,'{"q1":true}'::jsonb)->>'revision')::integer = 1,'exact lost-ack retry is idempotent');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),0,'{"q1":false}'::jsonb)$q$,'PT409'),'stale changed save rejected');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),1,'{"q1":"yes"}'::jsonb)$q$,'22023'),'invalid answer shape rejected');
select pg_temp.assert_final((public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),1,'{"q1":false}'::jsonb)->>'revision')::integer = 2,'second save increments revision');
select pg_temp.assert_final((public.submit_attempt((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),'submit')->>'state') = 'submitted','submit finalizes');
select pg_temp.assert_final((public.submit_attempt((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),'submit')->>'state') = 'submitted','duplicate submit is idempotent');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1),2,'{"q1":true}'::jsonb)$q$,'55000'),'save after end rejected');
reset role;
select pg_temp.assert_final((select answer = 'false'::jsonb from public.answers where attempt_id = (select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1) and question_id = 'q1'),'saved answer retained');
select pg_temp.assert_final((select answers->>'q1' = 'false' and source = 'submitted' from private.final_answers limit 1),'final answers frozen from saves');
select pg_temp.assert_final((select count(*) = 0 from public.monitoring_sessions where state = 'active' and attempt_id = (select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1)),'submit ends monitoring');

set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000002',true);
select pg_temp.assert_final((public.start_quiz_attempt('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000021','a0300000-0000-4000-8000-000000000045')->>'resumed') = 'false','second timed attempt allowed');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.submit_attempt((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' and state = 'in_progress'),'student_stop')$q$,'55000'),'timed attempt cannot be stopped');
select pg_temp.assert_final((public.start_quiz_attempt('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000022','a0300000-0000-4000-8000-000000000042')->>'resumed') = 'false','untimed attempt reserved');
select pg_temp.assert_final((public.submit_attempt((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000022'),'student_stop')->>'state') = 'student_stopped','untimed stop is incomplete');
select pg_temp.assert_final((public.start_quiz_attempt('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000023','a0300000-0000-4000-8000-000000000043')->>'resumed') = 'false','closure attempt reserved');
select pg_temp.assert_final((public.start_quiz_attempt('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000024','a0300000-0000-4000-8000-000000000044')->>'resumed') = 'false','late attempt reserved');
select pg_temp.assert_final((public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000024'),0,'{"q1":true}'::jsonb)->>'late') = 'false','pre-deadline save accepted');
reset role;
-- Past deadline must still satisfy deadline_at > started_at, so derive it from
-- started_at rather than the transaction timestamp.
update public.attempts set deadline_at = started_at + interval '1 millisecond' where activity_id = 'a0300000-0000-4000-8000-000000000024';
set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000002',true);
select pg_temp.assert_final((public.save_answers((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000024'),1,'{"q1":false}'::jsonb)->>'late') = 'true','late save reported');
reset role;
select pg_temp.assert_final((select count(*) = 1 from private.recovered_drafts where answers->>'q1' = 'false'),'late draft retained separately');
select pg_temp.assert_final((select answer = 'true'::jsonb from public.answers where attempt_id = (select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000024') and question_id = 'q1'),'late upload did not alter saved answers');
select pg_temp.assert_final((public.reconcile_deadlines(100)->>'reconciled')::integer >= 1,'deadline job reconciles elapsed attempts');
select pg_temp.assert_final((select count(*) = 1 from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000024' and state = 'timed_out'),'elapsed deadline becomes timeout');

set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000001',true);
select pg_temp.assert_final((public.teacher_close_attempt((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000023'),1)->>'state') = 'teacher_ended','teacher closes active attempt');
reset role;
select pg_temp.assert_final((select count(*) = 1 from public.monitoring_events where type = 'unclosed_session' and severity = 'critical'),'unclosed session recorded once');
select pg_temp.assert_final((select count(*) = 0 from public.monitoring_sessions where state = 'active' and attempt_id = (select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000023' and state = 'teacher_ended')),'closure ends monitoring');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000002',true);
select pg_temp.assert_final((public.start_quiz_attempt('a0300000-0000-4000-8000-000000000011','a0300000-0000-4000-8000-000000000023','a0300000-0000-4000-8000-000000000046')->>'resumed') = 'false','fresh attempt after closure');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000001',true);
select pg_temp.assert_final(pg_temp.reject_final($q$select public.teacher_close_attempt((select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000023' and state = 'in_progress'),0)$q$,'40001'),'stale closure revision rejected');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000002',true);
select pg_temp.assert_final(pg_temp.reject_final($q$select public.reconcile_deadlines(100)$q$,'42501'),'student cannot invoke deadline job');
reset role;
select pg_temp.assert_final((select count(*) = 1 from public.answers where attempt_id = (select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1)),'one answer per question');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0300000-0000-4000-8000-000000000003',true);
select pg_temp.assert_final((select count(*) = 0 from public.answers where attempt_id = (select id from public.attempts where activity_id = 'a0300000-0000-4000-8000-000000000021' order by attempt_number limit 1)),'other student cannot read saved answers');
reset role;
rollback;
