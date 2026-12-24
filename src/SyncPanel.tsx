// The sync status pill next to the project name, and the "Where this project lives"
// panel it opens (desktop and web), plus the sync toast and the "other ways to sync"
// dialog. James picked this design (option B of the 16 Dec 2026 sync audit): one place
// for the web copy, engine files and AI edits. Logic lives in src/syncStatus.ts; the
// review screen for items edited in two places is src/SyncReview.tsx. CSS: `sp-*` at the
// end of src/index.css.
import React, { useEffect, useRef, useState } from "react";
import { useLang } from "./i18n";
import { UiIcon, type UiIconName } from "./appMenu";
import { agoParts, type SyncActivity, type SyncPillState } from "./syncStatus";

function useAgo() {
  const { t } = useLang();
  return (iso: string | null | undefined): string => {
    const a = agoParts(iso);
    if (!a) return "";
    if (a.unit === "now") return t("ago.now");
    return t(`ago.${a.unit}`).replace("{n}", String(a.n));
  };
}

export interface SyncPanelProps {
  platform: "desktop" | "web";
  state: SyncPillState;
  linked: boolean; // desktop: linked to a web project
  progress: { done: number; total: number } | null;
  lastSyncedAt: string | null;
  reviewCount: number;
  // Web: changes kept in this tab that haven't reached the server yet (offline).
  unsaved?: boolean;
  activity: SyncActivity[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReview: () => void;
  // Desktop
  folderPath?: string;
  savedAt?: string | null;
  autoSync?: boolean;
  onToggleAutoSync?: () => void;
  engineFormats?: string[];
  onEngineSettings?: () => void;
  aiLast?: SyncActivity | null;
  onSyncNow?: () => void;
  onOtherWays?: () => void;
  onRestore?: () => void;
  onOpenWeb?: () => void;
  signedInEmail?: string | null;
  isPro?: boolean;
  onSignIn?: (email: string, password: string) => Promise<string | null>;
  onTurnOn?: () => void;
  onUpgrade?: () => void;
  onCreateAccount?: () => void;
  // Web
  desktopAt?: string | null;
  desktopFolder?: string | null;
  webSavedLabel?: string;
  onGetDesktop?: () => void;
  // The project is also open somewhere else (src/openHere.ts).
  elsewhere?: { viewing: boolean; place: string } | null;
  openNow?: React.ReactNode;
}

const SOURCE_LABEL: Record<SyncActivity["source"], string> = {
  web: "WEB", desktop: "DESKTOP", ai: "AI", rpgmaker: "RPG MAKER", you: "",
};

function Spinner() {
  return <span className="sp-spin" aria-hidden />;
}

export function SyncPill(props: { state: SyncPillState; platform: "desktop" | "web"; progress: SyncPanelProps["progress"]; lastSyncedAt: string | null; reviewCount: number; desktopAt?: string | null; unsaved?: boolean; elsewhere?: SyncPanelProps["elsewhere"]; open: boolean; onClick: () => void }) {
  const { t } = useLang();
  const ago = useAgo();
  const { state, progress } = props;
  let icon: React.ReactNode = <UiIcon name="cloud" size={14} />;
  let label = "";
  let tone = "";
  switch (state) {
    case "syncing":
      icon = <Spinner />;
      label = progress && progress.total > 1 ? `${t("sp.syncing")} · ${progress.done}/${progress.total}` : t("sp.syncing");
      break;
    case "review":
      icon = <UiIcon name="alert" size={14} />;
      label = t("sp.toReview").replace("{n}", String(props.reviewCount));
      tone = "is-warn";
      break;
    case "local":
      icon = <UiIcon name="laptop" size={14} />;
      label = props.platform === "web" ? t("sp.webOnly") : t("sp.localOnly");
      break;
    case "offline":
      icon = <UiIcon name="cloudOff" size={14} />;
      label = props.platform === "web" && props.unsaved ? t("sp.offlineNotSaved") : t("sp.offline");
      tone = "is-off";
      break;
    case "signin":
      icon = <UiIcon name="user" size={14} />;
      label = t("sp.signIn");
      break;
    case "upgrade":
      icon = <UiIcon name="cloudOff" size={14} />;
      label = t("sp.paused");
      break;
    case "pending":
      icon = <UiIcon name="upload" size={14} />;
      label = t("sp.pending");
      break;
    case "web":
      icon = <UiIcon name="download" size={14} />;
      label = t("sp.webNewer");
      break;
    case "both":
      icon = <UiIcon name="alert" size={14} />;
      label = t("sp.both");
      tone = "is-warn";
      break;
    default: {
      icon = <UiIcon name="check" size={14} className="sp-ok" />;
      if (props.platform === "web") {
        const a = ago(props.desktopAt);
        label = a ? `${t("sp.withDesktop")} · ${a}` : t("sp.withDesktop");
      } else {
        const a = ago(props.lastSyncedAt);
        label = a ? `${t("sp.synced")} · ${a}` : t("sp.synced");
      }
    }
  }
  // Open somewhere else too: a viewing copy says where the editing happens; the editing
  // copy adds where else it's open to a calm state.
  const el = props.elsewhere;
  if (el && state !== "syncing" && state !== "review" && state !== "offline") {
    if (el.viewing) {
      icon = <UiIcon name="eye" size={14} />;
      label = t("oh.pillViewing").replace("{place}", el.place);
      tone = "";
    } else if (state === "synced" || state === "local") {
      // Calm states: where else it's open matters more (the panel has the sync details).
      icon = <UiIcon name="globe" size={14} />;
      label = t("oh.pillAlsoOnly").replace("{place}", el.place);
    } else if (!tone) {
      label = `${label} · ${t("oh.pillAlso").replace("{place}", el.place)}`;
    }
  }
  return (
    <button
      type="button"
      data-elsewhere={el ? (el.viewing ? "viewing" : "editing") : undefined}
      className={`sp-pill ${tone} ${props.open ? "is-open" : ""}`}
      data-testid="sync-pill"
      data-state={state}
      aria-haspopup="dialog"
      aria-expanded={props.open}
      onClick={props.onClick}
      title={t("sp.pillTip")}
    >
      {icon}
      <span className="sp-pill-label">{label}</span>
    </button>
  );
}

function Row(props: { icon: UiIconName; title: string; ok?: boolean; lines: (string | null | undefined)[]; end?: React.ReactNode; children?: React.ReactNode; testId?: string }) {
  return (
    <div className="sp-row" data-testid={props.testId}>
      <div className="sp-ic"><UiIcon name={props.icon} size={17} /></div>
      <div className="sp-rowmain">
        <div className="sp-rowtitle">
          <b>{props.title}</b>
          {props.ok && <span className="sp-okbadge" aria-hidden><UiIcon name="check" size={11} /></span>}
        </div>
        {props.lines.filter(Boolean).map((l, i) => <div key={i} className="sp-line">{l}</div>)}
        {props.children}
      </div>
      {props.end && <div className="sp-rowend">{props.end}</div>}
    </div>
  );
}

function Switch(props: { on: boolean; onToggle: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={props.on} className="sp-switchbtn" onClick={props.onToggle}>
      <span className={`sp-switch ${props.on ? "is-on" : ""}`} aria-hidden />
      <span className="sp-switchlabel">{props.label}</span>
    </button>
  );
}

export function SyncPanel(props: SyncPanelProps) {
  const { t } = useLang();
  const ago = useAgo();
  const ref = useRef<HTMLDivElement | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const { open, onOpenChange } = props;
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onOpenChange(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onOpenChange(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open, onOpenChange]);

  const s = props.state;
  const desktop = props.platform === "desktop";
  const linked = props.linked;

  const signIn = async () => {
    if (!props.onSignIn) return;
    setBusy(true);
    setErr(null);
    const e = await props.onSignIn(email.trim(), password);
    setBusy(false);
    if (e) setErr(e);
    else setPassword("");
  };

  const activityText = (a: SyncActivity) => t(a.key).replace("{n}", String(a.n ?? "")).replace("{item}", a.item ?? "");
  const time = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    return d.toDateString() === today.toDateString()
      ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString([], { day: "numeric", month: "short" });
  };

