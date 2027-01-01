// Remote MCP server for the web app: https://app.rpgstorytoolkit.com/mcp
//
// An AI assistant (Claude, ChatGPT, Cursor, …) connects with OAuth: Supabase Auth is the
// authorization server (its OAuth 2.1 server, with dynamic client registration) and the
// user approves the connection on the app's /oauth/consent page. Requests carry the
// user's Supabase access token, so every read and write goes through the same row-level
// security as the app. The tools are the shared ones in src/mcp (same as the desktop
// app's local server). Free accounts get 50 requests a month, Pro is unlimited (web data
// costs money; the desktop app's local MCP is free). Stateless Streamable HTTP: JSON responses, no SSE stream.
import { ConflictError, handleRpc, type LoadedProject, type ProjectInfo, type ProjectStore } from "../src/mcp/protocol";
import { ToolError } from "../src/mcp/tools";
import type { Project } from "../src/types";
import { FREE_AI_REQUESTS, FREE_DOC_LIMIT, ownDocCount } from "../src/planLimits";
import { nextWebPresence, tokenClientId, type PresenceEvent } from "../src/aiPresence";

export const config = { runtime: "edge" };

const APP = "https://app.rpgstorytoolkit.com";
const RESOURCE_METADATA = `${APP}/.well-known/oauth-protected-resource/mcp`;
// Scopes we ask clients to request. Not `openid`: Supabase only issues ID tokens when the
// project signs JWTs with an asymmetric key, and this project still uses HS256, so a token
// request with `openid` fails ("HS256 is not supported for ID token signing"). We don't
// need an ID token: the access token is all the server uses.
const SCOPES = "email profile";

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, mcp-session-id, mcp-protocol-version, last-event-id",
  "access-control-expose-headers": "www-authenticate, mcp-session-id",
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json", ...extra } });

const unauthorized = (why: string) =>
  json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: why } }, 401, {
    "www-authenticate": `Bearer resource_metadata="${RESOURCE_METADATA}", scope="${SCOPES}", error="invalid_token", error_description="${why.replace(/"/g, "'")}"`,
  });

export function makeStore(base: string, anonKey: string, token: string, userId: string): ProjectStore {
  const headers = { apikey: anonKey, authorization: `Bearer ${token}`, "content-type": "application/json", accept: "application/json" };
  const rest = (path: string, init?: RequestInit) => fetch(`${base}/rest/v1/${path}`, { ...init, headers: { ...headers, ...(init?.headers ?? {}) } });
  let pro = false;
  let left: number | null = null;

  const list = async (): Promise<ProjectInfo[]> => {
    const r = await rest(`projects?user_id=eq.${encodeURIComponent(userId)}&select=id,name,updated_at&order=updated_at.desc`);
    if (!r.ok) throw new Error(`Couldn't list projects (${r.status}).`);
    return ((await r.json()) as any[]).map((p) => ({ id: String(p.id), name: String(p.name ?? "Untitled"), updatedAt: p.updated_at }));
  };

  return {
    platform: "web",

    // Pro is unlimited; a free account gets FREE_AI_REQUESTS a month, counted in the
    // database (use_ai_request, supabase/sql/ai_usage.sql).
    async beforeCall() {
      left = null;
      if (pro) return;
      const r = await rest("rpc/use_ai_request", { method: "POST", body: "{}" });
      if (!r.ok) throw new Error("Couldn't check your plan. Try again in a moment.");
      const use = (await r.json()) as { pro?: boolean; allowed?: boolean; used?: number; limit?: number };
      pro = !!use.pro;
      if (pro) return;
      const limit = use.limit ?? FREE_AI_REQUESTS;
      if (!use.allowed) {
        throw new ToolError(
          `You've used this month's ${limit} free AI requests. They reset on the 1st (UTC). ` +
            `RPG Story Toolkit Pro ($5/month or $50/year) has no limit: ${APP}/?upgrade=1. ` +
            "The desktop app's local connection is free (File > Connect an AI assistant)."
        );
      }
      left = limit - (use.used ?? 0);
    },

    note: () =>
      left !== null && left <= 10
        ? `(Free plan: ${left} AI ${left === 1 ? "request" : "requests"} left this month. Pro has no limit: ${APP}/?upgrade=1)`
        : null,

    listProjects: list,

    async load(ref?: string): Promise<LoadedProject> {
      const all = await list();
      if (!all.length) throw new ToolError("You don't have any web projects yet.");
      const r = String(ref ?? "").trim().toLowerCase();
      const info = r ? all.find((p) => p.id === ref) ?? all.find((p) => p.name.toLowerCase() === r) : all[0];
      if (!info) throw new ToolError(`No project "${ref}". Your projects: ${all.map((p) => p.name).join(", ")}.`);
      const res = await rest(`projects?id=eq.${encodeURIComponent(info.id)}&select=id,name,data,updated_at`);
      const row = res.ok ? ((await res.json()) as any[])[0] : null;
      if (!row) throw new Error("Couldn't load the project.");
      return { info: { id: info.id, name: String(row.name ?? info.name) }, project: row.data as Project, version: row.updated_at };
    },

    async save(loaded: LoadedProject, next: Project) {
      // The app's free document limit holds here too (never for edits to what's there).
      if (!pro && ownDocCount(next) > Math.max(FREE_DOC_LIMIT, ownDocCount(loaded.project))) {
        throw new ToolError(`The free plan holds ${FREE_DOC_LIMIT} documents, so this one wasn't added. Edit an existing document, or upgrade to Pro: ${APP}/?upgrade=1.`);
      }
      // Only if nobody changed the row since we read it (the app, another device): else redo.
      const q = `projects?id=eq.${encodeURIComponent(loaded.info.id)}${loaded.version ? `&updated_at=eq.${encodeURIComponent(loaded.version)}` : ""}`;
      const r = await rest(q, {
        method: "PATCH",
        headers: { prefer: "return=representation" },
        body: JSON.stringify({ name: next.name, data: next, updated_at: new Date().toISOString() }),
      });
      if (!r.ok) throw new Error(`Couldn't save (${r.status}).`);
      const rows = (await r.json()) as any[];
      if (!rows.length) throw new ConflictError("changed meanwhile");
    },
  };
}

