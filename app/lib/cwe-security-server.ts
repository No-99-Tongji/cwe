export class CweSecurityError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.name = "CweSecurityError";
    this.status = status;
    this.code = code;
  }
}

export type CweEnvironment = Record<string, string | undefined>;

export type SecurityDependencies = {
  env?: CweEnvironment;
  fetchImpl?: typeof fetch;
};

const textEncoder = new TextEncoder();

export function readCookie(request: Request, name: string) {
  const cookie = request.headers.get("cookie") ?? "";
  for (const part of cookie.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return null;
}

export function runtimeEnv(override?: CweEnvironment) {
  return override ?? ((typeof process === "undefined" ? {} : process.env) as CweEnvironment);
}

export function requireInviteOnly(env: CweEnvironment) {
  if (env.AUTH_MODE !== "invite_only") {
    throw new CweSecurityError(503, "auth_not_configured");
  }
}

function secureEqual(left: string, right: string) {
  const a = textEncoder.encode(left);
  const b = textEncoder.encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a[index] ^ b[index];
  return difference === 0;
}

export async function hmacHex(secret: string, value: string) {
  const key = await crypto.subtle.importKey("raw", textEncoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, textEncoder.encode(value));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function requireCsrf(request: Request, dependencies: SecurityDependencies = {}) {
  const env = runtimeEnv(dependencies.env);
  requireInviteOnly(env);
  const expectedOrigin = env.CWE_APP_ORIGIN;
  const origin = request.headers.get("origin");
  const csrfCookie = readCookie(request, "__Host-cwe-csrf");
  const csrfHeader = request.headers.get("x-cwe-csrf");
  if (!expectedOrigin || origin !== expectedOrigin || !csrfCookie || !csrfHeader || !secureEqual(csrfCookie, csrfHeader)) {
    throw new CweSecurityError(403, "csrf_invalid");
  }
}

function requestSubject(request: Request) {
  return request.headers.get("cf-connecting-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "anonymous";
}

const rateLimitSettings: Record<string, { limit: number; windowSeconds: number }> = {
  invite_redeem: { limit: 6, windowSeconds: 15 * 60 },
  admin_login: { limit: 8, windowSeconds: 15 * 60 },
  admin_mfa: { limit: 8, windowSeconds: 15 * 60 },
  feedback_upload: { limit: 12, windowSeconds: 15 * 60 },
  admin_mutation: { limit: 60, windowSeconds: 15 * 60 },
};

export async function consumeRateLimit(scope: keyof typeof rateLimitSettings | string, request: Request, dependencies: SecurityDependencies = {}) {
  const env = runtimeEnv(dependencies.env);
  requireInviteOnly(env);
  const endpoint = env.SUPABASE_URL?.replace(/\/$/u, "");
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const pepper = env.CWE_RATE_LIMIT_PEPPER;
  if (!endpoint || !serviceKey || !pepper) throw new CweSecurityError(503, "rate_limit_not_configured");
  const settings = rateLimitSettings[scope] ?? rateLimitSettings.admin_mutation;
  const subjectHash = await hmacHex(pepper, requestSubject(request));
  const fetchImpl = dependencies.fetchImpl ?? fetch;
  const response = await fetchImpl(`${endpoint}/rest/v1/rpc/cwe_consume_rate_limit`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      p_scope: scope,
      p_subject_hash: subjectHash,
      p_limit: settings.limit,
      p_window_seconds: settings.windowSeconds,
    }),
  });
  if (!response.ok) throw new CweSecurityError(503, "rate_limit_unavailable");
  const body = await response.json() as boolean | { allowed?: boolean };
  const allowed = typeof body === "boolean" ? body : body.allowed === true;
  if (!allowed) throw new CweSecurityError(429, "rate_limit_exceeded");
  return true;
}
