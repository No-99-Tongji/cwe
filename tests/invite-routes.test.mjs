import assert from "node:assert/strict";
import test from "node:test";

const sessionRoute = await import("../app/api/auth/session/route.ts");
const redeemRoute = await import("../app/api/auth/invite/redeem/route.ts");
const logoutRoute = await import("../app/api/auth/logout/route.ts");

const previousEnv = { ...process.env };
const previousFetch = globalThis.fetch;

function configure() {
  Object.assign(process.env, {
    AUTH_MODE: "invite_only",
    CWE_APP_ORIGIN: "https://www.chinesewitheasepinyin.com",
    SUPABASE_URL: "https://example.supabase.co",
    SUPABASE_PUBLISHABLE_KEY: "public-test-key",
    SUPABASE_SERVICE_ROLE_KEY: "server-only-key",
    CWE_INVITE_PEPPER: "invite-test-pepper",
    CWE_CSRF_SECRET: "csrf-test-secret",
    CWE_RATE_LIMIT_PEPPER: "rate-test-pepper",
  });
}

function mockFetch() {
  globalThis.fetch = async (url, init = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/rest/v1/rpc/cwe_consume_rate_limit") return Response.json({ allowed: true });
    if (pathname === "/rest/v1/rpc/claim_invite_code") return Response.json([{ invite_id: "invite-1", expires_at: "2026-12-01T00:00:00.000Z" }]);
    if (pathname === "/auth/v1/admin/users" && init.method === "POST") return Response.json({ id: "tester-1" });
    if (pathname === "/auth/v1/token") return Response.json({ access_token: "access-token", refresh_token: "refresh-token", expires_in: 900 });
    if (pathname === "/rest/v1/rpc/finalize_invite_code") return Response.json(true);
    if (pathname === "/auth/v1/user") return Response.json({ id: "tester-1", email: "tester@example.com", aal: "aal1" });
    if (pathname === "/rest/v1/tester_access") return Response.json([{ status: "active", expires_at: "2026-12-01T00:00:00.000Z" }]);
    return Response.json({ error: "unexpected" }, { status: 500 });
  };
}

test.after(() => {
  process.env = previousEnv;
  globalThis.fetch = previousFetch;
});

test("session route creates a CSRF cookie for an anonymous browser", async () => {
  configure();
  mockFetch();
  const response = await sessionRoute.GET(new Request("https://www.chinesewitheasepinyin.com/api/auth/session"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { authenticated: false });
  assert.match(response.headers.get("set-cookie") ?? "", /__Host-cwe-csrf=/);
});

test("redeem route requires CSRF and sets secure cookies after a valid exchange", async () => {
  configure();
  mockFetch();
  const response = await redeemRoute.POST(new Request("https://www.chinesewitheasepinyin.com/api/auth/invite/redeem", {
    method: "POST",
    headers: {
      origin: process.env.CWE_APP_ORIGIN,
      cookie: "__Host-cwe-csrf=test-csrf",
      "x-cwe-csrf": "test-csrf",
      "content-type": "application/json",
    },
    body: JSON.stringify({ inviteCode: "ABCD-EFGH-IJKL", displayName: "Teacher One" }),
  }));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).authenticated, true);
  const setCookie = response.headers.get("set-cookie") ?? "";
  assert.match(setCookie, /__Host-cwe-access=/);
  assert.match(setCookie, /HttpOnly/);
});

test("logout route clears the secure session only after CSRF validation", async () => {
  configure();
  mockFetch();
  const response = await logoutRoute.POST(new Request("https://www.chinesewitheasepinyin.com/api/auth/logout", {
    method: "POST",
    headers: { origin: process.env.CWE_APP_ORIGIN, cookie: "__Host-cwe-csrf=test-csrf", "x-cwe-csrf": "test-csrf" },
  }));
  assert.equal(response.status, 204);
  assert.match(response.headers.get("set-cookie") ?? "", /__Host-cwe-access=; Max-Age=0/);
});

test("teacher gate rejection does not clear a valid non-tester session", async () => {
  configure();
  globalThis.fetch = async (url) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/auth/v1/user") return Response.json({ id: "admin-1", aal: "aal2" });
    if (pathname === "/rest/v1/tester_access") return Response.json([]);
    return Response.json({ error: "unexpected" }, { status: 500 });
  };
  const response = await sessionRoute.GET(new Request("https://www.chinesewitheasepinyin.com/api/auth/session", { headers: { cookie: "__Host-cwe-access=admin-token" } }));
  assert.equal(response.status, 403);
  assert.doesNotMatch(response.headers.get("set-cookie") ?? "", /__Host-cwe-access=; Max-Age=0/);
});

test("an invalid refresh token returns a controlled logout response", async () => {
  configure();
  globalThis.fetch = async (url) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/auth/v1/user" || pathname === "/auth/v1/token") return Response.json({ error: "invalid" }, { status: 401 });
    return Response.json({ error: "unexpected" }, { status: 500 });
  };
  const response = await sessionRoute.GET(new Request("https://www.chinesewitheasepinyin.com/api/auth/session", { headers: { cookie: "__Host-cwe-access=expired; __Host-cwe-refresh=expired" } }));
  assert.equal(response.status, 401);
  assert.match(response.headers.get("set-cookie") ?? "", /__Host-cwe-access=; Max-Age=0/);
});
