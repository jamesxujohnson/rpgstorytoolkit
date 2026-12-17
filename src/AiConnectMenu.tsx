// Top-bar "Connect your AI" menu: a short way in to the MCP server for the two big
// AI apps, with the setup steps right in the menu. The full dialog (AiConnectDialog:
// Claude Code / Cursor, connected apps) stays one click away.
// Web: the remote MCP URL (Pro). Desktop: the free Claude Desktop extension; ChatGPT
// can't reach local files, so it goes through the project's synced web copy.
import React, { useEffect, useRef, useState } from "react";
import { useLang } from "./i18n";
import { track } from "./analytics";
import { UiIcon } from "./appMenu";
import { menuKeyNav } from "./menuKeys";
import { MCP_URL, MCPB_URL } from "./AiConnectDialog";
import { aiPresence, parsePresenceRecords, type AiPresence } from "./aiPresence";
import { agoParts } from "./syncStatus";

export const CLAUDE_CONNECTORS_URL = "https://claude.ai/settings/connectors";
export const CHATGPT_PLUGINS_URL = "https://chatgpt.com/plugins";
export const MCP_LEARN_MORE_URL = "https://rpgstorytoolkit.com/ai";

type AiApp = "claude" | "chatgpt";

/** Claude's mark: a warm starburst. Drawn here, not copied from a file. */
export const ClaudeMark: React.FC<{ size?: number }> = ({ size = 16 }) => {
  const rays = [9.2, 7.4, 8.6, 7, 9, 7.6, 8.4, 7.2, 9.4, 7.5, 8.2, 7.1];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {rays.map((len, i) => {
        const a = (i / rays.length) * Math.PI * 2 + 0.15;
        return (
          <line
            key={i}
            x1={12 + Math.cos(a) * 2.2} y1={12 + Math.sin(a) * 2.2}
            x2={12 + Math.cos(a) * len} y2={12 + Math.sin(a) * len}
            stroke="#D97757" strokeWidth={2.1} strokeLinecap="round"
          />
        );
      })}
    </svg>
  );
};

/** A plain interlaced knot that reads as ChatGPT; uses the text colour. */
export const ChatGptMark: React.FC<{ size?: number }> = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.7}>
    {[0, 60, 120].map((r) => (
      <rect key={r} x="8.2" y="3" width="7.6" height="18" rx="3.8" transform={`rotate(${r} 12 12)`} />
    ))}
  </svg>
);

const CopyAddress: React.FC = () => {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  return (
    <div className="aim-copy">
      <code dir="ltr">{MCP_URL}</code>
      <button
        type="button"
        className="aim-copy-btn"
        onClick={() => {
          void navigator.clipboard?.writeText(MCP_URL).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        <UiIcon name={copied ? "check" : "copy"} size={13} />{copied ? t("ai.copied") : t("ai.copy")}
      </button>
    </div>
  );
};

/**
 * Polls who's connected. `load` returns the raw records (desktop: the MCP server's
 * files; web: the user's auth metadata) or undefined when there's nothing to check.
 */
function useAiPresence(load: (() => Promise<unknown>) | undefined, platform: "desktop" | "web", open: boolean): AiPresence[] {
  const [raw, setRaw] = useState<unknown>(undefined);
  const [now, setNow] = useState(() => Date.now());
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; }, [load]);
  const enabled = !!load;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tick = () => {
      if (document.visibilityState === "hidden") return;
      const fn = loadRef.current;
      if (!fn) return;
      fn().then((r) => { if (alive) { setRaw(r); setNow(Date.now()); } }, () => {});
    };
    tick();
    const id = setInterval(tick, platform === "desktop" ? 15000 : 60000);
    window.addEventListener("focus", tick);
    return () => { alive = false; clearInterval(id); window.removeEventListener("focus", tick); };
  }, [enabled, platform]);
  // Fresh look when the menu opens.
  useEffect(() => {
    if (!open || !loadRef.current) return;
    let alive = true;
    loadRef.current().then((r) => { if (alive) { setRaw(r); setNow(Date.now()); } }, () => {});
    return () => { alive = false; };
  }, [open]);
  return React.useMemo(() => (!enabled || raw === undefined ? [] : aiPresence(parsePresenceRecords(raw), platform, now)), [enabled, raw, platform, now]);
}

