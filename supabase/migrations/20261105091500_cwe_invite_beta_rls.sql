alter table cwe.profiles enable row level security;
alter table cwe.tester_access enable row level security;
alter table cwe.admin_roles enable row level security;
alter table cwe.system_settings enable row level security;
alter table cwe.invite_codes enable row level security;
alter table cwe.rate_limit_windows enable row level security;
alter table cwe.admin_audit_log enable row level security;

create or replace function cwe.current_admin_role()
returns cwe.admin_role language sql stable security definer set search_path = '' as $$
  select role from cwe.admin_roles where user_id = auth.uid()
$$;

create or replace function cwe.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from cwe.admin_roles where user_id = auth.uid())
$$;

revoke all on function cwe.current_admin_role() from public, anon, authenticated;
revoke all on function cwe.is_admin() from public, anon, authenticated;

create policy profiles_self_read on cwe.profiles for select to authenticated using (user_id = auth.uid());
create policy tester_access_self_read on cwe.tester_access for select to authenticated using (user_id = auth.uid());
create policy admin_roles_self_read on cwe.admin_roles for select to authenticated using (user_id = auth.uid());

grant usage on schema cwe to authenticated;
grant select on cwe.profiles, cwe.tester_access, cwe.admin_roles to authenticated;

insert into storage.buckets(id, name, public)
values ('cwe-beta-feedback', 'cwe-beta-feedback', false)
on conflict (id) do update set public = false;

-- The application BFF performs upload/download authorization with service
-- credentials. These restrictive policies deny browser roles only for this
-- bucket; they do not alter access policies for any other Storage bucket.
create policy cwe_beta_feedback_block_direct_select
on storage.objects as restrictive
for select to anon, authenticated
using (bucket_id <> 'cwe-beta-feedback');

create policy cwe_beta_feedback_block_direct_insert
on storage.objects as restrictive
for insert to anon, authenticated
with check (bucket_id <> 'cwe-beta-feedback');

create policy cwe_beta_feedback_block_direct_update
on storage.objects as restrictive
for update to anon, authenticated
using (bucket_id <> 'cwe-beta-feedback')
with check (bucket_id <> 'cwe-beta-feedback');

create policy cwe_beta_feedback_block_direct_delete
on storage.objects as restrictive
for delete to anon, authenticated
using (bucket_id <> 'cwe-beta-feedback');
