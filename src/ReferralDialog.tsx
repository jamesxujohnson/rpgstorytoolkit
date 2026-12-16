import React from "react";
import { useLang } from "./i18n";
import { UiIcon } from "./appMenu";
import { track } from "./analytics";
import { fetchReferralStats, type ReferralStats } from "./referral";
import { REFERRAL_FRIEND_PERCENT_OFF, REFERRAL_MONTHLY_PAYMENTS_NEEDED } from "./referralRules";

// Profile menu → "Invite a game dev". The friend gets 20% off their first Pro
// payment; once they've paid, the inviter gets a year of Pro. Rewards are
// worked out on the server (stripe-webhook); this only shows the link and the
// counts. Styles: `rf-*` at the end of src/index.css.

export const ReferralDialog: React.FC<{
  /** Signed in with a real account (not a guest / not signed out on desktop). */
  hasAccount: boolean;
  onCreateAccount: () => void;
  openExternal: (url: string) => void;
  onClose: () => void;
  /** Tests / previews: skip the server call. */
  initialStats?: ReferralStats;
}> = ({ hasAccount, onCreateAccount, openExternal, onClose, initialStats }) => {
  const { t, lang } = useLang();
  const [stats, setStats] = React.useState<ReferralStats | null>(initialStats ?? null);
  const [failed, setFailed] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const [openedAt] = React.useState(() => Date.now());
  const inputRef = React.useRef<HTMLInputElement>(null);

  const load = React.useCallback(() => {
    setFailed(false);
    fetchReferralStats().then(setStats).catch(() => setFailed(true));
  }, []);

  React.useEffect(() => {
    if (hasAccount && !initialStats) load();
  }, [hasAccount, initialStats, load]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pct = String(REFERRAL_FRIEND_PERCENT_OFF);
  const shareText = t("ref.shareText").replace("{pct}", pct);

  const copy = async () => {
    if (!stats) return;
    try {
      await navigator.clipboard.writeText(stats.link);
    } catch {
      inputRef.current?.select();
      document.execCommand?.("copy");
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
    track("referral_share", { method: "copy" });
  };

  const share = (method: "x" | "bluesky" | "email" | "native") => {
    if (!stats) return;
    track("referral_share", { method });
    const text = encodeURIComponent(shareText);
    const url = encodeURIComponent(stats.link);
    if (method === "native" && typeof navigator.share === "function") {
      navigator.share({ text: shareText, url: stats.link }).catch(() => {});
      return;
    }
    if (method === "x") openExternal(`https://x.com/intent/post?text=${text}&url=${url}`);
    if (method === "bluesky") openExternal(`https://bsky.app/intent/compose?text=${encodeURIComponent(shareText + " " + stats.link)}`);
    if (method === "email") {
      const subject = encodeURIComponent(t("ref.emailSubject"));
      window.location.href = `mailto:?subject=${subject}&body=${encodeURIComponent(shareText + "\n\n" + stats.link)}`;
    }
  };

  const fmtDate = (iso: string) => {
    try { return new Date(iso).toLocaleDateString(lang, { year: "numeric", month: "long", day: "numeric" }); } catch { return iso.slice(0, 10); }
  };
  const freeUntil = stats?.freeUntil && Date.parse(stats.freeUntil) > openedAt ? stats.freeUntil : null;

  const steps: { n: number; title: string; body: string }[] = [
    { n: 1, title: t("ref.step1"), body: t("ref.step1Sub") },
    { n: 2, title: t("ref.step2").replace("{pct}", pct), body: t("ref.step2Sub") },
    { n: 3, title: t("ref.step3"), body: t("ref.step3Sub").replace("{n}", String(REFERRAL_MONTHLY_PAYMENTS_NEEDED)) },
  ];

  return (
    <div className="rf-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="rf-modal" role="dialog" aria-modal="true" aria-labelledby="rf-title" data-testid="referral-dialog">
        <button type="button" className="rf-close" onClick={onClose} aria-label={t("common.close")}>
          <UiIcon name="x" size={16} />
        </button>

        <div className="rf-hero">
          <div className="rf-badge" aria-hidden>
            <UiIcon name="gift" size={26} />
          </div>
          <div className="rf-tag" aria-hidden>REF_{stats?.code ?? "········"}</div>
          <h3 id="rf-title">{t("ref.title").replace("{pct}", pct)}</h3>
          <p className="rf-sub">{t("ref.sub").replace("{pct}", pct)}</p>
        </div>

        <ol className="rf-steps">
          {steps.map((s) => (
            <li key={s.n}>
              <span className="rf-num" aria-hidden>{s.n}</span>
              <span><b>{s.title}</b><small>{s.body}</small></span>
            </li>
          ))}
        </ol>

        {!hasAccount ? (
          <div className="rf-guest">
            <p>{t("ref.needAccount")}</p>
            <button type="button" className="rf-btn is-pri" onClick={onCreateAccount}>
              {t("ref.createAccount")}
            </button>
          </div>
        ) : failed ? (
          <div className="rf-guest" role="alert">
            <p>{t("ref.loadFailed")}</p>
            <button type="button" className="rf-btn" onClick={load}>{t("ref.retry")}</button>
          </div>
        ) : (
          <>
            <label className="rf-label" htmlFor="rf-link">{t("ref.yourLink")}</label>
            <div className={"rf-link" + (stats ? "" : " is-loading")}>
              <input
                id="rf-link"
                ref={inputRef}
                readOnly
                dir="ltr"
                value={stats?.link ?? ""}
                placeholder={t("ref.loading")}
                onFocus={(e) => e.currentTarget.select()}
                data-testid="referral-link"
              />
              <button type="button" className="rf-btn is-pri" onClick={copy} disabled={!stats} data-testid="referral-copy">
                <UiIcon name={copied ? "check" : "copy"} size={15} />
                {copied ? t("ref.copied") : t("ref.copy")}
              </button>
            </div>
            <div className="rf-share" aria-label={t("ref.shareOn")}>
              {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
                <button type="button" className="rf-chip" onClick={() => share("native")} disabled={!stats}>{t("ref.shareMore")}</button>
              )}
              <button type="button" className="rf-chip" onClick={() => share("x")} disabled={!stats}>X</button>
              <button type="button" className="rf-chip" onClick={() => share("bluesky")} disabled={!stats}>Bluesky</button>
              <button type="button" className="rf-chip" onClick={() => share("email")} disabled={!stats}>{t("ref.email")}</button>
            </div>

            <div className="rf-stats" data-testid="referral-stats">
              <div><b>{stats?.invited ?? "–"}</b><span>{t("ref.statInvited")}</span></div>
              <div><b>{stats?.waiting ?? "–"}</b><span>{t("ref.statWaiting")}</span></div>
              <div className="is-earned">
                <b>{stats ? stats.earned : "–"}</b>
                <span>{t("ref.statEarned")}</span>
              </div>
            </div>

            {freeUntil && (
              <div className="rf-note is-good">
                <UiIcon name="star" size={15} />
                <span>{t("ref.freeUntil").replace("{date}", fmtDate(freeUntil))}</span>
              </div>
            )}
            {!!stats?.creditCents && (
              <div className="rf-note is-good">
                <UiIcon name="star" size={15} />
                <span>{t("ref.credit").replace("{amount}", `$${(stats.creditCents / 100).toFixed(0)}`)}</span>
              </div>
            )}
          </>
        )}

        <p className="rf-fine">
          {t("ref.fine").replace("{max}", String(stats?.max ?? 10))}
        </p>
      </div>
    </div>
  );
};
