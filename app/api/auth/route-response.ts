import { NextResponse } from "next/server.js";

import { clearSessionCookies, csrfCookie } from "../../lib/cwe-invite-server.ts";
import { CweSecurityError } from "../../lib/cwe-security-server.ts";

export function appendCookies(response: NextResponse, cookies: string[]) {
  for (const value of cookies) response.headers.append("Set-Cookie", value);
  return response;
}

export function anonymousSessionResponse(status = 200) {
  return appendCookies(NextResponse.json({ authenticated: false }, { status }), [csrfCookie()]);
}

export function authErrorResponse(error: unknown) {
  const status = error instanceof CweSecurityError ? error.status : 500;
  const code = error instanceof CweSecurityError ? error.code : "auth_unavailable";
  const response = NextResponse.json({ authenticated: false, error: code }, { status });
  // A 403 can mean a valid administrator session reached the teacher-only gate.
  // Preserve it so navigating back to /admin does not silently sign that user out.
  if (status === 401) appendCookies(response, clearSessionCookies());
  return response;
}

export function inviteErrorResponse(error: unknown) {
  const status = error instanceof CweSecurityError ? error.status : 500;
  const code = error instanceof CweSecurityError ? error.code : "invite_unavailable";
  return NextResponse.json({ authenticated: false, error: code }, { status });
}
