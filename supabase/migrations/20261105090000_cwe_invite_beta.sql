create extension if not exists pgcrypto;
create schema if not exists cwe;

do $$ begin
  create type cwe.invite_status as enum ('available', 'redeeming', 'redeemed', 'expired', 'revoked');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type cwe.tester_status as enum ('active', 'suspended', 'expired', 'revoked');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type cwe.admin_role as enum ('OWNER', 'MANAGER');
exception when duplicate_object then null;
end $$;
do $$ begin
  create type cwe.feedback_status as enum ('pending', 'in_progress', 'fixed', 'wont_fix');
exception when duplicate_object then null;
end $$;

create table if not exists cwe.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 60),
  account_kind text not null check (account_kind in ('tester', 'administrator', 'member')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists cwe.system_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into cwe.system_settings(key, value)
values ('beta', '{"auth_mode":"invite_only","max_testers":20}'::jsonb)
on conflict (key) do nothing;

create table if not exists cwe.admin_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role cwe.admin_role not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id)
);

create table if not exists cwe.invite_codes (
  id uuid primary key default gen_random_uuid(),
  code_digest text not null unique check (code_digest ~ '^[a-f0-9]{64}$'),
  display_prefix text not null check (char_length(display_prefix) between 4 and 16),
  status cwe.invite_status not null default 'available',
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  claim_nonce uuid,
  claim_expires_at timestamptz,
  redeemed_at timestamptz,
  redeemed_by uuid references auth.users(id),
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  constraint invite_codes_expiry_check check (expires_at > created_at)
);
create unique index if not exists invite_codes_redeemed_by_unique on cwe.invite_codes(redeemed_by) where redeemed_by is not null;
create index if not exists invite_codes_status_expiry_index on cwe.invite_codes(status, expires_at);

create table if not exists cwe.tester_access (
  user_id uuid primary key references auth.users(id) on delete cascade,
  invite_id uuid not null unique references cwe.invite_codes(id),
  status cwe.tester_status not null default 'active',
  first_seen_at timestamptz,
  last_seen_at timestamptz,
  expires_at timestamptz not null,
  suspended_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
create index if not exists tester_access_status_expiry_index on cwe.tester_access(status, expires_at);

create table if not exists cwe.rate_limit_windows (
  scope text not null,
  subject_hash text not null check (subject_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0),
  primary key (scope, subject_hash)
);

create table if not exists cwe.admin_audit_log (
  id bigint generated always as identity primary key,
  operator_user_id uuid references auth.users(id),
  operator_role cwe.admin_role,
  action text not null,
  target_id text,
  result text not null,
  request_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function cwe.claim_invite_code(
  p_code_digest text,
  p_claim_nonce uuid,
  p_now timestamptz default now()
) returns table(invite_id uuid, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  v_invite cwe.invite_codes%rowtype;
  v_max_testers integer;
  v_current_testers integer;
begin
  select * into v_invite
  from cwe.invite_codes
  where code_digest = p_code_digest
  for update;

  if not found then return; end if;
  if v_invite.status = 'redeeming' and v_invite.claim_expires_at <= p_now then
    update cwe.invite_codes set status = 'available', claim_nonce = null, claim_expires_at = null where id = v_invite.id;
    select * into v_invite from cwe.invite_codes where id = v_invite.id for update;
  end if;
  if v_invite.status <> 'available' or v_invite.expires_at <= p_now then return; end if;

  select coalesce((value ->> 'max_testers')::integer, 20) into v_max_testers
  from cwe.system_settings where key = 'beta' for update;
  select count(*) into v_current_testers from cwe.tester_access where status <> 'revoked';
  if v_current_testers >= v_max_testers then return; end if;

  update cwe.invite_codes
  set status = 'redeeming', claim_nonce = p_claim_nonce, claim_expires_at = p_now + interval '10 minutes'
  where id = v_invite.id and status = 'available';
  if not found then return; end if;
  return query select v_invite.id, v_invite.expires_at;
end;
$$;

create or replace function cwe.finalize_invite_code(
  p_invite_id uuid,
  p_claim_nonce uuid,
  p_user_id uuid,
  p_display_name text,
  p_now timestamptz default now()
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_invite cwe.invite_codes%rowtype;
begin
  select * into v_invite from cwe.invite_codes where id = p_invite_id for update;
  if not found or v_invite.status <> 'redeeming' or v_invite.claim_nonce <> p_claim_nonce or v_invite.claim_expires_at <= p_now then return false; end if;
  insert into cwe.profiles(user_id, display_name, account_kind) values (p_user_id, p_display_name, 'tester');
  insert into cwe.tester_access(user_id, invite_id, status, expires_at) values (p_user_id, p_invite_id, 'active', v_invite.expires_at);
  update cwe.invite_codes
  set status = 'redeemed', redeemed_by = p_user_id, redeemed_at = p_now, claim_nonce = null, claim_expires_at = null
  where id = p_invite_id;
  return true;
end;
$$;

create or replace function cwe.release_invite_claim(p_invite_id uuid, p_claim_nonce uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update cwe.invite_codes set status = 'available', claim_nonce = null, claim_expires_at = null
  where id = p_invite_id and status = 'redeeming' and claim_nonce = p_claim_nonce;
  return found;
end;
$$;

create or replace function cwe.consume_rate_limit(
  p_scope text,
  p_subject_hash text,
  p_limit integer,
  p_window_seconds integer,
  p_now timestamptz default now()
) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_row cwe.rate_limit_windows%rowtype;
begin
  if p_limit < 1 or p_window_seconds < 1 then return false; end if;
  select * into v_row from cwe.rate_limit_windows where scope = p_scope and subject_hash = p_subject_hash for update;
  if not found then
    insert into cwe.rate_limit_windows(scope, subject_hash, window_started_at, attempts) values (p_scope, p_subject_hash, p_now, 1);
    return true;
  end if;
  if v_row.window_started_at + make_interval(secs => p_window_seconds) <= p_now then
    update cwe.rate_limit_windows set window_started_at = p_now, attempts = 1 where scope = p_scope and subject_hash = p_subject_hash;
    return true;
  end if;
  if v_row.attempts >= p_limit then return false; end if;
  update cwe.rate_limit_windows set attempts = attempts + 1 where scope = p_scope and subject_hash = p_subject_hash;
  return true;
end;
$$;

create or replace function cwe.write_admin_audit(
  p_operator_user_id uuid,
  p_operator_role cwe.admin_role,
  p_action text,
  p_target_id text,
  p_result text,
  p_request_id uuid default null,
  p_metadata jsonb default '{}'::jsonb
) returns void
language sql security definer set search_path = '' as $$
  insert into cwe.admin_audit_log(operator_user_id, operator_role, action, target_id, result, request_id, metadata)
  values (p_operator_user_id, p_operator_role, p_action, p_target_id, p_result, p_request_id, coalesce(p_metadata, '{}'::jsonb));
$$;

revoke all on all tables in schema cwe from anon, authenticated;
revoke all on all functions in schema cwe from public, anon, authenticated;
grant execute on function cwe.claim_invite_code(text, uuid, timestamptz) to service_role;
grant execute on function cwe.finalize_invite_code(uuid, uuid, uuid, text, timestamptz) to service_role;
grant execute on function cwe.release_invite_claim(uuid, uuid) to service_role;
grant execute on function cwe.consume_rate_limit(text, text, integer, integer, timestamptz) to service_role;
grant execute on function cwe.write_admin_audit(uuid, cwe.admin_role, text, text, text, uuid, jsonb) to service_role;
