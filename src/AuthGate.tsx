import React, { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import { lazyScreen } from "./lazyScreen";
import { applyNoIndex } from "./wiki/seo";
import { useLang, LanguageSelect } from "./i18n";
import { PersonaPicker } from "./PersonaPrompt";
import { getPersona, setPersona, type PersonaId } from "./persona";
import { OAuthConsent } from "./OAuthConsent";
import { track } from "./analytics";
import { isAutomatedVisitor } from "./automatedVisitor";

// The same splash as index.html, so it carries on without a jump.
const Splash = () => (
  <div className="app-splash is-continued">
    <img className="app-splash-logo" src="/rpgst_logo.png" alt="" />
    <div className="app-splash-name">RPG Story Toolkit</div>
    <div className="app-splash-bar" />
  </div>
);
// The app, the public wiki and the affiliates page are separate downloads: someone
// reading a wiki doesn't fetch the editor, and the other way round.
const App = lazyScreen(() => import("./App"), (m) => m.default, { waiting: <Splash />, page: true });
const PublicWiki = lazyScreen(() => import("./wiki/PublicWiki"), (m) => m.default, { waiting: <Splash />, page: true });
const AffiliatesPage = lazyScreen(() => import("./AffiliatesPage"), (m) => m.default, { waiting: <Splash />, page: true, rare: true });

type View = "app" | "auth" | "reset";

function wantsSignupFromUrl(): boolean {
  const search = window.location.search || "";
  return /[?&]auth=signup\b/.test(search);
}

function getAuthModeFromUrl(): View {
  const hash = window.location.hash || "";
  const search = window.location.search || "";
  if (hash.includes("type=recovery") || search.includes("type=recovery")) return "reset";
  // Deep link from the desktop "Sign up" action.
  if (wantsSignupFromUrl()) return "auth";
  // Default to the app (guests get a silent anonymous session); the sign-in /
  // create-account screen is reached explicitly from inside the app.
  return "app";
}

const Shell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      minHeight: "100vh",
      backgroundColor: "#101010",
      color: "#f5f5f5",
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
    }}
  >
    {children}
  </div>
);

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      width: 380,
      maxWidth: "100%",
      border: "1px solid #333",
      borderRadius: 10,
      padding: 16,
      backgroundColor: "#181818",
      boxShadow: "0 10px 25px rgba(0,0,0,0.35)",
    }}
  >
    {children}
  </div>
);

const Input: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label: string }
> = ({ label, ...props }) => (
  <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
    <span style={{ fontSize: 12, opacity: 0.8 }}>{label}</span>
    <input
      {...props}
      style={{
        borderRadius: 6,
        border: "1px solid #333",
        backgroundColor: "#101010",
        color: "#f5f5f5",
        padding: "8px 10px",
        fontSize: 14,
        outline: "none",
      }}
    />
  </label>
);

const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }
> = ({ variant = "primary", ...props }) => {
  const style =
    variant === "primary"
      ? { border: "1px solid #4f8cff", backgroundColor: "#1a2738", color: "#f5f5f5" }
      : variant === "danger"
        ? { border: "1px solid #aa4444", backgroundColor: "#201010", color: "#ffb0b0" }
        : { border: "1px solid #444", backgroundColor: "transparent", color: "#ddd" };

  return (
    <button
      {...props}
      style={{
        ...style,
        borderRadius: 6,
        padding: "8px 10px",
        fontSize: 14,
        cursor: props.disabled ? "default" : "pointer",
      }}
    />
  );
};

