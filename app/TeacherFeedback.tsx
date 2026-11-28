"use client";

import { FormEvent, useEffect, useState } from "react";

function csrf() {
  const item = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("__Host-cwe-csrf="));
  return item ? decodeURIComponent(item.slice("__Host-cwe-csrf=".length)) : "";
}

export function TeacherFeedback({ locale }: { locale: "zh" | "en" | "ko" | "ja" | "es" | "fr" }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const labels = locale === "zh" ? { button: "提交反馈", title: "教师反馈", issue: "发现的问题", change: "希望如何修改", add: "希望增加的功能", remove: "希望删除或简化的内容", image: "截图（可选）", send: "发送", saved: "反馈已提交。" } : { button: "Feedback", title: "Teacher feedback", issue: "What happened?", change: "What should change?", add: "What should be added?", remove: "What should be removed or simplified?", image: "Screenshot (optional)", send: "Send", saved: "Feedback submitted." };

  useEffect(() => { if (!open) return; void fetch("/api/feedback", { credentials: "same-origin" }); }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy) return; setBusy(true); setMessage("");
    try {
      const form = new FormData(event.currentTarget);
      form.set("pagePath", window.location.pathname);
      const response = await fetch("/api/feedback", { method: "POST", credentials: "same-origin", headers: { "X-CWE-CSRF": csrf() }, body: form });
      if (!response.ok) throw new Error("feedback_failed");
      event.currentTarget.reset(); setMessage(labels.saved);
    } catch { setMessage("Unable to submit feedback right now."); } finally { setBusy(false); }
  }

  return <><button type="button" className="teacher-feedback-open" onClick={() => setOpen(true)}>{labels.button}</button>{open && <div className="teacher-feedback-backdrop" onMouseDown={() => setOpen(false)}><section className="teacher-feedback-dialog" role="dialog" aria-modal="true" aria-label={labels.title} onMouseDown={(event) => event.stopPropagation()}><button type="button" className="teacher-feedback-close" onClick={() => setOpen(false)} aria-label="Close">×</button><h2>{labels.title}</h2><form onSubmit={submit}><label>{labels.issue}<textarea name="issue" required maxLength={4000} /></label><label>{labels.change}<textarea name="requestedChange" maxLength={4000} /></label><label>{labels.add}<textarea name="requestedAddition" maxLength={4000} /></label><label>{labels.remove}<textarea name="requestedRemoval" maxLength={4000} /></label><label>{labels.image}<input name="screenshots" type="file" accept="image/png,image/jpeg,image/webp" multiple /></label><button disabled={busy}>{labels.send}</button>{message && <p role="status">{message}</p>}</form></section></div>}</>;
}
