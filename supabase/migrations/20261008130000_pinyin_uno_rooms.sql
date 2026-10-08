-- Pinyin UNO online rooms. Client access is intentionally denied by default:
-- the uno-room Edge Function is the only API that reads complete game state.

create table if not exists public.uno_rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z2-9]{6}$'),
  host_player_id uuid,
  status text not null default 'waiting' check (status in ('waiting', 'playing', 'finished', 'expired')),
  max_players smallint not null check (max_players between 2 and 4),
  settings jsonb not null default '{}'::jsonb,
  public_state jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null default (now() + interval '2 hours'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.uno_players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.uno_rooms(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  seat smallint not null check (seat between 0 and 3),
  is_host boolean not null default false,
  is_connected boolean not null default true,
  joined_at timestamptz not null default now(),
  unique (room_id, seat)
);

alter table public.uno_rooms
  drop constraint if exists uno_rooms_host_player_id_fkey;
alter table public.uno_rooms
  add constraint uno_rooms_host_player_id_fkey
  foreign key (host_player_id) references public.uno_players(id) on delete set null;

create table if not exists public.uno_game_state (
  room_id uuid primary key references public.uno_rooms(id) on delete cascade,
  deck jsonb not null default '[]'::jsonb,
  discard jsonb not null default '[]'::jsonb,
  current_player_id uuid references public.uno_players(id) on delete set null,
  direction smallint not null default 1 check (direction in (-1, 1)),
  version integer not null default 0,
  updated_at timestamptz not null default now()
);

-- This table is never exposed through a browser-facing select policy.
create table if not exists public.uno_hands (
  room_id uuid not null references public.uno_rooms(id) on delete cascade,
  player_id uuid not null references public.uno_players(id) on delete cascade,
  cards jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (room_id, player_id)
);

create schema if not exists private;
create table if not exists private.uno_player_sessions (
  player_id uuid primary key references public.uno_players(id) on delete cascade,
  session_token uuid not null unique default gen_random_uuid(),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists uno_rooms_expires_at_idx on public.uno_rooms(expires_at);
create index if not exists uno_players_room_id_idx on public.uno_players(room_id);
create index if not exists uno_hands_room_id_idx on public.uno_hands(room_id);

alter table public.uno_rooms enable row level security;
alter table public.uno_players enable row level security;
alter table public.uno_game_state enable row level security;
alter table public.uno_hands enable row level security;

revoke all on table public.uno_rooms, public.uno_players, public.uno_game_state, public.uno_hands from anon, authenticated;
revoke all on table private.uno_player_sessions from anon, authenticated;

create or replace function private.touch_uno_room()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists uno_rooms_updated_at on public.uno_rooms;
create trigger uno_rooms_updated_at
before update on public.uno_rooms
for each row execute procedure private.touch_uno_room();

drop trigger if exists uno_game_state_updated_at on public.uno_game_state;
create trigger uno_game_state_updated_at
before update on public.uno_game_state
for each row execute procedure private.touch_uno_room();

-- Automatic cleanup is invoked by the Edge Function before room reads/writes.
create or replace function private.expire_uno_rooms()
returns void
language sql
security definer
set search_path = public, private
as $$
  update public.uno_rooms
  set status = 'expired'
  where status in ('waiting', 'playing') and expires_at <= now();
$$;

revoke all on function private.expire_uno_rooms() from public;
