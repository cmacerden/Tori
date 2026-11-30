-- Run after all grading migrations through 202611300001_teacher_recovered_drafts.sql.
-- All synthetic fixtures are rolled back.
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
  ('a0500000-0000-4000-8000-000000000001','p05-grade-teacher@example.invalid',now()),
  ('a0500000-0000-4000-8000-000000000002','p05-grade-student@example.invalid',now()),
  ('a0500000-0000-4000-8000-000000000003','p05-grade-other-teacher@example.invalid',now()),
  ('a0500000-0000-4000-8000-000000000004','p05-grade-other-student@example.invalid',now());
insert into public.profiles(id,role,display_name) values
  ('a0500000-0000-4000-8000-000000000001','teacher','Synthetic grading teacher'),
  ('a0500000-0000-4000-8000-000000000002','student','Synthetic grading student'),
  ('a0500000-0000-4000-8000-000000000003','teacher','Synthetic other grading teacher'),
  ('a0500000-0000-4000-8000-000000000004','student','Synthetic other grading student');
insert into public.classes(id,teacher_id,name) values
  ('a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000001','Synthetic grading class');
insert into public.class_memberships(class_id,student_id) values
  ('a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000002'),
  ('a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000004');
insert into public.activities(id,class_id,title,state,revision) values
  ('a0500000-0000-4000-8000-000000000021','a0500000-0000-4000-8000-000000000011','Review','draft',1),
  ('a0500000-0000-4000-8000-000000000022','a0500000-0000-4000-8000-000000000011','Bulk','draft',1);
insert into public.quiz_versions(id,activity_id,revision,public_snapshot) values
  ('a0500000-0000-4000-8000-000000000031','a0500000-0000-4000-8000-000000000021',1,
    '{"title":"Review","theme":"#123456","targetItemCount":2,"actualItemCount":2,"durationMinutes":null,"attemptLimit":3,"sections":[{"id":"s1","heading":"B","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":1000},{"question":{"id":"q2","type":"long","prompt":"Explain"},"points":900}]}]}'),
  ('a0500000-0000-4000-8000-000000000032','a0500000-0000-4000-8000-000000000022',1,
    '{"title":"Bulk","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":null,"attemptLimit":3,"sections":[{"id":"s1","heading":"B","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":1000}]}]}');
update public.activities set published_version_id = 'a0500000-0000-4000-8000-000000000031', state = 'published' where id = 'a0500000-0000-4000-8000-000000000021';
update public.activities set published_version_id = 'a0500000-0000-4000-8000-000000000032', state = 'published' where id = 'a0500000-0000-4000-8000-000000000022';
insert into private.quiz_version_keys(version_id,private_snapshot) values
  ('a0500000-0000-4000-8000-000000000031','{"answerKeys":[{"questionId":"q1","key":{"type":"boolean","points":1000,"correct":true}},{"questionId":"q2","key":{"type":"long","points":900}}]}'),
  ('a0500000-0000-4000-8000-000000000032','{"answerKeys":[{"questionId":"q1","key":{"type":"boolean","points":1000,"correct":true}}]}');
insert into public.attempts(id,class_id,activity_id,student_id,version_id,attempt_number,state,started_at,ended_at,deadline_at) values
  ('a0500000-0000-4000-8000-000000000041','a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000021','a0500000-0000-4000-8000-000000000002','a0500000-0000-4000-8000-000000000031',1,'submitted',now(),now(),null),
  ('a0500000-0000-4000-8000-000000000042','a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000021','a0500000-0000-4000-8000-000000000002','a0500000-0000-4000-8000-000000000031',2,'submitted',now(),now(),null),
  ('a0500000-0000-4000-8000-000000000043','a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000021','a0500000-0000-4000-8000-000000000004','a0500000-0000-4000-8000-000000000031',1,'in_progress',now(),null,null),
  ('a0500000-0000-4000-8000-000000000044','a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000022','a0500000-0000-4000-8000-000000000002','a0500000-0000-4000-8000-000000000032',1,'timed_out',now(),now(),now()+interval '1 minute'),
  ('a0500000-0000-4000-8000-000000000045','a0500000-0000-4000-8000-000000000011','a0500000-0000-4000-8000-000000000022','a0500000-0000-4000-8000-000000000004','a0500000-0000-4000-8000-000000000032',1,'student_stopped',now(),now(),null);
