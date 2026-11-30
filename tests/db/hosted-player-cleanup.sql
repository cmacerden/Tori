-- DESTRUCTIVE: run whole, once, as postgres on the approved development project.
-- Deletes only this session's synthetic class and its dependent test data.
-- Preserves both auth accounts/profiles. Never substitute hosted-browser-cleanup.sql.
begin;
do $$
declare
  target_class constant uuid := '335930ae-abfa-45e6-94eb-76125265a4c1';
  target_student constant uuid := 'bdd9c620-01e5-453b-ac47-d7b5ca733f19';
  expected_activities constant uuid[] := array[
    'be0bbe0b-fe60-4767-8476-83d01bdf6f55',
    'b6e260c4-16e3-4112-afdf-d617bb76f1e7',
    '921480bc-d6b9-4d66-88e7-bd446d0a223b',
    '84e139fe-c4a1-443c-9f07-06b0ac6709b4'
  ]::uuid[];
  expected_attempts constant uuid[] := array[
    '8cbd4daf-498c-48ac-8ba0-95254eaa76a7',
    '6201e82d-7ab0-4bb3-bd38-1cc3d2c3e279',
    'b4b4ea57-ddfa-4926-8568-096ac17845f0',
    'b04ee584-1958-49da-85ac-62b0d622b005',
    '69e4aec1-a782-49c5-bcc2-75ff056d9acd'
  ]::uuid[];
  target_teacher uuid;
begin
  if current_user <> 'postgres' then
    raise exception 'Run this complete cleanup only as postgres on the development project';
  end if;
  select c.teacher_id into target_teacher
  from public.classes c
  join auth.users u on u.id = c.teacher_id
  join public.profiles p on p.id = c.teacher_id
  where c.id = target_class and c.name = 'Synthetic player integration 2026-11-30'
    and lower(u.email) = 'p03-hosted-teacher@example.com' and p.role = 'teacher'
  for update of c;
  if not found then raise exception 'Synthetic class/teacher guard failed; nothing deleted'; end if;
  if not exists (
    select 1 from auth.users u join public.profiles p on p.id = u.id
    where u.id = target_student and lower(u.email) = 'p03-hosted-student@example.com'
      and p.role = 'student'
  ) then raise exception 'Synthetic student guard failed; nothing deleted'; end if;

  perform 1 from public.activities where class_id = target_class order by id for update;
  perform 1 from public.attempts where class_id = target_class order by id for update;
  if (select count(*) from public.class_memberships where class_id = target_class) <> 1
    or not exists (select 1 from public.class_memberships
      where class_id = target_class and student_id = target_student) then
    raise exception 'Unexpected class members; nothing deleted';
  end if;
  if (select count(*) from public.activities where class_id = target_class) <> 4
    or (select count(*) from public.activities where class_id = target_class and id = any(expected_activities)) <> 4 then
    raise exception 'Expected exactly the four known synthetic quizzes; nothing deleted';
  end if;
  if (select count(*) from public.attempts where class_id = target_class) <> 5
    or (select count(*) from public.attempts
      where class_id = target_class and id = any(expected_attempts)
        and student_id = target_student and activity_id = any(expected_activities)
        and state <> 'in_progress' and ended_at is not null) <> 5
    or (select count(*) from public.monitoring_sessions where attempt_id = any(expected_attempts)) <> 5
    or exists (select 1 from public.monitoring_sessions
      where attempt_id = any(expected_attempts) and state <> 'ended') then
    raise exception 'Expected exactly five known ended attempts/sessions; nothing deleted';
  end if;

  delete from public.classes where id = target_class;

  if exists (select 1 from public.classes where id = target_class)
    or exists (select 1 from public.class_memberships where class_id = target_class)
    or exists (select 1 from public.activities where class_id = target_class or id = any(expected_activities))
    or exists (select 1 from public.attempts where class_id = target_class or id = any(expected_attempts))
    or exists (select 1 from public.monitoring_sessions where attempt_id = any(expected_attempts))
    or exists (select 1 from public.answers where attempt_id = any(expected_attempts))
    or exists (select 1 from private.final_answers where attempt_id = any(expected_attempts))
    or exists (select 1 from private.recovered_drafts where attempt_id = any(expected_attempts))
    or exists (select 1 from private.monitoring_recovery_grants where attempt_id = any(expected_attempts))
    or exists (select 1 from private.monitoring_credentials where activity_id = any(expected_activities))
    or (select count(*) from auth.users where id in (target_teacher, target_student)) <> 2
    or (select count(*) from public.profiles where id in (target_teacher, target_student)) <> 2 then
    raise exception 'Cleanup postcondition failed; the transaction must roll back';
  end if;
end $$;
commit;
select
  'PASS: synthetic player class removed; both auth accounts and profiles preserved' as result,
  (select count(*) from public.classes
    where id = '335930ae-abfa-45e6-94eb-76125265a4c1') as remaining_classes,
  (select count(*) from public.activities
    where class_id = '335930ae-abfa-45e6-94eb-76125265a4c1') as remaining_activities,
  (select count(*) from public.attempts
    where class_id = '335930ae-abfa-45e6-94eb-76125265a4c1') as remaining_attempts;
