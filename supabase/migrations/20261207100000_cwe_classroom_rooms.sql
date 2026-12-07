create table if not exists public.classroom_rooms (
  code text primary key check (code ~ '^[A-Z2-9]{8}$'),
  revision integer not null check (revision > 0),
  expires_at timestamptz not null,
  state jsonb not null
);

create index if not exists classroom_rooms_expires_at_idx
  on public.classroom_rooms (expires_at);

alter table public.classroom_rooms enable row level security;
revoke all on public.classroom_rooms from public, anon, authenticated;
grant select, insert, update, delete on public.classroom_rooms to service_role;
