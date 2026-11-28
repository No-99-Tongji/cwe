import { NextResponse } from "next/server.js";

import { requireAal2Admin, serviceJson, writeAdminAudit } from "../../../lib/cwe-admin-server.ts";
import { consumeRateLimit, requireCsrf } from "../../../lib/cwe-security-server.ts";
import { adminError } from "../admin-response.ts";

const statuses = new Set(["pending", "in_progress", "fixed", "wont_fix"]);

export async function GET(request: Request) {
  try {
    await requireAal2Admin(request, "MANAGER");
    const feedback = await serviceJson("/rest/v1/feedback?select=id,user_id,page_path,issue,requested_change,requested_addition,requested_removal,status,admin_note,created_at,feedback_attachments(id,mime_type,byte_size),profiles(display_name)&order=created_at.desc");
    return NextResponse.json({ feedback });
  } catch (error) { return adminError(error, request, "feedback_list_denied"); }
}

export async function PATCH(request: Request) {
  try {
    await requireCsrf(request);
    await consumeRateLimit("admin_mutation", request);
    const admin = await requireAal2Admin(request, "MANAGER");
    const body = await request.json() as { id?: unknown; status?: unknown; adminNote?: unknown };
    if (typeof body.id !== "string" || typeof body.status !== "string" || !statuses.has(body.status) || (body.adminNote !== undefined && typeof body.adminNote !== "string")) return NextResponse.json({ error: "feedback_update_invalid" }, { status: 400 });
    await serviceJson(`/rest/v1/feedback?id=eq.${encodeURIComponent(body.id)}`, { method: "PATCH", headers: { "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ status: body.status, admin_note: typeof body.adminNote === "string" ? body.adminNote.slice(0, 4000) : null, updated_at: new Date().toISOString(), updated_by: admin.userId }) });
    await writeAdminAudit(admin, "feedback_updated", body.id, "success", { status: body.status });
    return new NextResponse(null, { status: 204 });
  } catch (error) { return adminError(error, request, "feedback_mutation_failed"); }
}
