import { NextResponse } from "next/server.js";

import { requireAal2Admin, serviceJson, writeAdminAudit } from "../../../lib/cwe-admin-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../lib/cwe-security-server.ts";
import { adminError } from "../admin-response.ts";

export async function GET(request: Request) {
  try {
    await requireAal2Admin(request, "OWNER");
    const administrators = await serviceJson("/rest/v1/admin_roles?select=user_id,role,created_at,profiles(display_name)&order=created_at.asc");
    return NextResponse.json({ administrators });
  } catch (error) { return adminError(error, request, "administrator_list_denied"); }
}

export async function POST(request: Request) {
  try {
    await requireCsrf(request); await consumeRateLimit("admin_mutation", request);
    const owner = await requireAal2Admin(request, "OWNER");
    const body = await request.json() as { userId?: unknown; displayName?: unknown };
    if (typeof body.userId !== "string" || !/^[0-9a-f-]{36}$/iu.test(body.userId) || typeof body.displayName !== "string" || body.displayName.trim().length < 1 || body.displayName.trim().length > 60) return NextResponse.json({ error: "manager_input_invalid" }, { status: 400 });
    const existing = await serviceJson(`/rest/v1/admin_roles?select=role&user_id=eq.${encodeURIComponent(body.userId)}&limit=1`) as Array<{ role?: unknown }>;
    if (existing[0]?.role === "OWNER") return NextResponse.json({ error: "manager_owner_protected" }, { status: 409 });
    if (existing[0]?.role === "MANAGER") return new NextResponse(null, { status: 204 });
    await serviceJson("/rest/v1/profiles", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ user_id: body.userId, display_name: body.displayName.trim(), account_kind: "administrator" }) });
    await serviceJson("/rest/v1/admin_roles", { method: "POST", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ user_id: body.userId, role: "MANAGER", created_by: owner.userId }) });
    await writeAdminAudit(owner, "manager_granted", body.userId, "success");
    return new NextResponse(null, { status: 204 });
  } catch (error) { return adminError(error, request, "manager_grant_failed"); }
}

export async function PATCH(request: Request) {
  try {
    await requireCsrf(request); await consumeRateLimit("admin_mutation", request);
    const owner = await requireAal2Admin(request, "OWNER");
    const body = await request.json() as { userId?: unknown; action?: unknown };
    if (typeof body.userId !== "string" || body.action !== "revoke_manager") return NextResponse.json({ error: "manager_action_invalid" }, { status: 400 });
    await serviceJson(`/rest/v1/admin_roles?user_id=eq.${encodeURIComponent(body.userId)}&role=eq.MANAGER`, { method: "DELETE", headers: { Prefer: "return=minimal" } });
    await writeAdminAudit(owner, "manager_revoked", body.userId, "success");
    return new NextResponse(null, { status: 204 });
  } catch (error) { return adminError(error, request, "manager_revoke_failed"); }
}
