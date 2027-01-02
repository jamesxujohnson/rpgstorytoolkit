// app.rpgstorytoolkit.com/affiliates: the affiliate programme for creators.
// Signed out / not applied: what the programme is, an earnings estimate, the
// terms and the application form (with its own sign-in, like OAuthConsent).
// Applied: the application's status. Approved: the creator's dashboard (link,
// clicks, sign-ups, commissions, payouts, Stripe payout setup).
// /affiliates/admin: James's view (approve creators, pay what's due).
// Rules: src/affiliateRules.ts. Server: supabase/functions/affiliates.
// Styles: `af-*` at the end of src/index.css. Strings: `aff.*` (affiliateText.ts).

import React from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabaseClient";
import { addStrings, useLang, LanguageSelect } from "./i18n";
import { AFF_TEXT } from "./affiliateText";
import { track } from "./analytics";
import {
  affiliateCall,
  type AdminAffiliate,
  type AffiliateApplication,
  type AffiliateCommission,
  type AffiliateMe,
} from "./affiliate";
import {
  affiliateCodeProblem,
  affiliateLink,
  commissionState,
  formatMoney,
  stripePayoutsAvailable,
  suggestAffiliateCode,
  AFFILIATE_AUDIENCE_PERCENT_OFF,
  AFFILIATE_COMMISSION_MONTHS,
  AFFILIATE_COOKIE_DAYS,
  AFFILIATE_DEFAULT_RATE_BPS,
  AFFILIATE_HOLD_DAYS,
  AFFILIATE_MIN_PAYOUT,
} from "./affiliateRules";

addStrings(AFF_TEXT);

const YEARLY_USD = 50;
const RATE_PCT = AFFILIATE_DEFAULT_RATE_BPS / 100;
const PLATFORMS = ["youtube", "twitch", "tiktok", "blog", "newsletter", "course", "discord", "podcast", "x", "other"] as const;
const AUDIENCES = ["lt1k", "1k-10k", "10k-50k", "50k-250k", "gt250k"] as const;

// Every ISO 3166 country; names come from Intl.DisplayNames in the reader's language.
const COUNTRIES = (
  "AD AE AF AG AI AL AM AO AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ " +
  "DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP " +
  "KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ " +
  "OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TK TL TM TN TO TR TT TV TW TZ " +
  "UA UG US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW"
).split(" ");

