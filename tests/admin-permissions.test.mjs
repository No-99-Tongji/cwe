import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const auth = await import("../app/lib/cwe-auth-server.ts");
const admin = await import("../app/lib/cwe-admin-server.ts");
const adminResponse = await import("../app/api/admin/admin-response.ts");

const env = {
  AUTH_MODE: "invite_only",
  CWE_APP_ORIGIN: "https://www.chinesewitheasepinyin.com",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "public-test-key",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-key",
  CWE_INVITE_PEPPER: "invite-test-pepper",
};
const request = (cookie = "__Host-cwe-access=admin-token") => new Request("https://www.chinesewitheasepinyin.com/api/admin/overview", { headers: { cookie } });

function responses(role, aal = "aal2") {
  return async (url) => {
    const path = new URL(url).pathname;
    if (path === "/auth/v1/user") return Response.json({ id: "admin-1", aal });
    if (path === "/rest/v1/admin_roles") return Response.json(role ? [{ role }] : []);
    return new Response("not found", { status: 404 });
  };
}

test("rejects first-factor-only administrators from management APIs", async () => {
  await assert.rejects(
    auth.requireAdmin(request(), "MANAGER", { env, fetchImpl: responses("MANAGER", "aal1") }),
    (error) => error instanceof auth.CweAuthError && error.status === 403 && error.code === "admin_mfa_required",
  );
});

test("permits MANAGER at AAL2 but rejects OWNER-only access", async () => {
  const context = await auth.requireAdmin(request(), "MANAGER", { env, fetchImpl: responses("MANAGER") });
  assert.equal(context.role, "MANAGER");
  await assert.rejects(
    auth.requireAdmin(request(), "OWNER", { env, fetchImpl: responses("MANAGER") }),
    (error) => error instanceof auth.CweAuthError && error.code === "admin_role_insufficient",
  );
});

test("rejects a teacher or revoked administrator after role lookup", async () => {
  await assert.rejects(
    admin.requireKnownAdmin(request(), { env, fetchImpl: responses(null) }),
    (error) => error instanceof auth.CweAuthError && error.status === 403,
  );
});

test("admin invite creation serializes capacity checks in the database", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261105100000_cwe_admin_operations.sql", import.meta.url), "utf8");
  assert.match(migration, /pg_advisory_xact_lock/i);
  assert.match(migration, /v_reserved\s*\+\s*v_requested\s*>\s*v_max_testers/i);
  assert.match(migration, /revoke all on function cwe\.create_invite_codes/i);
});

test("all admin management endpoints require an AAL2 server guard", async () => {
  for (const file of ["invites", "testers", "overview"]) {
    const source = await readFile(new URL(`../app/api/admin/${file}/route.ts`, import.meta.url), "utf8");
    assert.match(source, /requireAal2Admin\(request, "MANAGER"\)/);
  }
});

test("only OWNER can grant or revoke the MANAGER role", async () => {
  const source = await readFile(new URL("../app/api/admin/administrators/route.ts", import.meta.url), "utf8");
  assert.match(source, /requireAal2Admin\(request, "OWNER"\)/);
  assert.match(source, /manager_granted/);
  assert.match(source, /manager_revoked/);
});

test("TOTP enrollment checks for a verified factor before creating another one", async () => {
  const source = await readFile(new URL("../app/lib/cwe-admin-server.ts", import.meta.url), "utf8");
  assert.match(source, /mfa_already_enrolled/);
  assert.match(source, /factor\.status === "verified"/);
});

test("service operations accept Supabase return=minimal responses", async () => {
  const result = await admin.serviceJson("/rest/v1/tester_access?id=eq.teacher-1", { method: "PATCH" }, { env, fetchImpl: async () => new Response(null, { status: 204 }) });
  assert.equal(result, null);
});

test("beta security-definer functions are not executable by browser roles", async () => {
  const files = [
    "20261105090000_cwe_invite_beta.sql",
    "20261105091500_cwe_invite_beta_rls.sql",
    "20261105100000_cwe_admin_operations.sql",
    "20261105110000_cwe_beta_feedback.sql",
  ];
  const sources = await Promise.all(files.map((file) => readFile(new URL(`../supabase/migrations/${file}`, import.meta.url), "utf8")));
  const combined = sources.join("\n");
  assert.doesNotMatch(combined, /security definer set search_path = cwe, public/i);
  assert.match(combined, /security definer set search_path = ''/i);
  assert.match(combined, /revoke all on function cwe\.current_admin_role\(\) from public, anon, authenticated/i);
  assert.match(combined, /revoke all on function cwe\.is_admin\(\) from public, anon, authenticated/i);
  for (const functionName of [
    "claim_invite_code",
    "finalize_invite_code",
    "release_invite_claim",
    "consume_rate_limit",
    "write_admin_audit",
    "create_invite_codes",
    "create_feedback_with_attachments",
  ]) {
    assert.match(combined, new RegExp(`grant execute on function cwe\\.${functionName}\\([^;]+\\) to service_role`, "i"));
  }
  assert.match(combined, /grant execute on function cwe\.create_invite_codes[\s\S]*to service_role/i);
  assert.match(combined, /grant execute on function cwe\.create_feedback_with_attachments[\s\S]*to service_role/i);
  const rlsSource = sources[1].slice(sources[1].indexOf("create policy"));
  assert.doesNotMatch(rlsSource, /\bcwe\.(current_admin_role|is_admin)\s*\(/i);
});

test("feedback storage protection is bucket-scoped and leaves other buckets alone", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261105091500_cwe_invite_beta_rls.sql", import.meta.url), "utf8");
  assert.doesNotMatch(migration, /revoke all on storage\.objects/i);
  assert.match(migration, /on storage\.objects as restrictive/i);
  assert.match(migration, /bucket_id <> 'cwe-beta-feedback'/i);
  assert.match(migration, /for select to anon, authenticated/i);
  assert.match(migration, /for insert to anon, authenticated/i);
  assert.match(migration, /for update to anon, authenticated/i);
  assert.match(migration, /for delete to anon, authenticated/i);
});

test("an authorization failure from a known administrator is added to the audit trail", async () => {
  const calls = [];
  await admin.auditAdminFailure(
    request(),
    "manager_grant_failed",
    new auth.CweAuthError(403, "admin_role_insufficient"),
    {
      env,
      fetchImpl: async (url, init = {}) => {
        const path = new URL(url).pathname;
        calls.push({ path, init });
        if (path === "/auth/v1/user") return Response.json({ id: "admin-1", aal: "aal2" });
        if (path === "/rest/v1/admin_roles") return Response.json([{ role: "MANAGER" }]);
        if (path === "/rest/v1/rpc/write_admin_audit") return new Response(null, { status: 204 });
        return new Response("not found", { status: 404 });
      },
    },
  );
  const audit = calls.find((call) => call.path === "/rest/v1/rpc/write_admin_audit");
  assert.ok(audit);
  assert.match(String(audit.init.body), /manager_grant_failed/);
  assert.match(String(audit.init.body), /admin_role_insufficient/);
});

test("a 403 leaves a valid administrator session intact", async () => {
  const response = await adminResponse.adminError(new auth.CweAuthError(403, "admin_role_insufficient"));
  assert.equal(response.status, 403);
  assert.doesNotMatch(response.headers.get("set-cookie") ?? "", /__Host-cwe-access=; Max-Age=0/);
});
