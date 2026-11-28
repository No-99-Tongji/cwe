import { NextResponse } from "next/server.js";

import { createInviteBatch, requireAal2Admin, serviceJson, writeAdminAudit } from "../../../lib/cwe-admin-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../lib/cwe-security-server.ts";
import { adminError } from "../admin-response.ts";

export async function GET(request: Request) {
  try {
    await requireAal2Admin(request, "MANAGER");
    const rows = await serviceJson("/rest/v1/invite_codes?select=id,display_prefix,status,expires_at,created_at,redeemed_at&order=created_at.desc");
    return NextResponse.json({ invites: rows });
  } catch (error) {
    return adminError(error, request, "invite_list_denied");
  }
}

export async function POST(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_mutation", request);
    const admin = await requireAal2Admin(request, "MANAGER");
    const body = await request.json();
    return NextResponse.json(await createInviteBatch(admin, body), { status: 201 });
  } catch (error) {
    return adminError(error, request, "invite_batch_create_failed");
  }
}

export async function PATCH(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_mutation", request);
    const admin = await requireAal2Admin(request, "MANAGER");
    const body = await request.json() as { id?: unknown; action?: unknown };
    if (typeof body.id !== "string" || body.action !== "revoke") return NextResponse.json({ error: "invite_action_invalid" }, { status: 400 });
    await serviceJson(`/rest/v1/invite_codes?id=eq.${encodeURIComponent(body.id)}&status=eq.available`, { method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ status: "revoked", revoked_at: new Date().toISOString(), revoked_by: admin.userId }) });
    await writeAdminAudit(admin, "invite_revoked", body.id, "success");
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return adminError(error, request, "invite_revoke_failed");
  }
}
