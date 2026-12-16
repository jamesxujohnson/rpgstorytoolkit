// "Is my wiki live?" at a glance: a pill in the top bar (Wiki live / Wiki not published /
// Wiki changes waiting / Wiki not checked) that opens a small menu with the address, when
// it last changed, View wiki, Sync now (desktop, when waiting) and the publish settings.
// The same status line shows in the File menu and the publish dialog (WikiStatusLine).
// Logic: src/wiki/wikiStatus.ts. CSS: `ws-*` at the end of src/index.css.
import React, { useEffect, useRef, useState } from "react";
import { useLang } from "../i18n";
import { UiIcon } from "../appMenu";
import { agoParts } from "../syncStatus";
import { menuKeyNav } from "../menuKeys";
import { wikiAddress, type WikiStatus } from "./wikiStatus";

function useWikiAgo() {
  const { t } = useLang();
  return (iso: string | null | undefined): string => {
    const a = agoParts(iso);
    if (!a) return "";
    if (a.unit === "now") return t("ago.now");
    return t(`ago.${a.unit}`).replace("{n}", String(a.n));
  };
}

/** One sentence for the status, e.g. "Live · updated 5 min ago". */
function useWikiStatusText() {
  const { t } = useLang();
  const ago = useWikiAgo();
  return (status: WikiStatus, updatedAt: string | null): { title: string; detail: string } => {
    const when = ago(updatedAt);
    switch (status) {
      case "live": return { title: t("ws.live"), detail: when ? t("ws.updated").replace("{ago}", when) : t("ws.liveDetail") };
      case "pending": return { title: t("ws.pending"), detail: t("ws.pendingDetail") };
      case "unchecked": return { title: t("ws.unchecked"), detail: t("ws.uncheckedDetail") };
      case "off": return { title: t("ws.off"), detail: when ? t("ws.offSince").replace("{ago}", when) : t("ws.offDetail") };
      default: return { title: t("ws.off"), detail: t("ws.noneDetail") };
    }
  };
}

const DOT: Record<WikiStatus, string> = { live: "is-live", pending: "is-pending", unchecked: "is-unchecked", off: "is-off", none: "is-off" };

/** The status as a short block (File menu heading, publish dialog banner). */
export const WikiStatusLine: React.FC<{ status: WikiStatus; slug?: string; updatedAt: string | null; onOpenSite?: () => void; variant?: "menu" | "banner" }> = ({ status, slug, updatedAt, onOpenSite, variant = "menu" }) => {
  const { t } = useLang();
  const text = useWikiStatusText()(status, updatedAt);
  const showAddr = !!slug && (status === "live" || status === "pending" || status === "unchecked");
  return (
    <div className={"ws-line is-" + variant} data-testid={"wiki-status-" + variant} data-status={status}>
      <span className={"ws-dot " + DOT[status]} aria-hidden="true" />
      <span className="ws-line-text">
        <b>{text.title}</b>
        <span>{text.detail}</span>
        {showAddr && variant === "banner" && (
          <button type="button" className="ws-addr" onClick={onOpenSite} title={t("wikiPub.openTip")} dir="ltr">{wikiAddress(slug!)}<UiIcon name="externalLink" size={12} /></button>
        )}
      </span>
    </div>
  );
};

export const WikiStatusPill: React.FC<{
  status: WikiStatus;
  slug?: string;
  updatedAt: string | null;
  onOpenSite: () => void;
  onOpenSettings: () => void;
  onSyncNow?: () => void;
}> = ({ status, slug, updatedAt, onOpenSite, onOpenSettings, onSyncNow }) => {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const text = useWikiStatusText()(status, updatedAt);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!wrapRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  if (status === "none") return null;
  const label = status === "live" ? t("ws.pillLive") : status === "pending" ? t("ws.pillPending") : status === "unchecked" ? t("ws.pillUnchecked") : t("ws.pillOff");
  const close = () => { setOpen(false); btnRef.current?.focus(); };

  return (
    <div className="ws-wrap" ref={wrapRef}>
      <button ref={btnRef} type="button" className={"sp-pill ws-pill " + DOT[status] + (open ? " is-open" : "")}
        aria-haspopup="menu" aria-expanded={open} data-testid="wiki-status-pill" data-status={status}
        title={`${text.title} · ${text.detail}`}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); requestAnimationFrame(() => (wrapRef.current?.querySelector(".app-menu-item") as HTMLElement | null)?.focus()); } }}>
        <span className={"ws-dot " + DOT[status]} aria-hidden="true" />
        <span className="sp-pill-label">{label}</span>
      </button>
      {open && (
        <div className="app-menu ws-menu" role="menu" aria-label={t("ws.menu")}
          onKeyDown={(e) => { if (e.key === "Escape") { e.preventDefault(); close(); return; } menuKeyNav(e); }}>
          <WikiStatusLine status={status} slug={slug} updatedAt={updatedAt} />
          {slug && status !== "off" && <div className="ws-menu-addr" dir="ltr">{wikiAddress(slug)}</div>}
          <div className="app-menu-sep" role="separator" />
          {slug && status !== "off" && (
            <button type="button" role="menuitem" className="app-menu-item" onClick={() => { setOpen(false); onOpenSite(); }}>
              <UiIcon name="externalLink" />{t("ws.view")}
            </button>
          )}
          {status === "pending" && onSyncNow && (
            <button type="button" role="menuitem" className="app-menu-item is-accent" onClick={() => { setOpen(false); onSyncNow(); }}>
              <UiIcon name="refresh" />{t("ws.syncNow")}
            </button>
          )}
          <button type="button" role="menuitem" className="app-menu-item" onClick={() => { setOpen(false); onOpenSettings(); }}>
            <UiIcon name={status === "off" ? "globe" : "settings"} />{status === "off" ? t("file.publishWiki") : t("file.wikiSettings")}
          </button>
        </div>
      )}
    </div>
  );
};
