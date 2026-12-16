// "Open in two places": the same project open in the desktop app and a browser, or in
// two tabs. Only one copy edits at a time (the one opened or picked last); the others
// show the latest from it, read-only, with "Edit here instead". Before the editing copy
// hands over it saves (and the desktop app pushes to the web), then says "released", so
// nothing ever has to be merged.
//
// Each open copy is a session. Sessions find each other over two transports:
// - BroadcastChannel: tabs and windows of the same browser (and the e2e tests).
// - Supabase Realtime presence + broadcast: across devices (desktop app ↔ browser).
// Both carry the same messages; a session seen on either counts.
//
// The pure helpers (editingSid, describeBrowser, mergeSessions) have Vitest tests in
// src/__tests__/open-here.test.ts.

import type { SupabaseClient, RealtimeChannel } from "@supabase/supabase-js";

export interface OpenSession {
  sid: string;
  where: "desktop" | "web";
  /** Browser + OS for web sessions ("Chrome" / "Mac"); empty for the desktop app. */
  browser?: string;
  os?: string;
  openedAt: number;
  /** When this copy took over editing. The highest wins. */
  claimAt: number;
  /** Seen over BroadcastChannel, i.e. another tab or window of this same browser. */
  local?: boolean;
  /** Last heartbeat (BroadcastChannel only). */
  seenAt?: number;
}

export type OpenMessage =
  /** The previous editor saved (and synced) everything and stopped editing. */
  | { type: "released"; from: string; to: string; id: string }
  /** The editor saved (web) or pushed to the web (desktop): viewers can refresh. */
  | { type: "saved"; from: string; id: string };

/** The session that edits: the latest claim, ties broken by sid so every copy agrees. */
export function editingSid(sessions: Pick<OpenSession, "sid" | "claimAt">[]): string | null {
  let best: Pick<OpenSession, "sid" | "claimAt"> | null = null;
  for (const s of sessions) {
    if (!best || s.claimAt > best.claimAt || (s.claimAt === best.claimAt && s.sid > best.sid)) best = s;
  }
  return best?.sid ?? null;
}

/** Joins the two transports' views: one entry per sid, local if either saw it locally. */
export function mergeSessions(a: OpenSession[], b: OpenSession[]): OpenSession[] {
  const map = new Map<string, OpenSession>();
  for (const s of [...a, ...b]) {
    const prev = map.get(s.sid);
    if (!prev) { map.set(s.sid, { ...s }); continue; }
    map.set(s.sid, {
      ...prev,
      ...s,
      openedAt: Math.min(prev.openedAt, s.openedAt),
      claimAt: Math.max(prev.claimAt, s.claimAt),
      local: !!(prev.local || s.local),
    });
  }
  return [...map.values()].sort((x, y) => x.openedAt - y.openedAt || (x.sid < y.sid ? -1 : 1));
}

