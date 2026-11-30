-- Run whole file after 202611290001 on the selected development project. Everything rolls back.
begin;
create function pg_temp.assert_player(ok boolean, description text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %', description; end if; end $$;
create function pg_temp.reject_player(statement text, expected_state text) returns boolean language plpgsql as $$
begin execute statement; return false;
exception when others then
  if sqlstate <> expected_state then raise exception 'Expected %, got %: %', expected_state, sqlstate, sqlerrm; end if;
  return true;
end $$;
insert into auth.users(id,email,email_confirmed_at) values
('a0440000-0000-4000-8000-000000000001','player-teacher@example.invalid',now()),
('a0440000-0000-4000-8000-000000000002','player-student@example.invalid',now()),
('a0440000-0000-4000-8000-000000000003','player-peer@example.invalid',now()),
('a0440000-0000-4000-8000-000000000004','player-outsider@example.invalid',now()),
('a0440000-0000-4000-8000-000000000005','player-unverified@example.invalid',null);
insert into public.profiles(id,role,display_name)
select id, case when id = 'a0440000-0000-4000-8000-000000000001' then 'teacher' else 'student' end::public.account_role,
  'Synthetic player fixture' from auth.users where id in (
    'a0440000-0000-4000-8000-000000000001','a0440000-0000-4000-8000-000000000002',
    'a0440000-0000-4000-8000-000000000003','a0440000-0000-4000-8000-000000000004','a0440000-0000-4000-8000-000000000005');
insert into public.classes(id,teacher_id,name) values
('a0440000-0000-4000-8000-000000000011','a0440000-0000-4000-8000-000000000001','Synthetic player class');
insert into public.class_memberships(class_id,student_id) values
('a0440000-0000-4000-8000-000000000011','a0440000-0000-4000-8000-000000000002'),
('a0440000-0000-4000-8000-000000000011','a0440000-0000-4000-8000-000000000003'),
('a0440000-0000-4000-8000-000000000011','a0440000-0000-4000-8000-000000000005');
insert into public.activities(id,class_id,title) values
('a0440000-0000-4000-8000-000000000021','a0440000-0000-4000-8000-000000000011','Published'),
('a0440000-0000-4000-8000-000000000022','a0440000-0000-4000-8000-000000000011','Draft');
insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values
('a0440000-0000-4000-8000-000000000031','a0440000-0000-4000-8000-000000000021',1,
'{"title":"Six types","theme":"#985f5c","targetItemCount":6,"actualItemCount":6,"durationMinutes":20,"attemptLimit":2,"sections":[{"id":"s1","heading":"Basics","items":[
{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100},
{"question":{"id":"q2","type":"choice","prompt":"Choose","options":[{"id":"o1","label":"One"},{"id":"o2","label":"Two"}]},"points":100},
{"question":{"id":"q3","type":"short","prompt":"Short"},"points":100},
{"question":{"id":"q4","type":"long","prompt":"Long"},"points":100},
{"question":{"id":"q5","type":"blanks","prompt":"Fill","blanks":["b1","b2"]},"points":100},
{"question":{"id":"q6","type":"matching","prompt":"Match","left":[{"id":"l1","label":"A"},{"id":"l2","label":"B"}],"right":[{"id":"r1","label":"One"},{"id":"r2","label":"Two"}]},"points":100}
]}]}');
update public.activities set state = 'published', published_version_id = 'a0440000-0000-4000-8000-000000000031'
where id = 'a0440000-0000-4000-8000-000000000021';
insert into public.attempts(id,class_id,activity_id,student_id,version_id,attempt_number,started_at,deadline_at) values
('a0440000-0000-4000-8000-000000000051','a0440000-0000-4000-8000-000000000011','a0440000-0000-4000-8000-000000000021',
'a0440000-0000-4000-8000-000000000002','a0440000-0000-4000-8000-000000000031',1,now()-interval '1 minute',now()+interval '19 minutes');
insert into public.monitoring_sessions(id,attempt_id,started_at,last_contact_at) values
('a0440000-0000-4000-8000-000000000052','a0440000-0000-4000-8000-000000000051',now()-interval '1 minute',now()-interval '45 seconds');

create function pg_temp.player_read() returns jsonb language sql as $$
  select public.read_student_attempt('a0440000-0000-4000-8000-000000000051');
$$;
create function pg_temp.player_save(revision integer, answers jsonb) returns jsonb language sql as $$
  select public.save_answers('a0440000-0000-4000-8000-000000000051',revision,answers);
