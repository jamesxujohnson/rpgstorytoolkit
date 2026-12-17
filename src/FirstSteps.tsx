import React from "react";
import { createPortal } from "react-dom";
import { useLang } from "./i18n";

// "Your first steps" card (bottom corner) + three coach tips shown after the
// welcome flow. Which steps are done is worked out by App.tsx from the project and
// the session; this component only draws them. Styles: `fs-*` / `ct-*` at the end
// of src/index.css.

export type FirstStepId = "world" | "records" | "link" | "files" | "ai" | "account";
export const FIRST_STEPS: FirstStepId[] = ["world", "records", "link", "files", "ai", "account"];

export const FirstStepsCard: React.FC<{
  done: Record<FirstStepId, boolean>;
  /** Shown instead of the account step's hint when there's nothing to sign up for. */
  onAccount?: () => void;
  onDismiss: () => void;
  /** Which steps to list (desktop leaves out "account"). */
  steps?: FirstStepId[];
  /** Steps that open something when clicked (e.g. files → Engine files, ai → Connect your AI). */
  actions?: Partial<Record<FirstStepId, () => void>>;
}> = ({ done, onAccount, onDismiss, steps = FIRST_STEPS, actions }) => {
  const { t } = useLang();
  const [collapsed, setCollapsed] = React.useState(() => {
    // Phones start with the small pill so the card doesn't cover the page.
    try {
      const v = localStorage.getItem("rpgst_first_steps_min");
      return v ? v === "1" : window.innerWidth <= 700;
    } catch { return false; }
  });
  const setMin = (v: boolean) => {
    setCollapsed(v);
    try { localStorage.setItem("rpgst_first_steps_min", v ? "1" : "0"); } catch { /* ignore */ }
  };
  const n = steps.filter((s) => done[s]).length;
  const all = n === steps.length;
  const next = steps.find((s) => !done[s]);
  // Pulse the bar when a step ticks off.
  const [bump, setBump] = React.useState(0);
  const prevN = React.useRef(n);
  React.useEffect(() => { if (n > prevN.current) setBump((b) => b + 1); prevN.current = n; }, [n]);

  if (collapsed) {
    return (
      <button type="button" className="fs-pill" onClick={() => setMin(false)} data-testid="first-steps-pill">
        <span className="fs-ring" style={{ "--p": `${(n / steps.length) * 100}%` } as React.CSSProperties} aria-hidden />
        {t("fs.title")} <span className="fs-pill-n">{n}/{steps.length}</span>
      </button>
    );
  }

  return (
    <section className="fs-card" aria-label={t("fs.title")} data-testid="first-steps">
      <div className="fs-head">
        <b>{all ? t("fs.allDone") : t("fs.title")}</b>
        <span className="fs-count">{t("fs.count").replace("{n}", String(n)).replace("{m}", String(steps.length))}</span>
        <button type="button" className="fs-icon" onClick={() => setMin(true)} aria-label={t("fs.minimise")} title={t("fs.minimise")}>–</button>
        <button type="button" className="fs-icon" onClick={onDismiss} aria-label={t("common.close")} title={t("common.close")}>✕</button>
      </div>
      <div className="fs-bar"><i key={bump} style={{ width: `${(n / steps.length) * 100}%` }} /></div>
      <ol className="fs-list">
        {steps.map((s) => {
          const isNext = s === next;
          const body = (
            <>
              <span className={"fs-c" + (done[s] ? " is-done" : "")} aria-hidden>{done[s] ? "✓" : ""}</span>
              <span className="fs-txt">
                <span className="fs-name">{t("fs." + s)}</span>
                {isNext && <small>{t("fs." + s + "Hint")}</small>}
              </span>
            </>
          );
          const cls = "fs-q" + (done[s] ? " is-done" : "") + (isNext ? " is-next" : "");
          return (
            <li key={s} className={cls} data-step={s} aria-checked={done[s]} role="checkbox">
              {s === "account" && !done[s] && onAccount ? (
                <button type="button" className="fs-q-btn" onClick={onAccount}>{body}</button>
              ) : actions?.[s] ? (
                <button type="button" className="fs-q-btn" onClick={actions[s]}>{body}</button>
              ) : body}
            </li>
          );
        })}
      </ol>
    </section>
  );
};

// ── Coach tips ─────────────────────────────────────────────────────────────
export type CoachTip = { selector: string; title: string; body: string };

export const CoachTips: React.FC<{ tips: CoachTip[]; onDone: () => void }> = ({ tips, onDone }) => {
  const { t } = useLang();
  const [i, setI] = React.useState(0);
  const [rect, setRect] = React.useState<DOMRect | null>(null);
  const tip = tips[i];

  React.useLayoutEffect(() => {
    if (!tip) return;
    let raf = 0;
    let misses = 0;
    const measure = () => {
      const el = document.querySelector(tip.selector) as HTMLElement | null;
      const r = el ? el.getBoundingClientRect() : null;
      const visible = !!r && r.width > 0 && r.height > 0;
      setRect(visible ? r : null);
      // Nothing to point at (e.g. the sidebar is closed on a phone): move on.
      if (!visible && ++misses > 3) {
        misses = -1000;
        window.setTimeout(() => (i + 1 < tips.length ? setI(i + 1) : onDone()), 0);
      }
    };
    measure();
    const loop = () => { measure(); raf = window.setTimeout(loop, 400); };
    loop();
    window.addEventListener("resize", measure);
    return () => { window.clearTimeout(raf); window.removeEventListener("resize", measure); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tip?.selector]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onDone(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  if (!tip || !rect) return null;
  const W = 280;
  const below = rect.bottom + 14 + 140 < window.innerHeight;
  const left = Math.max(12, Math.min(window.innerWidth - W - 12, rect.left + rect.width / 2 - 30));
  const top = below ? rect.bottom + 12 : Math.max(12, rect.top - 12 - 130);
  const arrowLeft = Math.max(14, Math.min(W - 26, rect.left + rect.width / 2 - left - 6));
  const last = i === tips.length - 1;

  return createPortal(
    <>
      <div className="ct-ring" style={{ left: rect.left - 4, top: rect.top - 4, width: rect.width + 8, height: rect.height + 8 }} aria-hidden />
      <div className={"ct-tip" + (below ? "" : " is-above")} key={i} style={{ left, top, width: W }} role="dialog" aria-label={tip.title} data-testid="coach-tip">
        <i className="ct-arrow" style={{ left: arrowLeft }} aria-hidden />
        <b>{tip.title}</b>
        <div>{tip.body}</div>
        <div className="ct-foot">
          <span>{t("ct.step").replace("{n}", String(i + 1)).replace("{m}", String(tips.length))}</span>
          <span style={{ display: "flex", gap: 6 }}>
            {!last && <button type="button" className="ct-skip" onClick={onDone}>{t("common.skip")}</button>}
            <button type="button" className="ct-next" onClick={() => (last ? onDone() : setI(i + 1))} autoFocus>
              {last ? t("ct.gotIt") : t("ct.next")}
            </button>
          </span>
        </div>
      </div>
    </>,
    document.body,
  );
};
