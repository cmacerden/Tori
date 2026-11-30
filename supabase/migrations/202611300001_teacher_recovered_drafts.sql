-- Owning teachers can compare late recovered drafts with frozen submitted answers.
begin;
create or replace function public.review_attempt(target_attempt uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare result jsonb; context jsonb;
begin
  select public.read_grading_context(target_attempt) into context;
  select jsonb_build_object('attemptId',target_attempt,
    'publicSnapshot',context->'publicSnapshot','answers',context->'answers',
    'recoveredDrafts',coalesce((
      select jsonb_agg(jsonb_build_object(
        'receivedAt',d.received_at,'expectedRevision',d.expected_revision,'answers',d.answers
      ) order by d.received_at,d.id)
      from private.recovered_drafts d where d.attempt_id = target_attempt
    ),'[]'::jsonb),
    'grades',coalesce(jsonb_agg(jsonb_build_object(
      'questionId',q.question_id,'status',q.status,'earned',q.earned,'possible',q.possible,
      'released',q.released,'heldConfirmed',q.held_confirmed,'revision',q.revision
    ) order by q.question_id),'[]'::jsonb),
    'released',exists(select 1 from public.grade_releases r where r.attempt_id = target_attempt))
  into result from public.question_grades q where q.attempt_id = target_attempt;
  return result;
end $$;
revoke all on function public.review_attempt(uuid) from public,anon;
grant execute on function public.review_attempt(uuid) to authenticated;
commit;
