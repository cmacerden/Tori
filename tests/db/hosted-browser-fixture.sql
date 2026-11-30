-- Stage 3 hosted browser-check fixture. Run ONCE in the hosted Supabase SQL Editor
-- after 202611190007. Unlike tests/db/pairing.sql this COMMITS synthetic rows so a
-- real signed-in Chrome session can pair against them. Clean up with
-- tests/db/hosted-browser-cleanup.sql when the check is finished.
--
-- Prerequisite: create two confirmed auth users in Dashboard > Authentication > Users
-- (no invitation, known test password) with these emails:
--   p03-hosted-teacher@example.com
--   p03-hosted-student@example.com
-- Do NOT use real accounts. No service-role key is needed to run this file.
begin;

do $$
declare
  v_teacher uuid;
  v_student uuid;
begin
  select id into v_teacher from auth.users where lower(email) = 'p03-hosted-teacher@example.com';
  select id into v_student from auth.users where lower(email) = 'p03-hosted-student@example.com';
  if v_teacher is null or v_student is null then
    raise exception 'Missing synthetic auth users. Create both Dashboard users first (docs/hosted-pairing-check.md).';
  end if;

  insert into public.profiles(id, role, display_name) values
    (v_teacher, 'teacher', 'Synthetic hosted pairing teacher'),
    (v_student, 'student', 'Synthetic hosted pairing student');

  insert into public.classes(id, teacher_id, name) values
    ('a0410000-0000-4000-8000-000000000011', v_teacher, 'Synthetic hosted pairing class');

  insert into public.class_memberships(class_id, student_id) values
    ('a0410000-0000-4000-8000-000000000011', v_student);

  insert into public.activities(id, class_id, title, state, revision) values
    ('a0410000-0000-4000-8000-000000000021', 'a0410000-0000-4000-8000-000000000011',
     'Synthetic hosted pairing quiz', 'draft', 1);

  insert into public.quiz_versions(id, activity_id, revision, public_snapshot) values
    ('a0410000-0000-4000-8000-000000000031', 'a0410000-0000-4000-8000-000000000021', 1,
    '{"title":"Synthetic hosted pairing quiz","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":20,"attemptLimit":1,"sections":[{"id":"s1","heading":"Basics","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}'::jsonb);

  update public.activities
     set published_version_id = 'a0410000-0000-4000-8000-000000000031', state = 'published'
   where id = 'a0410000-0000-4000-8000-000000000021';
end $$;

commit;

-- Use these two values in the browser setup URL.
select id as class_id, name from public.classes where id = 'a0410000-0000-4000-8000-000000000011';
select id as activity_id, state from public.activities where id = 'a0410000-0000-4000-8000-000000000021';

-- Stop here. After pairing in Chrome, run hosted-browser-verify.sql separately.
