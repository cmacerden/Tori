create extension if not exists pgcrypto with schema extensions;
create table private.invite_secret (
  id boolean primary key default true check (id),
  secret bytea not null check (octet_length(secret) = 32)
);
alter table private.invite_secret enable row level security;
insert into private.invite_secret values(true, extensions.gen_random_bytes(32));
create function private.invite_digest(code text) returns text
language sql stable security definer set search_path = '' as $$
  select encode(extensions.hmac(convert_to(code, 'UTF8'), secret, 'sha256'), 'hex') from private.invite_secret where id
$$;
revoke all on function private.invite_digest(text) from public, anon, authenticated;
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  teacher_id uuid not null references public.profiles(id),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  created_at timestamptz not null default now()
);
create index classes_teacher on public.classes(teacher_id);
create table public.class_memberships (
  class_id uuid not null references public.classes(id) on delete cascade,
  student_id uuid not null references public.profiles(id),
  enrolled_at timestamptz not null default now(),
  primary key(class_id, student_id)
);
create index memberships_student on public.class_memberships(student_id);
create table private.class_invite_codes (
  class_id uuid primary key references public.classes(id) on delete cascade,
  digest text unique not null check (digest ~ '^[a-f0-9]{64}$'),
  rotated_at timestamptz not null default now()
);
create table private.enrollment_rate (
  student_id uuid primary key references public.profiles(id) on delete cascade,
  window_start timestamptz not null,
  requests integer not null
);
alter table public.classes enable row level security;
alter table public.class_memberships enable row level security;
alter table private.class_invite_codes enable row level security;
alter table private.enrollment_rate enable row level security;
revoke all on public.classes, public.class_memberships from anon, authenticated;
grant select on public.classes, public.class_memberships to authenticated;
create function public.owns_class(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_verified() and exists(select 1 from public.classes where id = target and teacher_id = auth.uid())
$$;
revoke all on function public.owns_class(uuid) from public, anon;
grant execute on function public.owns_class(uuid) to authenticated;
create policy visible_class on public.classes for select to authenticated using (
  public.is_verified() and (teacher_id = auth.uid() or exists(
    select 1 from public.class_memberships m where m.class_id = id and m.student_id = auth.uid()
  ))
);
create policy visible_membership on public.class_memberships for select to authenticated using (
  public.is_verified() and (student_id = auth.uid() or public.owns_class(class_id))
);
create function public.create_class(class_name text) returns table(class_id uuid, invite_code text)
language plpgsql security definer set search_path = '' as $$
declare result uuid; generated_code text;
begin
  if not public.is_verified() or not exists(select 1 from public.profiles where id = auth.uid() and role = 'teacher') then
    raise exception 'Teacher required' using errcode = '42501';
  end if;
  insert into public.classes(teacher_id, name) values(auth.uid(), btrim(class_name)) returning id into result;
  generated_code := rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=');
  insert into private.class_invite_codes(class_id, digest) values(result, private.invite_digest(generated_code));
  return query select result, generated_code;
end $$;
create function public.edit_class(target uuid, class_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.classes where id = target for update;
  if not public.owns_class(target) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  update public.classes set name = btrim(class_name) where id = target;
end $$;
create function public.rotate_class_code(target uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare generated_code text;
begin
  perform 1 from public.classes where id = target for update;
  if not public.owns_class(target) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  generated_code := rtrim(translate(encode(extensions.gen_random_bytes(16), 'base64'), '+/', '-_'), '=');
  update private.class_invite_codes set digest = private.invite_digest(generated_code), rotated_at = now() where class_id = target;
  return generated_code;
end $$;
create function public.join_class(invite_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare target uuid; rate_count integer;
begin
  if not public.is_verified() or not exists(select 1 from public.profiles where id = auth.uid() and role = 'student') then
    raise exception 'Student required' using errcode = '42501';
  end if;
  insert into private.enrollment_rate(student_id, window_start, requests) values(auth.uid(), clock_timestamp(), 1)
  on conflict(student_id) do update set
    requests = case when private.enrollment_rate.window_start < clock_timestamp() - interval '1 minute' then 1 else private.enrollment_rate.requests + 1 end,
    window_start = case when private.enrollment_rate.window_start < clock_timestamp() - interval '1 minute' then clock_timestamp() else private.enrollment_rate.window_start end
  returning requests into rate_count;
  if rate_count > 10 then return null; end if;
  if invite_code is null or invite_code !~ '^[A-Za-z0-9_-]{22}$' then return null; end if;
  select class_id into target from private.class_invite_codes c where c.digest = private.invite_digest(invite_code);
  if target is null then return null; end if;
  perform 1 from public.classes where id = target for update;
  -- Recheck after the lock: code rotation and enrollment serialize on this class.
  if not exists(select 1 from private.class_invite_codes c where c.class_id = target and c.digest = private.invite_digest(invite_code)) then return null; end if;
  insert into public.class_memberships(class_id, student_id) values(target, auth.uid()) on conflict do nothing;
  return target;
end $$;
create function public.remove_class_student(target uuid, student uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.classes where id = target for update;
  if not public.owns_class(target) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  -- Stage 2 must add an active-attempt guard before attempts can exist.
  delete from public.class_memberships where class_id = target and student_id = student;
end $$;
create function public.class_roster(target uuid) returns table(id uuid, display_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.owns_class(target) then raise exception 'Class unavailable' using errcode = '42501'; end if;
  return query select p.id, p.display_name from public.profiles p join public.class_memberships m on m.student_id = p.id where m.class_id = target order by p.display_name;
end $$;
revoke all on function public.create_class(text), public.edit_class(uuid,text), public.rotate_class_code(uuid), public.join_class(text), public.remove_class_student(uuid,uuid), public.class_roster(uuid) from public, anon;
grant execute on function public.create_class(text), public.edit_class(uuid,text), public.rotate_class_code(uuid), public.join_class(text), public.remove_class_student(uuid,uuid), public.class_roster(uuid) to authenticated;
