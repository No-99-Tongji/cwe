-- The service function uses this opaque token to identify a guest. It is never
-- exposed through client table access because uno_players has RLS with no policy.
alter table public.uno_players
  add column if not exists session_token uuid not null default gen_random_uuid() unique;

create index if not exists uno_players_session_token_idx on public.uno_players(session_token);
