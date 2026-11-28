import { CweAuthError, requireTester, type AuthDependencies, type TesterContext } from "./cwe-auth-server.ts";
import { consumeRateLimit, CweSecurityError, hmacHex, readCookie, requireInviteOnly, runtimeEnv, type CweEnvironment } from "./cwe-security-server.ts";
import { normalizeDisplayName, normalizeInviteCode } from "./cwe-validation.ts";

export class CweInviteError extends CweSecurityError {
  constructor(status: number, code: string) {
    super(status, code);
    this.name = "CweInviteError";
  }
}

type InviteServerConfig = {
  url: string;
  publishableKey: string;
  serviceKey: string;
  invitePepper: string;
};

export type InviteDependencies = AuthDependencies & {
  request?: Request;
  uuid?: () => string;
  password?: () => string;
};

type InviteInput = { inviteCode: unknown; displayName: unknown };
type SessionTokens = { accessToken: string; refreshToken: string; expiresIn: number };

function inviteConfig(env: CweEnvironment): InviteServerConfig {
  requireInviteOnly(env);
  const url = env.SUPABASE_URL?.replace(/\/$/u, "");
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const invitePepper = env.CWE_INVITE_PEPPER;
  if (!url || !publishableKey || !serviceKey || !invitePepper) throw new CweInviteError(503, "invite_not_configured");
  return { url, publishableKey, serviceKey, invitePepper };
}

function base64Url(bytes: Uint8Array) {
  let value = "";
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value).replace(/\+/gu, "-").replace(/\//gu, "_").replace(/=+$/gu, "");
}

function randomSecret(byteLength = 32) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

function cookie(name: string, value: string, maxAge: number, httpOnly: boolean) {
  return `${name}=${encodeURIComponent(value)}; Max-Age=${maxAge}; Path=/; Secure; SameSite=Lax${httpOnly ? "; HttpOnly" : ""}`;
}

export function sessionCookies(tokens: SessionTokens, csrfToken = randomSecret()) {
  const accessMaxAge = Math.max(60, Math.min(Math.floor(tokens.expiresIn || 900), 900));
  return [
    cookie("__Host-cwe-access", tokens.accessToken, accessMaxAge, true),
    cookie("__Host-cwe-refresh", tokens.refreshToken, 60 * 60 * 24 * 14, true),
    cookie("__Host-cwe-csrf", csrfToken, 60 * 60 * 24 * 14, false),
  ];
}

export function csrfCookie() {
  return cookie("__Host-cwe-csrf", randomSecret(), 60 * 60 * 24 * 14, false);
}

export function clearSessionCookies() {
  return [cookie("__Host-cwe-access", "", 0, true), cookie("__Host-cwe-refresh", "", 0, true), cookie("__Host-cwe-csrf", "", 0, false)];
}

async function serviceRequest(config: InviteServerConfig, path: string, init: RequestInit = {}, dependencies: InviteDependencies = {}) {
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const headers = new Headers(init.headers);
  headers.set("apikey", config.serviceKey);
  headers.set("Authorization", `Bearer ${config.serviceKey}`);
  if (path.startsWith("/rest/v1/")) {
    headers.set("Accept-Profile", "cwe");
    headers.set("Content-Profile", "cwe");
  }
  return fetchImpl(`${config.url}${path}`, { ...init, headers });
}

async function createTesterIdentity(config: InviteServerConfig, displayName: string, internalPassword: string, dependencies: InviteDependencies) {
  const identity = dependencies.uuid?.() ?? crypto.randomUUID();
  const response = await serviceRequest(config, "/auth/v1/admin/users", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `tester-${identity}@cwe-beta.invalid`,
      password: internalPassword,
      email_confirm: true,
      app_metadata: { cwe_account_type: "tester" },
      user_metadata: { display_name: displayName },
    }),
  }, dependencies);
  if (!response.ok) throw new CweInviteError(502, "invite_identity_unavailable");
  const body = await response.json() as { id?: unknown; user?: { id?: unknown; email?: unknown } };
  const userId = typeof body.id === "string" ? body.id : typeof body.user?.id === "string" ? body.user.id : null;
  const email = typeof body.user?.email === "string" ? body.user.email : `tester-${identity}@cwe-beta.invalid`;
  if (!userId) throw new CweInviteError(502, "invite_identity_unavailable");
  return { userId, email };
}

