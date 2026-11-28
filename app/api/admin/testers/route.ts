import { NextResponse } from "next/server.js";

import { requireAal2Admin, serviceJson, writeAdminAudit } from "../../../lib/cwe-admin-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../lib/cwe-security-server.ts";
import { adminError } from "../admin-response.ts";

const validActions = new Set(["suspend", "restore", "revoke", "extend"]);

export async function GET(request: Request) {
  try {
    await requireAal2Admin(request, "MANAGER");
    const testers = await serviceJson("/rest/v1/tester_access?select=user_id,status,first_seen_at,last_seen_at,expires_at,profiles(display_name),invite_codes(display_prefix)&order=expires_at.asc");
    return NextResponse.json({ testers });
  } catch (error) {
    return adminError(error, request, "tester_list_denied");
  }
}

export async function PATCH(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_mutation", request);
    const admin = await requireAal2Admin(request, "MANAGER");
    const body = await request.json() as { userId?: unknown; action?: unknown; expiresAt?: unknown };
    if (typeof body.userId !== "string" || typeof body.action !== "string" || !validActions.has(body.action)) return NextResponse.json({ error: "tester_action_invalid" }, { status: 400 });
    const patch: Record<string, string> = { updated_at: new Date().toISOString(), updated_by: admin.userId };
    if (body.action === "suspend") { patch.status = "suspended"; patch.suspended_at = new Date().toISOString(); }
    if (body.action === "restore") { patch.status = "active"; }
    if (body.action === "revoke") { patch.status = "revoked"; patch.revoked_at = new Date().toISOString(); }
    if (body.action === "extend") {
      if (typeof body.expiresAt !== "string" || Number.isNaN(Date.parse(body.expiresAt)) || Date.parse(body.expiresAt) <= Date.now()) return NextResponse.json({ error: "tester_expiry_invalid" }, { status: 400 });
      patch.expires_at = body.expiresAt;
      patch.status = "active";
    }
    await serviceJson(`/rest/v1/tester_access?user_id=eq.${encodeURIComponent(body.userId)}`, { method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify(patch) });
    await writeAdminAudit(admin, `tester_${body.action}`, body.userId, "success");
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return adminError(error, request, "tester_mutation_failed");
  }
}
