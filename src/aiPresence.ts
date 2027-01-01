// "Your assistant is connected": which AI apps have connected to the MCP server, and
// when. Pure (no Tauri / Supabase / React), shared by the app, the desktop MCP server
// and the web MCP endpoint.
//
// Where the records live:
// - Desktop: the local MCP server writes ~/.rpgstorytoolkit/assistants/<client>.json
//   when an app connects, every 30s while it stays connected (`seenAt`), after each tool
//   call (`toolAt`), and `closedAt` when the app disconnects.
// - Web: api/mcp.ts keeps them in the user's `ai_presence` row (`apps`, keyed by the
//   OAuth client id; supabase/sql/ai_presence.sql), at most every few minutes per app. The remote server
//   is stateless, so "connected" there means "used in the last 15 minutes".

export interface AiPresenceRecord {
  /** The app's own name from MCP `initialize` (clientInfo.name), e.g. "claude-ai". */
  client: string;
  clientVersion?: string;
  /** Web: the OAuth client id that holds the token. */
  clientId?: string;
  startedAt?: string;
  /** Last sign of life (desktop: heartbeat; web: last request). */
  seenAt: string;
  /** Last tool call, and which tool. */
  toolAt?: string;
  tool?: string;
  /** Desktop: the app disconnected (the server's input closed). */
  closedAt?: string;
}

export type AiPresencePlatform = "desktop" | "web";

export interface AiPresence {
  name: string;
  /** Connected right now (desktop) / in use in the last 15 minutes (web). */
  live: boolean;
  /** Last tool call, if any. */
  usedAt?: string;
  /** When it connected (desktop) or was last seen (web). */
  connectedAt: string;
  /** The latest time anything happened. */
  lastAt: string;
}

export const AI_LIVE_DESKTOP_MS = 90 * 1000; // heartbeat is every 30s
export const AI_LIVE_WEB_MS = 15 * 60 * 1000;
export const AI_RECENT_MS = 30 * 24 * 60 * 60 * 1000;
export const AI_WEB_STAMP_GAP_MS = 4 * 60 * 1000;
export const AI_HEARTBEAT_MS = 30 * 1000;
const MAX_WEB_RECORDS = 6;

/** A readable name for an MCP client id such as "claude-ai" or "openai-mcp". */
export function prettyClientName(raw: string | null | undefined): string {
  const s = String(raw ?? "").trim();
  const l = s.toLowerCase();
  if (!l) return "AI assistant";
  if (/claude[\s_-]*code/.test(l)) return "Claude Code";
  if (/claude/.test(l)) return "Claude";
  if (/openai|chatgpt/.test(l)) return "ChatGPT";
  if (/cursor/.test(l)) return "Cursor";
  if (/windsurf|codeium/.test(l)) return "Windsurf";
  if (/visual studio code|vscode|vs code|copilot/.test(l)) return "VS Code";
  if (/^zed/.test(l)) return "Zed";
  if (/goose/.test(l)) return "Goose";
  if (/cline/.test(l)) return "Cline";
  if (/inspector/.test(l)) return "MCP Inspector";
  if (/gemini/.test(l)) return "Gemini";
  // "some-client_name" → "Some Client Name"
  return s
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 40);
}

/** File name for a desktop record: a safe slug of the client name. */
export function presenceFileName(client: string): string {
  const slug = String(client || "assistant").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  return `${slug || "assistant"}.json`;
}

const ms = (iso?: string) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) ? t : 0;
};
const latest = (...isos: (string | undefined)[]) => {
  let best: string | undefined;
  for (const i of isos) if (i && ms(i) > ms(best)) best = i;
  return best;
};

/** Reads untrusted JSON (a file, auth metadata) into records, dropping anything odd. */
export function parsePresenceRecords(raw: unknown): AiPresenceRecord[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" ? Object.values(raw as Record<string, unknown>) : [];
  const out: AiPresenceRecord[] = [];
  for (const r of list) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const str = (k: string) => (typeof o[k] === "string" ? (o[k] as string).slice(0, 80) : undefined);
    const seenAt = str("seenAt");
    if (!seenAt || !ms(seenAt)) continue;
    out.push({
      client: str("client") ?? "",
      clientVersion: str("clientVersion"),
      clientId: str("clientId"),
      startedAt: str("startedAt"),
      seenAt,
      toolAt: str("toolAt"),
      tool: str("tool"),
      closedAt: str("closedAt"),
    });
  }
  return out;
}

