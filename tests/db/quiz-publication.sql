-- Hosted-safe verification: synthetic fixtures, one transaction, always ROLLBACK.
-- Run the whole file in the Tori development project's SQL Editor.
begin;
create function pg_temp.assert_quiz(ok boolean, description text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAILED: %',description; end if; end $$;
create function pg_temp.quiz_rejects(statement text, expected_state text) returns boolean language plpgsql as $$
begin
  execute statement;
  return false;
exception when others then
  if sqlstate <> expected_state then raise exception 'Expected %, got %: %',expected_state,sqlstate,sqlerrm; end if;
  return true;
end $$;
select pg_temp.assert_quiz(not private.quiz_text(to_jsonb(E'\t\n'::text),10000),'tabs and newlines are blank');
select pg_temp.assert_quiz(not private.quiz_text(to_jsonb(U&'\00A0\FEFF'::text),10000),'Unicode trim matches application');
select pg_temp.assert_quiz(not private.quiz_text(to_jsonb(repeat(U&'\+01F600',5001)),10000),'UTF-16 length enforced');
insert into auth.users(id,email,email_confirmed_at) values
('a0200000-0000-4000-8000-000000000001','p02-teacher-a@example.invalid',now()),
('a0200000-0000-4000-8000-000000000002','p02-teacher-b@example.invalid',now()),
('a0200000-0000-4000-8000-000000000003','p02-student@example.invalid',now()),
('a0200000-0000-4000-8000-000000000004','p02-unverified@example.invalid',null);
insert into public.profiles(id,role,display_name) values
('a0200000-0000-4000-8000-000000000001','teacher','Synthetic teacher A'),
('a0200000-0000-4000-8000-000000000002','teacher','Synthetic teacher B'),
('a0200000-0000-4000-8000-000000000003','student','Synthetic student'),
('a0200000-0000-4000-8000-000000000004','teacher','Synthetic unverified');
insert into public.classes(id,teacher_id,name) values
('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000001','Synthetic P02 A'),
('a0200000-0000-4000-8000-000000000012','a0200000-0000-4000-8000-000000000002','Synthetic P02 B');
insert into public.class_memberships(class_id,student_id) values('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000003');
create temp table quiz_fixture(pub jsonb, secret jsonb, draft jsonb, copied uuid);
insert into quiz_fixture values (
'{"title":"Mixed quiz","theme":"#3b5ccc","targetItemCount":8,"actualItemCount":6,"durationMinutes":20,"attemptLimit":2,"sections":[{"id":"s1","heading":"Six types","items":[
{"question":{"id":"q1","type":"choice","prompt":"Choose","options":[{"id":"a","label":"Apple"},{"id":"b","label":"Banana"}]},"points":125},
{"question":{"id":"q2","type":"boolean","prompt":"True?"},"points":100},
{"question":{"id":"q3","type":"short","prompt":"Name"},"points":200},
{"question":{"id":"q4","type":"long","prompt":"Explain"},"points":300},
{"question":{"id":"q5","type":"blanks","prompt":"Fill","blanks":["b1","b2"]},"points":100},
{"question":{"id":"q6","type":"matching","prompt":"Match","left":[{"id":"l1","label":"A"},{"id":"l2","label":"B"}],"right":[{"id":"r2","label":"Two"},{"id":"r1","label":"One"}]},"points":0}
]}]}',
'{"answerKeys":[
{"questionId":"q1","key":{"type":"choice","points":125,"correct":"b"}},
{"questionId":"q2","key":{"type":"boolean","points":100,"correct":false}},
{"questionId":"q3","key":{"type":"short","points":200,"accepted":["private-answer"]}},
{"questionId":"q4","key":{"type":"long","points":300,"held":true}},
{"questionId":"q5","key":{"type":"blanks","points":100,"accepted":[["private-answer"],["wall"]]}},
{"questionId":"q6","key":{"type":"matching","points":100,"ungraded":true,"pairs":{"l1":"r1","l2":"r2"}}}
]}',
'{"count":"1","title":"Unfinished","q0.type":"short","q0.answers":"private-answer"}',null);
grant all on quiz_fixture to authenticated;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0200000-0000-4000-8000-000000000001',true);
select pg_temp.assert_quiz((public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',0,draft)->>'revision')::integer = 1,'incomplete draft saves') from quiz_fixture;
select pg_temp.assert_quiz(public.read_quiz_draft('a0200000-0000-4000-8000-000000000021')->>'q0.answers' = 'private-answer','owner reloads private fields');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',0,'{"count":"1"}')$q$,'PT409'),'stale write fails');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',1,draft,jsonb_set(pub,'{sections,0,items,0,question,correct}','"b"'),secret) from quiz_fixture$q$,'22023'),'public key injection fails');
select pg_temp.assert_quiz((select revision = 1 and published_version_id is null from public.activities where id = 'a0200000-0000-4000-8000-000000000021'),'failed publication rolls back draft and revision');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',1,draft,pub,jsonb_set(secret,'{answerKeys,0,key,correct}','"missing"')) from quiz_fixture$q$,'22023'),'invalid choice reference fails');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',1,draft,pub,jsonb_set(secret,'{answerKeys,5,key,pairs,l2}','"r1"')) from quiz_fixture$q$,'22023'),'duplicate matching target fails');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',1,draft,jsonb_set(pub,'{sections,0,items,0,question,options,1,label}','"Apple"'),secret) from quiz_fixture$q$,'22023'),'indistinguishable choice labels fail');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',1,draft,pub,jsonb_set(secret,'{answerKeys,2,key,accepted}',jsonb_build_array(E'\t\n'))) from quiz_fixture$q$,'22023'),'whitespace-only answer rejects');
select pg_temp.assert_quiz((select revision = 1 from public.activities where id = 'a0200000-0000-4000-8000-000000000021'),'invalid text publication rolls back');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',1,draft,jsonb_set(pub,'{sections,0,items,1,points}','0'),secret) from quiz_fixture$q$,'22023'),'forged public points fail');
select pg_temp.assert_quiz((public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',1,draft,pub,secret)->>'revision')::integer = 2,'six types publish atomically') from quiz_fixture;
select pg_temp.assert_quiz((select count(*) = 1 and bool_and(public_snapshot::text !~ 'private-answer|correct|answerKeys|accepted') from public.quiz_versions),'public snapshot contains no key fields');
select pg_temp.assert_quiz(pg_temp.quiz_rejects('select * from private.quiz_version_keys','42501'),'even owner cannot read private table');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$update public.activities set first_started_at = null$q$,'42501'),'client cannot clear freeze marker');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$update public.quiz_versions set public_snapshot = '{}'$q$,'42501'),'versions have no client writes');
select pg_temp.assert_quiz((public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',2,draft,jsonb_set(pub,'{title}','"Republished"'),secret)->>'revision')::integer = 3,'republish before first start') from quiz_fixture;
select pg_temp.assert_quiz((select count(*) = 2 from public.quiz_versions),'old snapshots preserved');
select pg_temp.assert_quiz((select public_snapshot->>'title' = 'Mixed quiz' from public.quiz_versions where revision = 2),'old version unchanged');
select set_config('request.jwt.claim.sub','a0200000-0000-4000-8000-000000000002',true);
select pg_temp.assert_quiz((select count(*) = 0 from public.activities),'other teacher sees no activities');
select pg_temp.assert_quiz((select count(*) = 0 from public.quiz_versions),'other teacher sees no versions');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.read_quiz_draft('a0200000-0000-4000-8000-000000000021')$q$,'42501'),'other teacher cannot read draft');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.copy_quiz('a0200000-0000-4000-8000-000000000021')$q$,'42501'),'other teacher cannot copy');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.close_quiz('a0200000-0000-4000-8000-000000000021',3)$q$,'42501'),'other teacher cannot close');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000012','a0200000-0000-4000-8000-000000000021',3,'{"count":"1"}')$q$,'42501'),'cannot reparent another teacher quiz');
select set_config('request.jwt.claim.sub','a0200000-0000-4000-8000-000000000003',true);
select pg_temp.assert_quiz((select count(*) = 0 from public.quiz_versions),'enrolled student cannot fetch pre-exam questions');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.read_quiz_draft('a0200000-0000-4000-8000-000000000021')$q$,'42501'),'student cannot read keys through draft');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000031',0,'{"count":"1"}')$q$,'42501'),'student cannot author');
select set_config('request.jwt.claim.sub','a0200000-0000-4000-8000-000000000004',true);
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000031',0,'{"count":"1"}')$q$,'42501'),'unverified teacher cannot write');
reset role;
update public.activities set first_started_at = now() where id = 'a0200000-0000-4000-8000-000000000021';
set local role authenticated;
select set_config('request.jwt.claim.sub','a0200000-0000-4000-8000-000000000001',true);
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',3,'{"count":"1"}')$q$,'55000'),'post-start draft edit fails');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.write_quiz('a0200000-0000-4000-8000-000000000011','a0200000-0000-4000-8000-000000000021',3,draft,pub,secret) from quiz_fixture$q$,'55000'),'post-start republish fails');
update quiz_fixture set copied = public.copy_quiz('a0200000-0000-4000-8000-000000000021');
select pg_temp.assert_quiz((select count(*) = 1 from public.activities a, quiz_fixture f where a.id = f.copied and a.state = 'draft' and a.first_started_at is null and a.published_version_id is null and a.revision = 1),'copy creates unfrozen draft');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.close_quiz('a0200000-0000-4000-8000-000000000021',2)$q$,'PT409'),'stale closure fails');
select public.close_quiz('a0200000-0000-4000-8000-000000000021',3);
select public.close_quiz('a0200000-0000-4000-8000-000000000021',3);
select pg_temp.assert_quiz((select state = 'closed' and revision = 4 and published_version_id is not null and first_started_at is not null from public.activities where id = 'a0200000-0000-4000-8000-000000000021'),'closure idempotent and preserves publication');
reset role;
set local role anon;
select pg_temp.assert_quiz(pg_temp.quiz_rejects('select * from public.quiz_versions','42501'),'anonymous cannot read snapshots');
select pg_temp.assert_quiz(pg_temp.quiz_rejects($q$select public.copy_quiz('a0200000-0000-4000-8000-000000000021')$q$,'42501'),'anonymous cannot invoke mutation');
reset role;
select 'PASS: quiz publication, rollback, isolation, freeze, copy and closure' as result;
rollback;
