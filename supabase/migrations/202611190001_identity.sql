create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create type public.account_role as enum ('student', 'teacher');
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.account_role not null,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
create function public.is_verified() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) $$;
revoke all on function public.is_verified() from public, anon;
grant execute on function public.is_verified() to authenticated;
create policy own_profile on public.profiles for select to authenticated
using (id = auth.uid() and public.is_verified());
create function public.setup_profile(selected_role public.account_role, selected_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare existing_role public.account_role;
begin
  if not public.is_verified() then raise exception 'Verified login required' using errcode = '42501'; end if;
  if selected_role is null or selected_name is null or char_length(btrim(selected_name)) not between 1 and 120 then
    raise exception 'Invalid profile' using errcode = '22023';
  end if;
  insert into public.profiles(id, role, display_name) values(auth.uid(), selected_role, btrim(selected_name))
  on conflict (id) do nothing;
  select role into existing_role from public.profiles where id = auth.uid() for update;
  if existing_role <> selected_role then raise exception 'Role is already assigned' using errcode = '42501'; end if;
end $$;
revoke all on function public.setup_profile(public.account_role, text) from public, anon;
grant execute on function public.setup_profile(public.account_role, text) to authenticated;