$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0440000-0000-4000-8000-000000000002',true);
select pg_temp.assert_player(jsonb_array_length(public.list_student_quizzes('a0440000-0000-4000-8000-000000000011')) = 1,'draft excluded');
select pg_temp.assert_player((public.list_student_quizzes('a0440000-0000-4000-8000-000000000011')->0->>'attemptsUsed')::int = 1,'attempt count scoped');
select pg_temp.assert_player(pg_temp.player_read()->>'revision' = '0' and pg_temp.player_read()->>'state' = 'in_progress','read own attempt');
select pg_temp.assert_player(not (pg_temp.player_read() ?| array['answerKeys','grades','privateSnapshot']),'no keys or grades');
select pg_temp.assert_player((pg_temp.player_save(0,'{"q1":true,"q2":"o1","q3":"short","q4":"long","q5":{"b1":"a","b2":"b"},"q6":{"l1":"r1","l2":"r2"}}')->>'revision')::int = 1,'all six types and multiple matching rows save');
select pg_temp.assert_player(pg_temp.player_save(0,pg_temp.player_read()->'answers')->>'revision' = '1','lost ack exact retry');
select pg_temp.assert_player(pg_temp.reject_player($q$select pg_temp.player_save(0,'{"q1":false}')$q$,'PT409'),'stale changed save rejected');
select pg_temp.assert_player(pg_temp.player_save(1,'{}')->>'revision' = '2','empty save increments');
select pg_temp.assert_player(pg_temp.player_read()->>'revision' = '2' and pg_temp.player_read()->'answers' = '{}'::jsonb,'empty save revision survives reload');
select pg_temp.assert_player(pg_temp.reject_player($q$select pg_temp.player_save(1,'{"q1":false}')$q$,'PT409'),'empty save prevents stale overwrite');
select pg_temp.assert_player(pg_temp.player_save(2,'{"q1":true}')->>'revision' = '3','save after clearing');

select set_config('request.jwt.claim.sub','a0440000-0000-4000-8000-000000000003',true);
select pg_temp.assert_player(pg_temp.reject_player('select pg_temp.player_read()','42501'),'enrolled peer cannot read another attempt');
select pg_temp.assert_player(pg_temp.reject_player($q$select pg_temp.player_save(3,'{}')$q$,'42501'),'peer cannot save');
select pg_temp.assert_player(public.list_student_quizzes('a0440000-0000-4000-8000-000000000011')->0->>'attemptsUsed' = '0','peer gets own allowance');
select set_config('request.jwt.claim.sub','a0440000-0000-4000-8000-000000000001',true);
select pg_temp.assert_player(pg_temp.reject_player('select pg_temp.player_read()','42501'),'teacher cannot use student read projection');
select set_config('request.jwt.claim.sub','a0440000-0000-4000-8000-000000000004',true);
select pg_temp.assert_player(pg_temp.reject_player($q$select public.list_student_quizzes('a0440000-0000-4000-8000-000000000011')$q$,'42501'),'outsider cannot list');
select set_config('request.jwt.claim.sub','a0440000-0000-4000-8000-000000000005',true);
select pg_temp.assert_player(pg_temp.reject_player('select pg_temp.player_read()','42501'),'unverified denied');
reset role;
delete from public.class_memberships where class_id = 'a0440000-0000-4000-8000-000000000011' and student_id = 'a0440000-0000-4000-8000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','a0440000-0000-4000-8000-000000000002',true);
select pg_temp.assert_player(pg_temp.reject_player('select pg_temp.player_read()','42501'),'removed member cannot read');
select pg_temp.assert_player(pg_temp.reject_player($q$select pg_temp.player_save(3,'{}')$q$,'42501'),'removed member cannot save');
reset role;
insert into public.class_memberships(class_id,student_id) values ('a0440000-0000-4000-8000-000000000011','a0440000-0000-4000-8000-000000000002');
update public.activities set state = 'closed' where id = 'a0440000-0000-4000-8000-000000000021';
update public.attempts set deadline_at = started_at + interval '1 millisecond' where id = 'a0440000-0000-4000-8000-000000000051';
set local role authenticated;
select set_config('request.jwt.claim.sub','a0440000-0000-4000-8000-000000000002',true);
select pg_temp.assert_player(jsonb_array_length(public.list_student_quizzes('a0440000-0000-4000-8000-000000000011')) = 1,'closed attempted activity remains visible');
select pg_temp.assert_player(pg_temp.reject_player($q$select pg_temp.player_save(3,'{"unknown":true}')$q$,'22023'),'late drafts still validated');
select pg_temp.assert_player(pg_temp.player_save(3,'{"q1":false}')->>'late' = 'true','late draft separate');
select pg_temp.assert_player(pg_temp.player_save(3,'{"q1":false}')->>'late' = 'true','late retry accepted');
select pg_temp.assert_player(pg_temp.player_read()->>'state' = 'timed_out','read reconciles deadline without job');
select pg_temp.assert_player(pg_temp.player_read()->'answers'->>'q1' = 'true','late draft cannot replace saved answer');
reset role;
select pg_temp.assert_player((select count(*) = 1 from private.recovered_drafts where attempt_id = 'a0440000-0000-4000-8000-000000000051'),'late retry deduplicated');
select pg_temp.assert_player((select answers->>'q1' = 'true' from private.final_answers where attempt_id = 'a0440000-0000-4000-8000-000000000051'),'final answers preserved');
select pg_temp.assert_player(not has_function_privilege('anon','public.read_student_attempt(uuid)','execute'),'anon read ACL denied');
select pg_temp.assert_player(not has_function_privilege('anon','public.list_student_quizzes(uuid)','execute'),'anon list ACL denied');
select 'PASS: quiz player projection, isolation, save revisions and late drafts' as result;
rollback;
