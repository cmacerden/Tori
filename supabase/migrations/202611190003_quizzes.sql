-- Drafts and keys are never exposed as table rows through the Data API.
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  kind text not null default 'quiz' check (kind = 'quiz'),
  title text not null,
  state text not null default 'draft' check (state in ('draft','published','closed')),
  revision integer not null default 1 check (revision > 0),
  published_version_id uuid,
  first_started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (state = 'draft' or published_version_id is not null)
);
create index activities_class on public.activities(class_id);
create table private.quiz_drafts (
  activity_id uuid primary key references public.activities(id) on delete cascade,
  fields jsonb not null check (jsonb_typeof(fields) = 'object' and octet_length(fields::text) <= 1000000)
);
create table public.quiz_versions (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  revision integer not null,
  public_snapshot jsonb not null,
  created_at timestamptz not null default now(),
  unique(activity_id, revision),
  unique(activity_id, id)
);
alter table public.activities add constraint activity_version_fk foreign key(id, published_version_id)
  references public.quiz_versions(activity_id, id) deferrable initially deferred;
create table private.quiz_version_keys (
  version_id uuid primary key references public.quiz_versions(id) on delete cascade,
  private_snapshot jsonb not null
);
alter table public.activities enable row level security;
alter table public.quiz_versions enable row level security;
alter table private.quiz_drafts enable row level security;
alter table private.quiz_version_keys enable row level security;
revoke all on public.activities, public.quiz_versions, private.quiz_drafts, private.quiz_version_keys from public, anon, authenticated;
grant select on public.activities, public.quiz_versions to authenticated;
create policy teacher_activities on public.activities for select to authenticated using (public.owns_class(class_id));
create policy teacher_versions on public.quiz_versions for select to authenticated using (
  exists(select 1 from public.activities a where a.id = activity_id and public.owns_class(a.class_id))
);

-- Strict validation is repeated at the database boundary: an authenticated caller
-- can invoke RPC directly without going through the Next.js parser.
create function private.quiz_shape(value jsonb, required text[], optional text[] default '{}') returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(value) = 'object' and value ?& required and
    not exists(select 1 from jsonb_object_keys(value) k where not (k = any(required || optional))), false)
