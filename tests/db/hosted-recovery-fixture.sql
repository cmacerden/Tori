-- One-time hosted development fixture. This commits synthetic class and quiz data.
-- Only the two named test accounts are eligible; the existing student profile is preserved.
begin;

do $$
declare
  v_teacher uuid;
  v_student uuid;
begin
  select id into strict v_teacher from auth.users
    where lower(email) = 'p03-hosted-teacher@example.com' and email_confirmed_at is not null;
  select id into strict v_student from auth.users
    where lower(email) = 'p03-hosted-student@example.com' and email_confirmed_at is not null;

  if not exists (select 1 from public.profiles where id = v_student and role = 'student')
    or exists (select 1 from public.profiles where id = v_teacher and role <> 'teacher') then
    raise exception 'Synthetic account profile mismatch';
  end if;
  if exists (select 1 from public.classes where id = 'a0410000-0000-4000-8000-000000000011')
    or exists (select 1 from public.activities where id = 'a0410000-0000-4000-8000-000000000021')
    or exists (select 1 from public.quiz_versions where id = 'a0410000-0000-4000-8000-000000000031') then
    raise exception 'Synthetic fixture IDs already in use; stop and inspect';
  end if;

  insert into public.profiles(id, role, display_name)
    values (v_teacher, 'teacher', 'Synthetic hosted recovery teacher')
    on conflict (id) do nothing;
  insert into public.classes(id, teacher_id, name)
    values ('a0410000-0000-4000-8000-000000000011', v_teacher, 'Synthetic hosted recovery class');
  insert into public.class_memberships(class_id, student_id)
    values ('a0410000-0000-4000-8000-000000000011', v_student);
  insert into public.activities(id, class_id, title, state, revision)
    values ('a0410000-0000-4000-8000-000000000021', 'a0410000-0000-4000-8000-000000000011',
      'Synthetic hosted recovery quiz', 'draft', 1);
  insert into public.quiz_versions(id, activity_id, revision, public_snapshot)
    values ('a0410000-0000-4000-8000-000000000031', 'a0410000-0000-4000-8000-000000000021', 1,
      '{"title":"Synthetic hosted recovery quiz","theme":"#123456","targetItemCount":1,"actualItemCount":1,"durationMinutes":20,"attemptLimit":1,"sections":[{"id":"s1","heading":"Basics","items":[{"question":{"id":"q1","type":"boolean","prompt":"True?"},"points":100}]}]}'::jsonb);
  update public.activities set published_version_id = 'a0410000-0000-4000-8000-000000000031', state = 'published'
    where id = 'a0410000-0000-4000-8000-000000000021';
end $$;

commit;
select 'PASS: synthetic recovery class and quiz created' as result;
