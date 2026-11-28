import { NextResponse } from "next/server.js";

import { signInAdministrator } from "../../../lib/cwe-admin-server.ts";
import { sessionCookies } from "../../../lib/cwe-invite-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../lib/cwe-security-server.ts";
import { adminError, appendCookies } from "../admin-response.ts";

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_login", request);
    const body = await request.json();
    const result = await signInAdministrator(body.email, body.password);
    const response = NextResponse.json({ role: result.admin.role, mfaRequired: result.admin.aal !== "aal2" });
    return appendCookies(response, sessionCookies(result.tokens));
  } catch (error) {
    return adminError(error);
  }
}
