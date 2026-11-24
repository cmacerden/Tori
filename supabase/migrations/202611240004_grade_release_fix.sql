-- Reconciles PL/pgSQL parameter/column shadowing in the Task 5 adjustment RPCs.
-- Apply once to projects where 202611190006_grading_release.sql succeeded but
-- confirm_held_points/adjust_grade reported SQLSTATE 42702.
begin;
create or replace function public.confirm_held_points(target_attempt uuid, target_question text, earned bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; grade_row public.question_grades; server_now timestamptz;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  if confirm_held_points.earned is null or confirm_held_points.earned < 0 then
    raise exception 'Invalid points' using errcode = '22023'; end if;
  select * into grade_row from public.question_grades where attempt_id = target_attempt and question_id = target_question for update;
  if not found or grade_row.status <> 'pending' then raise exception 'Grade unavailable' using errcode = '55000'; end if;
  if confirm_held_points.earned > grade_row.possible then raise exception 'Points exceed possible' using errcode = '22023'; end if;
  server_now := clock_timestamp();
  update public.question_grades set status = 'final', earned = confirm_held_points.earned, held_confirmed = true,
    released = false, adjusted_by = auth.uid(), adjusted_at = server_now
    where attempt_id = target_attempt and question_id = target_question;
  delete from public.grade_releases where attempt_id = target_attempt;
  return jsonb_build_object('attemptId', target_attempt, 'questionId', target_question, 'earned', confirm_held_points.earned);
end $$;

create or replace function public.adjust_grade(target_attempt uuid, target_question text, earned bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare attempt_row public.attempts; target_class uuid; grade_row public.question_grades; server_now timestamptz;
begin
  if not public.is_verified() then raise exception 'Verified account required' using errcode = '42501'; end if;
  select class_id into target_class from public.attempts where id = target_attempt;
  if target_class is null then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  select * into attempt_row from public.attempts where id = target_attempt for update;
  if not found then raise exception 'Attempt unavailable' using errcode = '42501'; end if;
  if adjust_grade.earned is null or adjust_grade.earned < 0 then
    raise exception 'Invalid points' using errcode = '22023'; end if;
  select * into grade_row from public.question_grades where attempt_id = target_attempt and question_id = target_question for update;
  if not found or grade_row.status <> 'final' then raise exception 'Grade unavailable' using errcode = '55000'; end if;
  if adjust_grade.earned > grade_row.possible then raise exception 'Points exceed possible' using errcode = '22023'; end if;
  server_now := clock_timestamp();
  update public.question_grades set earned = adjust_grade.earned, released = false,
    adjusted_by = auth.uid(), adjusted_at = server_now
    where attempt_id = target_attempt and question_id = target_question;
  delete from public.grade_releases where attempt_id = target_attempt;
  return jsonb_build_object('attemptId', target_attempt, 'questionId', target_question, 'earned', adjust_grade.earned);
end $$;
commit;
