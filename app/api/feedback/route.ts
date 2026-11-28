import { NextResponse } from "next/server.js";

import { createFeedback, listOwnFeedback } from "../../lib/cwe-feedback-server.ts";
import { consumeRateLimit, CweSecurityError, requireCsrf } from "../../lib/cwe-security-server.ts";

function errorResponse(error: unknown) {
  const status = error instanceof CweSecurityError ? error.status : 500;
  const code = error instanceof CweSecurityError ? error.code : "feedback_unavailable";
  return NextResponse.json({ error: code }, { status });
}

export async function GET(request: Request) {
  try { return NextResponse.json({ feedback: await listOwnFeedback(request) }); } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("feedback_upload", request);
    return NextResponse.json(await createFeedback(request, await request.formData()), { status: 201 });
  } catch (error) { return errorResponse(error); }
}
