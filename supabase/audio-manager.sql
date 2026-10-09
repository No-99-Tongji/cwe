-- Run once in the existing CWE Supabase project's SQL editor.
-- The bucket is private: student playback uses short-lived URLs from the site API.
insert into storage.buckets (id, name, public)
values ('cwe-pinyin-audio', 'cwe-pinyin-audio', false)
on conflict (id) do nothing;

create table if not exists public.audio_asset_versions (
  id uuid primary key default gen_random_uuid(),
  audio_key text not null,
  version integer not null,
  kind text not null check (kind in ('raw', 'processed')),
  storage_path text not null unique,
  original_filename text not null,
  size_bytes bigint not null check (size_bytes > 0),
  mime_type text not null,
  created_at timestamptz not null default now(),
  created_by text not null,
  unique (audio_key, version)
);

create table if not exists public.audio_asset_current (
  audio_key text primary key,
  category text not null,
  pinyin text not null,
  original_static_url text not null,
  current_version_id uuid references public.audio_asset_versions(id) on delete set null,
  current_storage_path text,
  updated_at timestamptz not null default now(),
  updated_by text not null
);

alter table public.audio_asset_versions enable row level security;
alter table public.audio_asset_current enable row level security;

create or replace function public.cwe_activate_audio_version(
  p_audio_key text, p_category text, p_pinyin text, p_original_static_url text,
  p_storage_path text, p_kind text, p_original_filename text, p_size_bytes bigint,
  p_mime_type text, p_updated_by text
) returns public.audio_asset_current language plpgsql security definer set search_path = public as $$
declare next_version integer; created_version public.audio_asset_versions; current_row public.audio_asset_current;
begin
  select coalesce(max(version), 0) + 1 into next_version from public.audio_asset_versions where audio_key = p_audio_key;
  insert into public.audio_asset_versions (audio_key, version, kind, storage_path, original_filename, size_bytes, mime_type, created_by)
  values (p_audio_key, next_version, p_kind, p_storage_path, p_original_filename, p_size_bytes, p_mime_type, p_updated_by)
  returning * into created_version;
  insert into public.audio_asset_current (audio_key, category, pinyin, original_static_url, current_version_id, current_storage_path, updated_at, updated_by)
  values (p_audio_key, p_category, p_pinyin, p_original_static_url, created_version.id, created_version.storage_path, now(), p_updated_by)
  on conflict (audio_key) do update set category = excluded.category, pinyin = excluded.pinyin, original_static_url = excluded.original_static_url,
    current_version_id = excluded.current_version_id, current_storage_path = excluded.current_storage_path, updated_at = now(), updated_by = excluded.updated_by
  returning * into current_row;
  return current_row;
end; $$;

create or replace function public.cwe_restore_audio_version(p_audio_key text, p_version_id uuid, p_updated_by text)
returns public.audio_asset_current language plpgsql security definer set search_path = public as $$
declare source_version public.audio_asset_versions; current_row public.audio_asset_current;
begin
  if p_version_id is null then
    update public.audio_asset_current set current_version_id = null, current_storage_path = null, updated_at = now(), updated_by = p_updated_by
    where audio_key = p_audio_key returning * into current_row;
  else
    select * into source_version from public.audio_asset_versions where id = p_version_id and audio_key = p_audio_key;
    if source_version.id is null then raise exception 'Unknown audio version'; end if;
    update public.audio_asset_current set current_version_id = source_version.id, current_storage_path = source_version.storage_path,
      updated_at = now(), updated_by = p_updated_by where audio_key = p_audio_key returning * into current_row;
  end if;
  return current_row;
end; $$;

revoke all on public.audio_asset_versions, public.audio_asset_current from anon, authenticated;
revoke all on function public.cwe_activate_audio_version(text, text, text, text, text, text, text, bigint, text, text) from public;
revoke all on function public.cwe_restore_audio_version(text, uuid, text) from public;
