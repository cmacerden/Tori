-- Match JavaScript trim/UTF-16 length and reject indistinguishable option labels.
create or replace function private.quiz_text(value jsonb, maximum integer) returns boolean
language sql immutable set search_path = '' as $$
  with cleaned as (
    select btrim(value #>> '{}', U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') as content
  )
  select coalesce(jsonb_typeof(value) = 'string' and
    char_length(content) + char_length(regexp_replace(content,U&'[\0001-\FFFF]','','g')) between 1 and maximum,false)
  from cleaned
$$;
create or replace function private.quiz_ids(value jsonb, labeled boolean) returns text[]
language plpgsql immutable set search_path = '' as $$
declare entry jsonb; result text[] := '{}'; labels text[] := '{}'; identifier text; label_text text;
begin
  if jsonb_typeof(value) is distinct from 'array' or jsonb_array_length(value) not between 1 and 100 then
    raise exception 'Invalid quiz list' using errcode = '22023';
  end if;
  for entry in select * from jsonb_array_elements(value) loop
    if labeled then
      if not private.quiz_shape(entry, array['id','label']) or not private.quiz_text(entry->'label',10000) then
        raise exception 'Invalid quiz label' using errcode = '22023';
      end if;
      label_text := btrim(regexp_replace(entry->>'label',U&'[\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF]+',' ','g'));
      if label_text = any(labels) then raise exception 'Duplicate displayed labels' using errcode = '22023'; end if;
      labels := array_append(labels,label_text);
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
revoke all on function private.quiz_text(jsonb,integer), private.quiz_ids(jsonb,boolean) from public,anon,authenticated;