  // ── Not linked yet (desktop): turning sync on ──
  const turnOn = desktop && !linked;
  const signInForm = (cta: string) => (
    <form className="sp-signin" onSubmit={(e) => { e.preventDefault(); void signIn(); }}>
      <input className="sp-input" type="email" autoComplete="email" placeholder={t("auth.email")} value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="sp-input" type="password" autoComplete="current-password" placeholder={t("auth.password")} value={password} onChange={(e) => setPassword(e.target.value)} />
      {err && <div className="sp-err" role="alert">{err}</div>}
      <div className="sp-actions">
        <button type="button" className="sp-link" onClick={props.onCreateAccount}>{t("sp.createAccount")}</button>
        <span className="sp-grow" />
        <button type="submit" className="sp-btn is-primary" disabled={busy || !email || !password || s === "offline"}>{busy ? t("signin.signingIn") : cta}</button>
      </div>
    </form>
  );

  const offlineNote = s === "offline" && (
    <div className="sp-note is-off" data-testid="sync-offline-note">
      <UiIcon name="cloudOff" size={15} />
      <span>
        <b>{t("sp.offlineTitle")}</b>{" "}
        {!desktop ? (props.unsaved ? t("sp.offlineWebUnsaved") : t("sp.offlineWeb")) : linked ? t("sp.offlineDesktopLinked") : t("sp.offlineDesktop")}
      </span>
    </div>
  );

