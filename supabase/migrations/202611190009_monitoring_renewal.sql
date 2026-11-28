-- Renew only an already valid, active monitoring capability.
begin;

alter function public.contact_monitoring_connection(uuid,text,text,integer,text) set schema private;
revoke all on function private.contact_monitoring_connection(uuid,text,text,integer,text)
  from public, anon, authenticated, service_role;

create function public.contact_monitoring_connection(
  connection uuid, credential text, target_extension text, protocol_version integer, extension_version text
) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_contact jsonb;
  v_now timestamptz;
  v_expiry timestamptz;
begin
  -- The original transaction authenticates and holds the credential and attempt/session locks.
  v_contact := private.contact_monitoring_connection(connection, credential, target_extension, protocol_version, extension_version);
  if v_contact->>'state' = 'active' then
    v_now := clock_timestamp();
    if (v_contact->>'expiresAt')::timestamptz <= v_now + interval '60 seconds' then
      update private.monitoring_credentials set expires_at = v_now + interval '15 minutes'
        where id = connection and expires_at > v_now
        returning expires_at into v_expiry;
      if found then v_contact := v_contact || jsonb_build_object('expiresAt', v_expiry); end if;
    end if;
  end if;
  return v_contact;
end $$;

revoke all on function public.contact_monitoring_connection(uuid,text,text,integer,text) from public, anon, authenticated;
grant execute on function public.contact_monitoring_connection(uuid,text,text,integer,text) to service_role;
commit;
