// /oauth/consent: where an AI app (Claude, ChatGPT, …) asks to connect to the user's web
// projects through the remote MCP server (api/mcp.ts). Supabase Auth's OAuth 2.1 server
// sends the browser here with ?authorization_id=…; the user signs in (a real account,
// not a guest), sees which app is asking, and allows or cancels. Supabase then sends the
// browser back to the app. Set this path as the Authorization Path in Supabase
// (Authentication > OAuth Server).
import React, { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { useLang } from "./i18n";
import { track } from "./analytics";

type Details = { clientName: string; clientUri?: string; logo?: string; redirectHost?: string };

const box: React.CSSProperties = {
  width: 420, maxWidth: "100%", backgroundColor: "var(--bg-panel)", border: "1px solid var(--border-2)", borderRadius: 14,
  padding: 22, boxShadow: "0 12px 30px var(--overlay-2)", color: "var(--text)",
};
const input: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", padding: "9px 11px", borderRadius: 8, border: "1px solid var(--border-3)",
  backgroundColor: "var(--bg)", color: "var(--text)", fontSize: 14, marginBottom: 10,
};
const primary: React.CSSProperties = {
  borderRadius: 8, border: "none", backgroundColor: "var(--accent)", color: "#fff", cursor: "pointer", padding: "9px 16px", fontSize: 14, fontWeight: 700,
};
const secondary: React.CSSProperties = {
  borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "9px 16px", fontSize: 14,
};

export const OAuthConsent: React.FC = () => {
  const { t } = useLang();
  const authorizationId = new URLSearchParams(window.location.search).get("authorization_id") ?? "";
  const [stage, setStage] = useState<"loading" | "signin" | "consent" | "working" | "invalid">("loading");
  const [details, setDetails] = useState<Details | null>(null);
  const [isPro, setIsPro] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const loadDetails = async () => {
    if (!authorizationId) return setStage("invalid");
    const { data: s } = await supabase.auth.getSession();
    const user = s.session?.user;
    if (!user || (user as any).is_anonymous) return setStage("signin");
    const { data, error: err } = await supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (err || !data) return setStage("invalid");
    // Already approved before: straight back to the app.
    if (!data.authorization_id && data.redirect_url) {
      window.location.href = data.redirect_url;
      return;
    }
    let redirectHost: string | undefined;
    try { redirectHost = new URL(String((data as { redirect_uri?: string }).redirect_uri ?? "")).host; } catch { redirectHost = undefined; }
    setDetails({ clientName: data.client?.name || "An AI app", clientUri: data.client?.uri, logo: data.client?.logo_uri, redirectHost });
    const { data: prof } = await supabase.from("profiles").select("is_pro").eq("id", user.id).maybeSingle();
    setIsPro(!!prof?.is_pro);
    setStage("consent");
  };

  useEffect(() => {
    document.title = "Connect an AI app · RPG Story Toolkit";
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    void loadDetails();
  }, []);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStage("working");
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (err) {
      setError(err.message);
      setStage("signin");
      return;
    }
    await loadDetails();
  };

  const decide = async (allow: boolean) => {
    setStage("working");
    const res = allow
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
      : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
    track("mcp_consent", { allowed: allow });
    if (res.error || !res.data?.redirect_url) {
      setStage("invalid");
      return;
    }
    window.location.href = res.data.redirect_url;
  };

  const app = details?.clientName ?? "";
  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, backgroundColor: "var(--bg)" }}>
      <div style={box}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
          <img src="/rpgst_logo.png" alt="" width={32} height={32} style={{ imageRendering: "pixelated" }} />
          <div style={{ fontWeight: 800, fontSize: 15 }}>RPG Story Toolkit</div>
        </div>

        {stage === "loading" || stage === "working" ? (
          <div style={{ fontSize: 14, color: "var(--text-2)" }}>{t("oauth.working")}</div>
        ) : stage === "invalid" ? (
          <div style={{ fontSize: 14, color: "var(--text-2)", lineHeight: 1.5 }}>{t("oauth.invalid")}</div>
        ) : stage === "signin" ? (
          <form onSubmit={signIn}>
            <div style={{ fontSize: 14, color: "var(--text-2)", marginBottom: 14, lineHeight: 1.5 }}>{t("oauth.signIn")}</div>
            <input style={input} type="email" autoComplete="email" placeholder={t("auth.email")} value={email} onChange={(e) => setEmail(e.target.value)} required />
            <input style={input} type="password" autoComplete="current-password" placeholder={t("auth.password")} value={password} onChange={(e) => setPassword(e.target.value)} required />
            {error && <div style={{ color: "var(--danger-text)", fontSize: 13, marginBottom: 10 }}>{error}</div>}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
              <a href="/?auth=signup" target="_blank" rel="noreferrer" style={{ fontSize: 13, color: "var(--accent)" }}>{t("auth.needAccount")}</a>
              <button type="submit" style={primary}>{t("auth.logIn")}</button>
            </div>
          </form>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              {details?.logo && <img src={details.logo} alt="" width={28} height={28} style={{ borderRadius: 6 }} />}
              <div style={{ fontSize: 17, fontWeight: 800 }}>{t("oauth.title").replace("{app}", app)}</div>
            </div>
            {(details?.clientUri || details?.redirectHost) && (
              <div style={{ fontSize: 12, color: "var(--text-dim)", marginBottom: 10 }}>
                {[details.clientUri, details.redirectHost && `→ ${details.redirectHost}`].filter(Boolean).join("  ")}
              </div>
            )}
            <div style={{ fontSize: 14, color: "var(--text-2)", lineHeight: 1.55, marginBottom: 12 }}>{t("oauth.body").replace("{app}", app)}</div>
            {!isPro && <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 12 }}>{t("oauth.needsPro")}</div>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" style={secondary} onClick={() => decide(false)}>{t("oauth.deny")}</button>
              <button type="button" style={primary} onClick={() => decide(true)}>{t("oauth.allow")}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
