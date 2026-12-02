import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const auth = await import("../app/lib/cwe-auth-server.ts");
const security = await import("../app/lib/cwe-security-server.ts");

const configuredEnv = {
  AUTH_MODE: "invite_only",
  CWE_APP_ORIGIN: "https://www.chinesewitheasepinyin.com",
  SUPABASE_URL: "https://example.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "public-test-key",
  CWE_CSRF_SECRET: "test-csrf-secret",
  CWE_RATE_LIMIT_PEPPER: "test-rate-pepper",
};

function request(path, headers = {}) {
  return new Request(`https://www.chinesewitheasepinyin.com${path}`, { headers });
}

function fakeSupabase(responses) {
  return async (url, init = {}) => {
    const key = `${init.method ?? "GET"} ${new URL(url).pathname}`;
    const response = responses[key];
    if (!response) return new Response("not found", { status: 404 });
    return Response.json(response.body, { status: response.status ?? 200 });
  };
}

test("fails closed when AUTH_MODE is absent", async () => {
  await assert.rejects(
    auth.requireSession(request("/api/auth/session"), { env: {} }),
    (error) => error instanceof auth.CweAuthError && error.status === 503 && error.code === "auth_not_configured",
  );
});

test("rejects a request with no secure session cookie", async () => {
  await assert.rejects(
    auth.requireSession(request("/api/auth/session"), { env: configuredEnv }),
    (error) => error instanceof auth.CweAuthError && error.status === 401 && error.code === "session_required",
  );
});

test("rejects a CSRF header that does not match the cookie", async () => {
  await assert.rejects(
    security.requireCsrf(request("/api/feedback", {
      origin: configuredEnv.CWE_APP_ORIGIN,
      cookie: "__Host-cwe-csrf=expected-token",
      "x-cwe-csrf": "wrong-token",
    }), { env: configuredEnv }),
    (error) => error instanceof security.CweSecurityError && error.status === 403 && error.code === "csrf_invalid",
  );
});

test("rejects an expired tester after validating the session", async () => {
  const fetchImpl = fakeSupabase({
    "GET /auth/v1/user": { body: { id: "teacher-1", email: "teacher@example.com", aal: "aal1" } },
    "GET /rest/v1/tester_access": { body: [{ status: "active", expires_at: "2020-01-01T00:00:00.000Z" }] },
  });
  await assert.rejects(
    auth.requireTester(request("/api/feedback", { cookie: "__Host-cwe-access=valid-access-token" }), { env: configuredEnv, fetchImpl, now: () => new Date("2026-11-05T00:00:00.000Z") }),
    (error) => error instanceof auth.CweAuthError && error.status === 403 && error.code === "tester_expired",
  );
});

test("queries the protected CWE schema explicitly when checking tester access", async () => {
  let testerAccessHeaders;
  const fetchImpl = async (url, init = {}) => {
    const pathname = new URL(url).pathname;
    if (pathname === "/auth/v1/user") return Response.json({ id: "teacher-1", aal: "aal1" });
    if (pathname === "/rest/v1/tester_access") {
      testerAccessHeaders = new Headers(init.headers);
      return Response.json([{ status: "active", expires_at: "2026-12-01T00:00:00.000Z" }]);
    }
    return new Response("not found", { status: 404 });
  };
  await auth.requireTester(request("/api/feedback", { cookie: "__Host-cwe-access=valid-access-token" }), { env: configuredEnv, fetchImpl, now: () => new Date("2026-11-05T00:00:00.000Z") });
  assert.equal(testerAccessHeaders.get("Accept-Profile"), "cwe");
});

test("denies MANAGER access to an OWNER-only operation", async () => {
  const fetchImpl = fakeSupabase({
    "GET /auth/v1/user": { body: { id: "manager-1", email: "manager@example.com", aal: "aal2" } },
    "GET /rest/v1/admin_roles": { body: [{ role: "MANAGER" }] },
  });
  await assert.rejects(
    auth.requireAdmin(request("/api/admin/settings", { cookie: "__Host-cwe-access=valid-access-token" }), "OWNER", { env: configuredEnv, fetchImpl }),
    (error) => error instanceof auth.CweAuthError && error.status === 403 && error.code === "admin_role_insufficient",
  );
});

test("uses a locked SQL claim function so a second invite redemption cannot win", async () => {
  const migration = await readFile(new URL("../supabase/migrations/20261105090000_cwe_invite_beta.sql", import.meta.url), "utf8");
  assert.match(migration, /select\s+.*from\s+cwe\.invite_codes.*for\s+update/is);
  assert.match(migration, /status\s*=\s*'redeeming'/i);
  assert.match(migration, /create\s+unique\s+index.*invite_codes.*redeemed_by/is);
  assert.match(migration, /max_testers/i);
});

test("rate-limit consumer forwards only a keyed identifier to the server RPC", async () => {
  let body = null;
  const allowed = await security.consumeRateLimit("invite_redeem", request("/api/auth/invite/redeem", { "cf-connecting-ip": "203.0.113.7" }), {
    env: { ...configuredEnv, SUPABASE_SERVICE_ROLE_KEY: "server-only-key" },
    fetchImpl: async (_url, init) => {
      body = JSON.parse(String(init.body));
      return Response.json({ allowed: true });
    },
  });
  assert.equal(allowed, true);
  assert.equal(body.p_scope, "invite_redeem");
  assert.notEqual(body.p_subject_hash, "203.0.113.7");
  assert.match(body.p_subject_hash, /^[a-f0-9]{64}$/);
});
