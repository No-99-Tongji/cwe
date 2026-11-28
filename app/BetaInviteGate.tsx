"use client";

import { createContext, type FormEvent, type ReactNode, useContext, useEffect, useState } from "react";

type GateLocale = "zh" | "en" | "ko" | "ja" | "es" | "fr";
type GateState = "checking" | "anonymous" | "authenticated" | "unavailable";

type GateCopy = {
  title: string;
  detail: string;
  code: string;
  name: string;
  start: string;
  checking: string;
  unavailable: string;
  signOut: string;
  invalid: string;
};

const copy: Record<GateLocale, GateCopy> = {
  zh: { title: "教师内测", detail: "请输入管理员发放的邀请码。", code: "邀请码", name: "教师称呼", start: "开始内测", checking: "正在验证安全会话…", unavailable: "目前无法连接内测服务，请稍后重试。", signOut: "退出内测", invalid: "邀请码不可用，或内测名额已满。" },
  en: { title: "Teacher beta", detail: "Enter an invitation code issued by an administrator.", code: "Invitation code", name: "Teacher name", start: "Start beta", checking: "Checking secure session…", unavailable: "The beta service is unavailable. Please try again later.", signOut: "Sign out", invalid: "This invitation code is unavailable or the beta is full." },
  ko: { title: "교사 베타", detail: "관리자가 발급한 초대 코드를 입력하세요.", code: "초대 코드", name: "교사 이름", start: "베타 시작", checking: "보안 세션을 확인하는 중…", unavailable: "베타 서비스에 연결할 수 없습니다. 잠시 후 다시 시도하세요.", signOut: "로그아웃", invalid: "초대 코드를 사용할 수 없거나 베타 정원이 찼습니다." },
  ja: { title: "教師ベータ", detail: "管理者が発行した招待コードを入力してください。", code: "招待コード", name: "先生のお名前", start: "ベータを開始", checking: "安全なセッションを確認中…", unavailable: "ベータサービスに接続できません。後でもう一度お試しください。", signOut: "ログアウト", invalid: "この招待コードは利用できないか、ベータの定員に達しています。" },
  es: { title: "Beta para docentes", detail: "Introduce un código de invitación emitido por un administrador.", code: "Código de invitación", name: "Nombre del docente", start: "Iniciar beta", checking: "Verificando la sesión segura…", unavailable: "El servicio beta no está disponible. Vuelve a intentarlo más tarde.", signOut: "Cerrar sesión", invalid: "Este código no está disponible o la beta está completa." },
  fr: { title: "Bêta enseignants", detail: "Saisissez un code d'invitation fourni par un administrateur.", code: "Code d'invitation", name: "Nom de l'enseignant", start: "Commencer la bêta", checking: "Vérification de la session sécurisée…", unavailable: "Le service bêta est indisponible. Réessayez plus tard.", signOut: "Se déconnecter", invalid: "Ce code n'est pas disponible ou la bêta est complète." },
};

const BetaSessionContext = createContext<{ state: GateState; signOut: () => Promise<void> } | null>(null);

function csrfToken() {
  const item = document.cookie.split(";").map((value) => value.trim()).find((value) => value.startsWith("__Host-cwe-csrf="));
  return item ? decodeURIComponent(item.slice("__Host-cwe-csrf=".length)) : "";
}

async function sessionState() {
  const response = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error("session_unavailable");
  const body = await response.json() as { authenticated?: unknown };
  return body.authenticated === true;
}

export function BetaSessionControl({ label }: { label?: string }) {
  const session = useContext(BetaSessionContext);
  if (!session || session.state !== "authenticated") return null;
  return <button className="ghost-button beta-sign-out" type="button" onClick={() => void session.signOut()}>{label ?? "Sign out"}</button>;
}

export function BetaInviteGate({ locale, children }: { locale: GateLocale; children: ReactNode }) {
  const [state, setState] = useState<GateState>("checking");
  const [inviteCode, setInviteCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const text = copy[locale];

  useEffect(() => {
    let active = true;
    void sessionState().then((authenticated) => {
      if (active) setState(authenticated ? "authenticated" : "anonymous");
    }).catch(() => {
      if (active) setState("unavailable");
    });
    return () => { active = false; };
  }, []);

  async function redeem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/auth/invite/redeem", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CWE-CSRF": csrfToken() },
        body: JSON.stringify({ inviteCode, displayName }),
      });
      const body = await response.json() as { authenticated?: unknown };
      if (!response.ok || body.authenticated !== true) throw new Error("invite_unavailable");
      setState("authenticated");
    } catch {
      setError(text.invalid);
    } finally {
      setSubmitting(false);
    }
  }

  async function signOut() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: { "X-CWE-CSRF": csrfToken() },
      });
    } finally {
      setInviteCode("");
      setDisplayName("");
      setError("");
      setState("anonymous");
    }
  }

  if (state === "authenticated") {
    return <BetaSessionContext.Provider value={{ state, signOut }}>{children}</BetaSessionContext.Provider>;
  }

  return (
    <main className="beta-invite-gate" aria-live="polite">
      <section className="beta-invite-panel">
        <img src="/cwe-logo.jpeg" alt="CWE" className="beta-invite-logo" />
        <h1>{text.title}</h1>
        {state === "checking" ? <p>{text.checking}</p> : state === "unavailable" ? <p role="alert">{text.unavailable}</p> : (
          <form onSubmit={redeem} className="beta-invite-form">
            <p>{text.detail}</p>
            <label>{text.code}<input value={inviteCode} onChange={(event) => setInviteCode(event.target.value)} autoComplete="off" required /></label>
            <label>{text.name}<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" required /></label>
            {error && <p className="beta-invite-error" role="alert">{error}</p>}
            <button type="submit" disabled={submitting}>{text.start}</button>
          </form>
        )}
      </section>
    </main>
  );
}
