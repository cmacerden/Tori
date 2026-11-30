-- Synthetic hosted recovery test: run once, immediately after fresh Chrome pairing/contact.
-- This COMMITS one test attempt. Never print the capability or run against real students.
begin;
set local statement_timeout = '15s';

create temporary table recovery_test_binding on commit drop as
select r.id as readiness_id, r.student_id
from private.extension_readiness r
join private.monitoring_credentials c on c.readiness_id = r.id
join auth.users u on u.id = r.student_id
join public.profiles p on p.id = u.id
join public.classes cl on cl.id = 'a0410000-0000-4000-8000-000000000011'
join auth.users teacher on teacher.id = cl.teacher_id
join public.activities a on a.id = r.activity_id and a.class_id = cl.id
where lower(u.email) = 'p03-hosted-student@example.com'
  and lower(teacher.email) = 'p03-hosted-teacher@example.com'
  and p.role = 'student' and u.email_confirmed_at is not null
  and a.id = 'a0410000-0000-4000-8000-000000000021'
  and c.student_id = r.student_id and c.activity_id = r.activity_id
  and c.extension_id = 'micnaegjnmkjgfgfamcnbhiakoibppba'
  and r.consumed_at is null and c.revoked_at is null
  and r.expires_at > clock_timestamp() and c.expires_at > clock_timestamp()
  and r.last_contact_at > clock_timestamp() - interval '20 seconds'
order by r.issued_at desc, r.id limit 1;

do $$
begin
  if (select count(*) from recovery_test_binding) <> 1 then
    raise exception 'Fresh synthetic browser pairing required; pair and check contact, then run within 15 seconds';
  end if;
  if exists (select 1 from public.attempts where activity_id = 'a0410000-0000-4000-8000-000000000021') then
    raise exception 'Synthetic activity already has an attempt; stop and inspect';
  end if;
  perform set_config('request.jwt.claim.sub', (select student_id::text from recovery_test_binding), true);
end $$;
grant select on recovery_test_binding to authenticated;
set local role authenticated;
do $$
declare result jsonb;
begin
  result := public.start_quiz_attempt('a0410000-0000-4000-8000-000000000011',
    'a0410000-0000-4000-8000-000000000021', (select readiness_id from recovery_test_binding));
  if (result->>'resumed')::boolean is distinct from false then
    raise exception 'Expected a new synthetic attempt';
  end if;
end $$;
reset role;
commit;
select 'PASS: synthetic recovery attempt started' as result;
