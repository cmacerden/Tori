-- Read-only checkpoint for this session's synthetic offline retry. Run whole as postgres.
begin read only;
with target as (
  select a.id, a.state, m.id as session_id, m.state as monitoring_state,
    (select answer from public.answers where attempt_id = a.id and question_id = 'q1') as saved_q1,
    f.answers->'q1' as submitted_q1,
    (select count(*) from private.recovered_drafts where attempt_id = a.id) as recovered_drafts,
    (select bool_or(answers->'q1' = 'false'::jsonb)
      from private.recovered_drafts where attempt_id = a.id) as recovered_false
  from public.attempts a
  join public.monitoring_sessions m on m.attempt_id = a.id
  left join private.final_answers f on f.attempt_id = a.id
  where a.id = '69e4aec1-a782-49c5-bcc2-75ff056d9acd'
    and a.class_id = '335930ae-abfa-45e6-94eb-76125265a4c1'
), checks as (
  select count(*) = 1 and coalesce(bool_and(
    state = 'timed_out' and monitoring_state = 'ended'
    and saved_q1 = 'true'::jsonb and submitted_q1 = 'true'::jsonb
    and recovered_drafts = 1 and recovered_false
  ), false) as preserved from target
), active as (
  select count(*) as attempts from public.attempts
  where class_id = '335930ae-abfa-45e6-94eb-76125265a4c1' and state = 'in_progress'
)
select
  case when checks.preserved and active.attempts = 0
    then 'PASS: timed submission preserved; offline draft recovered separately; no active test attempts'
    else 'FAIL: inspect this synthetic checkpoint before cleanup' end as result,
  (select state from target) as attempt_state,
  (select saved_q1 from target) as saved_q1,
  (select submitted_q1 from target) as submitted_q1,
  (select recovered_drafts from target) as recovered_drafts,
  (select recovered_false from target) as recovered_false,
  active.attempts as active_test_attempts,
  (select count(*) from private.monitoring_observations
    where monitoring_session_id = (select session_id from target)) as stored_observations,
  (select count(*) from private.monitoring_observations
    where monitoring_session_id = (select session_id from target)
      and received_after_end) as received_after_end
from checks cross join active;
rollback;
