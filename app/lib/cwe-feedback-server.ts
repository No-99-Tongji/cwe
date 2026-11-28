import { requireAdmin, requireTester, type SessionContext } from "./cwe-auth-server.ts";
import { serviceJson } from "./cwe-admin-server.ts";
import { CweSecurityError, runtimeEnv, type CweEnvironment } from "./cwe-security-server.ts";

const maxAttachmentBytes = 5 * 1024 * 1024;
const allowedMimeTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

export class CweFeedbackError extends CweSecurityError {
  constructor(status: number, code: string) { super(status, code); this.name = "CweFeedbackError"; }
}

function config(env: CweEnvironment) {
  const url = env.SUPABASE_URL?.replace(/\/$/u, "");
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) throw new CweFeedbackError(503, "feedback_not_configured");
  return { url, serviceKey };
}

function clean(value: FormDataEntryValue | null, maxLength: number) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

async function storageRequest(path: string, init: RequestInit, env?: CweEnvironment) {
  const current = config(runtimeEnv(env));
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${current.serviceKey}`);
  headers.set("apikey", current.serviceKey);
  const response = await fetch(`${current.url}${path}`, { ...init, headers });
  if (!response.ok) throw new CweFeedbackError(502, "feedback_storage_unavailable");
  return response;
}

async function removeObject(path: string, env?: CweEnvironment) {
  try {
    await storageRequest("/storage/v1/object/cwe-beta-feedback", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: [path] }) }, env);
  } catch { /* Cleanup failure is intentionally not exposed to the teacher. */ }
}

function attachmentPath(userId: string, file: File) {
  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "image/webp" ? "webp" : "png";
  return `feedback/${userId}/${crypto.randomUUID()}.${extension}`;
}

export async function createFeedback(request: Request, form: FormData) {
  const tester = await requireTester(request);
  const pagePath = clean(form.get("pagePath"), 240);
  const issue = clean(form.get("issue"), 4000);
  if (!pagePath || !issue) throw new CweFeedbackError(400, "feedback_input_invalid");
  const files = form.getAll("screenshots").filter((value): value is File => value instanceof File && value.size > 0);
  if (files.length > 3) throw new CweFeedbackError(400, "feedback_attachment_count_invalid");
  const uploaded: Array<{ object_path: string; mime_type: string; byte_size: number }> = [];
  try {
    for (const file of files) {
      if (!allowedMimeTypes.has(file.type) || file.size > maxAttachmentBytes) throw new CweFeedbackError(400, "feedback_attachment_invalid");
      const objectPath = attachmentPath(tester.userId, file);
      await storageRequest(`/storage/v1/object/cwe-beta-feedback/${objectPath}`, { method: "POST", headers: { "Content-Type": file.type, "x-upsert": "false" }, body: file });
      uploaded.push({ object_path: objectPath, mime_type: file.type, byte_size: file.size });
    }
    const feedbackId = await serviceJson("/rest/v1/rpc/create_feedback_with_attachments", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ p_user_id: tester.userId, p_page_path: pagePath, p_issue: issue, p_requested_change: clean(form.get("requestedChange"), 4000), p_requested_addition: clean(form.get("requestedAddition"), 4000), p_requested_removal: clean(form.get("requestedRemoval"), 4000), p_attachments: uploaded }),
    });
    if (typeof feedbackId !== "string") throw new CweFeedbackError(502, "feedback_create_failed");
    return { id: feedbackId };
  } catch (error) {
    await Promise.all(uploaded.map((file) => removeObject(file.object_path)));
    throw error;
  }
}

export async function listOwnFeedback(request: Request) {
  const tester = await requireTester(request);
  const rows = await serviceJson(`/rest/v1/feedback?select=id,page_path,issue,status,created_at,feedback_attachments(id,mime_type,byte_size)&user_id=eq.${encodeURIComponent(tester.userId)}&order=created_at.desc`);
  return Array.isArray(rows) ? rows : [];
}

export async function attachmentAccess(request: Request, feedbackId: string, attachmentId: string): Promise<{ user: SessionContext; admin: boolean; objectPath: string; mimeType: string }> {
  let user: SessionContext;
  let admin = false;
  try {
    user = await requireTester(request);
  } catch {
    const context = await requireAdmin(request, "MANAGER");
    user = context; admin = true;
  }
  const filter = admin ? `feedback_id=eq.${encodeURIComponent(feedbackId)}&id=eq.${encodeURIComponent(attachmentId)}` : `feedback_id=eq.${encodeURIComponent(feedbackId)}&id=eq.${encodeURIComponent(attachmentId)}&user_id=eq.${encodeURIComponent(user.userId)}`;
  const rows = await serviceJson(`/rest/v1/feedback_attachments?select=object_path,mime_type&${filter}&limit=1`);
  const row = Array.isArray(rows) ? rows[0] as { object_path?: unknown; mime_type?: unknown } : null;
  if (!row || typeof row.object_path !== "string" || typeof row.mime_type !== "string") throw new CweFeedbackError(404, "feedback_attachment_not_found");
  return { user, admin, objectPath: row.object_path, mimeType: row.mime_type };
}

export async function downloadAttachment(path: string, mimeType: string) {
  const response = await storageRequest(`/storage/v1/object/cwe-beta-feedback/${path}`, { method: "GET" });
  return new Response(response.body, { headers: { "Content-Type": mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
