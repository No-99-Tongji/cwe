-- Run once in Supabase SQL Editor after the invite-beta migrations have been
-- applied. Replace the two UUID placeholders locally; do not commit actual IDs.
-- The application requires both users to enroll TOTP before admin access.

begin;

insert into cwe.profiles(user_id, display_name, account_kind)
values
  ('OWNER_AUTH_USER_UUID'::uuid, 'OWNER_DISPLAY_NAME', 'administrator'),
  ('MANAGER_AUTH_USER_UUID'::uuid, 'MANAGER_DISPLAY_NAME', 'administrator')
on conflict (user_id) do update set display_name = excluded.display_name, account_kind = 'administrator', updated_at = now();

insert into cwe.admin_roles(user_id, role)
values
  ('OWNER_AUTH_USER_UUID'::uuid, 'OWNER'),
  ('MANAGER_AUTH_USER_UUID'::uuid, 'MANAGER')
on conflict (user_id) do update set role = excluded.role;

commit;