async function createSession(config: InviteServerConfig, email: string, password: string, dependencies: InviteDependencies): Promise<SessionTokens> {
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const response = await fetchImpl(`${config.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new CweInviteError(502, "invite_session_unavailable");
  const body = await response.json() as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== "string" || typeof body.refresh_token !== "string") throw new CweInviteError(502, "invite_session_unavailable");
  return { accessToken: body.access_token, refreshToken: body.refresh_token, expiresIn: typeof body.expires_in === "number" ? body.expires_in : 900 };
}

async function releaseClaim(config: InviteServerConfig, inviteId: string, claimNonce: string, dependencies: InviteDependencies) {
  await serviceRequest(config, "/rest/v1/rpc/release_invite_claim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_invite_id: inviteId, p_claim_nonce: claimNonce }),
  }, dependencies);
}

async function deleteIdentity(config: InviteServerConfig, userId: string, dependencies: InviteDependencies) {
  await serviceRequest(config, `/auth/v1/admin/users/${encodeURIComponent(userId)}`, { method: "DELETE" }, dependencies);
}

export async function redeemInvite(input: InviteInput, dependencies: InviteDependencies = {}) {
  const env = runtimeEnv(dependencies.env);
  const config = inviteConfig(env);
  const inviteCode = normalizeInviteCode(input.inviteCode);
  const displayName = normalizeDisplayName(input.displayName);
  if (!inviteCode || !displayName) throw new CweInviteError(400, "invite_input_invalid");
  const request = dependencies.request ?? new Request(`${env.CWE_APP_ORIGIN ?? "https://localhost"}/api/auth/invite/redeem`);
  await consumeRateLimit("invite_redeem", request, dependencies);
  const claimNonce = dependencies.uuid?.() ?? crypto.randomUUID();
  const digest = await hmacHex(config.invitePepper, inviteCode);
  const claimResponse = await serviceRequest(config, "/rest/v1/rpc/claim_invite_code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_code_digest: digest, p_claim_nonce: claimNonce }),
  }, dependencies);
  if (!claimResponse.ok) throw new CweInviteError(502, "invite_unavailable");
  const claims = await claimResponse.json() as Array<{ invite_id?: unknown }>;
  const inviteId = typeof claims[0]?.invite_id === "string" ? claims[0].invite_id : null;
  if (!inviteId) throw new CweInviteError(403, "invite_unavailable");

  let userId: string | null = null;
  try {
    const password = dependencies.password?.() ?? randomSecret(36);
    const identity = await createTesterIdentity(config, displayName, password, dependencies);
    userId = identity.userId;
    const tokens = await createSession(config, identity.email, password, dependencies);
    const finalizeResponse = await serviceRequest(config, "/rest/v1/rpc/finalize_invite_code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ p_invite_id: inviteId, p_claim_nonce: claimNonce, p_user_id: identity.userId, p_display_name: displayName }),
    }, dependencies);
    const finalized = finalizeResponse.ok && (await finalizeResponse.json()) === true;
    if (!finalized) throw new CweInviteError(409, "invite_finalize_failed");
    return { userId: identity.userId, displayName, cookies: sessionCookies(tokens) };
  } catch (error) {
    if (userId) await deleteIdentity(config, userId, dependencies);
    await releaseClaim(config, inviteId, claimNonce, dependencies);
    if (error instanceof CweInviteError) throw error;
    throw new CweInviteError(502, "invite_redemption_failed");
  }
}

function withAccessCookie(request: Request, accessToken: string) {
  const headers = new Headers(request.headers);
  const remaining = (headers.get("cookie") ?? "").split(";").map((part) => part.trim()).filter((part) => part && !part.startsWith("__Host-cwe-access="));
  remaining.push(`__Host-cwe-access=${encodeURIComponent(accessToken)}`);
  headers.set("cookie", remaining.join("; "));
  return new Request(request.url, { method: request.method, headers });
}

async function refreshSession(request: Request, dependencies: InviteDependencies): Promise<SessionTokens> {
  const env = runtimeEnv(dependencies.env);
  const config = inviteConfig(env);
  const refreshToken = readCookie(request, "__Host-cwe-refresh");
  if (!refreshToken) throw new CweInviteError(401, "session_required");
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const response = await fetchImpl(`${config.url}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: config.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!response.ok) throw new CweInviteError(401, "session_invalid");
  const body = await response.json() as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== "string" || typeof body.refresh_token !== "string") throw new CweInviteError(401, "session_invalid");
  return { accessToken: body.access_token, refreshToken: body.refresh_token, expiresIn: typeof body.expires_in === "number" ? body.expires_in : 900 };
}

export async function restoreTesterSession(request: Request, dependencies: InviteDependencies = {}): Promise<{ session: TesterContext; refreshed: boolean; cookies: string[] }> {
  try {
    const session = await requireTester(request, dependencies);
    return { session, refreshed: false, cookies: [] };
  } catch (error) {
    if (!(error instanceof CweAuthError) || !["session_required", "session_invalid"].includes(error.code)) throw error;
  }
  const tokens = await refreshSession(request, dependencies);
  const session = await requireTester(withAccessCookie(request, tokens.accessToken), dependencies);
  return { session, refreshed: true, cookies: sessionCookies(tokens) };
}
