import { NextResponse } from "next/server.js";

import { requireAal2Admin, serviceJson } from "../../../lib/cwe-admin-server.ts";
import { adminError } from "../admin-response.ts";

async function count(path: string) {
  const rows = await serviceJson(path);
  return Array.isArray(rows) ? rows.length : 0;
}

export async function GET(request: Request) {
  try {
    const admin = await requireAal2Admin(request, "MANAGER");
    const [testers, active, pendingInvites, expired, suspended] = await Promise.all([
      count("/rest/v1/tester_access?select=user_id"),
      count("/rest/v1/tester_access?select=user_id&status=eq.active"),
      count("/rest/v1/invite_codes?select=id&status=eq.available"),
      count("/rest/v1/tester_access?select=user_id&status=eq.expired"),
      count("/rest/v1/tester_access?select=user_id&status=eq.suspended"),
    ]);
    return NextResponse.json({ admin: { role: admin.role }, maxTesters: 20, testers, active, pendingInvites, expired, suspended });
  } catch (error) {
    return adminError(error);
  }
}
