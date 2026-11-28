import { NextResponse } from "next/server.js";

import { listTotpFactors, startTotpEnrollment } from "../../../../lib/cwe-admin-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../../lib/cwe-security-server.ts";
import { adminError } from "../../admin-response.ts";

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_mfa", request);
    const enrollment = await startTotpEnrollment(request);
    return NextResponse.json(enrollment);
  } catch (error) {
    return adminError(error, request, "mfa_enroll_failed");
  }
}

export async function GET(request: Request) {
  try {
    return NextResponse.json(await listTotpFactors(request));
  } catch (error) {
    return adminError(error, request, "mfa_status_denied");
  }
}
