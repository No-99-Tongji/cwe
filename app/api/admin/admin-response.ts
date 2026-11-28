import { NextResponse } from "next/server.js";

import { CweAuthError } from "../../lib/cwe-auth-server.ts";
import { auditAdminFailure } from "../../lib/cwe-admin-server.ts";
import { clearSessionCookies } from "../../lib/cwe-invite-server.ts";
import { CweSecurityError } from "../../lib/cwe-security-server.ts";

export function appendCookies(response: NextResponse, cookies: string[]) {
  for (const value of cookies) response.headers.append("Set-Cookie", value);
  return response;
}

export async function adminError(error: unknown, request?: Request, action?: string) {
  if (request && action) await auditAdminFailure(request, action, error);
  const status = error instanceof CweSecurityError ? error.status : 500;
  const code = error instanceof CweSecurityError ? error.code : "admin_unavailable";
  const response = NextResponse.json({ error: code }, { status });
  if (error instanceof CweAuthError && status === 401) appendCookies(response, clearSessionCookies());
  return response;
}
