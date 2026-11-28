create or replace function cwe.create_invite_codes(
  p_operator_id uuid,
  p_code_digests text[],
  p_display_prefixes text[],
  p_expires_at timestamptz
) returns table(id uuid, display_prefix text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_max_testers integer;
  v_reserved integer;
  v_requested integer;
begin
  v_requested := coalesce(array_length(p_code_digests, 1), 0);
  if v_requested < 1 or v_requested > 20 or v_requested <> coalesce(array_length(p_display_prefixes, 1), 0) or p_expires_at <= now() then
    raise exception 'invalid invite batch';
  end if;
  perform pg_advisory_xact_lock(hashtext('cwe.invite-cap'));
  select coalesce((value ->> 'max_testers')::integer, 20) into v_max_testers from cwe.system_settings where key = 'beta' for update;
  select count(*) into v_reserved from cwe.tester_access where status in ('active', 'suspended', 'expired');
  select v_reserved + count(*) into v_reserved from cwe.invite_codes where status in ('available', 'redeeming') and expires_at > now();
  if v_reserved + v_requested > v_max_testers then raise exception 'tester capacity reached'; end if;
  return query
  insert into cwe.invite_codes(code_digest, display_prefix, expires_at, created_by)
  select digest, prefix, p_expires_at, p_operator_id
  from unnest(p_code_digests, p_display_prefixes) as values(digest, prefix)
  returning invite_codes.id, invite_codes.display_prefix, invite_codes.expires_at;
end;
$$;

revoke all on function cwe.create_invite_codes(uuid, text[], text[], timestamptz) from public, anon, authenticated;
grant execute on function cwe.create_invite_codes(uuid, text[], text[], timestamptz) to service_role;
