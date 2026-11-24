-- Run only after 202611190004 on the selected development project.
-- Synthetic fixtures are rolled back, including readiness records.
begin;
create function pg_temp.assert_attempt(ok boolean, description text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',description; end if; end $$;
create function pg_temp.reject_attempt(statement text, expected_state text) returns boolean language plpgsql as $$
begin execute statement; return false;
exception when others then
  if sqlstate <> expected_state then raise exception 'Expected %, got %: %',expected_state,sqlstate,sqlerrm; end if;
  return true;
end $$;
insert into auth.users(id,email,email_confirmed_at) values
('a0210000-0000-4000-8000-000000000001','p02-start-teacher@example.invalid',now()),
('a0210000-0000-4000-8000-000000000002','p02-start-student@example.invalid',now()),
('a0210000-0000-4000-8000-000000000003','p02-start-other@example.invalid',now());
insert into public.profiles(id,role,display_name) values
('a0210000-0000-4000-8000-000000000001','teacher','Synthetic start teacher'),
('a0210000-0000-4000-8000-000000000002','student','Synthetic start student'),
('a0210000-0000-4000-8000-000000000003','student','Synthetic other student');
insert into public.classes(id,teacher_id,name) values('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000001','Synthetic attempt class');
insert into public.class_memberships(class_id,student_id) values('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000002');
insert into public.activities(id,class_id,title,state,revision) values('a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000011','Synthetic quiz','draft',1);
insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values
('a0210000-0000-4000-8000-000000000031','a0210000-0000-4000-8000-000000000021',1,
'{"title":"Synthetic quiz","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":20,"attemptLimit":1,"sections":[{"id":"s1","heading":"Basics","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}');
update public.activities set published_version_id = 'a0210000-0000-4000-8000-000000000031', state = 'published' where id = 'a0210000-0000-4000-8000-000000000021';
insert into private.extension_readiness(id,student_id,activity_id,issued_at,last_contact_at,expires_at) values
('a0210000-0000-4000-8000-000000000041','a0210000-0000-4000-8000-000000000002','a0210000-0000-4000-8000-000000000021',now(),now(),now()+interval '60 seconds'),
('a0210000-0000-4000-8000-000000000042','a0210000-0000-4000-8000-000000000002','a0210000-0000-4000-8000-000000000021',now()-interval '40 seconds',now()-interval '30 seconds',now()+interval '20 seconds'),
('a0210000-0000-4000-8000-000000000043','a0210000-0000-4000-8000-000000000002','a0210000-0000-4000-8000-000000000021',now(),now(),now()+interval '60 seconds');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0210000-0000-4000-8000-000000000003',true);
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$select public.start_quiz_attempt('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000041')$q$,'42501'),'other student cannot start');
select set_config('request.jwt.claim.sub','a0210000-0000-4000-8000-000000000001',true);
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$select public.start_quiz_attempt('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000041')$q$,'42501'),'teacher cannot start');
select set_config('request.jwt.claim.sub','a0210000-0000-4000-8000-000000000002',true);
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$select public.start_quiz_attempt('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000042')$q$,'42501'),'stale contact fails');
select pg_temp.assert_attempt((public.start_quiz_attempt('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000041')->>'resumed')::boolean = false,'first start reserves');
select pg_temp.assert_attempt((select count(*) = 1 and min(deadline_at-started_at) = interval '20 minutes' from public.attempts),'server grants full duration');
select pg_temp.assert_attempt((select count(*) = 0 from public.activities where id = 'a0210000-0000-4000-8000-000000000021'),'student cannot read authoring row');
reset role;
select pg_temp.assert_attempt((select first_started_at is not null from public.activities where id = 'a0210000-0000-4000-8000-000000000021'),'first start freezes publication');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0210000-0000-4000-8000-000000000002',true);
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$select public.start_quiz_attempt('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000041')$q$,'42501'),'readiness cannot replay');
select pg_temp.assert_attempt((public.start_quiz_attempt('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000043')->>'resumed')::boolean,'new readiness resumes same attempt');
select pg_temp.assert_attempt((select count(*) = 1 from public.attempts),'resume did not consume second attempt');
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$select public.remove_class_student('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000002')$q$,'42501'),'student cannot remove class member');
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$update public.attempts set state = 'submitted'$q$,'42501'),'student cannot forge attempt state');
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$select * from private.extension_readiness$q$,'42501'),'student cannot read readiness');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0210000-0000-4000-8000-000000000001',true);
select pg_temp.assert_attempt(pg_temp.reject_attempt($q$select public.remove_class_student('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000002')$q$,'55000'),'teacher cannot remove active student');
select public.close_quiz('a0210000-0000-4000-8000-000000000021',1);
reset role;
insert into private.extension_readiness(id,student_id,activity_id,issued_at,last_contact_at,expires_at) values
('a0210000-0000-4000-8000-000000000044','a0210000-0000-4000-8000-000000000002','a0210000-0000-4000-8000-000000000021',now(),now(),now()+interval '60 seconds');
set local role authenticated;
select set_config('request.jwt.claim.sub','a0210000-0000-4000-8000-000000000002',true);
select pg_temp.assert_attempt((public.start_quiz_attempt('a0210000-0000-4000-8000-000000000011','a0210000-0000-4000-8000-000000000021','a0210000-0000-4000-8000-000000000044')->>'resumed')::boolean,'closed activity still resumes');
reset role;
rollback;