$$;
create function private.quiz_text(value jsonb, maximum integer) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(value) = 'string' and char_length(btrim(value #>> '{}')) between 1 and maximum, false)
$$;
create function private.quiz_integer(value jsonb, minimum bigint, maximum bigint) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_typeof(value) = 'number' and (value #>> '{}')::numeric between minimum and maximum
    and (value #>> '{}')::numeric = trunc((value #>> '{}')::numeric), false)
$$;
create function private.quiz_ids(value jsonb, labeled boolean) returns text[]
language plpgsql immutable set search_path = '' as $$
declare entry jsonb; result text[] := '{}'; identifier text;
begin
  if jsonb_typeof(value) is distinct from 'array' or jsonb_array_length(value) not between 1 and 100 then
    raise exception 'Invalid quiz list' using errcode = '22023';
  end if;
  for entry in select * from jsonb_array_elements(value) loop
    if labeled then
      if not private.quiz_shape(entry, array['id','label']) or not private.quiz_text(entry->'label',10000) then
        raise exception 'Invalid quiz label' using errcode = '22023';
      end if;
      identifier := entry->>'id';
      if jsonb_typeof(entry->'id') is distinct from 'string' then identifier := null; end if;
    else
      identifier := entry #>> '{}';
      if jsonb_typeof(entry) is distinct from 'string' then identifier := null; end if;
    end if;
    if identifier is null or identifier !~ '^[A-Za-z0-9_-]{1,64}$' or identifier = any(result) then
      raise exception 'Invalid or duplicate quiz ID' using errcode = '22023';
    end if;
    result := array_append(result,identifier);
  end loop;
  return result;
end $$;
create function private.validate_quiz_snapshots(pub jsonb, secret jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare section jsonb; item jsonb; question jsonb; entry jsonb; answer_key jsonb; accepted jsonb; alternative jsonb;
  section_ids text[] := '{}'; question_ids text[] := '{}'; left_ids text[]; right_ids text[]; pair_values text[];
  question_type text; question_id text; total integer := 0; key_index integer := 0; point_total numeric := 0;
begin
  if octet_length(pub::text) > 1000000 or octet_length(secret::text) > 1000000 or
    not private.quiz_shape(pub,array['title','theme','targetItemCount','actualItemCount','durationMinutes','attemptLimit','sections']) or
    not private.quiz_text(pub->'title',200) or jsonb_typeof(pub->'theme') is distinct from 'string' or (pub->>'theme') !~ '^#[0-9a-fA-F]{6}$' or
    not private.quiz_integer(pub->'targetItemCount',1,500) or not private.quiz_integer(pub->'actualItemCount',1,500) or
    not private.quiz_integer(pub->'attemptLimit',1,100) or
    ((pub->'durationMinutes') <> 'null'::jsonb and not private.quiz_integer(pub->'durationMinutes',1,1440)) or
    jsonb_typeof(pub->'sections') is distinct from 'array' or jsonb_array_length(pub->'sections') not between 1 and 50 or
    not private.quiz_shape(secret,array['answerKeys']) or jsonb_typeof(secret->'answerKeys') is distinct from 'array' then
    raise exception 'Invalid publication settings' using errcode = '22023';
  end if;
  for section in select * from jsonb_array_elements(pub->'sections') loop
    if not private.quiz_shape(section,array['id','heading','items']) or not private.quiz_text(section->'heading',200) or
      jsonb_typeof(section->'id') is distinct from 'string' or (section->>'id') !~ '^[A-Za-z0-9_-]{1,64}$' or (section->>'id') = any(section_ids) or
      jsonb_typeof(section->'items') is distinct from 'array' or jsonb_array_length(section->'items') not between 1 and 500 then
      raise exception 'Invalid quiz section' using errcode = '22023';
    end if;
    section_ids := array_append(section_ids,section->>'id');
    for item in select * from jsonb_array_elements(section->'items') loop
      question := item->'question'; question_id := question->>'id'; question_type := question->>'type';
      entry := secret->'answerKeys'->key_index; answer_key := entry->'key';
      if not private.quiz_shape(item,array['question','points']) or not private.quiz_shape(entry,array['questionId','key']) or
        jsonb_typeof(question->'id') is distinct from 'string' or question_id !~ '^[A-Za-z0-9_-]{1,64}$' or question_id = any(question_ids) or
        not private.quiz_text(question->'prompt',10000) or jsonb_typeof(question->'type') is distinct from 'string' or
        question_type not in ('choice','boolean','short','long','blanks','matching') or
        entry->>'questionId' is distinct from question_id or answer_key->>'type' is distinct from question_type or
        not private.quiz_integer(answer_key->'points',0,9007199254740991) or
        (answer_key ? 'held' and jsonb_typeof(answer_key->'held') <> 'boolean') or
        (answer_key ? 'ungraded' and jsonb_typeof(answer_key->'ungraded') <> 'boolean') or
        not private.quiz_integer(item->'points',0,9007199254740991) or
        (item->>'points')::numeric <> (case when answer_key->'ungraded' = 'true'::jsonb then 0 else (answer_key->>'points')::numeric end) then
        raise exception 'Invalid question or key' using errcode = '22023';
      end if;
      if not private.quiz_shape(question,array['id','type','prompt'] || case question_type
        when 'choice' then array['options'] when 'blanks' then array['blanks'] when 'matching' then array['left','right'] else '{}'::text[] end) or
        not private.quiz_shape(answer_key,array['type','points'] || case question_type
        when 'choice' then array['correct'] when 'boolean' then array['correct'] when 'blanks' then array['accepted'] when 'matching' then array['pairs'] else '{}'::text[] end,
        array['held','ungraded'] || case when question_type = 'short' then array['manual','accepted'] else '{}'::text[] end) then
        raise exception 'Unexpected publication fields' using errcode = '22023';
      end if;
      if question_type = 'choice' then
        left_ids := private.quiz_ids(question->'options',true);
        if cardinality(left_ids) < 2 or jsonb_typeof(answer_key->'correct') is distinct from 'string' or not (answer_key->>'correct' = any(left_ids)) then
          raise exception 'Invalid choice key' using errcode = '22023'; end if;
      elsif question_type = 'boolean' then
        if jsonb_typeof(answer_key->'correct') is distinct from 'boolean' then raise exception 'Invalid boolean key' using errcode = '22023'; end if;
      elsif question_type in ('short','blanks') then
        if question_type = 'blanks' then
          left_ids := private.quiz_ids(question->'blanks',false);
          if jsonb_typeof(answer_key->'accepted') is distinct from 'array' or jsonb_array_length(answer_key->'accepted') <> cardinality(left_ids) then
            raise exception 'Invalid blank key' using errcode = '22023'; end if;
        else
          if answer_key ? 'manual' and jsonb_typeof(answer_key->'manual') <> 'boolean' then raise exception 'Invalid manual flag' using errcode = '22023'; end if;
          if answer_key->'manual' is distinct from 'true'::jsonb and
            (jsonb_typeof(answer_key->'accepted') is distinct from 'array' or jsonb_array_length(answer_key->'accepted') = 0) then
            raise exception 'Automatic text needs answers' using errcode = '22023'; end if;
        end if;
        if answer_key ? 'accepted' then
          if jsonb_typeof(answer_key->'accepted') is distinct from 'array' then raise exception 'Invalid accepted answers' using errcode = '22023'; end if;
          for accepted in select * from jsonb_array_elements(answer_key->'accepted') loop
            if question_type = 'blanks' then
              if jsonb_typeof(accepted) is distinct from 'array' or jsonb_array_length(accepted) = 0 then raise exception 'Empty blank answers' using errcode = '22023'; end if;
              for alternative in select * from jsonb_array_elements(accepted) loop
                if not private.quiz_text(alternative,10000) then raise exception 'Invalid accepted answer' using errcode = '22023'; end if;
              end loop;
            elsif not private.quiz_text(accepted,10000) then raise exception 'Invalid text answer' using errcode = '22023';
            end if;
          end loop;
        end if;
      elsif question_type = 'matching' then
        left_ids := private.quiz_ids(question->'left',true); right_ids := private.quiz_ids(question->'right',true);
        if cardinality(left_ids) <> cardinality(right_ids) or not private.quiz_shape(answer_key->'pairs',left_ids) then raise exception 'Invalid matching pairs' using errcode = '22023'; end if;
        pair_values := '{}';
        for alternative in select value from jsonb_each(answer_key->'pairs') loop
          if jsonb_typeof(alternative) is distinct from 'string' or not (alternative #>> '{}' = any(right_ids)) or alternative #>> '{}' = any(pair_values) then
            raise exception 'Invalid matching value' using errcode = '22023'; end if;
          pair_values := array_append(pair_values,alternative #>> '{}');
        end loop;
      end if;
      question_ids := array_append(question_ids,question_id); total := total + 1; key_index := key_index + 1;
      point_total := point_total + (item->>'points')::numeric;
    end loop;
  end loop;
  if total <> (pub->>'actualItemCount')::integer or total > 500 or jsonb_array_length(secret->'answerKeys') <> total or point_total > 9007199254740991 then
    raise exception 'Invalid publication totals' using errcode = '22023';
  end if;
end $$;

create function public.write_quiz(target_class uuid, target uuid, expected_revision integer, draft jsonb, pub jsonb default null, secret jsonb default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare activity public.activities; version_id uuid; publishing boolean := pub is not null;
begin
  -- Every quiz mutation locks class, then activity. Starts must use this order.
  perform 1 from public.classes where id = target_class for update;
  if not public.owns_class(target_class) or not exists(select 1 from public.profiles where id = auth.uid() and role = 'teacher') then
    raise exception 'Class unavailable' using errcode = '42501'; end if;
  if target is null or expected_revision is null or expected_revision < 0 or
    jsonb_typeof(draft) is distinct from 'object' or octet_length(draft::text) > 1000000 or
    exists(select 1 from jsonb_each(draft) where jsonb_typeof(value) <> 'string') or
    not coalesce((draft->>'count') ~ '^[0-9]{1,3}$',false) or (draft->>'count')::integer not between 1 and 500 or
    ((pub is null) <> (secret is null)) then raise exception 'Invalid draft' using errcode = '22023'; end if;
  select * into activity from public.activities where id = target for update;
  if not found then
    if expected_revision <> 0 then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
    insert into public.activities(id,class_id,title) values(target,target_class,left(coalesce(nullif(btrim(draft->>'title'),''),'Untitled quiz'),200)) returning * into activity;
  else
    if activity.class_id <> target_class then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
    if activity.revision <> expected_revision then raise exception 'Quiz changed; reload before saving' using errcode = '40001'; end if;
    if activity.first_started_at is not null then raise exception 'Quiz is frozen; copy it to make changes' using errcode = '55000'; end if;
    if activity.state = 'closed' then raise exception 'Quiz is closed; copy it to make changes' using errcode = '55000'; end if;
    update public.activities set revision = revision + 1 where id = target returning * into activity;
  end if;
  insert into private.quiz_drafts values(target,draft) on conflict(activity_id) do update set fields = excluded.fields;
  if publishing then
    perform private.validate_quiz_snapshots(pub,secret);
    insert into public.quiz_versions(activity_id,revision,public_snapshot) values(target,activity.revision,pub) returning id into version_id;
    insert into private.quiz_version_keys values(version_id,secret);
    update public.activities set published_version_id = version_id, state = 'published', title = pub->>'title' where id = target;
  else
    update public.activities set title = case when state = 'draft' then left(coalesce(nullif(btrim(draft->>'title'),''),'Untitled quiz'),200) else title end where id = target;
  end if;
  update public.activities set updated_at = now() where id = target;
  return jsonb_build_object('id',target,'revision',activity.revision,'published',publishing);
end $$;
create function public.read_quiz_draft(target uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare activity public.activities;
begin
  select * into activity from public.activities where id = target;
  if not found or not public.owns_class(activity.class_id) then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  return (select fields from private.quiz_drafts where activity_id = target);
end $$;
create function public.copy_quiz(target uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare source public.activities; result uuid := gen_random_uuid(); fields jsonb; class_id uuid;
begin
  select a.class_id into class_id from public.activities a where a.id = target;
  perform 1 from public.classes where id = class_id for update;
  select * into source from public.activities where id = target for update;
  if not found or not public.owns_class(source.class_id) then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  select d.fields into fields from private.quiz_drafts d where d.activity_id = target;
  fields := jsonb_set(fields,'{title}',to_jsonb(left(source.title || ' (copy)',200)));
  insert into public.activities(id,class_id,title) values(result,source.class_id,fields->>'title');
  insert into private.quiz_drafts values(result,fields);
  return result;
end $$;
create function public.close_quiz(target uuid, expected_revision integer) returns void
language plpgsql security definer set search_path = '' as $$
declare activity public.activities; class_id uuid;
begin
  select a.class_id into class_id from public.activities a where a.id = target;
  perform 1 from public.classes where id = class_id for update;
  select * into activity from public.activities where id = target for update;
  if not found or not public.owns_class(activity.class_id) then raise exception 'Quiz unavailable' using errcode = '42501'; end if;
  if activity.state = 'closed' then return; end if;
  if expected_revision is null or activity.revision <> expected_revision then raise exception 'Quiz changed; reload' using errcode = '40001'; end if;
  if activity.state <> 'published' then raise exception 'Publish before closing' using errcode = '55000'; end if;
  update public.activities set state = 'closed', revision = revision + 1, updated_at = now() where id = target;
  -- Activity closure does not finalize or otherwise mutate any attempt.
end $$;
revoke all on function private.quiz_shape(jsonb,text[],text[]), private.quiz_text(jsonb,integer), private.quiz_integer(jsonb,bigint,bigint), private.quiz_ids(jsonb,boolean), private.validate_quiz_snapshots(jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.write_quiz(uuid,uuid,integer,jsonb,jsonb,jsonb), public.read_quiz_draft(uuid), public.copy_quiz(uuid), public.close_quiz(uuid,integer) from public, anon;
grant execute on function public.write_quiz(uuid,uuid,integer,jsonb,jsonb,jsonb), public.read_quiz_draft(uuid), public.copy_quiz(uuid), public.close_quiz(uuid,integer) to authenticated;