function useAgo() {
  const { t } = useLang();
  return (iso: string | null | undefined): string => {
    const a = agoParts(iso);
    if (!a) return "";
    if (a.unit === "now") return t("ago.now");
    if (a.unit === "day" && a.n === 1) return t("aim.yesterday");
    return t(`ago.${a.unit}`).replace("{n}", String(a.n));
  };
}

const listNames = (names: string[]) => names.join(", ");

/** The status card at the top of the menu: green when an app is connected now. */
const PresenceCard: React.FC<{ items: AiPresence[] }> = ({ items }) => {
  const { t } = useLang();
  const ago = useAgo();
  if (!items.length) return null;
  const live = items.filter((p) => p.live);
  if (live.length) {
    const first = live[0];
    const sub = first.usedAt
      ? t("aim.liveUsed").replace("{name}", listNames(live.map((p) => p.name))).replace("{ago}", ago(first.usedAt))
      : t("aim.liveReady").replace("{name}", listNames(live.map((p) => p.name))).replace("{ago}", ago(first.connectedAt));
    return (
      <div className="aim-status is-live" role="status" data-testid="aim-status">
        <span className="aim-dot is-live" aria-hidden="true" />
        <span className="aim-status-text">
          <span className="aim-status-title">{t("aim.connected")}</span>
          <span className="aim-status-sub">{sub}</span>
        </span>
      </div>
    );
  }
  const last = items[0];
  return (
    <div className="aim-status" role="status" data-testid="aim-status">
      <span className="aim-dot" aria-hidden="true" />
      <span className="aim-status-text">
        <span className="aim-status-title">{t("aim.setUp").replace("{name}", last.name)}</span>
        <span className="aim-status-sub">{t("aim.lastUsed").replace("{ago}", ago(last.usedAt ?? last.lastAt))}</span>
      </span>
    </div>
  );
};

