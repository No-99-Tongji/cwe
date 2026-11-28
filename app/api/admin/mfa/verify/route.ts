import { NextResponse } from "next/server.js";

import { verifyTotpChallenge } from "../../../../lib/cwe-admin-server.ts";
import { sessionCookies } from "../../../../lib/cwe-invite-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../../lib/cwe-security-server.ts";
import { adminError, appendCookies } from "../../admin-response.ts";

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_mfa", request);
    const body = await request.json();
    const tokens = await verifyTotpChallenge(request, body);
    const response = NextResponse.json({ verified: true });
    return appendCookies(response, sessionCookies(tokens));
  } catch (error) {
    return adminError(error, request, "mfa_verify_failed");
  }
}
