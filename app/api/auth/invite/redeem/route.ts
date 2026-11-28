import { NextResponse } from "next/server.js";

import { redeemInvite } from "../../../../lib/cwe-invite-server.ts";
import { requireCsrf } from "../../../../lib/cwe-security-server.ts";
import { appendCookies, inviteErrorResponse } from "../../route-response.ts";

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    const body = await request.json();
    const redeemed = await redeemInvite(body, { request });
    const response = NextResponse.json({ authenticated: true, tester: { id: redeemed.userId, displayName: redeemed.displayName } }, { status: 201 });
    return appendCookies(response, redeemed.cookies);
  } catch (error) {
    return inviteErrorResponse(error);
  }
}
