"use client";

import { FormEvent, useEffect, useState } from "react";

function csrf() {
  const item = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("__Host-cwe-csrf="));
  return item ? decodeURIComponent(item.slice("__Host-cwe-csrf=".length)) : "";
}

async function request(path: string, body?: unknown) {
  return fetch(path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "Content-Type": "application/json", "X-CWE-CSRF": csrf() },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export function AdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [factorId, setFactorId] = useState<string | null>(null);
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [totpUri, setTotpUri] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { void request("/api/auth/session"); }, []);

  async function beginMfa() {
    const factors = await request("/api/admin/mfa/enroll");
    if (!factors.ok) throw new Error("mfa_unavailable");
    const existing = await factors.json() as { factorId?: unknown };
    if (typeof existing.factorId === "string") {
      setFactorId(existing.factorId);
      return;
    }
    const enrolled = await request("/api/admin/mfa/enroll", {});
    if (!enrolled.ok) throw new Error("mfa_unavailable");
    const result = await enrolled.json() as { factorId?: unknown; uri?: unknown };
    if (typeof result.factorId !== "string" || typeof result.uri !== "string") throw new Error("mfa_unavailable");
    setFactorId(result.factorId);
    setTotpUri(result.uri);
  }

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError("");
    try {
      const response = await request("/api/admin/login", { email, password });
      if (!response.ok) throw new Error("login_failed");
      const result = await response.json() as { mfaRequired?: unknown };
      if (result.mfaRequired === false) { window.location.assign("/admin"); return; }
      await beginMfa();
    } catch {
      setError("Sign-in failed. Check the administrator account and try again.");
    } finally { setBusy(false); }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!factorId || busy) return;
    setBusy(true); setError("");
    try {
      const challenge = challengeId ?? await (async () => {
        const response = await request("/api/admin/mfa/challenge", { factorId });
        if (!response.ok) throw new Error("challenge_failed");
        const result = await response.json() as { challengeId?: unknown };
        if (typeof result.challengeId !== "string") throw new Error("challenge_failed");
        setChallengeId(result.challengeId);
        return result.challengeId;
      })();
      const response = await request("/api/admin/mfa/verify", { factorId, challengeId: challenge, code });
      if (!response.ok) throw new Error("verify_failed");
      window.location.assign("/admin");
    } catch {
      setChallengeId(null);
      setError("The verification code could not be confirmed. Try a new code.");
    } finally { setBusy(false); }
  }

  const secret = totpUri ? new URL(totpUri).searchParams.get("secret") : null;
  return <main className="admin-shell"><section className="admin-auth-card"><img src="/cwe-logo.jpeg" alt="CWE" /><h1>CWE beta administration</h1>{!factorId ? <form onSubmit={login}><label>Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" required /></label><label>Password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required /></label><button disabled={busy}>Continue</button></form> : <form onSubmit={verify}>{totpUri && <p className="admin-mfa-secret">Add this one-time secret to your authenticator app: <code>{secret}</code></p>}<label>Authenticator code<input inputMode="numeric" pattern="[0-9]{6}" value={code} onChange={(event) => setCode(event.target.value)} autoComplete="one-time-code" required /></label><button disabled={busy}>Verify</button></form>}{error && <p role="alert" className="admin-error">{error}</p>}</section></main>;
}
