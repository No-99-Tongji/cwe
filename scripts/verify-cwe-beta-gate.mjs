import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const read = (path) => readFile(join(root, path), "utf8");
const routeTree = async (directory) => {
  const entries = await readdir(directory, { withFileTypes: true });
  const result = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await routeTree(path));
    else result.push(path);
  }
  return result;
};

const security = await read("app/lib/cwe-security-server.ts");
const migrations = await Promise.all([
  read("supabase/migrations/20261105090000_cwe_invite_beta.sql"),
  read("supabase/migrations/20261105091500_cwe_invite_beta_rls.sql"),
  read("supabase/migrations/20261105100000_cwe_admin_operations.sql"),
  read("supabase/migrations/20261105110000_cwe_beta_feedback.sql"),
]);
const apiFiles = await routeTree(join(root, "app/api"));

assert.match(security, /AUTH_MODE !== "invite_only"/);
assert.match(migrations.join("\n"), /for update/i);
assert.match(migrations.join("\n"), /cwe-beta-feedback/);
assert.doesNotMatch(migrations.join("\n"), /revoke all on storage\.objects/i);
assert.match(migrations.join("\n"), /on storage\.objects as restrictive/i);
assert.match(migrations.join("\n"), /bucket_id <> 'cwe-beta-feedback'/i);
assert.doesNotMatch(migrations.join("\n"), /security definer set search_path = cwe, public/i);
assert.match(migrations.join("\n"), /revoke all on function cwe\.current_admin_role\(\) from public, anon, authenticated/i);
assert.equal(apiFiles.some((path) => /otp|activation/i.test(path)), false, "public OTP or activation route is registered");

console.log("CWE beta static security gate passed. Operational gate still requires Supabase migrations, secrets, TOTP, RLS/Storage, and regional-network verification.");
