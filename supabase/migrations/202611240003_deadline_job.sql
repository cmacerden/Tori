-- Runs the bounded reconciliation every minute. The RPC stays owner-only, so
-- the schedule is the only caller and no secret leaves the database.
create extension if not exists pg_cron;
do $$
begin
  if not exists (select 1 from cron.job where jobname = 'tori-reconcile-deadlines') then
    perform cron.schedule('tori-reconcile-deadlines', '* * * * *', 'select public.reconcile_deadlines(100)');
  end if;
end
$$;
