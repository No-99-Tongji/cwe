import { type AdminRole, isAdminRole, roleAtLeast, type TesterStatus } from "./cwe-validation.ts";
import { CweSecurityError, readCookie, runtimeEnv, type CweEnvironment } from "./cwe-security-server.ts";

export class CweAuthError extends CweSecurityError {
  constructor(status: number, code: string) {
    super(status, code);
    this.name = "CweAuthError";
  }
}

export type SessionContext = {
  userId: string;
  email: string | null;
  aal: "aal1" | "aal2";
  accessToken: string;
};

export type TesterContext = SessionContext & {
  testerStatus: TesterStatus;
  expiresAt: string;
};

export type AdminContext = SessionContext & { role: AdminRole };

export type AuthDependencies = {
  env?: CweEnvironment;
  fetchImpl?: typeof fetch;
  now?: () => Date;
};

type SupabaseConfig = { url: string; publishableKey: string };

function authConfig(env: CweEnvironment): SupabaseConfig {
  if (env.AUTH_MODE !== "invite_only") throw new CweAuthError(503, "auth_not_configured");
  const url = env.SUPABASE_URL?.replace(/\/$/u, "");
  const publishableKey = env.SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) throw new CweAuthError(503, "auth_not_configured");
  return { url, publishableKey };
}

function decodeAal(accessToken: string) {
  try {
    const payload = accessToken.split(".")[1];
    if (!payload) return "aal1" as const;
    const base64 = payload.replace(/-/gu, "+").replace(/_/gu, "/");
    const decoded = JSON.parse(atob(base64)) as { aal?: unknown };
    return decoded.aal === "aal2" ? "aal2" as const : "aal1" as const;
  } catch {
    return "aal1" as const;
  }
}

async function supabaseRequest(config: SupabaseConfig, accessToken: string, path: string, dependencies: AuthDependencies) {
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    apikey: config.publishableKey,
    Authorization: `Bearer ${accessToken}`,
  };
  if (path.startsWith("/rest/v1/")) headers["Accept-Profile"] = "cwe";
  return fetchImpl(`${config.url}${path}`, {
    headers,
  });
}

export async function requireSession(request: Request, dependencies: AuthDependencies = {}): Promise<SessionContext> {
  const env = runtimeEnv(dependencies.env);
  const config = authConfig(env);
  const accessToken = readCookie(request, "__Host-cwe-access");
  if (!accessToken) throw new CweAuthError(401, "session_required");
  const response = await supabaseRequest(config, accessToken, "/auth/v1/user", dependencies);
  if (!response.ok) throw new CweAuthError(401, "session_invalid");
  const user = await response.json() as { id?: unknown; email?: unknown; aal?: unknown };
  if (typeof user.id !== "string" || user.id.length === 0) throw new CweAuthError(401, "session_invalid");
  return {
    userId: user.id,
    email: typeof user.email === "string" ? user.email : null,
    aal: user.aal === "aal2" ? "aal2" : decodeAal(accessToken),
    accessToken,
  };
}

export async function requireTester(request: Request, dependencies: AuthDependencies = {}): Promise<TesterContext> {
  const session = await requireSession(request, dependencies);
  const env = runtimeEnv(dependencies.env);
  const config = authConfig(env);
  const query = new URLSearchParams({ select: "status,expires_at", user_id: `eq.${session.userId}`, limit: "1" });
  const response = await supabaseRequest(config, session.accessToken, `/rest/v1/tester_access?${query}`, dependencies);
  if (!response.ok) throw new CweAuthError(403, "tester_access_denied");
  const rows = await response.json() as Array<{ status?: unknown; expires_at?: unknown }>;
  const row = rows[0];
  if (!row || typeof row.status !== "string" || typeof row.expires_at !== "string") throw new CweAuthError(403, "tester_access_denied");
  const status = row.status as TesterStatus;
  if (status === "suspended") throw new CweAuthError(403, "tester_suspended");
  if (status === "revoked") throw new CweAuthError(403, "tester_revoked");
  const now = (dependencies.now ?? (() => new Date()))();
  if (status === "expired" || Number.isNaN(Date.parse(row.expires_at)) || Date.parse(row.expires_at) <= now.getTime()) {
    throw new CweAuthError(403, "tester_expired");
  }
  if (status !== "active") throw new CweAuthError(403, "tester_access_denied");
  return { ...session, testerStatus: status, expiresAt: row.expires_at };
}

export async function requireAdmin(request: Request, minimumRole: AdminRole, dependencies: AuthDependencies = {}): Promise<AdminContext> {
  const session = await requireSession(request, dependencies);
  if (session.aal !== "aal2") throw new CweAuthError(403, "admin_mfa_required");
  const env = runtimeEnv(dependencies.env);
  const config = authConfig(env);
  const query = new URLSearchParams({ select: "role", user_id: `eq.${session.userId}`, limit: "1" });
  const response = await supabaseRequest(config, session.accessToken, `/rest/v1/admin_roles?${query}`, dependencies);
  if (!response.ok) throw new CweAuthError(403, "admin_access_denied");
  const rows = await response.json() as Array<{ role?: unknown }>;
  const role = rows[0]?.role;
  if (!isAdminRole(role)) throw new CweAuthError(403, "admin_access_denied");
  if (!roleAtLeast(role, minimumRole)) throw new CweAuthError(403, "admin_role_insufficient");
  return { ...session, role };
}
