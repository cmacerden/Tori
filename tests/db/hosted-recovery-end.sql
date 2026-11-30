-- Synthetic hosted recovery test: commits submission of the one fixture attempt.
-- Disable the Tori extension before reconnecting, then run this entire file once.
begin;
set local statement_timeout = '15s';
create temporary table recovery_test_attempt on commit drop as
select a.id, a.student_id
from public.attempts a
join public.classes cl on cl.id = a.class_id
join auth.users student on student.id = a.student_id
join auth.users teacher on teacher.id = cl.teacher_id
where a.class_id = 'a0410000-0000-4000-8000-000000000011'
  and a.activity_id = 'a0410000-0000-4000-8000-000000000021'
  and lower(student.email) = 'p03-hosted-student@example.com'
  and lower(teacher.email) = 'p03-hosted-teacher@example.com'
  and a.state = 'in_progress';
do $$
begin
  if (select count(*) from recovery_test_attempt) <> 1 then
    raise exception 'Expected exactly one active synthetic fixture attempt; stop and inspect';
  end if;
  perform set_config('request.jwt.claim.sub', (select student_id::text from recovery_test_attempt), true);
end $$;
grant select on recovery_test_attempt to authenticated;
set local role authenticated;
do $$
declare result jsonb;
begin
  result := public.submit_attempt((select id from recovery_test_attempt), 'submit');
  if result->>'state' not in ('submitted', 'timed_out') or (result->>'monitoringEnded')::boolean is distinct from true then
    raise exception 'Synthetic attempt did not end as expected';
  end if;
end $$;
reset role;
commit;
select 'PASS: synthetic recovery attempt ended' as result;
