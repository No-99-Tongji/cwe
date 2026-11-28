import { NextResponse } from "next/server.js";

import { createTotpChallenge } from "../../../../lib/cwe-admin-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../../lib/cwe-security-server.ts";
import { adminError } from "../../admin-response.ts";

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_mfa", request);
    const body = await request.json();
    return NextResponse.json(await createTotpChallenge(request, body.factorId));
  } catch (error) {
    return adminError(error, request, "mfa_challenge_failed");
  }
}
