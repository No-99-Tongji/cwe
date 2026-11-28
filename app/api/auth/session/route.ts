import { NextResponse } from "next/server.js";

import { restoreTesterSession } from "../../../lib/cwe-invite-server.ts";
import { readCookie } from "../../../lib/cwe-security-server.ts";
import { anonymousSessionResponse, appendCookies, authErrorResponse } from "../route-response.ts";

export async function GET(request: Request) {
  const accessToken = readCookie(request, "__Host-cwe-access");
  const refreshToken = readCookie(request, "__Host-cwe-refresh");
  if (!accessToken && !refreshToken) return anonymousSessionResponse();

  try {
    const restored = await restoreTesterSession(request);
    const response = NextResponse.json({ authenticated: true, tester: { id: restored.session.userId } });
    return appendCookies(response, restored.cookies);
  } catch (error) {
    return authErrorResponse(error);
  }
}
