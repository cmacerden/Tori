begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(5);
select ok(
  not has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
  and not has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE'),
  'RLS event trigger cannot be called through the Data API'
);
insert into auth.users(id, email, email_confirmed_at) values
('00000000-0000-0000-0000-000000000011','unverified@synthetic.test',null),
('00000000-0000-0000-0000-000000000012','teacher@synthetic.test',now()),
('00000000-0000-0000-0000-000000000013','student@synthetic.test',now());
insert into public.profiles(id,role,display_name) values
('00000000-0000-0000-0000-000000000012','teacher','Synthetic teacher'),
('00000000-0000-0000-0000-000000000013','student','Synthetic student');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000011","role":"authenticated"}',true);
select throws_ok($test$select public.setup_profile('teacher','Unverified')$test$, '42501', 'Verified login required', 'Authenticated unverified subject cannot set up a role');
reset role;
create temporary table invite_fixture(id uuid, code text, digest text);
grant select, insert on invite_fixture to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000012","role":"authenticated"}',true);
insert into invite_fixture(id,code) select class_id,invite_code from public.create_class('Synthetic class');
select matches((select code from invite_fixture), '^[A-Za-z0-9_-]{22}$', 'Database generates 128-bit URL-safe code');
reset role;
update invite_fixture f set digest = c.digest from private.class_invite_codes c where c.class_id = f.id;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000013","role":"authenticated"}',true);
select is(public.join_class((select digest from invite_fixture)), null::uuid, 'Stored digest cannot enroll');
select is(public.join_class((select code from invite_fixture)), (select id from invite_fixture), 'Plaintext generated code enrolls');
select * from finish();
rollback;
