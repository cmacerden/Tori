-- A stale application revision is HTTP 409, not a serialization failure.
-- PostgREST 14 retries custom 40001 exceptions indefinitely.
-- https://supabase.com/kb/troubleshooting/high-cpu-and-infinite-transaction-retries-when-using-custom-error-codes-in-rpc-functions-77326b
do $$
declare signature text; original text; replacement text;
begin
  foreach signature in array array['public.write_quiz(uuid,uuid,integer,jsonb,jsonb,jsonb)','public.close_quiz(uuid,integer)'] loop
    original := pg_get_functiondef(signature::regprocedure);
    replacement := replace(original,'''40001''','''PT409''');
    if replacement = original then raise exception 'Expected stale-revision error missing in %',signature; end if;
    execute replacement;
  end loop;
end $$;
