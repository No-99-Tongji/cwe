import { attachmentAccess, downloadAttachment } from "../../../../../lib/cwe-feedback-server.ts";
import { CweSecurityError } from "../../../../../lib/cwe-security-server.ts";

export async function GET(request: Request, context: { params: Promise<{ feedbackId: string; attachmentId: string }> }) {
  try {
    const { feedbackId, attachmentId } = await context.params;
    const access = await attachmentAccess(request, feedbackId, attachmentId);
    return downloadAttachment(access.objectPath, access.mimeType);
  } catch (error) {
    const status = error instanceof CweSecurityError ? error.status : 500;
    const code = error instanceof CweSecurityError && error.status !== 500 ? error.code : "feedback_attachment_not_found";
    return Response.json({ error: code }, { status });
  }
}
