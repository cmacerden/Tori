-- Run AFTER starting tests/hosted/pairing-concurrency.mjs in another terminal.
-- The probe signs in first, then waits for this seed. This COMMITS ten synthetic
-- readiness/credential pairs for the existing synthetic student/activity only.
-- It never reads or prints secret keys; credentials have random hashes, not usable
-- bearer tokens. Run tests/db/hosted-browser-cleanup.sql after all checks.
begin;
do $$
declare v_student uuid;
        v_now timestamptz;
begin
  select p.id into v_student
  from public.profiles p join auth.users u on u.id = p.id
  where lower(u.email) = 'p03-hosted-student@example.com' and p.role = 'student';
  if v_student is null or not exists (
    select 1 from public.class_memberships m
    where m.student_id = v_student and m.class_id = 'a0410000-0000-4000-8000-000000000011'
  ) or not exists (
    select 1 from public.activities a where a.id = 'a0410000-0000-4000-8000-000000000021'
      and a.class_id = 'a0410000-0000-4000-8000-000000000011' and a.state = 'published'
  ) then raise exception 'Synthetic hosted pairing fixture is missing'; end if;
  if exists (
    select 1 from public.attempts a where a.student_id = v_student
      and a.activity_id = 'a0410000-0000-4000-8000-000000000021'
  ) then raise exception 'Synthetic activity already has an attempt; do not reseed'; end if;
  if exists (
    select 1 from private.extension_readiness r where r.id::text like 'a0420000-0000-4000-8000-0000000000%'
  ) then raise exception 'Concurrency readiness already seeded; do not reseed'; end if;

  v_now := clock_timestamp();
  insert into private.extension_readiness(id, student_id, activity_id, issued_at, last_contact_at, expires_at)
  select ('a0420000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
    v_student, 'a0410000-0000-4000-8000-000000000021', v_now,
    v_now, v_now + interval '60 seconds'
  from generate_series(1,10) i;

  insert into private.monitoring_credentials(readiness_id, student_id, activity_id,
    token_hash, extension_id, issued_at, expires_at)
  select ('a0420000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid,
    v_student, 'a0410000-0000-4000-8000-000000000021',
    encode(extensions.digest(gen_random_uuid()::text, 'sha256'), 'hex'),
    'micnaegjnmkjgfgfamcnbhiakoibppba', v_now, v_now + interval '60 seconds'
  from generate_series(1,10) i;
end $$;
commit;
select 'Concurrency seed committed; the waiting HTTP probe will start ten requests.' as result;
