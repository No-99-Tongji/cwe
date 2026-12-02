import assert from "node:assert/strict";
import test from "node:test";

const invite = await import("../app/lib/cwe-invite-server.ts");

const env = {
  AUTH_MODE: "invite_only",
  CWE_APP_ORIGIN: "https://www.chinesewitheasepinyin.com",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "public-test-key",
  SUPABASE_SERVICE_ROLE_KEY: "server-only-key",
  CWE_INVITE_PEPPER: "invite-test-pepper",
  CWE_CSRF_SECRET: "csrf-test-secret",
  CWE_RATE_LIMIT_PEPPER: "rate-test-pepper",
};

function createFetch({ claim = [{ invite_id: "invite-1", expires_at: "2026-12-01T00:00:00.000Z" }], finalize = true } = {}) {
  const calls = [];
  const fetchImpl = async (url, init = {}) => {
    const pathname = new URL(url).pathname;
    calls.push({ pathname, method: init.method ?? "GET", body: init.body ? JSON.parse(String(init.body)) : null });
    if (pathname === "/rest/v1/rpc/cwe_consume_rate_limit") return Response.json({ allowed: true });
    if (pathname === "/rest/v1/rpc/claim_invite_code") return Response.json(claim);
    if (pathname === "/auth/v1/admin/users" && init.method === "POST") return Response.json({ id: "tester-1" });
    if (pathname === "/rest/v1/rpc/finalize_invite_code") return Response.json(finalize);
    if (pathname === "/auth/v1/token") return Response.json({ access_token: "access-token", refresh_token: "refresh-token", expires_in: 900 });
    if (pathname === "/auth/v1/user") return Response.json({ id: "tester-1", email: "tester-1@cwe-beta.invalid", aal: "aal1" });
    if (pathname === "/rest/v1/tester_access") return Response.json([{ status: "active", expires_at: "2026-12-01T00:00:00.000Z" }]);
    return Response.json({ error: "unexpected request" }, { status: 500 });
  };
  return { fetchImpl, calls };
}

test("redeems a valid invite once and creates secure session cookies", async () => {
  const { fetchImpl, calls } = createFetch();
  const result = await invite.redeemInvite({ inviteCode: "ABCD-EFGH-IJKL", displayName: "Teacher One" }, {
    env,
    fetchImpl,
    uuid: () => "claim-1",
    password: () => "generated-internal-password",
  });
  assert.equal(result.userId, "tester-1");
  assert.equal(result.cookies.length, 3);
  assert.match(result.cookies[0], /__Host-cwe-access=access-token/);
  assert.match(result.cookies[0], /HttpOnly/);
  assert.match(result.cookies[0], /Secure/);
  assert.match(result.cookies[0], /SameSite=Lax/);
  assert.match(result.cookies[0], /Path=\//);
  assert.match(result.cookies[1], /__Host-cwe-refresh=refresh-token/);
  assert.match(result.cookies[2], /__Host-cwe-csrf=/);
  assert.equal(calls.filter((call) => call.pathname === "/rest/v1/rpc/claim_invite_code").length, 1);
  assert.equal(calls.filter((call) => call.pathname === "/rest/v1/rpc/finalize_invite_code").length, 1);
});

test("treats a second claim, revoked invite, expired invite, and a full tester cap as the same unavailable result", async () => {
  for (const reason of ["second claim", "revoked", "expired", "tester cap"]) {
    const { fetchImpl } = createFetch({ claim: [] });
    await assert.rejects(
      invite.redeemInvite({ inviteCode: "ABCD-EFGH-IJKL", displayName: "Teacher One" }, { env, fetchImpl }),
      (error) => error instanceof invite.CweInviteError && error.status === 403 && error.code === "invite_unavailable",
      reason,
    );
  }
});

test("releases a claimed invite and deletes the provisional auth user when finalization fails", async () => {
  const { fetchImpl, calls } = createFetch({ finalize: false });
  await assert.rejects(
    invite.redeemInvite({ inviteCode: "ABCD-EFGH-IJKL", displayName: "Teacher One" }, { env, fetchImpl, uuid: () => "claim-1" }),
    (error) => error instanceof invite.CweInviteError && error.code === "invite_finalize_failed",
  );
  assert.ok(calls.some((call) => call.pathname === "/auth/v1/admin/users/tester-1" && call.method === "DELETE"));
  assert.ok(calls.some((call) => call.pathname === "/rest/v1/rpc/release_invite_claim"));
});

test("restores a valid browser session from HttpOnly cookies without localStorage", async () => {
  const { fetchImpl } = createFetch();
  const request = new Request("https://www.chinesewitheasepinyin.com/api/auth/session", {
    headers: { cookie: "__Host-cwe-access=access-token; __Host-cwe-refresh=refresh-token" },
  });
  const restored = await invite.restoreTesterSession(request, { env, fetchImpl, now: () => new Date("2026-11-05T00:00:00.000Z") });
  assert.equal(restored.session.userId, "tester-1");
  assert.equal(restored.refreshed, false);
});