insert into private.final_answers(attempt_id,answers,finalized_at,source)
  select id,'{"q1":true,"q2":"Frozen essay"}',now(),state from public.attempts
  where id in ('a0500000-0000-4000-8000-000000000041','a0500000-0000-4000-8000-000000000042','a0500000-0000-4000-8000-000000000044');
insert into private.recovered_drafts(attempt_id,received_at,expected_revision,answers) values
  ('a0500000-0000-4000-8000-000000000041',now(),1,'{"q1":false,"q2":"Late essay"}');
insert into public.question_grades(attempt_id,question_id,status,earned,possible) values
  ('a0500000-0000-4000-8000-000000000041','q1','final',700,1000),
  ('a0500000-0000-4000-8000-000000000041','q2','pending',null,900),
  ('a0500000-0000-4000-8000-000000000042','q1','final',900,1000),
  ('a0500000-0000-4000-8000-000000000042','q2','final',0,900),
  ('a0500000-0000-4000-8000-000000000044','q1','final',600,1000);

-- Only the owning teacher can review.
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000001',true);
select pg_temp.assert_final(jsonb_array_length(public.review_grades('a0500000-0000-4000-8000-000000000021')->'attempts') = 3,'owner reviews activity attempts');
select pg_temp.assert_final((public.review_attempt('a0500000-0000-4000-8000-000000000041')->'grades'->0->>'status') = 'final','owner reviews question grades');
select pg_temp.assert_final(public.review_attempt('a0500000-0000-4000-8000-000000000041')->'answers'->>'q2' = 'Frozen essay','review uses frozen final answers');
select pg_temp.assert_final(public.review_attempt('a0500000-0000-4000-8000-000000000041')->'recoveredDrafts'->0->'answers'->>'q2' = 'Late essay','owner reviews recovered draft separately');
select pg_temp.assert_final(not (public.review_attempt('a0500000-0000-4000-8000-000000000041') ? 'answerKeys'),'review projection contains no answer keys');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.save_question_grades('a0500000-0000-4000-8000-000000000041','[{"questionId":"q1","status":"final","earned":100,"possible":100}]')$q$,'22023'),'partial grade set rejected');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.save_question_grades('a0500000-0000-4000-8000-000000000041','[{"questionId":"q1","status":"final","earned":100,"possible":100},{"questionId":"q2","status":"pending","earned":null,"possible":900}]')$q$,'22023'),'forged denominator rejected');
select pg_temp.assert_final((public.save_question_grades('a0500000-0000-4000-8000-000000000041','[{"questionId":"q1","status":"final","earned":1000,"possible":1000},{"questionId":"q2","status":"pending","earned":null,"possible":900}]')->>'inserted')::integer = 0,'grade preparation preserves existing decisions');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000003',true);
select pg_temp.assert_final(pg_temp.reject_final($q$select public.review_grades('a0500000-0000-4000-8000-000000000021')$q$,'42501'),'other teacher cannot review');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.review_attempt('a0500000-0000-4000-8000-000000000041')$q$,'42501'),'other teacher cannot read recovered drafts');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.read_grading_context('a0500000-0000-4000-8000-000000000041')$q$,'42501'),'other teacher cannot read grading context');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000002',true);
select pg_temp.assert_final(pg_temp.reject_final($q$select public.review_grades('a0500000-0000-4000-8000-000000000021')$q$,'42501'),'student cannot review');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.review_attempt('a0500000-0000-4000-8000-000000000041')$q$,'42501'),'student cannot read recovered drafts');
reset role;

