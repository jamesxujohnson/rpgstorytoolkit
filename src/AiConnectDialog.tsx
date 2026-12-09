// File > Connect an AI assistant: how to connect Claude (or any MCP app) to this project.
// Desktop: the free local MCP server (mcp-server/), as a Claude Desktop extension or a
// server file for Claude Code / Cursor. Web: the remote MCP URL (api/mcp.ts, Pro), plus
// the list of connected apps with Disconnect.
import React, { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { useLang } from "./i18n";
import { track } from "./analytics";

export const MCP_URL = "https://app.rpgstorytoolkit.com/mcp";
export const MCPB_URL = "https://app.rpgstorytoolkit.com/rpg-story-toolkit.mcpb";
export const MCP_SERVER_FILE_URL = "https://app.rpgstorytoolkit.com/rpgst-mcp.mjs";

type Grant = { clientId: string; name: string; at: string };

const card: React.CSSProperties = { border: "1px solid var(--border-3)", borderRadius: 10, padding: "12px 14px", marginBottom: 10 };
const btn: React.CSSProperties = {
  borderRadius: 8, border: "1px solid var(--border-3)", backgroundColor: "transparent", color: "var(--text-2)", cursor: "pointer", padding: "7px 12px", fontSize: 13,
};
const primary: React.CSSProperties = { ...btn, border: "none", backgroundColor: "var(--accent)", color: "#fff", fontWeight: 700 };
const code: React.CSSProperties = {
  direction: "ltr", textAlign: "left", flex: 1, minWidth: 0, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12, padding: "7px 9px", borderRadius: 6,
  backgroundColor: "var(--bg)", border: "1px solid var(--border-2)", overflowX: "auto", whiteSpace: "nowrap", userSelect: "all",
};

const CopyRow: React.FC<{ text: string }> = ({ text }) => {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
      <div style={code}>{text}</div>
      <button
        type="button"
        style={btn}
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
      >
        {copied ? t("ai.copied") : t("ai.copy")}
      </button>
    </div>
  );
};

export const AiConnectDialog: React.FC<{
  isDesktop: boolean;
  isPro: boolean;
  onClose: () => void;
  onUpgrade: () => void;
  openExternal: (url: string) => void;
}> = ({ isDesktop, isPro, onClose, onUpgrade, openExternal }) => {
  const { t } = useLang();
  const [grants, setGrants] = useState<Grant[] | null>(null);

  const loadGrants = async () => {
    try {
      const { data, error } = await supabase.auth.oauth.listGrants();
      if (error) throw error;
      setGrants((data ?? []).map((g) => ({ clientId: g.client.id, name: g.client.name, at: g.granted_at })));
    } catch {
      setGrants([]); // OAuth server off, or not signed in: just show none
    }
  };

  useEffect(() => {
    track("mcp_connect_opened", { platform: isDesktop ? "desktop" : "web" });
    if (!isDesktop) void loadGrants();
  }, []);

  const disconnect = async (clientId: string) => {
    await supabase.auth.oauth.revokeGrant({ clientId }).catch(() => {});
    void loadGrants();
  };

  const claudeCodeCmd = 'claude mcp add rpg-story-toolkit -- node "/path/to/rpgst-mcp.mjs"';

  return (
    <div
      style={{ position: "fixed", inset: 0, backgroundColor: "var(--overlay)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 130, padding: 16 }}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-label={t("ai.title")}
        style={{ width: 540, maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", backgroundColor: "var(--bg-panel)", border: "1px solid var(--border-2)", borderRadius: 12, padding: 18, boxShadow: "0 12px 30px var(--overlay-2)" }}
      >
        <div style={{ fontSize: 16, fontWeight: 800, marginBottom: 8 }}>{t("ai.title")}</div>
        <div style={{ fontSize: 13, color: "var(--text-2)", lineHeight: 1.5, marginBottom: 14 }}>{isDesktop ? t("ai.introDesktop") : t("ai.introWeb")}</div>

        {isDesktop ? (
          <>
            <div style={card}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{t("ai.claudeDesktop")}</div>
              <div style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.5, marginBottom: 10 }}>{t("ai.claudeDesktopBody")}</div>
              <button type="button" style={primary} onClick={() => { track("mcp_download", { kind: "mcpb" }); openExternal(MCPB_URL); }}>
                {t("ai.download")} ↗
              </button>
            </div>
            <div style={card}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>{t("ai.otherApps")}</div>
              <div style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.5 }}>{t("ai.otherAppsBody")}</div>
              <CopyRow text={claudeCodeCmd} />
              <button type="button" style={{ ...btn, marginTop: 10 }} onClick={() => { track("mcp_download", { kind: "server" }); openExternal(MCP_SERVER_FILE_URL); }}>
                {t("ai.downloadServer")} ↗
              </button>
            </div>
          </>
        ) : (
          <>
            <div style={card}>
              <div style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.5 }}>{t("ai.webSteps")}</div>
              <CopyRow text={MCP_URL} />
              {!isPro && (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 12 }}>
                  <div style={{ fontSize: 12, color: "var(--text-2)", lineHeight: 1.5 }}>{t("ai.proOnly")}</div>
                  <button type="button" style={primary} onClick={onUpgrade}>{t("profile.upgradePro")}</button>
                </div>
              )}
            </div>
            <div style={card}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>{t("ai.connectedApps")}</div>
              {grants === null ? null : grants.length === 0 ? (
                <div style={{ fontSize: 12, color: "var(--text-dim)" }}>{t("ai.none")}</div>
              ) : (
                grants.map((g) => (
                  <div key={g.clientId} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "4px 0" }}>
                    <div style={{ fontSize: 13 }}>
                      {g.name}
                      <span style={{ color: "var(--text-dim)", fontSize: 11, marginLeft: 8 }}>{new Date(g.at).toLocaleDateString()}</span>
                    </div>
                    <button type="button" style={btn} onClick={() => disconnect(g.clientId)}>{t("ai.disconnect")}</button>
                  </div>
                ))
              )}
            </div>
          </>
        )}

        <div style={{ fontSize: 12, color: "var(--text-2)", margin: "4px 0 12px" }}>{t("ai.tip")}</div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="button" style={btn} onClick={onClose}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  );
};
