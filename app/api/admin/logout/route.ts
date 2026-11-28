import { NextResponse } from "next/server.js";

import { clearSessionCookies } from "../../../lib/cwe-invite-server.ts";
import { requireCsrf } from "../../../lib/cwe-security-server.ts";
import { adminError, appendCookies } from "../admin-response.ts";

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    return appendCookies(new NextResponse(null, { status: 204 }), clearSessionCookies());
  } catch (error) {
    return adminError(error);
  }
}
