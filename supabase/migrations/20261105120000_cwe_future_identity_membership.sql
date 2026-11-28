-- Deferred schema only. This migration deliberately does not enable public
-- registration, OTP delivery, activation-code redemption, or entitlements.
create table if not exists cwe.identity_migrations (
  id uuid primary key default gen_random_uuid(),
  tester_user_id uuid not null unique references auth.users(id) on delete cascade,
  member_user_id uuid unique references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists cwe.activation_codes (
  id uuid primary key default gen_random_uuid(),
  code_digest text not null unique check (code_digest ~ '^[a-f0-9]{64}$'),
  duration_days integer not null check (duration_days in (7, 30, 90, 365)),
  status text not null default 'disabled' check (status in ('disabled', 'available', 'redeeming', 'redeemed', 'revoked')),
  redeemed_by uuid references auth.users(id),
  redeemed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint activation_codes_single_redemption unique nulls not distinct (id, redeemed_by)
);

create table if not exists cwe.membership_entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  activation_code_id uuid unique references cwe.activation_codes(id),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  created_at timestamptz not null default now()
);

alter table cwe.identity_migrations enable row level security;
alter table cwe.activation_codes enable row level security;
alter table cwe.membership_entitlements enable row level security;
revoke all on cwe.identity_migrations, cwe.activation_codes, cwe.membership_entitlements from public, anon, authenticated;
