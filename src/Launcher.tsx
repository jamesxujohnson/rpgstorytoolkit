// Desktop project launcher: the first screen of the desktop app (App.tsx renders it while
// `needsVaultPicker`). Left: the app, the three ways in and the sync account. Right: the
// project list with search. All actions are App.tsx handlers passed in as props.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLang, LanguageSelect } from "./i18n";
import { UiIcon, type UiIconName } from "./appMenu";
import { filterProjects, formatRelative, parentFolder, projectInitial, projectTileColour, type LauncherProject } from "./launcherLogic";

export interface LauncherProps {
  recent: LauncherProject[];
  /** path -> true (exists) / false (missing); absent while checking. */
  status: Record<string, boolean | undefined>;
  /** path -> linked to a web project. */
  linked: Record<string, boolean>;
  webOnly: { id: string; name: string }[];
  signedIn: boolean;
  email?: string;
  isPro: boolean;
  busy: boolean;
  /** Path of the project being opened from the list. */
  opening?: string | null;
  transferBusy: boolean;
  error?: string | null;
  onCreate: () => void;
  onOpenFolder: () => void;
  onImport: () => void;
  onOpenRecent: (path: string) => void;
  onRemoveRecent: (path: string) => void;
  onPullWeb: (id: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  children?: React.ReactNode;
}

const ActionRow: React.FC<{
  icon: UiIconName; label: string; hint: string; primary?: boolean; disabled?: boolean; onClick: () => void; testId?: string;
}> = ({ icon, label, hint, primary, disabled, onClick, testId }) => (
  <button type="button" className={"ln-action" + (primary ? " is-primary" : "")} disabled={disabled} onClick={onClick} data-testid={testId}>
    <span className="ln-action-icon"><UiIcon name={icon} size={16} /></span>
    <span className="ln-action-text">
      <span className="ln-action-label">{label}</span>
      <span className="ln-action-hint">{hint}</span>
    </span>
  </button>
);

export const Launcher: React.FC<LauncherProps> = (p) => {
  const { t, lang } = useLang();
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const shown = useMemo(() => filterProjects(p.recent, query), [p.recent, query]);
  const webShown = useMemo(
    () => filterProjects(p.webOnly.map((w) => ({ ...w, path: "", lastOpened: 0 })), query),
    [p.webOnly, query],
  );
  const hasAny = p.recent.length > 0 || p.webOnly.length > 0;

  // Arrow keys move between rows; ArrowDown in the search box enters the list.
  const rowNav = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLElement>(".ln-row-main:not(:disabled)") ?? []);
    if (rows.length === 0) return;
    e.preventDefault();
    const i = rows.indexOf(document.activeElement as HTMLElement);
    let next = 0;
    if (e.key === "End") next = rows.length - 1;
    else if (e.key === "ArrowDown") next = i < 0 ? 0 : Math.min(rows.length - 1, i + 1);
    else if (e.key === "ArrowUp") {
      if (i <= 0) { searchRef.current?.focus(); return; }
      next = i - 1;
    }
    rows[next].focus();
  };

  return (
    <div className="ln" data-testid="launcher">
      <aside className="ln-side">
        <div className="ln-brand">
          <img src="/rpgst_logo.png" alt="" className="ln-logo" />
          <div className="ln-brand-name">RPG Story Toolkit</div>
        </div>

        <div className="ln-actions">
          <ActionRow icon="plus" primary label={p.busy && !p.opening ? t("file.opening") : t("launcher.createProject")} hint={t("launcher.createHint")} disabled={p.busy} onClick={p.onCreate} testId="launcher-create" />
          <ActionRow icon="folder" label={t("launcher.openProject")} hint={t("launcher.openHint")} disabled={p.busy} onClick={p.onOpenFolder} testId="launcher-open" />
          <ActionRow icon="download" label={t("file.importProject")} hint={t("launcher.importHint")} disabled={p.busy || p.transferBusy} onClick={p.onImport} testId="launcher-import" />
        </div>

        <div className="ln-account">
          {!p.signedIn ? (
            <>
              <div className="ln-account-head"><UiIcon name="cloud" size={15} /><span>{t("launcher.syncTitle")}</span></div>
              <div className="ln-account-note">{t("launcher.signInPrompt")}</div>
              <button type="button" className="ln-btn" onClick={p.onSignIn}>{t("profile.signInToSync")}</button>
            </>
          ) : (
            <>
              <div className="ln-account-user">
                <span className="ln-avatar">{projectInitial(p.email || "?")}</span>
                <span className="ln-account-text">
                  <span className="ln-account-label">{t("launcher.signedInAs")}</span>
                  <span className="ln-account-email" title={p.email}>{p.email}</span>
                </span>
                {p.isPro && <span className="ln-pro">PRO</span>}
              </div>
              <button type="button" className="ln-link" onClick={p.onSignOut}>{t("launcher.signOut")}</button>
            </>
          )}
        </div>
      </aside>

      <main className="ln-main">
        <div className="ln-head">
          <h1 className="ln-title">{t("launcher.projects")}</h1>
          {p.recent.length > 0 && <span className="ln-count">{p.recent.length}</span>}
          <div className="ln-lang"><LanguageSelect compact /></div>
        </div>

        {p.error && <div className="ln-error" role="alert">{p.error}</div>}

        {hasAny ? (
          <>
            <label className="ln-search">
              <UiIcon name="search" size={15} />
              <input
                ref={searchRef}
                type="search"
                value={query}
                placeholder={t("launcher.search")}
                aria-label={t("launcher.search")}
                data-testid="launcher-search"
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && query) { e.preventDefault(); setQuery(""); return; }
                  if (e.key === "Enter" && shown[0] && p.status[shown[0].path] !== false) { p.onOpenRecent(shown[0].path); return; }
                  rowNav(e);
                }}
              />
            </label>

            <div className="ln-list" ref={listRef} onKeyDown={rowNav}>
              {shown.length > 0 && <div className="ln-section">{t("launcher.recentProjects")}</div>}
              {shown.map((v) => {
                const missing = p.status[v.path] === false;
                const isLinked = !!p.linked[v.path];
                return (
                  <div key={v.path} className={"ln-row" + (missing ? " is-missing" : "")} aria-busy={p.opening === v.path || undefined} data-testid="launcher-project">
                    <button
                      type="button"
                      className="ln-row-main"
                      disabled={p.busy || missing}
                      onClick={() => p.onOpenRecent(v.path)}
                      title={v.path}
                    >
                      <span className="ln-tile" style={{ background: projectTileColour(v.path) }}>{projectInitial(v.name)}</span>
                      <span className="ln-row-text">
                        <span className="ln-row-name">{v.name}</span>
                        <span className="ln-row-path">{missing ? t("launcher.missingProject") : <bdi>{parentFolder(v.path)}</bdi>}</span>
                      </span>
                      {isLinked && (
                        <span className="ln-badge" title={p.signedIn ? t("launcher.syncedTip") : t("launcher.linkedTip")}>
                          <UiIcon name="cloud" size={12} />{p.signedIn ? t("launcher.synced") : t("launcher.linked")}
                        </span>
                      )}
                      <span className="ln-row-time">{p.opening === v.path ? t("file.opening") : formatRelative(v.lastOpened, now, lang)}</span>
                    </button>
                    <button
                      type="button"
                      className="ln-row-remove"
                      onClick={() => p.onRemoveRecent(v.path)}
                      title={t("launcher.removeFromRecents")}
                      aria-label={`${t("launcher.removeFromRecents")}: ${v.name}`}
                    >
                      <UiIcon name="x" size={14} />
                    </button>
                  </div>
                );
              })}

              {webShown.length > 0 && <div className="ln-section">{t("launcher.availableFromWeb")}</div>}
              {webShown.map((w) => (
                <div key={w.id} className="ln-row" data-testid="launcher-web-project">
                  <button
                    type="button"
                    className="ln-row-main"
                    disabled={p.busy || p.transferBusy}
                    onClick={() => p.onPullWeb(w.id)}
                    title={t("launcher.importTip")}
                  >
                    <span className="ln-tile is-web"><UiIcon name="cloud" size={16} /></span>
                    <span className="ln-row-text">
                      <span className="ln-row-name">{w.name || t("common.untitled")}</span>
                      <span className="ln-row-path">{t("launcher.notOnDevice")}</span>
                    </span>
                    <span className="ln-row-go"><UiIcon name="download" size={15} /></span>
                  </button>
                </div>
              ))}

              {shown.length === 0 && webShown.length === 0 && (
                <div className="ln-nomatch" data-testid="launcher-no-match">
                  {t("launcher.noMatch")}
                  <button type="button" className="ln-link" onClick={() => { setQuery(""); searchRef.current?.focus(); }}>{t("launcher.clearSearch")}</button>
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="ln-empty" data-testid="launcher-empty">
            <span className="ln-empty-icon"><UiIcon name="folder" size={26} /></span>
            <div className="ln-empty-title">{t("launcher.emptyTitle")}</div>
            <div className="ln-empty-body">{t("launcher.emptyBody")}</div>
            <div className="ln-empty-actions">
              <button type="button" className="ln-btn is-primary" disabled={p.busy} onClick={p.onCreate}>
                <UiIcon name="plus" size={15} />{t("launcher.createProject")}
              </button>
              <button type="button" className="ln-btn" disabled={p.busy} onClick={p.onOpenFolder}>
                <UiIcon name="folder" size={15} />{t("launcher.openProject")}
              </button>
            </div>
          </div>
        )}
      </main>
      {p.children}
    </div>
  );
};