export const AiConnectMenu: React.FC<{
  isDesktop: boolean;
  isPro: boolean;
  /** Desktop: is this vault linked to a web copy? */
  synced: boolean;
  /** Web guests: shows the create-account prompt and returns false. */
  canConnect: () => boolean;
  openExternal: (url: string) => void;
  onUpgrade: () => void;
  onSyncToWeb: () => void;
  onMore: () => void;
  /** Raw "who's connected" records; leave out when there's nothing to check (web guests / free). */
  loadPresence?: () => Promise<unknown>;
  /** Bump to open the menu from elsewhere (the first-steps card). */
  openNonce?: number;
  /** Called whenever the menu opens. */
  onOpened?: () => void;
}> = ({ isDesktop, isPro, synced, canConnect, openExternal, onUpgrade, onSyncToWeb, onMore, loadPresence, openNonce, onOpened }) => {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openNonce) setOpen(true); }, [openNonce]);
  useEffect(() => { if (open) onOpened?.(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const presence = useAiPresence(loadPresence, isDesktop ? "desktop" : "web", open);
  const liveNames = presence.filter((p) => p.live).map((p) => p.name);
  const isLive = liveNames.length > 0;
  const knownNames = new Set(presence.map((p) => p.name));
  const [app, setApp] = useState<AiApp | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const platform = isDesktop ? "desktop" : "web";

  const close = (refocus = false) => {
    setOpen(false);
    setApp(null);
    if (refocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(true); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // Move focus into the panel when it opens or switches view, for keyboard users.
  useEffect(() => {
    if (!open) return;
    const first = panelRef.current?.querySelector<HTMLElement>(app ? ".aim-back" : ".app-menu-item");
    if (document.activeElement && panelRef.current?.contains(document.activeElement)) first?.focus();
  }, [app, open]);

  const pick = (which: AiApp) => {
    track("ai_menu_pick", { app: which, platform });
    if (!canConnect()) { close(); return; }
    setApp(which);
  };

  const ext = (url: string, what: string) => {
    track("ai_menu_open_app", { app: what, platform });
    openExternal(url);
  };

  const webNeedsPro = !isPro; // the remote MCP is Pro (desktop's local one is free)
  const proNote = webNeedsPro && (
    <div className="aim-pro">
      <span>{t("aim.proNote")}</span>
      <button type="button" className="aim-btn is-primary" onClick={() => { close(); onUpgrade(); }}>{t("profile.upgradePro")}</button>
    </div>
  );

  const webSteps = (which: AiApp) => (
    <>
      <ol className="aim-steps">
        <li>{t("aim.stepCopy")}<CopyAddress /></li>
        <li>{which === "claude" ? t("aim.claudeStep2") : t("aim.chatgptStep2")}</li>
        <li>{t("aim.stepAllow")}</li>
      </ol>
      {which === "chatgpt" && <div className="aim-fine">{t("aim.chatgptPlan")}</div>}
      <div className="aim-actions">
        {which === "claude" ? (
          <button type="button" className="aim-btn is-primary" onClick={() => ext(CLAUDE_CONNECTORS_URL, "claude")}>
            {t("aim.openClaude")}<UiIcon name="externalLink" size={13} className="flip-rtl" />
          </button>
        ) : (
          <button type="button" className="aim-btn is-primary" onClick={() => ext(CHATGPT_PLUGINS_URL, "chatgpt")}>
            {t("aim.openChatgpt")}<UiIcon name="externalLink" size={13} className="flip-rtl" />
          </button>
        )}
      </div>
      {proNote}
    </>
  );

  const detail = () => {
    if (!app) return null;
    let body: React.ReactNode;
    if (isDesktop && app === "claude") {
      body = (
        <>
          <ol className="aim-steps">
            <li>{t("aim.desk1")}</li>
            <li>{t("aim.desk2")}</li>
            <li>{t("aim.desk3")}</li>
          </ol>
          <div className="aim-actions">
            <button
              type="button"
              className="aim-btn is-primary"
              onClick={() => { track("mcp_download", { kind: "mcpb" }); ext(MCPB_URL, "claude_extension"); }}
            >
              <UiIcon name="download" size={13} />{t("ai.download")}
            </button>
          </div>
          <div className="aim-fine">{t("aim.deskFree")}</div>
        </>
      );
    } else if (isDesktop && app === "chatgpt" && !synced) {
      body = (
        <>
          <div className="aim-text">{t("aim.deskChatgpt")}</div>
          <div className="aim-actions">
            <button type="button" className="aim-btn is-primary" onClick={() => { close(); onSyncToWeb(); }}>
              <UiIcon name="cloud" size={13} />{t("file.syncToWeb")}
            </button>
          </div>
          <div className="aim-fine">{t("aim.deskChatgptAfter")}</div>
        </>
      );
    } else {
      body = (
        <>
          {isDesktop && <div className="aim-text">{t("aim.deskWebCopy")}</div>}
          {webSteps(app)}
        </>
      );
    }
    return (
      <div className="aim-detail" data-testid={`aim-detail-${app}`}>
        <div className="aim-detail-head">
          <button type="button" className="aim-back" onClick={() => setApp(null)} aria-label={t("aim.back")} title={t("aim.back")}>
            <UiIcon name="chevronLeft" size={15} className="flip-rtl" />
          </button>
          <span className={"aim-logo is-" + app}>{app === "claude" ? <ClaudeMark size={16} /> : <ChatGptMark size={16} />}</span>
          <span className="aim-detail-title">{t(app === "claude" ? "aim.claudeTitle" : "aim.chatgptTitle")}</span>
        </div>
        {body}
      </div>
    );
  };

  const row = (which: AiApp, sub: string) => (
    <button type="button" role="menuitem" className="app-menu-item aim-row" onClick={() => pick(which)}>
      <span className={"aim-logo is-" + which}>{which === "claude" ? <ClaudeMark size={18} /> : <ChatGptMark size={18} />}</span>
      <span className="aim-row-text">
        <span className="aim-row-name">{which === "claude" ? "Claude" : "ChatGPT"}</span>
        <span className="aim-row-sub">{sub}</span>
      </span>
      {knownNames.has(which === "claude" ? "Claude" : "ChatGPT") ? (
        <span className={"aim-conn" + (liveNames.includes(which === "claude" ? "Claude" : "ChatGPT") ? " is-live" : "")}>
          <span className="aim-dot" aria-hidden="true" />
          {liveNames.includes(which === "claude" ? "Claude" : "ChatGPT") ? t("aim.connectedBadge") : t("aim.setUpBadge")}
        </span>
      ) : (
        <>
          {!isDesktop && webNeedsPro && <span className="app-menu-badge">Pro</span>}
          {isDesktop && which === "claude" && <span className="app-menu-badge is-free">{t("aim.free")}</span>}
        </>
      )}
      <UiIcon name="chevronRight" size={14} className="flip-rtl aim-row-chev" />
    </button>
  );

  return (
    <div ref={rootRef} className="aim" data-topmenu="ai">
      <button
        ref={triggerRef}
        type="button"
        className={"topbar-btn aim-trigger" + (open ? " is-open" : "") + (isLive ? " is-live" : "")}
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="ai-connect-btn"
        title={isLive ? t("aim.liveTitle").replace("{name}", listNames(liveNames)) : t("aim.button")}
        onClick={() => {
          if (open) { close(); return; }
          track("ai_menu_opened", { platform });
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            track("ai_menu_opened", { platform });
            setOpen(true);
            setTimeout(() => panelRef.current?.querySelector<HTMLElement>(".app-menu-item")?.focus(), 0);
          }
        }}
      >
        {isLive && <span className="aim-dot is-live" aria-hidden="true" />}
        <span className="aim-trigger-label">{isLive ? t("aim.buttonLive") : t("aim.button")}</span>
        <span className="aim-trigger-logos" aria-hidden="true">
          <span className="aim-chip is-claude"><ClaudeMark size={12} /></span>
          <span className="aim-chip is-chatgpt"><ChatGptMark size={12} /></span>
        </span>
        <UiIcon name="chevronDown" size={12} className="topbar-chev" />
      </button>

      {open && (
        <div ref={panelRef} className="app-menu aim-panel" role="menu" aria-label={t("aim.button")} onKeyDown={menuKeyNav}>
          {app ? detail() : (
            <>
              <div className="aim-intro">
                <div className="aim-intro-title"><UiIcon name="sparkle" size={14} />{t("aim.title")}</div>
                <div className="aim-intro-body">{isDesktop ? t("aim.introDesktop") : t("aim.introWeb")}</div>
              </div>
              <PresenceCard items={presence} />
              {row("claude", isDesktop ? t("aim.claudeSubDesktop") : t("aim.claudeSubWeb"))}
              {row("chatgpt", isDesktop ? t("aim.chatgptSubDesktop") : t("aim.chatgptSubWeb"))}
              <button
                type="button"
                role="menuitem"
                className="app-menu-item aim-row"
                onClick={() => { track("ai_menu_pick", { app: "other", platform }); close(); onMore(); }}
              >
                <span className="aim-logo is-other"><UiIcon name="code" size={16} /></span>
                <span className="aim-row-text">
                  <span className="aim-row-name">{t("aim.other")}</span>
                  <span className="aim-row-sub">{isDesktop ? t("aim.otherSub") : t("aim.otherSubWeb")}</span>
                </span>
                <UiIcon name="chevronRight" size={14} className="flip-rtl aim-row-chev" />
              </button>
              <div className="app-menu-sep" role="separator" />
              <button
                type="button"
                className="aim-learn"
                onClick={() => { track("ai_menu_learn_more", { platform }); openExternal(MCP_LEARN_MORE_URL); }}
              >
                {t("aim.learnMore")}<UiIcon name="externalLink" size={12} className="flip-rtl" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
};