/** "Chrome" / "Mac" from a user agent string. Names are the products' own, not translated. */
export function describeBrowser(ua: string): { browser: string; os: string } {
  const u = ua || "";
  let browser = "Browser";
  if (/Edg\//.test(u)) browser = "Edge";
  else if (/OPR\/|Opera/.test(u)) browser = "Opera";
  else if (/Firefox\//.test(u)) browser = "Firefox";
  else if (/Chrome\//.test(u) || /CriOS\//.test(u)) browser = "Chrome";
  else if (/Safari\//.test(u)) browser = "Safari";
  let os = "";
  if (/iPhone/.test(u)) os = "iPhone";
  else if (/iPad/.test(u)) os = "iPad";
  else if (/Android/.test(u)) os = "Android";
  else if (/Mac OS X|Macintosh/.test(u)) os = "Mac";
  else if (/Windows/.test(u)) os = "Windows";
  else if (/CrOS/.test(u)) os = "ChromeOS";
  else if (/Linux/.test(u)) os = "Linux";
  return { browser, os };
}

export type OpenT = (k: string) => string;

/** "the desktop app", "another tab", "Chrome on Mac". */
export function placeName(s: Pick<OpenSession, "where" | "local" | "browser" | "os">, t: OpenT, asTitle = false): string {
  if (s.where === "desktop") return t(asTitle ? "oh.desktopAppTitle" : "oh.desktopApp");
  if (s.local) return t(asTitle ? "oh.otherTabTitle" : "oh.otherTab");
  const browser = s.browser && s.browser !== "Browser" ? s.browser : t("oh.aBrowser");
  return s.os ? t("oh.browserOn").replace("{browser}", browser).replace("{os}", s.os) : browser;
}

export const OPEN_HEARTBEAT_MS = 4000;
export const OPEN_STALE_MS = 12000;
/** How long a copy taking over waits for the other one to save and let go. */
export const HANDOVER_TIMEOUT_MS = 10000;

const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export function newSessionId(): string {
  return newId();
}

type BcPacket =
  | { kind: "hello"; s: OpenSession; reply?: boolean }
  | { kind: "bye"; sid: string }
  | { kind: "msg"; m: OpenMessage };

/**
 * One open project's presence. `key` identifies the project across devices
 * (account id + web project id); copies with the same key see each other.
 */
export class OpenPresence {
  private me: OpenSession;
  private bc: BroadcastChannel | null = null;
  private rt: RealtimeChannel | null = null;
  private rtJoined = false;
  private bcPeers = new Map<string, OpenSession>();
  private rtPeers: OpenSession[] = [];
  private seenMsgs = new Set<string>();
  private timer: number | null = null;
  private closed = false;
  private onSessions: (s: OpenSession[]) => void;
  private onMessage: (m: OpenMessage) => void;
  private onPageHide = () => this.close();

  constructor(
    key: string,
    me: OpenSession,
    handlers: { onSessions: (s: OpenSession[]) => void; onMessage: (m: OpenMessage) => void },
    supabase?: SupabaseClient | null,
  ) {
    this.me = { ...me };
    this.onSessions = handlers.onSessions;
    this.onMessage = handlers.onMessage;
    const name = `rpgst-open:${key}`;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        this.bc = new BroadcastChannel(name);
        this.bc.onmessage = (e) => this.onBc(e.data as BcPacket);
        this.bc.postMessage({ kind: "hello", s: this.me } satisfies BcPacket);
      } catch { this.bc = null; }
    }
    if (supabase) {
      try {
        const ch = supabase.channel(name, { config: { presence: { key: me.sid }, broadcast: { self: false } } });
        ch.on("presence", { event: "sync" }, () => {
          const state = ch.presenceState<OpenSession>();
          const list: OpenSession[] = [];
          for (const arr of Object.values(state)) {
            const s = arr[arr.length - 1];
            if (s && typeof s.sid === "string" && s.sid !== this.me.sid) {
              list.push({ sid: s.sid, where: s.where, browser: s.browser, os: s.os, openedAt: s.openedAt, claimAt: s.claimAt });
            }
          }
          this.rtPeers = list;
          this.emit();
        });
        ch.on("broadcast", { event: "msg" }, (p) => this.deliver(p.payload as OpenMessage));
        ch.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            this.rtJoined = true;
            void ch.track(this.me);
          }
        });
        this.rt = ch;
      } catch { this.rt = null; }
    }
    this.timer = window.setInterval(() => this.tick(), OPEN_HEARTBEAT_MS);
    window.addEventListener("pagehide", this.onPageHide);
  }

  private onBc(p: BcPacket) {
    if (this.closed || !p) return;
    if (p.kind === "hello") {
      if (p.s.sid === this.me.sid) return;
      const known = this.bcPeers.has(p.s.sid);
      // "Another tab" only between two browser copies (in tests the desktop app shares the origin).
      this.bcPeers.set(p.s.sid, { ...p.s, local: p.s.where === this.me.where, seenAt: Date.now() });
      if (!known && !p.reply) this.bc?.postMessage({ kind: "hello", s: this.me, reply: true } satisfies BcPacket);
      this.emit();
    } else if (p.kind === "bye") {
      if (this.bcPeers.delete(p.sid)) this.emit();
    } else if (p.kind === "msg") {
      this.deliver(p.m);
    }
  }

  private deliver(m: OpenMessage) {
    if (!m || !m.id || this.seenMsgs.has(m.id) || m.from === this.me.sid) return;
    this.seenMsgs.add(m.id);
    this.onMessage(m);
  }

  private tick() {
    if (this.closed) return;
    this.bc?.postMessage({ kind: "hello", s: this.me, reply: true } satisfies BcPacket);
    const now = Date.now();
    let changed = false;
    for (const [sid, s] of this.bcPeers) {
      if (now - (s.seenAt ?? 0) > OPEN_STALE_MS) { this.bcPeers.delete(sid); changed = true; }
    }
    if (changed) this.emit();
  }

  private emit() {
    if (this.closed) return;
    this.onSessions(mergeSessions(this.rtPeers, [...this.bcPeers.values()]));
  }

  /** Other copies right now. */
  peers(): OpenSession[] {
    return mergeSessions(this.rtPeers, [...this.bcPeers.values()]);
  }

  update(patch: Partial<OpenSession>) {
    if (this.closed) return;
    this.me = { ...this.me, ...patch };
    this.bc?.postMessage({ kind: "hello", s: this.me, reply: true } satisfies BcPacket);
    if (this.rt && this.rtJoined) void this.rt.track(this.me);
  }

  send(m: Omit<OpenMessage, "id" | "from"> & { to?: string }) {
    if (this.closed) return;
    const msg = { ...m, from: this.me.sid, id: newId() } as OpenMessage;
    this.bc?.postMessage({ kind: "msg", m: msg } satisfies BcPacket);
    if (this.rt && this.rtJoined) void this.rt.send({ type: "broadcast", event: "msg", payload: msg });
  }

  close() {
    if (this.closed) return;
    try { this.bc?.postMessage({ kind: "bye", sid: this.me.sid } satisfies BcPacket); } catch { /* closed */ }
    this.closed = true;
    if (this.timer != null) window.clearInterval(this.timer);
    window.removeEventListener("pagehide", this.onPageHide);
    try { this.bc?.close(); } catch { /* ignore */ }
    if (this.rt) {
      const rt = this.rt;
      this.rt = null;
      void rt.untrack().catch(() => {}).finally(() => { void rt.unsubscribe(); });
    }
  }
}