function regionName(code: string, lang: string): string {
  try {
    return new Intl.DisplayNames([lang, "en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

function fmtDate(iso: string, lang: string): string {
  try {
    return new Date(iso).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
  } catch {
    return iso.slice(0, 10);
  }
}

const usd = (n: number, lang: string) => {
  try {
    return new Intl.NumberFormat(lang, { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(n);
  } catch {
    return `$${Math.round(n)}`;
  }
};

// ---- Icons (same stroke family as UiIcon) ----
const I: Record<string, React.ReactNode> = {
  percent: <><path d="M19 5 5 19" /><circle cx="6.5" cy="6.5" r="2.5" /><circle cx="17.5" cy="17.5" r="2.5" /></>,
  calendar: <><rect x="3" y="4" width="18" height="17" rx="2" /><path d="M3 9h18M8 2v4M16 2v4" /></>,
  link: <><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>,
  gift: <><rect x="3" y="8" width="18" height="4" rx="1" /><path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7" /><path d="M7.5 8a2.5 2.5 0 0 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 0 1 0 5" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  copy: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  bank: <><path d="m3 10 9-6 9 6" /><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 21h18" /></>,
  external: <><path d="M14 4h6v6" /><path d="M20 4 10 14" /><path d="M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5" /></>,
  shield: <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z" />,
  video: <><rect x="2" y="6" width="14" height="12" rx="2" /><path d="m16 10 6-3v10l-6-3" /></>,
  pen: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5" /></>,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
};
const Icon: React.FC<{ n: keyof typeof I; size?: number }> = ({ n, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {I[n]}
  </svg>
);

type Fmt = (key: string, vars?: Record<string, string | number>) => string;

// ============================================================================

export const AffiliatesPage: React.FC = () => {
  const { t, lang } = useLang();
  const f: Fmt = React.useCallback(
    (key, vars) => {
      let s = t(key);
      for (const [k, v] of Object.entries(vars ?? {})) s = s.split(`{${k}}`).join(String(v));
      return s;
    },
    [t],
  );
  const isAdminRoute = /^\/affiliates\/admin\/?$/.test(window.location.pathname);

  const [session, setSession] = React.useState<Session | null>(null);
  const [me, setMe] = React.useState<AffiliateMe | null>(null);
  const [stage, setStage] = React.useState<"loading" | "ready" | "error">("loading");
  const [editing, setEditing] = React.useState(false);
  const [termsOpen, setTermsOpen] = React.useState(false);
  const realUser = !!session?.user && !(session.user as { is_anonymous?: boolean }).is_anonymous;

  const load = React.useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const s = data.session ?? null;
    setSession(s);
    if (!s || (s.user as { is_anonymous?: boolean }).is_anonymous) {
      setMe(null);
      setStage("ready");
      return;
    }
    try {
      setMe(await affiliateCall<AffiliateMe>("status"));
      setStage("ready");
    } catch {
      setStage("error");
    }
  }, []);

  React.useEffect(() => {
    document.title = `${t("aff.docTitle")} · RPG Story Toolkit`;
    const desc = document.querySelector('meta[name="description"]') ?? document.head.appendChild(Object.assign(document.createElement("meta"), { name: "description" }));
    desc.setAttribute("content", t("aff.metaDescription"));
    let robots = document.querySelector('meta[name="robots"]');
    if (!robots) robots = document.head.appendChild(Object.assign(document.createElement("meta"), { name: "robots" }));
    robots.setAttribute("content", isAdminRoute ? "noindex, nofollow" : "index, follow");
  }, [t, isAdminRoute]);

  React.useEffect(() => {
    void load();
    track("affiliate_page", { view: isAdminRoute ? "admin" : "main" });
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") void load();
    });
    // Back from Stripe's onboarding.
    const q = new URLSearchParams(window.location.search);
    if (q.has("payouts")) {
      track("affiliate_payouts_return", { result: q.get("payouts") });
      window.history.replaceState(null, "", window.location.pathname);
    }
    return () => sub.subscription.unsubscribe();
  }, [load, isAdminRoute]);

  const aff = me?.affiliate ?? null;
  const signOut = async () => {
    await supabase.auth.signOut();
    setMe(null);
  };

  let body: React.ReactNode;
  if (stage === "loading") {
    body = <div className="af-loading" aria-busy="true"><span className="af-spin" />{t("aff.loading")}</div>;
  } else if (stage === "error") {
    body = (
      <div className="af-card af-center">
        <p>{t("aff.loadFailed")}</p>
        <button type="button" className="af-btn is-pri" onClick={() => { setStage("loading"); void load(); }}>{t("aff.retry")}</button>
      </div>
    );
  } else if (isAdminRoute) {
    body = me?.isAdmin ? <AdminView f={f} lang={lang} /> : <div className="af-card af-center"><p>{t("aff.adminOnly")}</p></div>;
  } else if (aff && (aff.status === "approved" || aff.status === "paused")) {
    body = <Dashboard me={me!} f={f} lang={lang} onReload={load} onTerms={() => setTermsOpen(true)} />;
  } else if (aff && aff.status === "pending" && !editing) {
    body = <PendingCard me={me!} f={f} lang={lang} onEdit={() => setEditing(true)} />;
  } else if (aff && aff.status === "rejected") {
    body = (
      <div className="af-card af-center" data-testid="aff-rejected">
        <h2>{t("aff.rejectedTitle")}</h2>
        <p className="af-muted">{t("aff.rejectedBody")}</p>
        <a className="af-btn" href="/">{t("aff.openApp")}</a>
      </div>
    );
  } else {
    body = (
      <Landing
        f={f}
        lang={lang}
        signedIn={realUser}
        email={me?.email ?? session?.user?.email ?? ""}
        existing={editing ? aff : null}
        onApplied={() => { setEditing(false); void load(); }}
        onTerms={() => setTermsOpen(true)}
      />
    );
  }

  return (
    <div className="af" data-testid="affiliates-page">
      <header className="af-top">
        <a className="af-brand" href="https://rpgstorytoolkit.com">
          <img src="/rpgst_logo.png" alt="" width={26} height={26} />
          <span>RPG Story Toolkit</span>
        </a>
        <span className="af-crumb">{t("aff.crumb")}</span>
        <div className="af-top-end">
          {me?.isAdmin && (
            <a className={"af-toplink" + (isAdminRoute ? " is-on" : "")} href={isAdminRoute ? "/affiliates" : "/affiliates/admin"}>
              {isAdminRoute ? t("aff.myDashboard") : t("aff.admin")}
            </a>
          )}
          <LanguageSelect compact />
          {realUser ? (
            <>
              <span className="af-email" title={session?.user?.email ?? ""}>{session?.user?.email}</span>
              <button type="button" className="af-toplink" onClick={signOut}>{t("aff.signOut")}</button>
            </>
          ) : null}
          <a className="af-btn is-sm" href="/">{t("aff.openApp")}</a>
        </div>
      </header>
      <main className="af-main">{body}</main>
      <footer className="af-foot">
        <button type="button" className="af-linkbtn" onClick={() => setTermsOpen(true)}>{t("aff.termsLink")}</button>
        <span>·</span>
        <a href="mailto:hello@rpgstorytoolkit.com">hello@rpgstorytoolkit.com</a>
        <span>·</span>
        <a href="https://rpgstorytoolkit.com/privacy">{t("aff.privacy")}</a>
      </footer>
      {termsOpen && <TermsDialog f={f} onClose={() => setTermsOpen(false)} />}
    </div>
  );
};

export default AffiliatesPage;

// ============================================================================
// Landing + application

const Landing: React.FC<{
  f: Fmt;
  lang: string;
  signedIn: boolean;
  email: string;
  existing: AffiliateMe["affiliate"];
  onApplied: () => void;
  onTerms: () => void;
}> = ({ f, lang, signedIn, email, existing, onApplied, onTerms }) => {
  const [sales, setSales] = React.useState(10);
  const perSale = (YEARLY_USD * RATE_PCT) / 100;
  const applyRef = React.useRef<HTMLDivElement>(null);
  const goApply = () => {
    applyRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    track("affiliate_apply_click");
  };

  if (existing) {
    return (
      <div className="af-narrow">
        <ApplyForm f={f} lang={lang} email={email} existing={existing} onApplied={onApplied} onTerms={onTerms} />
      </div>
    );
  }

  return (
    <>
      <section className="af-hero">
        <div className="af-hero-copy">
          <span className="af-eyebrow"><span className="af-tagmono">AFF_</span>{f("aff.eyebrow")}</span>
          <h1>{f("aff.heroTitle", { pct: RATE_PCT, months: AFFILIATE_COMMISSION_MONTHS })}</h1>
          <p className="af-lede">{f("aff.heroSub", { pct: RATE_PCT, months: AFFILIATE_COMMISSION_MONTHS, off: AFFILIATE_AUDIENCE_PERCENT_OFF })}</p>
          <div className="af-hero-cta">
            <button type="button" className="af-btn is-pri is-lg" onClick={goApply}>{f("aff.applyCta")}<Icon n="arrow" size={16} /></button>
            <button type="button" className="af-btn is-lg is-ghost" onClick={onTerms}>{f("aff.readTerms")}</button>
          </div>
          <p className="af-micro"><Icon n="shield" size={14} />{f("aff.heroMicro")}</p>
        </div>
        <div className="af-calc" aria-label={f("aff.calcTitle")}>
          <div className="af-calc-head">
            <span>{f("aff.calcTitle")}</span>
            <span className="af-tagmono">EST_</span>
          </div>
          <label className="af-calc-q" htmlFor="af-sales">{f("aff.calcQ")}</label>
          <div className="af-calc-row">
            <input id="af-sales" type="range" min={1} max={50} value={sales} onChange={(e) => setSales(Number(e.target.value))} data-testid="aff-calc-slider" />
            <output className="af-calc-n">{sales}</output>
          </div>
          <div className="af-calc-out">
            <div><small>{f("aff.calcPerSale")}</small><b>{usd(perSale, lang)}</b></div>
            <div><small>{f("aff.calcPerMonth")}</small><b>{usd(perSale * sales, lang)}</b></div>
            <div className="is-big"><small>{f("aff.calcPerYear")}</small><b data-testid="aff-calc-year">{usd(perSale * sales * 12, lang)}</b></div>
          </div>
          <p className="af-calc-note">{f("aff.calcNote", { pct: RATE_PCT })}</p>
        </div>
      </section>

      <section className="af-facts" aria-label={f("aff.factsLabel")}>
        <div><Icon n="percent" /><b>{RATE_PCT}%</b><span>{f("aff.factRate", { months: AFFILIATE_COMMISSION_MONTHS })}</span></div>
        <div><Icon n="calendar" /><b>{f("aff.factCookieN", { days: AFFILIATE_COOKIE_DAYS })}</b><span>{f("aff.factCookie")}</span></div>
        <div><Icon n="gift" /><b>{AFFILIATE_AUDIENCE_PERCENT_OFF}%</b><span>{f("aff.factAudience")}</span></div>
        <div><Icon n="bank" /><b>{f("aff.factPayoutN")}</b><span>{f("aff.factPayout")}</span></div>
      </section>

      <section className="af-section">
        <h2>{f("aff.howTitle")}</h2>
        <ol className="af-steps">
          <li><span className="af-num">1</span><b>{f("aff.how1")}</b><p>{f("aff.how1Sub")}</p></li>
          <li><span className="af-num">2</span><b>{f("aff.how2")}</b><p>{f("aff.how2Sub", { off: AFFILIATE_AUDIENCE_PERCENT_OFF, days: AFFILIATE_COOKIE_DAYS })}</p></li>
          <li><span className="af-num">3</span><b>{f("aff.how3", { pct: RATE_PCT })}</b><p>{f("aff.how3Sub", { months: AFFILIATE_COMMISSION_MONTHS, hold: AFFILIATE_HOLD_DAYS })}</p></li>
        </ol>
      </section>

      <section className="af-section af-split">
        <div>
          <h2>{f("aff.whoTitle")}</h2>
          <p className="af-muted">{f("aff.whoSub")}</p>
          <ul className="af-who">
            <li><Icon n="video" /><span>{f("aff.who1")}</span></li>
            <li><Icon n="pen" /><span>{f("aff.who2")}</span></li>
            <li><Icon n="users" /><span>{f("aff.who3")}</span></li>
          </ul>
        </div>
        <div>
          <h2>{f("aff.sellTitle")}</h2>
          <ul className="af-ticks">
            {["aff.sell1", "aff.sell2", "aff.sell3", "aff.sell4"].map((k) => (
              <li key={k}><Icon n="check" size={16} /><span>{f(k)}</span></li>
            ))}
          </ul>
        </div>
      </section>

      <section className="af-section">
        <h2>{f("aff.faqTitle")}</h2>
        <div className="af-faq">
          {(["paid", "when", "where", "refunds", "own", "tax"] as const).map((k) => (
            <details key={k}>
              <summary>{f(`aff.faq.${k}Q`)}</summary>
              <p>{f(`aff.faq.${k}A`, { min: formatMoney(AFFILIATE_MIN_PAYOUT, "gbp", lang), hold: AFFILIATE_HOLD_DAYS, days: AFFILIATE_COOKIE_DAYS })}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="af-section" ref={applyRef} id="apply">
        <div className="af-narrow">
          {signedIn ? (
            <ApplyForm f={f} lang={lang} email={email} existing={null} onApplied={onApplied} onTerms={onTerms} />
          ) : (
            <AuthCard f={f} />
          )}
        </div>
      </section>
    </>
  );
};

// ---- Sign in / create account (on this page; keeps a guest's work) ----

const AuthCard: React.FC<{ f: Fmt }> = ({ f }) => {
  const [mode, setMode] = React.useState<"signup" | "login">("signup");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [checkEmail, setCheckEmail] = React.useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        track("login", { method: "email", from: "affiliates" });
      } else {
        const { data: s } = await supabase.auth.getSession();
        const anon = !!(s.session?.user as { is_anonymous?: boolean } | undefined)?.is_anonymous;
        if (anon) {
          // A guest in this browser: upgrade the same account so their work stays.
          const { error } = await supabase.auth.updateUser({ email: email.trim(), password });
          if (error) throw error;
          track("sign_up", { from: "guest", via: "affiliates" });
          setCheckEmail(true);
        } else {
          const { data, error } = await supabase.auth.signUp({
            email: email.trim(),
            password,
            options: { emailRedirectTo: `${window.location.origin}/affiliates` },
          });
          if (error) throw error;
          track("sign_up", { from: "new", via: "affiliates" });
          if (!data.session) setCheckEmail(true);
        }
      }
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  if (checkEmail) {
    return (
      <div className="af-card af-center" data-testid="aff-check-email">
        <h2>{f("aff.checkEmailTitle")}</h2>
        <p className="af-muted">{f("aff.checkEmailBody", { email: email.trim() })}</p>
      </div>
    );
  }

  return (
    <form className="af-card" onSubmit={submit} data-testid="aff-auth">
      <h2>{f("aff.applyTitle")}</h2>
      <p className="af-muted">{mode === "signup" ? f("aff.authSubSignup") : f("aff.authSubLogin")}</p>
      <div className="af-seg" role="tablist">
        <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "is-on" : ""} onClick={() => setMode("signup")}>{f("aff.createAccount")}</button>
        <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "is-on" : ""} onClick={() => setMode("login")}>{f("aff.signIn")}</button>
      </div>
      <label className="af-field">
        <span>{f("aff.email")}</span>
        <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label className="af-field">
        <span>{f("aff.password")}</span>
        <input type="password" required minLength={6} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {err && <p className="af-err" role="alert">{err}</p>}
      <button type="submit" className="af-btn is-pri is-wide" disabled={busy}>
        {busy ? f("aff.working") : mode === "signup" ? f("aff.createAndContinue") : f("aff.signInAndContinue")}
      </button>
    </form>
  );
};

// ---- The application form ----

const ApplyForm: React.FC<{
  f: Fmt;
  lang: string;
  email: string;
  existing: AffiliateMe["affiliate"];
  onApplied: () => void;
  onTerms: () => void;
}> = ({ f, lang, email, existing, onApplied, onTerms }) => {
  const [a, setA] = React.useState<AffiliateApplication>(() => ({
    code: existing?.code ?? "",
    name: existing?.name ?? "",
    channelUrl: existing?.channelUrl ?? "",
    otherLinks: existing?.otherLinks ?? "",
    platforms: existing?.platforms ?? [],
    audience: existing?.audience ?? "",
    country: existing?.country ?? guessCountry(),
    pitch: existing?.pitch ?? "",
    agree: !!existing,
  }));
  const [codeTouched, setCodeTouched] = React.useState(!!existing);
  const [codeState, setCodeState] = React.useState<{ ok: boolean; reason?: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const set = <K extends keyof AffiliateApplication>(k: K, v: AffiliateApplication[K]) => setA((p) => ({ ...p, [k]: v }));

  // The code follows the name until it's edited.
  React.useEffect(() => {
    if (!codeTouched) set("code", suggestAffiliateCode(a.name));
  }, [a.name, codeTouched]);

  // Is the code free? (debounced)
  React.useEffect(() => {
    const code = a.code.trim().toLowerCase();
    if (!code) { setCodeState(null); return; }
    const local = affiliateCodeProblem(code);
    if (local) { setCodeState({ ok: false, reason: local }); return; }
    setCodeState(null);
    const id = window.setTimeout(async () => {
      try {
        const r = await affiliateCall<{ ok: boolean; reason?: string }>("check_code", { code });
        setCodeState(r);
      } catch { /* checked again on submit */ }
    }, 450);
    return () => window.clearTimeout(id);
  }, [a.code]);

  const countries = React.useMemo(
    () => COUNTRIES.map((c) => ({ c, n: regionName(c, lang) })).sort((x, y) => x.n.localeCompare(y.n, lang)),
    [lang],
  );
  const stripeOk = stripePayoutsAvailable(a.country);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    if (!a.agree) { setErr(f("aff.err.terms")); return; }
    setBusy(true);
    try {
      const r = await affiliateCall<{ ok: boolean; reason?: string }>("apply", { ...a, code: a.code.trim().toLowerCase() });
      if (!r.ok) {
        setErr(f(`aff.err.${r.reason ?? "generic"}`));
        if (r.reason === "taken") setCodeState({ ok: false, reason: "taken" });
        return;
      }
      track("affiliate_applied", { platforms: a.platforms.join(","), audience: a.audience || "none", edit: existing ? "yes" : "no" });
      onApplied();
    } catch {
      setErr(f("aff.err.generic"));
    } finally {
      setBusy(false);
    }
  };

  const codeMsg = codeState
    ? codeState.ok ? f("aff.codeFree") : f(`aff.code.${codeState.reason ?? "taken"}`)
    : "";

  return (
    <form className="af-card af-form" onSubmit={submit} data-testid="aff-apply">
      <h2>{existing ? f("aff.editTitle") : f("aff.applyTitle")}</h2>
      <p className="af-muted">{f("aff.applySub", { email })}</p>

      <div className="af-grid2">
        <label className="af-field">
          <span>{f("aff.fName")}</span>
          <input required maxLength={80} value={a.name} onChange={(e) => set("name", e.target.value)} placeholder={f("aff.fNamePh")} data-testid="aff-name" />
        </label>
        <label className="af-field">
          <span>{f("aff.fChannel")}</span>
          <input required inputMode="url" maxLength={300} value={a.channelUrl} onChange={(e) => set("channelUrl", e.target.value)} placeholder="youtube.com/@yourchannel" dir="ltr" data-testid="aff-channel" />
        </label>
      </div>

      <fieldset className="af-field">
        <legend>{f("aff.fPlatforms")}</legend>
        <div className="af-chips">
          {PLATFORMS.map((p) => {
            const on = a.platforms.includes(p);
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                className={"af-chip" + (on ? " is-on" : "")}
                onClick={() => set("platforms", on ? a.platforms.filter((x) => x !== p) : [...a.platforms, p])}
              >
                {f(`aff.plat.${p}`)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="af-grid2">
        <label className="af-field">
          <span>{f("aff.fAudience")}</span>
          <select value={a.audience} onChange={(e) => set("audience", e.target.value)}>
            <option value="">{f("aff.fAudiencePick")}</option>
            {AUDIENCES.map((x) => <option key={x} value={x}>{f(`aff.aud.${x}`)}</option>)}
          </select>
        </label>
        <label className="af-field">
          <span>{f("aff.fCountry")}</span>
          <select required value={a.country} onChange={(e) => set("country", e.target.value)} data-testid="aff-country">
            <option value="">{f("aff.fCountryPick")}</option>
            {countries.map(({ c, n }) => <option key={c} value={c}>{n}</option>)}
          </select>
        </label>
      </div>
      {a.country && (
        <p className={"af-hint" + (stripeOk ? " is-good" : "")} data-testid="aff-payout-hint">
          <Icon n={stripeOk ? "check" : "bank"} size={15} />
          {stripeOk ? f("aff.payoutStripe") : f("aff.payoutManual", { country: regionName(a.country, lang) })}
        </p>
      )}

      <label className="af-field">
        <span>{f("aff.fCode")}</span>
        <div className="af-code" dir="ltr">
          <span className="af-code-pre">rpgstorytoolkit.com/?via=</span>
          <input
            required
            maxLength={24}
            value={a.code}
            onChange={(e) => { setCodeTouched(true); set("code", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "")); }}
            aria-describedby="af-code-msg"
            data-testid="aff-code"
          />
        </div>
        <small id="af-code-msg" className={"af-code-msg" + (codeState ? (codeState.ok ? " is-good" : " is-bad") : "")} aria-live="polite">
          {codeMsg || f("aff.codeHelp")}
        </small>
      </label>

      <label className="af-field">
        <span>{f("aff.fPitch")}</span>
        <textarea rows={4} maxLength={1500} value={a.pitch} onChange={(e) => set("pitch", e.target.value)} placeholder={f("aff.fPitchPh")} />
      </label>
      <label className="af-field">
        <span>{f("aff.fOther")}</span>
        <input maxLength={600} value={a.otherLinks} onChange={(e) => set("otherLinks", e.target.value)} placeholder={f("aff.fOtherPh")} dir="ltr" />
      </label>

      <label className="af-agree">
        <input type="checkbox" checked={a.agree} onChange={(e) => set("agree", e.target.checked)} data-testid="aff-agree" />
        <span>
          {f("aff.agreePre")}{" "}
          <button type="button" className="af-linkbtn" onClick={onTerms}>{f("aff.agreeTerms")}</button>
        </span>
      </label>
      {err && <p className="af-err" role="alert">{err}</p>}
      <button type="submit" className="af-btn is-pri is-wide is-lg" disabled={busy || (codeState !== null && !codeState.ok)} data-testid="aff-submit">
        {busy ? f("aff.working") : existing ? f("aff.saveChanges") : f("aff.submit")}
      </button>
    </form>
  );
};

function guessCountry(): string {
  try {
    const loc = new Intl.Locale(navigator.language || "en");
    const region = (loc as unknown as { region?: string }).region || (loc.maximize() as unknown as { region?: string }).region;
    return region && COUNTRIES.includes(region) ? region : "";
  } catch {
    return "";
  }
}

// ---- Pending ----

const PendingCard: React.FC<{ me: AffiliateMe; f: Fmt; lang: string; onEdit: () => void }> = ({ me, f, lang, onEdit }) => {
  const a = me.affiliate!;
  return (
    <div className="af-narrow">
      <div className="af-card af-pending" data-testid="aff-pending">
        <div className="af-pending-badge"><Icon n="clock" size={26} /></div>
        <h2>{f("aff.pendingTitle")}</h2>
        <p className="af-muted">{f("aff.pendingBody", { date: fmtDate(a.createdAt, lang) })}</p>
        <dl className="af-dl">
          <div><dt>{f("aff.fName")}</dt><dd>{a.name}</dd></div>
          <div><dt>{f("aff.fChannel")}</dt><dd dir="ltr"><a href={a.channelUrl} target="_blank" rel="noopener noreferrer">{a.channelUrl}</a></dd></div>
          <div><dt>{f("aff.yourLink")}</dt><dd dir="ltr" className="af-mono">{affiliateLink(a.code)}</dd></div>
          <div><dt>{f("aff.fCountry")}</dt><dd>{regionName(a.country, lang)}</dd></div>
        </dl>
        <button type="button" className="af-btn" onClick={onEdit}>{f("aff.editApplication")}</button>
      </div>
    </div>
  );
};

// ============================================================================
// Dashboard (approved creators)

const LINK_TARGETS = [
  { key: "home", path: "/" },
  { key: "pricing", path: "/#pricing" },
  { key: "ai", path: "/ai" },
  { key: "download", path: "/#download" },
] as const;

const Dashboard: React.FC<{ me: AffiliateMe; f: Fmt; lang: string; onReload: () => Promise<void>; onTerms: () => void }> = ({ me, f, lang, onReload, onTerms }) => {
  const a = me.affiliate!;
  const s = a.stats!;
  const cur = s.currency;
  const money = (n: number) => formatMoney(n, cur, lang);
  const [target, setTarget] = React.useState<(typeof LINK_TARGETS)[number]["key"]>("home");
  const [copied, setCopied] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [payoutEmail, setPayoutEmail] = React.useState(a.payoutEmail ?? "");
  const [saved, setSaved] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const path = LINK_TARGETS.find((x) => x.key === target)!.path;
  const hashAt = path.indexOf("#");
  const link = hashAt < 0 ? affiliateLink(a.code, path) : affiliateLink(a.code, path.slice(0, hashAt)) + path.slice(hashAt);

  const copy = async () => {
    try { await navigator.clipboard.writeText(link); } catch { /* ignore */ }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
    track("affiliate_link_copy", { target });
  };

  const openStripe = async (action: "connect" | "stripe_dashboard") => {
    setBusy(action);
    setErr(null);
    try {
      const r = await affiliateCall<{ url?: string }>(action);
      if (!r.url) throw new Error("no url");
      track("affiliate_payouts_setup", { step: action });
      window.location.href = r.url;
    } catch {
      setErr(f("aff.err.stripe"));
      setBusy(null);
    }
  };

  const savePayoutEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("email");
    setErr(null);
    try {
      const r = await affiliateCall<{ ok: boolean }>("update_payout", { email: payoutEmail });
      if (!r.ok) { setErr(f("aff.err.email")); return; }
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
      void onReload();
    } catch {
      setErr(f("aff.err.generic"));
    } finally {
      setBusy(null);
    }
  };

  // 30 bars, one per day, oldest first.
  const days = React.useMemo(() => {
    const by = new Map(s.clicksByDay.map((d) => [d.day, d.clicks]));
    const out: Array<{ day: string; clicks: number }> = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
      out.push({ day: d, clicks: by.get(d) ?? 0 });
    }
    return out;
  }, [s.clicksByDay]);
  const maxClicks = Math.max(1, ...days.map((d) => d.clicks));
  const now = Date.now();

  return (
    <div className="af-dash" data-testid="aff-dashboard">
      <div className="af-dash-head">
        <div>
          <h1>{f("aff.hi", { name: a.name })}</h1>
          <p className="af-muted">{f("aff.dashSub", { pct: me.rules.rateBps / 100, months: me.rules.months })}</p>
        </div>
        <span className={"af-status" + (a.status === "paused" ? " is-paused" : "")}>
          {a.status === "paused" ? f("aff.statusPaused") : f("aff.statusActive")}
        </span>
      </div>
      {a.status === "paused" && <p className="af-banner">{f("aff.pausedBody")}</p>}

      <section className="af-card af-linkcard">
        <div className="af-linkcard-head">
          <span className="af-label">{f("aff.yourLink")}</span>
          <div className="af-seg is-sm" role="group" aria-label={f("aff.linkTo")}>
            {LINK_TARGETS.map((x) => (
              <button key={x.key} type="button" aria-pressed={target === x.key} className={target === x.key ? "is-on" : ""} onClick={() => setTarget(x.key)}>
                {f(`aff.target.${x.key}`)}
              </button>
            ))}
          </div>
        </div>
        <div className="af-linkrow">
          <input readOnly value={link} dir="ltr" onFocus={(e) => e.currentTarget.select()} data-testid="aff-link" aria-label={f("aff.yourLink")} />
          <button type="button" className="af-btn is-pri" onClick={copy} data-testid="aff-copy">
            <Icon n={copied ? "check" : "copy"} size={16} />{copied ? f("aff.copied") : f("aff.copy")}
          </button>
        </div>
        <p className="af-hint">
          <Icon n="gift" size={15} />
          {f("aff.linkHint", { off: AFFILIATE_AUDIENCE_PERCENT_OFF, days: me.rules.cookieDays, code: a.code })}
        </p>
      </section>

      <section className="af-stats" data-testid="aff-stats">
        <div className="af-stat">
          <span>{f("aff.statClicks")}</span>
          <b>{s.clicks30.toLocaleString(lang)}</b>
          <div className="af-spark" aria-hidden="true">
            {days.map((d) => <i key={d.day} style={{ height: `${Math.max(4, (d.clicks / maxClicks) * 100)}%` }} title={`${d.day}: ${d.clicks}`} className={d.clicks ? "" : "is-zero"} />)}
          </div>
        </div>
        <div className="af-stat"><span>{f("aff.statSignups")}</span><b>{s.signups.toLocaleString(lang)}</b><small>{f("aff.statSignupsSub")}</small></div>
        <div className="af-stat"><span>{f("aff.statCustomers")}</span><b>{s.customers.toLocaleString(lang)}</b><small>{f("aff.statCustomersSub")}</small></div>
        <div className="af-stat is-accent"><span>{f("aff.statEarned")}</span><b>{money(s.totals.earned)}</b><small>{f("aff.statEarnedSub")}</small></div>
      </section>

      <div className="af-dash-grid">
        <section className="af-card">
          <h2 className="af-h3">{f("aff.balanceTitle")}</h2>
          <div className="af-balance">
            <div><span><Icon n="clock" size={15} />{f("aff.onHold")}</span><b>{money(s.totals.hold)}</b><small>{f("aff.onHoldSub", { days: me.rules.holdDays })}</small></div>
            <div className="is-due"><span><Icon n="check" size={15} />{f("aff.ready")}</span><b data-testid="aff-due">{money(Math.max(0, s.totals.due))}</b><small>{f("aff.readySub", { min: formatMoney(me.rules.minPayout, me.rules.currency, lang) })}</small></div>
            <div><span><Icon n="bank" size={15} />{f("aff.paidOut")}</span><b>{money(s.totals.paid)}</b><small>{f("aff.paidOutSub")}</small></div>
          </div>
        </section>

        <section className="af-card af-payout" data-testid="aff-payout">
          <h2 className="af-h3">{f("aff.payoutTitle")}</h2>
          {a.payoutMethod === "stripe" ? (
            a.stripe?.ready ? (
              <>
                <p className="af-hint is-good"><Icon n="check" size={15} />{f("aff.payoutReady")}</p>
                <button type="button" className="af-btn" disabled={!!busy} onClick={() => openStripe("stripe_dashboard")}>
                  {f("aff.openStripe")}<Icon n="external" size={15} />
                </button>
              </>
            ) : (
              <>
                <p className="af-muted">{a.stripe?.connected ? f("aff.payoutFinish") : f("aff.payoutStart")}</p>
                <button type="button" className="af-btn is-pri" disabled={!!busy} onClick={() => openStripe("connect")} data-testid="aff-connect">
                  {busy === "connect" ? f("aff.working") : a.stripe?.connected ? f("aff.finishSetup") : f("aff.setupPayouts")}
                </button>
                <p className="af-fine">{f("aff.stripeFine")}</p>
              </>
            )
          ) : (
            <form onSubmit={savePayoutEmail} className="af-manual">
              <p className="af-muted">{f("aff.manualBody", { country: regionName(a.country, lang) })}</p>
              <div className="af-linkrow">
                <input type="email" value={payoutEmail} onChange={(e) => setPayoutEmail(e.target.value)} placeholder={f("aff.manualPh")} dir="ltr" aria-label={f("aff.manualPh")} />
                <button type="submit" className="af-btn" disabled={busy === "email"}>{saved ? f("aff.saved") : f("aff.save")}</button>
              </div>
            </form>
          )}
          {err && <p className="af-err" role="alert">{err}</p>}
        </section>
      </div>

      <section className="af-card">
        <div className="af-table-head">
          <h2 className="af-h3">{f("aff.commissionsTitle")}</h2>
          <button type="button" className="af-linkbtn" onClick={onTerms}>{f("aff.termsLink")}</button>
        </div>
        {s.commissions.length === 0 ? (
          <div className="af-empty" data-testid="aff-empty">
            <Icon n="link" size={22} />
            <p>{f("aff.noCommissions")}</p>
          </div>
        ) : (
          <div className="af-tablewrap">
            <table className="af-table" data-testid="aff-commissions">
              <thead>
                <tr>
                  <th>{f("aff.colDate")}</th>
                  <th>{f("aff.colCustomer")}</th>
                  <th>{f("aff.colPlan")}</th>
                  <th className="is-num">{f("aff.colCommission")}</th>
                  <th>{f("aff.colStatus")}</th>
                </tr>
              </thead>
              <tbody>
                {s.commissions.map((c) => <CommissionRowView key={c.id} c={c} f={f} lang={lang} now={now} />)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {s.payouts.length > 0 && (
        <section className="af-card">
          <h2 className="af-h3">{f("aff.payoutsTitle")}</h2>
          <ul className="af-payouts">
            {s.payouts.map((p) => (
              <li key={p.id}>
                <span>{fmtDate(p.created_at, lang)}</span>
                <b>{formatMoney(p.amount_cents, p.currency, lang)}</b>
                <span className={"af-pill is-" + p.status}>{f(`aff.payout.${p.status}`)}</span>
                <small>{p.method === "stripe" ? "Stripe" : f("aff.byHand")}</small>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

const CommissionRowView: React.FC<{ c: AffiliateCommission; f: Fmt; lang: string; now: number }> = ({ c, f, lang, now }) => {
  const st = commissionState(
    { id: c.id, commission_cents: c.commission, reversed_cents: c.reversed, paid_cents: c.paid, available_at: c.availableAt },
    now,
  );
  const partly = c.reversed > 0 && c.reversed < c.commission;
  const label =
    st === "hold" ? f("aff.st.hold", { date: fmtDate(c.availableAt, lang) })
    : st === "due" ? f("aff.st.due")
    : st === "paid" ? (partly ? f("aff.st.paidPartly") : f("aff.st.paid"))
    : f("aff.st.reversed");
  return (
    <tr>
      <td>{fmtDate(c.paidAt, lang)}</td>
      <td>{f("aff.customerN", { n: c.customer || "?" })}</td>
      <td>{c.plan ? f(`aff.plan.${c.plan}`) : "—"}</td>
      <td className="is-num">
        {c.reversed > 0 && <s className="af-dim">{formatMoney(c.commission, c.currency, lang)}</s>}{" "}
        <b>{formatMoney(Math.max(0, c.commission - c.reversed), c.currency, lang)}</b>
      </td>
      <td><span className={"af-pill is-" + st}>{label}</span></td>
    </tr>
  );
};

// ============================================================================
// Admin (James)

const AdminView: React.FC<{ f: Fmt; lang: string }> = ({ f, lang }) => {
  const [list, setList] = React.useState<AdminAffiliate[] | null>(null);
  const [filter, setFilter] = React.useState<"pending" | "active" | "all">("pending");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [report, setReport] = React.useState<string | null>(null);
  const [rates, setRates] = React.useState<Record<string, string>>({});
  const [notes, setNotes] = React.useState<Record<string, string>>({});
  const [err, setErr] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const r = await affiliateCall<{ affiliates: AdminAffiliate[] }>("admin_list");
      setList(r.affiliates);
    } catch {
      setErr(f("aff.loadFailed"));
    }
  }, [f]);
  React.useEffect(() => { void load(); }, [load]);

  const decide = async (a: AdminAffiliate, decision: "approve" | "reject" | "pause" | "resume") => {
    setBusy(a.userId + decision);
    try {
      const rate = rates[a.userId];
      await affiliateCall("admin_decide", {
        userId: a.userId,
        decision,
        note: notes[a.userId] ?? a.note ?? "",
        ...(rate !== undefined && rate !== "" ? { rateBps: Math.round(Number(rate) * 100) } : {}),
      });
      await load();
    } finally {
      setBusy(null);
    }
  };

  const payAll = async () => {
    setBusy("payAll");
    setReport(null);
    try {
      const r = await affiliateCall<{ results: Array<{ status: string; amount: number }> }>("admin_payouts");
      const paid = r.results.filter((x) => x.status === "paid");
      const failed = r.results.filter((x) => x.status === "failed").length;
      setReport(f("aff.adm.payReport", {
        n: paid.length,
        amount: formatMoney(paid.reduce((s, x) => s + x.amount, 0), "gbp", lang),
        failed,
      }));
      await load();
    } catch {
      setReport(f("aff.err.generic"));
    } finally {
      setBusy(null);
    }
  };

  const markPaid = async (a: AdminAffiliate) => {
    setBusy(a.userId + "paid");
    try {
      await affiliateCall("admin_mark_paid", { userId: a.userId });
      await load();
    } finally {
      setBusy(null);
    }
  };

  if (err) return <div className="af-card af-center"><p>{err}</p></div>;
  if (!list) return <div className="af-loading"><span className="af-spin" />{f("aff.loading")}</div>;

  const shown = list.filter((a) =>
    filter === "all" ? true : filter === "pending" ? a.status === "pending" : a.status === "approved" || a.status === "paused",
  );
  const pendingN = list.filter((a) => a.status === "pending").length;
  const dueStripe = list.filter((a) => a.payoutMethod === "stripe" && a.dueNow > 0).reduce((s, a) => s + a.dueNow, 0);
  const money = (n: number) => formatMoney(n, "gbp", lang);

  return (
    <div className="af-dash" data-testid="aff-admin">
      <div className="af-dash-head">
        <div>
          <h1>{f("aff.adm.title")}</h1>
          <p className="af-muted">{f("aff.adm.sub", { n: list.length, pending: pendingN })}</p>
        </div>
        <button type="button" className="af-btn is-pri" disabled={busy === "payAll" || dueStripe <= 0} onClick={payAll}>
          {busy === "payAll" ? f("aff.working") : f("aff.adm.payAll", { amount: money(dueStripe) })}
        </button>
      </div>
      {report && <p className="af-banner">{report}</p>}
      <div className="af-seg" role="tablist">
        {(["pending", "active", "all"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "is-on" : ""} onClick={() => setFilter(k)}>
            {f(`aff.adm.f.${k}`)}{k === "pending" && pendingN ? ` · ${pendingN}` : ""}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <div className="af-card af-empty"><p>{f("aff.adm.none")}</p></div>
      ) : (
        <div className="af-adm-list">
          {shown.map((a) => (
            <article key={a.userId} className="af-card af-adm" data-testid="aff-adm-row">
              <header>
                <div>
                  <h3>{a.name} <span className={"af-pill is-" + a.status}>{f(`aff.adm.s.${a.status}`)}</span></h3>
                  <a href={a.channelUrl} target="_blank" rel="noopener noreferrer" dir="ltr">{a.channelUrl}</a>
                </div>
                <div className="af-adm-money">
                  <span>{f("aff.statSignups")}: <b>{a.signups}</b></span>
                  <span>{f("aff.statEarned")}: <b>{money(a.totals.earned)}</b></span>
                  <span>{f("aff.adm.due")}: <b>{money(Math.max(0, a.dueNow))}</b></span>
                </div>
              </header>
              <dl className="af-dl is-row">
                <div><dt>{f("aff.fCode")}</dt><dd className="af-mono">{a.code}</dd></div>
                <div><dt>{f("aff.fCountry")}</dt><dd>{regionName(a.country, lang)}</dd></div>
                <div><dt>{f("aff.fAudience")}</dt><dd>{a.audience ? f(`aff.aud.${a.audience}`) : "—"}</dd></div>
                <div><dt>{f("aff.fPlatforms")}</dt><dd>{a.platforms.map((p) => f(`aff.plat.${p}`)).join(", ") || "—"}</dd></div>
                <div><dt>{f("aff.adm.payout")}</dt><dd>{a.payoutMethod === "stripe" ? (a.stripeReady ? f("aff.adm.stripeReady") : f("aff.adm.stripeNot")) : `${f("aff.byHand")}${a.payoutEmail ? ` · ${a.payoutEmail}` : ""}`}</dd></div>
                <div><dt>{f("aff.adm.applied")}</dt><dd>{fmtDate(a.createdAt, lang)}</dd></div>
              </dl>
              {a.pitch && <p className="af-pitch">{a.pitch}</p>}
              {a.otherLinks && <p className="af-fine" dir="ltr">{a.otherLinks}</p>}
              <footer>
                <label className="af-rate">
                  <span>{f("aff.adm.rate")}</span>
                  <input type="number" min={0} max={100} step={1} value={rates[a.userId] ?? String(a.rateBps / 100)} onChange={(e) => setRates((r) => ({ ...r, [a.userId]: e.target.value }))} />
                  <span>%</span>
                </label>
                <input className="af-note" placeholder={f("aff.adm.notePh")} value={notes[a.userId] ?? a.note ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [a.userId]: e.target.value }))} />
                <div className="af-adm-actions">
                  {a.status === "pending" && (
                    <>
                      <button type="button" className="af-btn" disabled={!!busy} onClick={() => decide(a, "reject")}>{f("aff.adm.reject")}</button>
                      <button type="button" className="af-btn is-pri" disabled={!!busy} onClick={() => decide(a, "approve")} data-testid="aff-approve">{f("aff.adm.approve")}</button>
                    </>
                  )}
                  {a.status === "approved" && <button type="button" className="af-btn" disabled={!!busy} onClick={() => decide(a, "pause")}>{f("aff.adm.pause")}</button>}
                  {(a.status === "paused" || a.status === "rejected") && <button type="button" className="af-btn" disabled={!!busy} onClick={() => decide(a, a.status === "paused" ? "resume" : "approve")}>{a.status === "paused" ? f("aff.adm.resume") : f("aff.adm.approve")}</button>}
                  {a.payoutMethod === "manual" && a.dueNow > 0 && (
                    <button type="button" className="af-btn" disabled={!!busy} onClick={() => markPaid(a)}>{f("aff.adm.markPaid", { amount: money(a.dueNow) })}</button>
                  )}
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Terms

const TermsDialog: React.FC<{ f: Fmt; onClose: () => void }> = ({ f, onClose }) => {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const vars = {
    pct: RATE_PCT,
    months: AFFILIATE_COMMISSION_MONTHS,
    days: AFFILIATE_COOKIE_DAYS,
    hold: AFFILIATE_HOLD_DAYS,
    min: "£20",
    off: AFFILIATE_AUDIENCE_PERCENT_OFF,
  };
  return (
    <div className="af-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="af-modal" role="dialog" aria-modal="true" aria-labelledby="af-terms-title" data-testid="aff-terms">
        <button type="button" className="af-close" onClick={onClose} aria-label={f("aff.close")}>✕</button>
        <h2 id="af-terms-title">{f("aff.terms.title")}</h2>
        <p className="af-muted">{f("aff.terms.intro")}</p>
        <ol className="af-terms">
          {Array.from({ length: 12 }, (_, i) => (
            <li key={i}>
              <b>{f(`aff.terms.h${i + 1}`)}</b>
              <p>{f(`aff.terms.p${i + 1}`, vars)}</p>
            </li>
          ))}
        </ol>
        <p className="af-fine">{f("aff.terms.updated")}</p>
      </div>
    </div>
  );
};