// Stamps the user's public.ai_presence row (at most every few minutes per app). Best
// effort: a failure here never affects the request. The app reads the same row. (Not auth
// metadata: Supabase refuses PUT /auth/v1/user for OAuth access tokens.)
export async function notePresence(base: string, anonKey: string, token: string, userId: string, ev: PresenceEvent): Promise<void> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 2500);
  const headers = { apikey: anonKey, authorization: `Bearer ${token}`, "content-type": "application/json" };
  try {
    const r = await fetch(`${base}/rest/v1/ai_presence?user_id=eq.${encodeURIComponent(userId)}&select=apps`, { headers, signal: ctl.signal });
    if (!r.ok) return;
    const next = nextWebPresence(((await r.json()) as any[])[0]?.apps, ev);
    if (!next) return;
    await fetch(`${base}/rest/v1/ai_presence?on_conflict=user_id`, {
      method: "POST",
      headers: { ...headers, prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ user_id: userId, apps: next, updated_at: new Date().toISOString() }),
      signal: ctl.signal,
    });
  } catch {
    /* ignore */
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  // Stateless server: no server-initiated stream, no sessions to delete.
  if (req.method !== "POST") return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Use POST." } }, 405, { allow: "POST, OPTIONS" });

  const base = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!base || !anonKey) return json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "Server not configured." } }, 500);

  const auth = req.headers.get("authorization") ?? "";
  const token = auth.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (!token) return unauthorized("Sign in to RPG Story Toolkit to connect.");

  const u = await fetch(`${base}/auth/v1/user`, { headers: { apikey: anonKey, authorization: `Bearer ${token}` } }).catch(() => null);
  if (!u || !u.ok) return unauthorized("Your sign-in has expired. Reconnect to RPG Story Toolkit.");
  const user = (await u.json()) as { id?: string; is_anonymous?: boolean };
  if (!user?.id) return unauthorized("Sign in to RPG Story Toolkit to connect.");
  if (user.is_anonymous) return unauthorized("Create an RPG Story Toolkit account to connect.");

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }

  const store = makeStore(base, anonKey, token, user.id);
  // "Your assistant is connected" in the app: note which app this is and what it called.
  const ev: PresenceEvent = { clientId: tokenClientId(token) };
  store.onClient = (info) => { ev.client = info.name; ev.clientVersion = info.version; };
  store.onTool = (name) => { ev.tool = name; };

  let out: object | null;
  if (Array.isArray(body)) {
    const list = [];
    for (const m of body) {
      const r = await handleRpc(m, store);
      if (r) list.push(r);
    }
    out = list.length ? list : null;
  } else {
    out = await handleRpc(body, store);
  }
  await notePresence(base, anonKey, token, user.id, ev);
  return out ? json(out) : new Response(null, { status: 202, headers: CORS });
}