  let body: React.ReactNode;
  if (turnOn) {
    const signedIn = !!props.signedInEmail;
    body = (
      <>
        <div className="sp-hd">
          <div className="sp-ic is-accent"><UiIcon name="cloud" size={17} /></div>
          <div>
            <h3>{t("sp.onTitle")} <span className="sp-badge is-pro">Pro</span></h3>
            <div className="sp-sub">{t("sp.onSub")}</div>
          </div>
        </div>
        {offlineNote}
        <ul className="sp-ben">
          <li>{t("sp.ben1")}</li>
          <li>{t("sp.ben2")}</li>
          <li>{t("sp.ben3")}</li>
          <li>{t("sp.ben4")}</li>
        </ul>
        <div className="sp-sec">
          {!signedIn && signInForm(t("sp.signInOn"))}
          {signedIn && props.isPro && (
            <div className="sp-actions">
              <span className="sp-line">{t("sp.signedInAs").replace("{email}", props.signedInEmail!)}</span>
              <span className="sp-grow" />
              <button type="button" className="sp-btn is-primary" data-testid="sync-turn-on" disabled={s === "offline"} onClick={props.onTurnOn}>{t("sp.turnOn")}</button>
            </div>
          )}
          {signedIn && !props.isPro && (
            <div className="sp-actions">
              <span className="sp-line">{t("sp.needPro")}</span>
              <span className="sp-grow" />
              <button type="button" className="sp-btn is-primary" onClick={props.onUpgrade}>{t("profile.upgradePro")}</button>
            </div>
          )}
        </div>
        <div className="sp-ft sp-fine">
          <span><b>Pro</b> · {t("sp.price")}</span>
          <span className="sp-grow" />
          <span><span className="sp-badge is-free">{t("sp.free")}</span> {t("sp.desktopFree")}</span>
        </div>
      </>
    );
  } else {
    // ── Linked (desktop) or web: where this project lives ──
    const webLine =
      s === "syncing" ? t("sp.webSyncing")
      : s === "offline" ? t("sp.webOffline")
      : s === "signin" ? t("sp.webSignedOut")
      : s === "upgrade" ? t("sp.webNoPro")
      : s === "pending" ? (props.autoSync ? t("sp.webPendingAuto") : t("sp.webPending"))
      : s === "web" ? t("sp.webNewerLine")
      : s === "both" ? t("sp.webBoth")
      : props.lastSyncedAt ? t("sp.webOk").replace("{ago}", ago(props.lastSyncedAt)) : t("sp.webOkPlain");
    const webOk = s === "synced" || (s === "review" && !!props.lastSyncedAt);
    body = (
      <>
        <div className="sp-hd">
          <div>
            <h3>{desktop ? t("sp.title") : t("sp.webTitle")}</h3>
            <div className="sp-sub">{desktop ? t("sp.sub") : props.desktopAt ? t("sp.webSub") : t("sp.webSubPlain")}</div>
          </div>
        </div>
        {offlineNote}
        {props.openNow && <Row icon="globe" title={t("oh.openNow")} lines={[]} testId="sync-row-open">{props.openNow}</Row>}
        {props.reviewCount > 0 && (
          <div className="sp-note" data-testid="sync-review-note">
            <UiIcon name="alert" size={15} />
            <span>{t("sp.reviewNote").replace("{n}", String(props.reviewCount))}</span>
            <span className="sp-grow" />
            <button type="button" className="sp-btn is-primary" onClick={props.onReview}>{t("sp.review")}</button>
          </div>
        )}
        {desktop ? (
          <>
            <Row icon="laptop" title={t("sp.computer")} ok lines={[props.folderPath, props.savedAt ? t("sp.savedAt").replace("{time}", time(props.savedAt)) : null]} testId="sync-row-computer" />
            <Row
              icon="cloud"
              title={t("sp.webCopy")}
              ok={webOk}
              lines={[webLine]}
              testId="sync-row-web"
              end={props.onToggleAutoSync && <Switch on={!!props.autoSync} onToggle={props.onToggleAutoSync} label={t("sp.auto")} />}
            >
              {(s === "signin" || s === "upgrade") ? (
                s === "signin" ? signInForm(t("signin.signIn")) : (
                  <div className="sp-actions"><button type="button" className="sp-btn is-primary" onClick={props.onUpgrade}>{t("profile.upgradePro")}</button></div>
                )
              ) : props.onOpenWeb && (
                <button type="button" className="sp-link" onClick={props.onOpenWeb}>{t("sp.openWeb")} <UiIcon name="externalLink" size={12} /></button>
              )}
            </Row>
            <Row
              icon="engine"
              title={t("sp.engine")}
              ok
              lines={[t("sp.engineLine").replace("{formats}", (props.engineFormats ?? []).join(", "))]}
              end={props.onEngineSettings && <button type="button" className="sp-link" onClick={props.onEngineSettings}>{t("sp.settings")}</button>}
              testId="sync-row-engine"
            />
          </>
        ) : (
          <>
            <Row icon="globe" title={t("sp.browser")} ok={!props.unsaved} lines={[props.webSavedLabel]} />
            <Row
              icon="laptop"
              title={t("sp.desktopApp")}
              ok={!!props.desktopAt}
              lines={props.desktopAt
                ? [
                    t("sp.desktopLast").replace("{ago}", ago(props.desktopAt)),
                    ...(props.desktopFolder ? [t("sp.desktopFolder").replace("{folder}", () => props.desktopFolder!)] : []),
                  ]
                : [t("sp.desktopNone")]}
              testId="sync-row-desktop"
              end={!props.desktopAt && props.onGetDesktop && <button type="button" className="sp-link" onClick={props.onGetDesktop}>{t("sp.getDesktop")}</button>}
            />
          </>
        )}
        <Row
          icon="sparkle"
          title={t("sp.ai")}
          lines={[props.aiLast ? `${activityText(props.aiLast)} · ${time(props.aiLast.at)}` : t("sp.aiNone")]}
        />
        {props.activity.length > 0 && (
          <div className="sp-act">
            <div className="sp-acthead">{t("sp.recent")}</div>
            <ul>
              {props.activity.slice(0, 5).map((a, i) => (
                <li key={i}>
                  {SOURCE_LABEL[a.source] && <span className="sp-src">{SOURCE_LABEL[a.source]}</span>}
                  <span className="sp-acttext">{activityText(a)}</span>
                  <span className="sp-time">{time(a.at)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {desktop && (
          <div className="sp-ft">
            {props.onRestore && <button type="button" className="sp-link is-quiet" onClick={props.onRestore}><UiIcon name="history" size={13} />{t("sp.restore")}</button>}
            <span className="sp-grow" />
            {props.onOtherWays && linked && <button type="button" className="sp-link" onClick={props.onOtherWays}>{t("sp.otherWays")}</button>}
            {props.onSyncNow && linked && (
              <button type="button" className="sp-btn" data-testid="sync-now" disabled={s === "syncing" || s === "offline"} onClick={props.onSyncNow}>{t("file.syncNow")}</button>
            )}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="sp-wrap" ref={ref} data-ro-allow>
      <SyncPill
        state={s}
        platform={props.platform}
        progress={props.progress}
        lastSyncedAt={props.lastSyncedAt}
        reviewCount={props.reviewCount}
        desktopAt={props.desktopAt}
        unsaved={props.unsaved}
        elsewhere={props.elsewhere}
        open={props.open}
        onClick={() => props.onOpenChange(!props.open)}
      />
      {props.open && (
        <div className="sp-panel" role="dialog" aria-label={desktop ? t("sp.title") : t("sp.webTitle")} data-testid="sync-panel">
          {body}
        </div>
      )}
    </div>
  );
}

// ── Toast ────────────────────────────────────────────────────────────────────
export interface SyncToastData {
  id: number;
  tone: "ok" | "warn" | "info";
  title: string;
  body?: string;
  review?: boolean;
  icon?: UiIconName;
  action?: { label: string; run: () => void }; // e.g. Undo; the toast stays up longer
}

export function SyncToast(props: { toast: SyncToastData | null; onClose: () => void; onReview: () => void }) {
  const { t } = useLang();
  const { toast, onClose } = props;
  useEffect(() => {
    if (!toast || toast.review) return;
    const id = window.setTimeout(onClose, toast.action ? 15000 : 6000);
    return () => window.clearTimeout(id);
  }, [toast, onClose]);
  if (!toast) return null;
  return (
    <div className={`sp-toast is-${toast.tone}${toast.action ? " has-action" : ""}`} role="status" data-testid="sync-toast">
      <div className="sp-ic"><UiIcon name={toast.icon ?? (toast.tone === "warn" ? "alert" : toast.tone === "ok" ? "refresh" : "cloud")} size={17} /></div>
      <div className="sp-toastmain">
        <b>{toast.title}</b>
        {toast.body && <div className="sp-line">{toast.body}</div>}
        {toast.action && (
          <div className="sp-actions">
            <button type="button" className="sp-btn" data-testid="toast-action" onClick={toast.action.run}>{toast.action.label}</button>
          </div>
        )}
        {toast.review && (
          <div className="sp-actions">
            <button type="button" className="sp-btn is-primary" onClick={() => { onClose(); props.onReview(); }}>{t("sp.review")}</button>
            <button type="button" className="sp-btn" onClick={onClose}>{t("sp.later")}</button>
          </div>
        )}
      </div>
      <button type="button" className="sp-x" onClick={onClose} aria-label={t("common.dismiss")}><UiIcon name="x" size={14} /></button>
    </div>
  );
}

// ── Other ways to sync (overwrite one side) ──────────────────────────────────
export type SyncWay = "merge" | "pull" | "push";
export function SyncWaysDialog(props: { info: string; onChoose: (w: SyncWay) => void; onClose: () => void }) {
  const { t } = useLang();
  const [way, setWay] = useState<SyncWay>("merge");
  const opts: { id: SyncWay; title: string; body: string }[] = [
    { id: "merge", title: t("sp.wayMerge"), body: t("sp.wayMergeBody") },
    { id: "pull", title: t("sp.wayPull"), body: t("sp.wayPullBody") },
    { id: "push", title: t("sp.wayPush"), body: t("sp.wayPushBody") },
  ];
  return (
    <div className="sp-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) props.onClose(); }}>
      <div className="sp-dialog" role="dialog" aria-modal="true" aria-label={t("dlg.syncProject")} data-testid="sync-ways">
        <h3>{t("dlg.syncProject")}</h3>
        <div className="sp-sub">{props.info}</div>
        <div className="sp-ways" role="radiogroup">
          {opts.map((o) => (
            <button key={o.id} type="button" role="radio" aria-checked={way === o.id} className={`sp-way ${way === o.id ? "is-on" : ""}`} onClick={() => setWay(o.id)}>
              <span className="sp-radio" aria-hidden />
              <span><b>{o.title}</b><span className="sp-line">{o.body}</span></span>
            </button>
          ))}
        </div>
        <div className="sp-actions">
          <span className="sp-grow" />
          <button type="button" className="sp-btn" onClick={props.onClose}>{t("common.cancel")}</button>
          <button type="button" className="sp-btn is-primary" onClick={() => props.onChoose(way)}>{t("dlg.sync")}</button>
        </div>
      </div>
    </div>
  );
}
