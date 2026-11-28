import { CweAuthError, requireAdmin, requireSession, type AdminContext } from "./cwe-auth-server.ts";
import { hmacHex, requireInviteOnly, runtimeEnv, type CweEnvironment } from "./cwe-security-server.ts";
import { isAdminRole, type AdminRole } from "./cwe-validation.ts";

export class CweAdminError extends CweAuthError {
  constructor(status: number, code: string) {
    super(status, code);
    this.name = "CweAdminError";
  }
}

type AdminConfig = { url: string; publishableKey: string; serviceKey: string; invitePepper: string };
export type AdminDependencies = { env?: CweEnvironment; fetchImpl?: typeof fetch; now?: () => Date };

function config(env: CweEnvironment): AdminConfig {
  requireInviteOnly(env);
  const url = env.SUPABASE_URL?.replace(/\/$/u, "");
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const invitePepper = env.CWE_INVITE_PEPPER;
  if (!url || !publishableKey || !serviceKey || !invitePepper) throw new CweAdminError(503, "admin_not_configured");
  return { url, publishableKey, serviceKey, invitePepper };
}

function restHeaders(key: string, accessToken?: string) {
  return {
    apikey: key,
    Authorization: `Bearer ${accessToken ?? key}`,
    "Accept-Profile": "cwe",
    "Content-Profile": "cwe",
  };
}

async function responseJson(response: Response) {
  if (!response.ok) throw new CweAdminError(502, "admin_backend_unavailable");
  if (response.status === 204) return null;
  const body = await response.text();
  return body.length === 0 ? null : JSON.parse(body) as unknown;
}

export async function requireKnownAdmin(request: Request, dependencies: AdminDependencies = {}): Promise<AdminContext> {
  const session = await requireSession(request, dependencies);
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const query = new URLSearchParams({ select: "role", user_id: `eq.${session.userId}`, limit: "1" });
  const response = await fetchImpl(`${current.url}/rest/v1/admin_roles?${query}`, {
    headers: restHeaders(current.publishableKey, session.accessToken),
  });
  const rows = await responseJson(response) as Array<{ role?: unknown }>;
  const role = rows[0]?.role;
  if (!isAdminRole(role)) throw new CweAdminError(403, "admin_access_denied");
  return { ...session, role };
}

