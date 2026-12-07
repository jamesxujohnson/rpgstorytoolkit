import React, { useCallback, useEffect, useRef, useState } from "react";
import { useLang } from "./i18n";

/**
 * Desktop in-app updates (Tauri updater plugin).
 *
 * Checks the latest GitHub release's `latest.json` once, a few seconds after launch,
 * and on demand via the `rpgst:check-updates` window event (File menu
 * "Check for updates…"). When a newer version exists it shows a small card:
 * Install and restart / Later. Installing first asks the app to save
 * (`rpgst:flush-save`, answered with `rpgst:flush-save-done` by App.tsx), then
 * downloads + verifies the signed update and relaunches.
 *
 * Only mounted in the main desktop window (see main.tsx). Never shown on web.
 */

type Phase = "idle" | "available" | "downloading" | "error" | "uptodate";

// The plugin's Update object; typed loosely so the web bundle never needs the plugin types at runtime.
type TauriUpdate = {
  version: string;
  currentVersion: string;
  body?: string;
  downloadAndInstall: (cb?: (ev: { event: string; data?: { contentLength?: number; chunkLength?: number } }) => void) => Promise<void>;
};

const DOWNLOAD_PAGE = "https://rpgstorytoolkit.com/#download";

function flushSave(timeoutMs = 8000): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.removeEventListener("rpgst:flush-save-done", finish);
      resolve();
    };
    window.addEventListener("rpgst:flush-save-done", finish);
    window.dispatchEvent(new Event("rpgst:flush-save"));
    window.setTimeout(finish, timeoutMs);
  });
}

export const UpdateBanner: React.FC = () => {
  const { t } = useLang();
  const [phase, setPhase] = useState<Phase>("idle");
  const [update, setUpdate] = useState<TauriUpdate | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string>("");
  const dismissedRef = useRef<string | null>(null);
  const busyRef = useRef(false);

  const runCheck = useCallback(async (manual: boolean) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      const [{ check }, { getVersion }] = await Promise.all([
        import("@tauri-apps/plugin-updater"),
        import("@tauri-apps/api/app"),
      ]);
      setCurrentVersion(await getVersion().catch(() => ""));
      const found = (await check()) as TauriUpdate | null;
      if (found) {
        if (!manual && dismissedRef.current === found.version) return;
        setUpdate(found);
        setPhase("available");
      } else if (manual) {
        setPhase("uptodate");
        window.setTimeout(() => setPhase((p) => (p === "uptodate" ? "idle" : p)), 4000);
      }
    } catch (err) {
      console.warn("[updater] check failed", err);
      if (manual) setPhase("error");
    } finally {
      busyRef.current = false;
    }
  }, []);

  useEffect(() => {
    const first = window.setTimeout(() => runCheck(false), 4000);
    const onManual = () => runCheck(true);
    window.addEventListener("rpgst:check-updates", onManual);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("rpgst:check-updates", onManual);
    };
  }, [runCheck]);

  const install = async () => {
    if (!update) return;
    setPhase("downloading");
    setProgress(0);
    try {
      await flushSave();
      let total = 0;
      let got = 0;
      await update.downloadAndInstall((ev) => {
        if (ev.event === "Started") total = ev.data?.contentLength ?? 0;
        else if (ev.event === "Progress") {
          got += ev.data?.chunkLength ?? 0;
          if (total > 0) setProgress(Math.min(100, Math.round((got / total) * 100)));
        } else if (ev.event === "Finished") setProgress(100);
      });
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (err) {
      console.warn("[updater] install failed", err);
      setPhase("error");
    }
  };

  const openDownloadPage = async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_url", { url: DOWNLOAD_PAGE });
    } catch {
      /* nothing else we can do */
    }
  };

  if (phase === "idle") return null;

  const card: React.CSSProperties = {
    position: "fixed",
    right: 16,
    bottom: 16,
    zIndex: 4000,
    width: 320,
    maxWidth: "calc(100vw - 32px)",
    padding: "14px 16px",
    borderRadius: 10,
    background: "var(--bg-elevated)",
    border: "1px solid var(--border-2)",
    boxShadow: "0 10px 30px rgba(0,0,0,0.35)",
    color: "var(--text)",
    fontSize: 13,
    lineHeight: 1.45,
  };
  const btn: React.CSSProperties = {
    borderRadius: 7,
    border: "1px solid var(--border-3)",
    background: "transparent",
    color: "var(--text-2)",
    cursor: "pointer",
    padding: "6px 12px",
    fontSize: 13,
  };
  const primary: React.CSSProperties = { ...btn, background: "#4f8cff", borderColor: "#4f8cff", color: "#fff" };

  return (
    <div style={card} role="status" aria-live="polite">
      {phase === "available" && update && (
        <>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>
            {t("update.available")} {update.version}
          </div>
          <div style={{ color: "var(--text-2)", marginBottom: 12 }}>
            {t("update.availableBody")}
            {currentVersion ? ` (${t("update.youHave")} ${currentVersion})` : ""}
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button
              type="button"
              style={btn}
              onClick={() => {
                dismissedRef.current = update.version;
                setPhase("idle");
              }}
            >
              {t("update.later")}
            </button>
            <button type="button" style={primary} onClick={install}>
              {t("update.install")}
            </button>
          </div>
        </>
      )}
      {phase === "downloading" && (
        <>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>{t("update.downloading")}</div>
          <div style={{ height: 6, borderRadius: 3, background: "var(--bg-hover)", overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${progress ?? 0}%`, background: "#4f8cff", transition: "width 0.2s" }} />
          </div>
          <div style={{ color: "var(--text-2)", marginTop: 8 }}>{t("update.restartNote")}</div>
        </>
      )}
      {phase === "uptodate" && (
        <div>
          {t("update.upToDate")}
          {currentVersion ? ` (${currentVersion})` : ""}
        </div>
      )}
      {phase === "error" && (
        <>
          <div style={{ fontWeight: 600, marginBottom: 4 }}>{t("update.failed")}</div>
          <div style={{ color: "var(--text-2)", marginBottom: 12 }}>{t("update.failedBody")}</div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" style={btn} onClick={() => setPhase("idle")}>
              {t("update.close")}
            </button>
            <button type="button" style={primary} onClick={openDownloadPage}>
              {t("update.openDownload")}
            </button>
          </div>
        </>
      )}
    </div>
  );
};