/** Which apps to show, live ones first, then the most recent. One entry per app name. */
export function aiPresence(records: AiPresenceRecord[], platform: AiPresencePlatform, now = Date.now()): AiPresence[] {
  const byName = new Map<string, AiPresence>();
  for (const r of records) {
    const lastAt = latest(r.seenAt, r.toolAt, r.closedAt) ?? r.seenAt;
    if (now - ms(lastAt) > AI_RECENT_MS) continue;
    const live =
      platform === "desktop"
        ? !(r.closedAt && ms(r.closedAt) >= ms(r.seenAt)) && now - ms(r.seenAt) < AI_LIVE_DESKTOP_MS
        : now - ms(latest(r.seenAt, r.toolAt)) < AI_LIVE_WEB_MS;
    const item: AiPresence = {
      name: prettyClientName(r.client),
      live,
      usedAt: r.toolAt,
      connectedAt: (platform === "desktop" ? r.startedAt : undefined) ?? r.seenAt,
      lastAt,
    };
    const prev = byName.get(item.name);
    if (!prev) { byName.set(item.name, item); continue; }
    byName.set(item.name, {
      name: item.name,
      live: prev.live || item.live,
      usedAt: latest(prev.usedAt, item.usedAt),
      connectedAt: (prev.live && !item.live ? prev : !prev.live && item.live ? item : ms(prev.lastAt) >= ms(item.lastAt) ? prev : item).connectedAt,
      lastAt: latest(prev.lastAt, item.lastAt) ?? prev.lastAt,
    });
  }
  return [...byName.values()].sort((a, b) => Number(b.live) - Number(a.live) || ms(b.lastAt) - ms(a.lastAt));
}

/** What happened in one MCP request / session step. */
export interface PresenceEvent {
  client?: string;
  clientVersion?: string;
  clientId?: string;
  tool?: string;
}

/** The record after `ev`, starting from `prev` (if this app was seen before). */
export function stampPresence(prev: AiPresenceRecord | undefined, ev: PresenceEvent, now = Date.now()): AiPresenceRecord {
  const at = new Date(now).toISOString();
  const rec: AiPresenceRecord = {
    client: ev.client || prev?.client || "",
    seenAt: at,
  };
  const version = ev.clientVersion ?? prev?.clientVersion;
  if (version) rec.clientVersion = version;
  const clientId = ev.clientId ?? prev?.clientId;
  if (clientId) rec.clientId = clientId;
  // A fresh initialize (or a first sighting) starts a new connection.
  rec.startedAt = ev.client || !prev?.startedAt || prev.closedAt ? at : prev.startedAt;
  if (ev.tool) { rec.toolAt = at; rec.tool = ev.tool; }
  else if (prev?.toolAt) { rec.toolAt = prev.toolAt; if (prev.tool) rec.tool = prev.tool; }
  return rec;
}

/**
 * Web: the new `ai_presence.apps` map after `ev`, or null when there's nothing
 * worth writing (same app, nothing new, seen less than a few minutes ago).
 */
export function nextWebPresence(
  current: unknown,
  ev: PresenceEvent,
  now = Date.now()
): Record<string, AiPresenceRecord> | null {
  const map: Record<string, AiPresenceRecord> = {};
  if (current && typeof current === "object" && !Array.isArray(current)) {
    for (const [k, v] of Object.entries(current as Record<string, unknown>)) {
      const [rec] = parsePresenceRecords([v]);
      if (rec) map[k.slice(0, 80)] = rec;
    }
  }
  const key = (ev.clientId || (ev.client ? `name:${ev.client}` : "") || "unknown").slice(0, 80);
  const prev = map[key];
  const fresh = prev && now - ms(prev.seenAt) < AI_WEB_STAMP_GAP_MS;
  const toolFresh = !ev.tool || (prev?.toolAt && now - ms(prev.toolAt) < AI_WEB_STAMP_GAP_MS);
  const sameClient = !ev.client || ev.client === prev?.client;
  if (fresh && toolFresh && sameClient) return null;
  map[key] = stampPresence(prev, ev, now);
  // Keep the newest few.
  const keep = Object.entries(map).sort((a, b) => ms(b[1].seenAt) - ms(a[1].seenAt)).slice(0, MAX_WEB_RECORDS);
  return Object.fromEntries(keep);
}

/** The OAuth client id inside an (already verified) Supabase access token, if any. */
export function tokenClientId(token: string): string | undefined {
  try {
    const part = token.split(".")[1];
    if (!part) return undefined;
    const b64 = part.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((part.length + 3) % 4);
    const claims = JSON.parse(atob(b64));
    return typeof claims?.client_id === "string" && claims.client_id ? claims.client_id : undefined;
  } catch {
    return undefined;
  }
}