export async function signInAdministrator(email: unknown, password: unknown, dependencies: AdminDependencies = {}) {
  if (typeof email !== "string" || typeof password !== "string" || email.length > 320 || password.length < 8) {
    throw new CweAdminError(400, "admin_credentials_invalid");
  }
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const response = await fetchImpl(`${current.url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: current.publishableKey, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!response.ok) throw new CweAdminError(401, "admin_credentials_invalid");
  const body = await response.json() as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== "string" || typeof body.refresh_token !== "string") throw new CweAdminError(401, "admin_credentials_invalid");
  const request = new Request(`${env.CWE_APP_ORIGIN ?? "https://localhost"}/api/admin/login`, { headers: { cookie: `__Host-cwe-access=${encodeURIComponent(body.access_token)}` } });
  const admin = await requireKnownAdmin(request, dependencies);
  return {
    admin,
    tokens: { accessToken: body.access_token, refreshToken: body.refresh_token, expiresIn: typeof body.expires_in === "number" ? body.expires_in : 900 },
  };
}

async function serviceRequest(path: string, init: RequestInit, dependencies: AdminDependencies = {}) {
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const headers = new Headers(init.headers);
  for (const [key, value] of Object.entries(restHeaders(current.serviceKey))) headers.set(key, value);
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  return fetchImpl(`${current.url}${path}`, { ...init, headers });
}

export async function serviceJson(path: string, init: RequestInit = {}, dependencies: AdminDependencies = {}) {
  return responseJson(await serviceRequest(path, init, dependencies));
}

export async function writeAdminAudit(admin: AdminContext, action: string, targetId: string | null, result: string, metadata: Record<string, unknown> = {}, dependencies: AdminDependencies = {}) {
  await serviceJson("/rest/v1/rpc/write_admin_audit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_operator_user_id: admin.userId, p_operator_role: admin.role, p_action: action, p_target_id: targetId, p_result: result, p_metadata: metadata }),
  }, dependencies);
}

/**
 * Records rejected admin actions only when the caller has an authenticated
 * administrator identity. Anonymous failures are deliberately not written to
 * this table, so it cannot become an attacker-controlled audit sink.
 */
export async function auditAdminFailure(request: Request, action: string, error: unknown, dependencies: AdminDependencies = {}) {
  try {
    const admin = await requireKnownAdmin(request, dependencies);
    const code = error instanceof CweAuthError ? error.code : "admin_unavailable";
    await writeAdminAudit(admin, action, null, "failure", { code }, dependencies);
  } catch {
    // A failed audit write must not replace the original authorization error.
  }
}

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const groups = Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("").match(/.{1,4}/gu) ?? [];
  return `CWE-${groups.join("-")}`;
}

export async function createInviteBatch(admin: AdminContext, input: { count: unknown; expiresAt: unknown }, dependencies: AdminDependencies = {}) {
  if (admin.role !== "OWNER" && admin.role !== "MANAGER") throw new CweAdminError(403, "admin_role_insufficient");
  const count = typeof input.count === "number" ? input.count : Number(input.count);
  const expiresAt = typeof input.expiresAt === "string" ? input.expiresAt : "";
  if (!Number.isInteger(count) || count < 1 || count > 20 || Number.isNaN(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now()) {
    throw new CweAdminError(400, "invite_batch_invalid");
  }
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const codes = Array.from({ length: count }, randomCode);
  const digests = await Promise.all(codes.map((code) => hmacHex(current.invitePepper, code)));
  const prefixes = codes.map((code) => code.slice(0, 11));
  const created = await serviceJson("/rest/v1/rpc/create_invite_codes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ p_operator_id: admin.userId, p_code_digests: digests, p_display_prefixes: prefixes, p_expires_at: expiresAt }),
  }, dependencies);
  await writeAdminAudit(admin, "invite_batch_created", null, "success", { count }, dependencies);
  return { codes, created };
}

export async function requireAal2Admin(request: Request, minimumRole: AdminRole, dependencies: AdminDependencies = {}) {
  return requireAdmin(request, minimumRole, dependencies);
}

export async function startTotpEnrollment(request: Request, dependencies: AdminDependencies = {}) {
  const admin = await requireKnownAdmin(request, dependencies);
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const session = await requireSession(request, dependencies);
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const existingResponse = await fetchImpl(`${current.url}/auth/v1/factors`, {
    headers: { apikey: current.publishableKey, Authorization: `Bearer ${session.accessToken}` },
  });
  const existing = await responseJson(existingResponse) as { totp?: Array<{ status?: unknown }> };
  if (existing.totp?.some((factor) => factor.status === "verified")) throw new CweAdminError(409, "mfa_already_enrolled");
  const response = await fetchImpl(`${current.url}/auth/v1/factors`, {
    method: "POST",
    headers: { apikey: current.publishableKey, Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ friendly_name: "CWE Administrator", factor_type: "totp" }),
  });
  const body = await responseJson(response) as { id?: unknown; totp?: { uri?: unknown } };
  if (typeof body.id !== "string" || typeof body.totp?.uri !== "string") throw new CweAdminError(502, "mfa_enrollment_unavailable");
  return { admin, factorId: body.id, uri: body.totp.uri };
}

export async function listTotpFactors(request: Request, dependencies: AdminDependencies = {}) {
  await requireKnownAdmin(request, dependencies);
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const session = await requireSession(request, dependencies);
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const response = await fetchImpl(`${current.url}/auth/v1/factors`, {
    headers: { apikey: current.publishableKey, Authorization: `Bearer ${session.accessToken}` },
  });
  const body = await responseJson(response) as { totp?: Array<{ id?: unknown; status?: unknown }> };
  const factor = body.totp?.find((item) => item.status === "verified" && typeof item.id === "string");
  return { factorId: typeof factor?.id === "string" ? factor.id : null };
}

export async function createTotpChallenge(request: Request, factorId: unknown, dependencies: AdminDependencies = {}) {
  await requireKnownAdmin(request, dependencies);
  if (typeof factorId !== "string" || factorId.length > 100) throw new CweAdminError(400, "mfa_factor_invalid");
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const session = await requireSession(request, dependencies);
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const response = await fetchImpl(`${current.url}/auth/v1/factors/${encodeURIComponent(factorId)}/challenge`, {
    method: "POST", headers: { apikey: current.publishableKey, Authorization: `Bearer ${session.accessToken}` },
  });
  const body = await responseJson(response) as { id?: unknown };
  if (typeof body.id !== "string") throw new CweAdminError(502, "mfa_challenge_unavailable");
  return { challengeId: body.id };
}

export async function verifyTotpChallenge(request: Request, input: { factorId: unknown; challengeId: unknown; code: unknown }, dependencies: AdminDependencies = {}) {
  await requireKnownAdmin(request, dependencies);
  if (typeof input.factorId !== "string" || typeof input.challengeId !== "string" || typeof input.code !== "string" || !/^\d{6}$/u.test(input.code)) throw new CweAdminError(400, "mfa_code_invalid");
  const env = runtimeEnv(dependencies.env);
  const current = config(env);
  const session = await requireSession(request, dependencies);
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const response = await fetchImpl(`${current.url}/auth/v1/factors/${encodeURIComponent(input.factorId)}/verify`, {
    method: "POST",
    headers: { apikey: current.publishableKey, Authorization: `Bearer ${session.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ challenge_id: input.challengeId, code: input.code }),
  });
  const body = await responseJson(response) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown };
  if (typeof body.access_token !== "string" || typeof body.refresh_token !== "string") throw new CweAdminError(502, "mfa_verification_unavailable");
  return { accessToken: body.access_token, refreshToken: body.refresh_token, expiresIn: typeof body.expires_in === "number" ? body.expires_in : 900 };
}