const AuthScreen: React.FC<{
  // When the user is already a guest (anonymous session), "signing up" upgrades
  // that same account so their work is preserved.
  isUpgrade?: boolean;
  onBack?: () => void; // return to the app (guest keeps working)
  onGuest?: () => void; // start/continue as an anonymous guest
}> = ({ isUpgrade = false, onBack, onGuest }) => {
  const { t } = useLang();
  const [mode, setMode] = useState<"login" | "signup">(isUpgrade || wantsSignupFromUrl() ? "signup" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  // Pre-selected from the guest's first-run answer, if any.
  const [signupPersona, setSignupPersona] = useState<PersonaId | null>(getPersona());

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // When true, we hide the signup inputs + button and show a "check your email" panel
  const [signupComplete, setSignupComplete] = useState(false);

  // Newsletter opt-in (checked by default — user can untick)
  const [subscribeToUpdates, setSubscribeToUpdates] = useState(true);

  // Password policy (reasonable baseline)
  const validatePassword = (pw: string): string | null => {
    if (pw.length < 12) return t("auth.pwErrLen");
    if (!/[a-z]/.test(pw)) return t("auth.pwErrLower");
    if (!/[A-Z]/.test(pw)) return t("auth.pwErrUpper");
    if (!/[0-9]/.test(pw)) return t("auth.pwErrNumber");
    if (!/[^A-Za-z0-9]/.test(pw)) return t("auth.pwErrSymbol");
    return null;
  };

  // Live password requirement checks for UI
  const pwRules = useMemo(() => {
    const pw = password;
    return {
      length: pw.length >= 12,
      lower: /[a-z]/.test(pw),
      upper: /[A-Z]/.test(pw),
      number: /[0-9]/.test(pw),
      symbol: /[^A-Za-z0-9]/.test(pw),
    };
  }, [password]);

  const passwordIsValid = pwRules.length && pwRules.lower && pwRules.upper && pwRules.number && pwRules.symbol;
  const passwordsMatch = password.length > 0 && password === confirmPassword;


  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);

    // If they already completed signup, do nothing on submit.
    if (mode === "signup" && signupComplete) return;

    // Front-end validation for signup
    if (mode === "signup") {
      const pwErr = validatePassword(password);
      if (pwErr) {
        setError(pwErr);
        return;
      }
      if (password !== confirmPassword) {
        setError(t("auth.passwordsNoMatch"));
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === "signup") {
        if (isUpgrade) {
          // Upgrade the current anonymous (guest) user in place — keeps the same
          // user id, so all of their existing work carries over automatically.
          const { error } = await supabase.auth.updateUser({ email, password });
          if (error) throw error;
          track("sign_up", { method: "email", from: "guest" });

          if (subscribeToUpdates) {
            supabase.functions
              .invoke("subscribe-newsletter", { body: { email, list: "toolkit" } })
              .catch(() => {/* non-critical */});
          }

          setSignupComplete(true);
          setPassword("");
          setConfirmPassword("");
          setMessage(t("auth.almostDone").replace("{email}", email));
        } else {
          const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin },
          });
          if (error) throw error;
          track("sign_up", { method: "email", from: "new" });

          // Fire-and-forget newsletter subscription (opt-in)
          if (subscribeToUpdates) {
            supabase.functions
              .invoke("subscribe-newsletter", { body: { email, list: "toolkit" } })
              .catch(() => {/* silently ignore — non-critical */});
          }

          // Most common case: email confirmation required => no session yet
          if (!data.session) {
            setSignupComplete(true);
            setPassword("");
            setConfirmPassword("");
            setMessage(t("auth.confirmEmailSent"));
          } else {
            // If you have email confirmation OFF (or magic), you might get a session
            setSignupComplete(false);
            setMessage(t("auth.accountCreatedSignedIn"));
          }
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        track("login", { method: "email" });
      }
    } catch (err: any) {
      setError(err?.message ?? t("auth.somethingWrong"));
    } finally {
      setLoading(false);
    }
  };

  const sendReset = async () => {
    setError(null);
    setMessage(null);
    if (!email) {
      setError(t("auth.enterEmailReset"));
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setMessage(t("auth.resetSent"));
    } catch (err: any) {
      setError(err?.message ?? t("acct.resetFailed"));
    } finally {
      setLoading(false);
    }
  };

  const resendConfirmation = async () => {
    setError(null);
    setMessage(null);

    if (!email) {
      setError(t("auth.enterEmail"));
      return;
    }

    setLoading(true);
    try {
      const authAny = supabase.auth as any;

      // supabase-js v2 supports auth.resend; if not present, fail gracefully.
      if (typeof authAny.resend !== "function") {
        setMessage(t("auth.confirmAlreadySent"));
        return;
      }

      const { error } = await authAny.resend({ type: "signup", email });
      if (error) throw error;

      setMessage(t("auth.confirmResent").replace("{email}", email));
    } catch (err: any) {
      setError(err?.message ?? t("auth.confirmResendFailed"));
    } finally {
      setLoading(false);
    }
  };


  return (
    <Shell>
      <Card>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 4 }}>
          <LanguageSelect compact />
        </div>
        {!(mode === "signup" && signupComplete) && (
          <>
            <h2 style={{ margin: 0, marginBottom: 6, fontSize: 18 }}>
              {mode === "login" ? t("auth.logIn") : isUpgrade ? t("auth.createAccountTitle") : t("auth.signUp")}
            </h2>

            {mode === "signup" && !signupComplete && (
              <p style={{ marginTop: 0, opacity: 0.85, lineHeight: 1.4 }}>
                {isUpgrade
                  ? t("auth.signupNoteUpgrade")
                  : t("auth.signupNote")}
              </p>
            )}

            {mode === "login" && isUpgrade && (
              <p style={{ marginTop: 0, opacity: 0.85, lineHeight: 1.4, color: "#ffcf99" }}>
                {t("auth.guestLoginWarning")}
              </p>
            )}
          </>
        )}

        {/* If signup completed (email confirmation flow), hide inputs/buttons and show a success panel */}
        {mode === "signup" && signupComplete ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {message && <div style={{ fontSize: 12, color: "#b7d7ff" }}>{message}</div>}
            {!message && (
              <div style={{ fontSize: 12, color: "#b7d7ff" }}>
                {t("auth.accountCreatedConfirm")}
              </div>
            )}

            <Button type="button" disabled={loading} onClick={resendConfirmation}>
              {loading ? t("auth.pleaseWait") : t("auth.resendConfirm")}
            </Button>

            {isUpgrade && onBack ? (
              <Button type="button" variant="ghost" disabled={loading} onClick={onBack}>
                {t("auth.backToApp")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                disabled={loading}
                onClick={() => {
                  setMode("login");
                  setSignupComplete(false);
                  setMessage(null);
                  setError(null);
                  setPassword("");
                  setConfirmPassword("");
                }}
              >
                {t("auth.backToLogin")}
              </Button>
            )}

            {error && <div style={{ fontSize: 12, color: "#ff9090" }}>{error}</div>}
          </div>
        ) : (
          <>
            <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <Input
                label={t("auth.email")}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />

              <Input
                label={t("auth.password")}
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete={mode === "login" ? "current-password" : "new-password"}
              />

              {mode === "signup" && (
                <>
                  <Input
                    label={t("auth.confirmPassword")}
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    autoComplete="new-password"
                  />

                  <div style={{ fontSize: 12, marginTop: -2, lineHeight: 1.35 }}>
                    <div style={{ opacity: 0.8, marginBottom: 6 }}>{t("auth.passwordReqs")}</div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                      <div style={{ display: "flex", gap: 8, color: pwRules.length ? "#9ef0b0" : "#aaa" }}>
                        <span style={{ width: 16, textAlign: "center" }}>{pwRules.length ? "✓" : "•"}</span>
                        <span>{t("auth.req12")}</span>
                      </div>
                      <div style={{ display: "flex", gap: 8, color: pwRules.lower ? "#9ef0b0" : "#aaa" }}>
                        <span style={{ width: 16, textAlign: "center" }}>{pwRules.lower ? "✓" : "•"}</span>
                        <span>{t("auth.reqLower")}</span>
                      </div>
                      <div style={{ display: "flex", gap: 8, color: pwRules.upper ? "#9ef0b0" : "#aaa" }}>
                        <span style={{ width: 16, textAlign: "center" }}>{pwRules.upper ? "✓" : "•"}</span>
                        <span>{t("auth.reqUpper")}</span>
                      </div>
                      <div style={{ display: "flex", gap: 8, color: pwRules.number ? "#9ef0b0" : "#aaa" }}>
                        <span style={{ width: 16, textAlign: "center" }}>{pwRules.number ? "✓" : "•"}</span>
                        <span>{t("auth.reqNumber")}</span>
                      </div>
                      <div style={{ display: "flex", gap: 8, color: pwRules.symbol ? "#9ef0b0" : "#aaa" }}>
                        <span style={{ width: 16, textAlign: "center" }}>{pwRules.symbol ? "✓" : "•"}</span>
                        <span>{t("auth.reqSymbol")}</span>
                      </div>
                    </div>

                    {confirmPassword.length > 0 && !passwordsMatch && (
                      <div style={{ marginTop: 6, color: "#ff9090" }}>{t("auth.passwordsNoMatch")}</div>
                    )}
                  </div>
                </>
              )}

              {mode === "signup" && (
                <div style={{ marginTop: 2 }}>
                  <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 8 }}>{t("persona.signupTitle")}</div>
                  <PersonaPicker
                    value={signupPersona}
                    onChange={(id) => {
                      setSignupPersona(id);
                      setPersona(id);
                      track("persona_selected", { persona: id, from: "signup" });
                    }}
                    columns={2}
                  />
                </div>
              )}

              {mode === "signup" && (
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: 10,
                    cursor: "pointer",
                    marginTop: 2,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={subscribeToUpdates}
                    onChange={(e) => setSubscribeToUpdates(e.target.checked)}
                    style={{
                      marginTop: 2,
                      width: 14,
                      height: 14,
                      flexShrink: 0,
                      accentColor: "#4f8cff",
                      cursor: "pointer",
                    }}
                  />
                  <span style={{ fontSize: 12, color: "#bbb", lineHeight: 1.45 }}>
                    {t("auth.subscribe")}
                  </span>
                </label>
              )}

              <Button
                type="submit"
                disabled={loading || (mode === "signup" && (!passwordIsValid || !passwordsMatch))}
              >
                {loading ? t("auth.pleaseWait") : mode === "login" ? t("auth.logIn") : t("profile.createAccount")}
              </Button>

              {/* Swap: Sign up becomes the button under Log in */}
              {mode === "login" && (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={loading}
                  onClick={() => {
                    setMode("signup");
                    setSignupComplete(false);
                    setMessage(null);
                    setError(null);
                    setPassword("");
                    setConfirmPassword("");
                  }}
                >
                  {t("auth.needAccount")}
                </Button>
              )}
            </form>

            {/* Swap: Reset becomes the text link below */}
            <div style={{ marginTop: 10, fontSize: 12, opacity: 0.9 }}>
              {mode === "login" ? (
                <button
                  type="button"
                  onClick={sendReset}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#aaa",
                    cursor: "pointer",
                    textDecoration: "underline",
                    padding: 0,
                    fontSize: 12,
                  }}
                >
                  {t("auth.forgotPassword")}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setSignupComplete(false);
                    setMessage(null);
                    setError(null);
                    setPassword("");
                    setConfirmPassword("");
                  }}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#aaa",
                    cursor: "pointer",
                    textDecoration: "underline",
                    padding: 0,
                    fontSize: 12,
                  }}
                >
                  {t("auth.haveAccount")}
                </button>
              )}
            </div>

            {message && <div style={{ marginTop: 10, fontSize: 12, color: "#b7d7ff" }}>{message}</div>}
            {error && <div style={{ marginTop: 10, fontSize: 12, color: "#ff9090" }}>{error}</div>}

            {(onBack || onGuest) && (
              <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid #2a2a2a", display: "flex", flexDirection: "column", gap: 8 }}>
                {onBack && (
                  <Button type="button" variant="ghost" disabled={loading} onClick={onBack}>
                    ← {t("auth.backToApp")}
                  </Button>
                )}
                {onGuest && (
                  <Button type="button" variant="ghost" disabled={loading} onClick={onGuest}>
                    {t("auth.continueNoAccount")}
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </Card>
    </Shell>
  );
};

const ResetPasswordScreen = () => {
  const { t } = useLang();
  const [pw1, setPw1] = useState("");
  const [pw2, setPw2] = useState("");
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [resetComplete, setResetComplete] = useState(false);

  // Live rules (same standard as signup)
  const pwRules = useMemo(() => {
    const p = pw1 ?? "";
    return {
      len: p.length >= 8,
      lower: /[a-z]/.test(p),
      upper: /[A-Z]/.test(p),
      number: /\d/.test(p),
      symbol: /[^A-Za-z0-9]/.test(p),
    };
  }, [pw1]);

  const passwordIsValid = useMemo(() => Object.values(pwRules).every(Boolean), [pwRules]);
  const passwordsMatch = useMemo(() => (pw1.length > 0 || pw2.length > 0 ? pw1 === pw2 : false), [pw1, pw2]);

  const submitReset = async () => {
    if (resetBusy) return;
    setResetMsg(null);

    if (!passwordIsValid) {
      setResetMsg(t("reset.notMeetReqs"));
      return;
    }
    if (!passwordsMatch) {
      setResetMsg(t("auth.passwordsNoMatch"));
      return;
    }

    setResetBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: pw1 });
      if (error) throw error;

      setResetComplete(true);
      setResetMsg(t("reset.updated"));
      setPw1("");
      setPw2("");
    } catch (e: any) {
      setResetMsg(e?.message ?? t("reset.couldNotUpdate"));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div style={{ width: "100%", maxWidth: 560, padding: 20 }}>
      <div
        style={{
          width: "100%",
          padding: 22,
          borderRadius: 16,
          border: "1px solid rgba(255,255,255,0.12)",
          background: "rgba(10,10,10,0.65)",
          boxShadow: "0 18px 50px rgba(0,0,0,0.45)",
          backdropFilter: "blur(10px)",
        }}
      >
        <h1 style={{ marginTop: 0, marginBottom: 14, fontSize: 36, fontWeight: 800 }}>{t("reset.title")}</h1>

        {resetComplete ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {resetMsg && (
              <div style={{ color: "#bfe0ff", fontSize: 18, lineHeight: 1.35 }}>
                {resetMsg}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                // Return to your normal auth screen (no recovery params)
                window.location.assign("/");
              }}
              style={{
                marginTop: 6,
                width: "100%",
                borderRadius: 12,
                border: "1px solid #444",
                backgroundColor: "transparent",
                color: "#ddd",
                padding: "14px 16px",
                fontSize: 22,
                fontWeight: 650,
                cursor: "pointer",
              }}
            >
              {t("auth.backToLogin")}
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label style={{ opacity: 0.85, fontSize: 18 }}>{t("reset.newPassword")}</label>
                <input
                  type="password"
                  value={pw1}
                  onChange={(e) => setPw1(e.target.value)}
                  autoComplete="new-password"
                  style={{
                    borderRadius: 12,
                    border: "1px solid #333",
                    backgroundColor: "#111",
                    color: "#f5f5f5",
                    padding: "14px 14px",
                    fontSize: 18,
                    outline: "none",
                  }}
                />
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <label style={{ opacity: 0.85, fontSize: 18 }}>{t("reset.confirmNewPassword")}</label>
                <input
                  type="password"
                  value={pw2}
                  onChange={(e) => setPw2(e.target.value)}
                  autoComplete="new-password"
                  style={{
                    borderRadius: 12,
                    border: "1px solid #333",
                    backgroundColor: "#111",
                    color: "#f5f5f5",
                    padding: "14px 14px",
                    fontSize: 18,
                    outline: "none",
                  }}
                />
              </div>

              {/* Live requirements */}
              <div style={{ marginTop: 2, fontSize: 14, opacity: 0.95, lineHeight: 1.4 }}>
                <div style={{ fontWeight: 700, marginBottom: 6 }}>{t("auth.passwordReqs")}</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ color: pwRules.len ? "#7CFFB2" : "#ff7a7a" }}>• {t("auth.rule8")}</div>
                  <div style={{ color: pwRules.lower ? "#7CFFB2" : "#ff7a7a" }}>• {t("auth.ruleLower")}</div>
                  <div style={{ color: pwRules.upper ? "#7CFFB2" : "#ff7a7a" }}>• {t("auth.ruleUpper")}</div>
                  <div style={{ color: pwRules.number ? "#7CFFB2" : "#ff7a7a" }}>• {t("auth.ruleNumber")}</div>
                  <div style={{ color: pwRules.symbol ? "#7CFFB2" : "#ff7a7a" }}>• {t("auth.ruleSymbol")}</div>
                  {pw2.length > 0 && (
                    <div style={{ color: passwordsMatch ? "#7CFFB2" : "#ff7a7a" }}>
                      • {t("auth.ruleMatch")}
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={submitReset}
                disabled={resetBusy || !passwordIsValid || !passwordsMatch}
                style={{
                  marginTop: 8,
                  width: "100%",
                  borderRadius: 12,
                  border: "1px solid #4f8cff",
                  backgroundColor: "#1a2738",
                  color: "#f5f5f5",
                  padding: "14px 16px",
                  fontSize: 22,
                  fontWeight: 650,
                  cursor: resetBusy || !passwordIsValid || !passwordsMatch ? "default" : "pointer",
                  opacity: resetBusy || !passwordIsValid || !passwordsMatch ? 0.6 : 1,
                }}
              >
                {resetBusy ? t("reset.updating") : t("reset.updatePassword")}
              </button>

              {resetMsg && (
                <div style={{ marginTop: 6, color: "#ff7a7a", fontSize: 18, lineHeight: 1.35 }}>
                  {resetMsg}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};


export const AuthGate: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  const initialView = useMemo(() => getAuthModeFromUrl(), []);
  const [view, setView] = useState<View>(initialView);

  // Any non-root path is treated as a public wiki slug: /[slug]/(page|collection)/...
  const isWikiRoute = useMemo(() => {
    const p = window.location.pathname || "/";
    return p !== "/" && p !== "/index.html";
  }, []);

  // Fetch the app while the session is being checked, not after it.
  useEffect(() => { if (!isWikiRoute) App.preload(); }, [isWikiRoute]);

  // ✅ Default: don't index the private app routes (auth/app UI)
  useEffect(() => {
    if (!isWikiRoute) applyNoIndex("RPG Story Toolkit");
  }, [isWikiRoute]);

  // Start (or continue) an anonymous guest session so people can use the app
  // without signing up. No-op if anonymous sign-ins aren't enabled server-side.
  const signInAsGuest = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
      setSession(data.session ?? null);
      track("guest_start");
      setView("app");
    } catch {
      // Anonymous sign-ins disabled/unavailable — fall back to the auth screen.
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      // Desktop is local-first and offline-capable: it renders <App/> regardless
      // of the web session (App manages its own optional sync account). Never block
      // startup on a network auth call here — offline, supabase.auth.getSession()
      // can hang indefinitely refreshing an expired token, which would leave the
      // splash spinning until connectivity returns.
      const isDesktopEnv = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
      if (isDesktopEnv) {
        setLoading(false);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (!mounted) return;
      let s = data.session ?? null;

      // No session and not on a public route → silently sign in as a guest.
      // (Desktop already returned above.)
      // Crawlers / headless browsers get the auth screen instead (see automatedVisitor.ts).
      const automated = isAutomatedVisitor(navigator.userAgent, window.location.hostname);
      if (!s && !isWikiRoute && getAuthModeFromUrl() === "app" && !automated) {
        try {
          const { data: anon, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          s = anon.session ?? null;
          track("guest_start");
        } catch {
          // Anonymous sign-ins not enabled — user will see the auth screen.
        }
      }
      if (!mounted) return;
      setSession(s);
      setLoading(false);
    };

    init();

    const { data: sub } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      if (event === "PASSWORD_RECOVERY") setView("reset");
      if (event === "SIGNED_OUT") setView("auth");
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const isGuest = !!(session?.user as any)?.is_anonymous;

  if (view === "reset") return <ResetPasswordScreen />;

  // AI app connection approval (remote MCP OAuth); handles its own sign-in.
  if (isWikiRoute && window.location.pathname.replace(/\/+$/, "") === "/oauth/consent") return <OAuthConsent />;

  // Affiliate programme for creators (public page + their dashboard); handles its own sign-in.
  if (isWikiRoute && /^\/affiliates(\/admin)?\/?$/.test(window.location.pathname)) {
    return (
      <AffiliatesPage />
    );
  }

  // ✅ Public wiki bypasses auth
  if (isWikiRoute) return <PublicWiki />;

  if (loading) {
    // Reuses the inline splash styles from index.html (global), so it matches the
    // pre-mount splash exactly and is themed for both light and dark mode.
    return <Splash />;
  }

  // Desktop is local-first: never gate behind the web auth screen. The app
  // manages an optional web account internally (for sync).
  const isDesktopEnv = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
  if (isDesktopEnv) return <App />;

  // No session at all (guest sign-in disabled or the user logged out): show the
  // auth screen, with the option to continue as a guest.
  if (!session) return <AuthScreen onGuest={signInAsGuest} />;

  // Guest explicitly chose to create an account / sign in.
  if (view === "auth" && isGuest) {
    return <AuthScreen isUpgrade onBack={() => setView("app")} />;
  }

  return <App isGuest={isGuest} onRequestSignup={() => setView("auth")} />;
};
