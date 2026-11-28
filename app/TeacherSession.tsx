"use client";

import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

const TeacherSessionContext = createContext<{ authenticated: boolean; signOut: () => Promise<void> } | null>(null);

function csrfToken() {
  const item = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("__Host-cwe-csrf="));
  return item ? decodeURIComponent(item.slice("__Host-cwe-csrf=".length)) : "";
}

async function hasTeacherSession() {
  const response = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) return false;
  const body = await response.json() as { authenticated?: unknown };
  return body.authenticated === true;
}

export function TeacherSessionProvider({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    void hasTeacherSession().catch(() => false).then((authenticated) => {
      if (active) setAuthenticated(authenticated);
    });
    return () => { active = false; };
  }, []);

  async function signOut() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-CWE-CSRF": csrfToken() },
      });
    } finally {
      setAuthenticated(false);
    }
  }

  return <TeacherSessionContext.Provider value={{ authenticated, signOut }}>{children}</TeacherSessionContext.Provider>;
}

export function TeacherSessionOnly({ children }: { children: ReactNode }) {
  return useContext(TeacherSessionContext)?.authenticated ? children : null;
}

export function TeacherSessionControl({ label }: { label?: string }) {
  const session = useContext(TeacherSessionContext);
  if (!session?.authenticated) return null;
  return <button className="ghost-button beta-sign-out" type="button" onClick={() => void session.signOut()}>{label ?? "Sign out"}</button>;
}
