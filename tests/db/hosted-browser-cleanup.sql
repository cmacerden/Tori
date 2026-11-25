-- Undo tests/db/hosted-browser-fixture.sql and any browser-created pairing data.
-- Run in the hosted Supabase SQL Editor after the check. Verify the two emails
-- printed first are the synthetic ones before committing: this deletes those users.
begin;

select id as deleting_teacher, email from auth.users where lower(email) = 'p03-hosted-teacher@example.com';
select id as deleting_student, email from auth.users where lower(email) = 'p03-hosted-student@example.com';

delete from private.pairing_challenges
 where student_id = (select id from auth.users where lower(email) = 'p03-hosted-student@example.com');
delete from private.monitoring_credentials
 where student_id = (select id from auth.users where lower(email) = 'p03-hosted-student@example.com');
delete from private.extension_readiness
 where student_id = (select id from auth.users where lower(email) = 'p03-hosted-student@example.com');
delete from public.attempts
 where student_id = (select id from auth.users where lower(email) = 'p03-hosted-student@example.com');
delete from public.class_memberships where class_id = 'a0410000-0000-4000-8000-000000000011';
delete from public.quiz_versions where activity_id = 'a0410000-0000-4000-8000-000000000021';
delete from public.activities where id = 'a0410000-0000-4000-8000-000000000021';
delete from public.classes where id = 'a0410000-0000-4000-8000-000000000011';
delete from public.profiles
 where id in (select id from auth.users
              where lower(email) in ('p03-hosted-teacher@example.com','p03-hosted-student@example.com'));
delete from auth.users
 where lower(email) in ('p03-hosted-teacher@example.com','p03-hosted-student@example.com');

commit;

select count(*) as remaining_synthetic_users from auth.users
 where lower(email) in ('p03-hosted-teacher@example.com','p03-hosted-student@example.com');
