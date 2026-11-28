create table if not exists cwe.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  page_path text not null check (char_length(page_path) between 1 and 240),
  issue text not null check (char_length(issue) between 1 and 4000),
  requested_change text check (char_length(requested_change) <= 4000),
  requested_addition text check (char_length(requested_addition) <= 4000),
  requested_removal text check (char_length(requested_removal) <= 4000),
  status cwe.feedback_status not null default 'pending',
  admin_note text check (char_length(admin_note) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
create index if not exists feedback_user_created_index on cwe.feedback(user_id, created_at desc);
create index if not exists feedback_status_created_index on cwe.feedback(status, created_at desc);

create table if not exists cwe.feedback_attachments (
  id uuid primary key default gen_random_uuid(),
  feedback_id uuid not null references cwe.feedback(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique check (object_path ~ '^feedback/[0-9a-f-]+/[0-9a-f-]+\\.(png|jpg|webp)$'),
  mime_type text not null check (mime_type in ('image/png', 'image/jpeg', 'image/webp')),
  byte_size integer not null check (byte_size > 0 and byte_size <= 5242880),
  created_at timestamptz not null default now()
);
create index if not exists feedback_attachments_feedback_index on cwe.feedback_attachments(feedback_id);

alter table cwe.feedback enable row level security;
alter table cwe.feedback_attachments enable row level security;

create or replace function cwe.create_feedback_with_attachments(
  p_user_id uuid,
  p_page_path text,
  p_issue text,
  p_requested_change text,
  p_requested_addition text,
  p_requested_removal text,
  p_attachments jsonb default '[]'::jsonb
) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_feedback_id uuid;
  v_attachment jsonb;
begin
  insert into cwe.feedback(user_id, page_path, issue, requested_change, requested_addition, requested_removal)
  values (p_user_id, p_page_path, p_issue, nullif(p_requested_change, ''), nullif(p_requested_addition, ''), nullif(p_requested_removal, ''))
  returning id into v_feedback_id;
  for v_attachment in select value from jsonb_array_elements(coalesce(p_attachments, '[]'::jsonb)) loop
    insert into cwe.feedback_attachments(feedback_id, user_id, object_path, mime_type, byte_size)
    values (v_feedback_id, p_user_id, v_attachment ->> 'object_path', v_attachment ->> 'mime_type', (v_attachment ->> 'byte_size')::integer);
  end loop;
  return v_feedback_id;
end;
$$;

revoke all on cwe.feedback, cwe.feedback_attachments from public, anon, authenticated;
revoke all on function cwe.create_feedback_with_attachments(uuid, text, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function cwe.create_feedback_with_attachments(uuid, text, text, text, text, text, jsonb) to service_role;