-- Pending held points cannot be released until confirmed; confirmation invalidates release.
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000001',true);
select pg_temp.assert_final(pg_temp.reject_final($q$select public.release_grade('a0500000-0000-4000-8000-000000000041',false)$q$,'55000'),'pending grade blocks release');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.release_grade('a0500000-0000-4000-8000-000000000041',true)$q$,'55000'),'confirm flag cannot bypass pending grades');
select pg_temp.assert_final((public.release_grades('a0500000-0000-4000-8000-000000000021')->>'released')::integer = 1,'bulk release skips pending and active attempts');
select pg_temp.assert_final((select count(*) = 0 from public.grade_releases where attempt_id = 'a0500000-0000-4000-8000-000000000041'),'bulk release leaves pending points hidden');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.confirm_held_points('a0500000-0000-4000-8000-000000000041','q2',901,0)$q$,'22023'),'bounded adjustment rejects points above possible');
select pg_temp.assert_final((public.confirm_held_points('a0500000-0000-4000-8000-000000000041','q2',900,0)->>'earned')::integer = 900,'held points confirmed within bounds');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.confirm_held_points('a0500000-0000-4000-8000-000000000041','q2',800,0)$q$,'PT409'),'stale review cannot overwrite confirmation');
select pg_temp.assert_final((public.release_grade('a0500000-0000-4000-8000-000000000041',false)->>'released')::boolean,'finalized grade released');
select pg_temp.assert_final((select count(*) = 1 from public.grade_releases where attempt_id = 'a0500000-0000-4000-8000-000000000041'),'one release record per attempt');
select pg_temp.assert_final((public.adjust_grade('a0500000-0000-4000-8000-000000000041','q1',600,0)->>'earned')::integer = 600,'bounded manual adjustment');
select pg_temp.assert_final((select count(*) = 2 from public.grade_adjustments where attempt_id = 'a0500000-0000-4000-8000-000000000041'),'confirm and adjustment retain audit history');
select pg_temp.assert_final((select count(*) = 0 from public.grade_releases where attempt_id = 'a0500000-0000-4000-8000-000000000041'),'editing a released grade requires re-release');
select pg_temp.assert_final((select not released from public.question_grades where attempt_id = 'a0500000-0000-4000-8000-000000000041' and question_id = 'q1'),'grade edit clears released flag');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.release_grade('a0500000-0000-4000-8000-000000000043',false)$q$,'55000'),'active attempt cannot be released');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.release_grade('a0500000-0000-4000-8000-000000000045',false)$q$,'55000'),'incomplete stop cannot be released');
select pg_temp.assert_final((public.release_grades('a0500000-0000-4000-8000-000000000022')->>'released')::integer = 1,'bulk release releases only finalized attempts');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000002',true);
select pg_temp.assert_final(pg_temp.reject_final($q$select public.release_grade('a0500000-0000-4000-8000-000000000042',false)$q$,'42501'),'student cannot release grades');
select pg_temp.assert_final((select count(*) = 0 from public.question_grades where attempt_id = 'a0500000-0000-4000-8000-000000000041'),'students cannot query raw question grades');
select pg_temp.assert_final((select count(*) = 0 from public.grade_adjustments),'students cannot query review history');
select pg_temp.assert_final(pg_temp.reject_final($q$select public.read_grading_context('a0500000-0000-4000-8000-000000000041')$q$,'42501'),'students cannot query keys');
select pg_temp.assert_final((select count(*) = 2 from public.grade_releases where student_id = 'a0500000-0000-4000-8000-000000000002'),'own student reads own releases only');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000004',true);
select pg_temp.assert_final((select count(*) = 0 from public.question_grades where attempt_id = 'a0500000-0000-4000-8000-000000000041'),'other student cannot read grades');
select pg_temp.assert_final((select count(*) = 0 from public.grade_releases where attempt_id = 'a0500000-0000-4000-8000-000000000041'),'other student cannot read release');
reset role;
-- Safe projection keeps the highest released score when a lower retake is released.
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000001',true);
select public.release_grade('a0500000-0000-4000-8000-000000000041');
select public.release_grade('a0500000-0000-4000-8000-000000000042');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','a0500000-0000-4000-8000-000000000002',true);
select pg_temp.assert_final(
  (select (g->>'earned')::integer = 1500 from jsonb_array_elements(public.student_grades()->'grades') g where g->>'activityId' = 'a0500000-0000-4000-8000-000000000021'),
  'lower finalized retake does not replace highest released score');
reset role;
rollback;
