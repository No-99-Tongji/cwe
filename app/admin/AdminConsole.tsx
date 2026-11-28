"use client";

import { useEffect, useState } from "react";

function csrf() {
  const item = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("__Host-cwe-csrf="));
  return item ? decodeURIComponent(item.slice("__Host-cwe-csrf=".length)) : "";
}

type Overview = { admin: { role: "OWNER" | "MANAGER" }; maxTesters: number; testers: number; active: number; pendingInvites: number; expired: number; suspended: number };
type Invite = { id: string; display_prefix: string; status: string; expires_at: string };
type Tester = { user_id: string; status: string; expires_at: string; profiles?: { display_name?: string }; invite_codes?: { display_prefix?: string } };
type Feedback = { id: string; page_path: string; issue: string; status: string; created_at: string; feedback_attachments?: Array<{ id: string; mime_type: string }>; profiles?: { display_name?: string } };
type Administrator = { user_id: string; role: "OWNER" | "MANAGER"; profiles?: { display_name?: string } };

export function AdminConsole() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [count, setCount] = useState(1);
  const [expiresAt, setExpiresAt] = useState("");
  const [newCodes, setNewCodes] = useState<string[]>([]);
  const [testers, setTesters] = useState<Tester[]>([]);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [administrators, setAdministrators] = useState<Administrator[]>([]);
  const [managerUserId, setManagerUserId] = useState("");
  const [managerName, setManagerName] = useState("");
  const [error, setError] = useState("");

  async function load() {
    const [overviewResponse, invitesResponse, testersResponse, feedbackResponse] = await Promise.all([fetch("/api/admin/overview", { credentials: "same-origin" }), fetch("/api/admin/invites", { credentials: "same-origin" }), fetch("/api/admin/testers", { credentials: "same-origin" }), fetch("/api/admin/feedback", { credentials: "same-origin" })]);
    if (overviewResponse.status === 401 || overviewResponse.status === 403) { window.location.assign("/admin/login"); return; }
    if (!overviewResponse.ok || !invitesResponse.ok || !testersResponse.ok || !feedbackResponse.ok) throw new Error("load_failed");
    const loadedOverview = await overviewResponse.json() as Overview;
    setOverview(loadedOverview); setInvites((await invitesResponse.json()).invites ?? []); setTesters((await testersResponse.json()).testers ?? []); setFeedback((await feedbackResponse.json()).feedback ?? []);
    if (loadedOverview.admin.role === "OWNER") {
      const administratorsResponse = await fetch("/api/admin/administrators", { credentials: "same-origin" });
      if (!administratorsResponse.ok) throw new Error("admin_list_failed");
      setAdministrators((await administratorsResponse.json()).administrators ?? []);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void load().catch(() => setError("The administration data could not be loaded.")); }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  async function createInvites(event: React.FormEvent) {
    event.preventDefault(); setError(""); setNewCodes([]);
    try {
      const response = await fetch("/api/admin/invites", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CWE-CSRF": csrf() }, body: JSON.stringify({ count, expiresAt }) });
      if (!response.ok) throw new Error("invite_failed");
      const body = await response.json() as { codes?: unknown };
      setNewCodes(Array.isArray(body.codes) ? body.codes.filter((value): value is string => typeof value === "string") : []);
      await load();
    } catch { setError("Invitation codes could not be created. Check remaining capacity and expiry."); }
  }

  async function signOut() {
    await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin", headers: { "X-CWE-CSRF": csrf() } });
    window.location.assign("/admin/login");
  }

  async function updateTester(userId: string, action: "suspend" | "restore" | "revoke") {
    const response = await fetch("/api/admin/testers", { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CWE-CSRF": csrf() }, body: JSON.stringify({ userId, action }) });
    if (!response.ok) { setError("The teacher access status could not be updated."); return; }
    await load();
  }

  async function updateFeedback(id: string, status: string) {
    const response = await fetch("/api/admin/feedback", { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CWE-CSRF": csrf() }, body: JSON.stringify({ id, status }) });
    if (!response.ok) { setError("The feedback status could not be updated."); return; }
    await load();
  }

  async function grantManager(event: React.FormEvent) {
    event.preventDefault();
    const response = await fetch("/api/admin/administrators", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CWE-CSRF": csrf() }, body: JSON.stringify({ userId: managerUserId, displayName: managerName }) });
    if (!response.ok) { setError("The manager role could not be granted."); return; }
    setManagerUserId(""); setManagerName(""); await load();
  }

  async function revokeManager(userId: string) {
    const response = await fetch("/api/admin/administrators", { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json", "X-CWE-CSRF": csrf() }, body: JSON.stringify({ userId, action: "revoke_manager" }) });
    if (!response.ok) { setError("The manager role could not be revoked."); return; }
    await load();
  }

  return <main className="admin-shell"><header className="admin-header"><div><strong>CWE beta administration</strong>{overview && <span>{overview.admin.role}</span>}</div><button onClick={() => void signOut()}>Sign out</button></header>{error && <p className="admin-error" role="alert">{error}</p>}{overview && <><section className="admin-overview"><article><strong>{overview.testers}/{overview.maxTesters}</strong><span>Teachers</span></article><article><strong>{overview.active}</strong><span>Active</span></article><article><strong>{overview.pendingInvites}</strong><span>Available invitations</span></article><article><strong>{overview.expired + overview.suspended}</strong><span>Inactive</span></article></section><section className="admin-grid"><article><h2>Invitations</h2><form onSubmit={createInvites}><label>Count<input type="number" min="1" max="20" value={count} onChange={(event) => setCount(Number(event.target.value))} /></label><label>Expires<input type="datetime-local" value={expiresAt} onChange={(event) => setExpiresAt(event.target.value)} required /></label><button>Create invitation codes</button></form>{newCodes.length > 0 && <div className="admin-codes"><strong>Copy now: codes are not shown again.</strong>{newCodes.map((code) => <code key={code}>{code}</code>)}</div>}<ul>{invites.map((invite) => <li key={invite.id}><code>{invite.display_prefix}…</code><span>{invite.status}</span><time>{new Date(invite.expires_at).toLocaleString()}</time></li>)}</ul></article><article><h2>Teachers</h2><ul>{testers.map((tester) => <li key={tester.user_id}><strong>{tester.profiles?.display_name ?? tester.user_id}</strong><span>{tester.status}</span><span><button onClick={() => void updateTester(tester.user_id, tester.status === "active" ? "suspend" : "restore")}>{tester.status === "active" ? "Suspend" : "Restore"}</button><button onClick={() => void updateTester(tester.user_id, "revoke")}>Revoke</button></span></li>)}</ul></article><article><h2>Feedback</h2><ul>{feedback.map((item) => <li key={item.id}><strong>{item.profiles?.display_name ?? "Teacher"}</strong><span>{item.page_path}</span><p>{item.issue}</p>{item.feedback_attachments?.map((attachment) => <a key={attachment.id} href={`/api/feedback/${item.id}/attachment/${attachment.id}`} target="_blank" rel="noreferrer">View private screenshot</a>)}<select value={item.status} onChange={(event) => void updateFeedback(item.id, event.target.value)}><option value="pending">Pending</option><option value="in_progress">In progress</option><option value="fixed">Fixed</option><option value="wont_fix">Won&apos;t fix</option></select></li>)}</ul></article>{overview.admin.role === "OWNER" && <article><h2>System management</h2><p>Invite-only mode is locked. Public access cannot be enabled from this console.</p><form onSubmit={grantManager}><label>Existing Auth user UUID<input value={managerUserId} onChange={(event) => setManagerUserId(event.target.value)} required /></label><label>Manager name<input value={managerName} onChange={(event) => setManagerName(event.target.value)} required /></label><button>Grant MANAGER</button></form><ul>{administrators.filter((administrator) => administrator.role === "MANAGER").map((administrator) => <li key={administrator.user_id}><span>{administrator.profiles?.display_name ?? administrator.user_id}</span><button onClick={() => void revokeManager(administrator.user_id)}>Revoke MANAGER</button></li>)}</ul></article>}</section></>}</main>;
}
