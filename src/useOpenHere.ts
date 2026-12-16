// React side of "open in two places" (see src/openHere.ts). The App passes what to do
// when this copy has to hand over (save, and on desktop push to the web), when it takes
// over (load the latest), and when the editing copy says it saved (viewers refresh).
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  OpenPresence, editingSid, newSessionId, describeBrowser, HANDOVER_TIMEOUT_MS,
  type OpenSession, type OpenMessage,
} from "./openHere";

export interface OpenHereHandlers {
  /** This copy stops editing: save everything (and push, on desktop). */
  onRelease: () => Promise<void>;
  /** This copy starts editing after another one: load the latest. */
  onTakeOver: () => Promise<void>;
  /** The editing copy saved: a viewing copy refreshes. */
  onSaved: () => void;
}

export interface OpenHereState {
  /** Other copies open right now. */
  peers: OpenSession[];
  /** The copy that edits, when it isn't this one. */
  editor: OpenSession | null;
  /** This copy may edit (true when it's the only one, or the chosen one). */
  editing: boolean;
  /** This copy is waiting for the other one to save and let go. */
  takingOver: boolean;
  /** "Edit here instead". */
  claim: () => void;
  /** Tell viewing copies that this copy saved. */
  notifySaved: () => void;
}

export function useOpenHere(
  key: string | null,
  where: "desktop" | "web",
  handlers: OpenHereHandlers,
  supabase: SupabaseClient | null,
): OpenHereState {
  const [sid] = useState(newSessionId);
  const [peers, setPeers] = useState<OpenSession[]>([]);
  const [claimAt, setClaimAt] = useState(0);
  const [takingOver, setTakingOver] = useState(false);
  const presRef = useRef<OpenPresence | null>(null);
  const handlersRef = useRef(handlers);
  useLayoutEffect(() => { handlersRef.current = handlers; });
  const lastEditorRef = useRef<string | null>(null);
  const waitRef = useRef<{ from: string; timer: number } | null>(null);
  const peersRef = useRef<OpenSession[]>([]);
  useLayoutEffect(() => { peersRef.current = peers; }, [peers]);

  const finishTakeOver = useCallback(async () => {
    if (waitRef.current) { window.clearTimeout(waitRef.current.timer); waitRef.current = null; }
    try { await handlersRef.current.onTakeOver(); } catch (e) { console.warn("take over failed", e); }
    setTakingOver(false);
  }, []);

  useEffect(() => {
    setPeers([]);
    setTakingOver(false);
    lastEditorRef.current = null;
    if (!key) { setClaimAt(0); return; }
    const now = Date.now();
    setClaimAt(now);
    lastEditorRef.current = sid;
    const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
    const me: OpenSession = { sid, where, openedAt: now, claimAt: now, ...(where === "web" ? describeBrowser(ua) : {}) };
    let joinedPeers = false;
    const pres = new OpenPresence(key, me, {
      onSessions: (list) => {
        // The first time other copies show up right after opening, the newest copy (this
        // one) takes over from whichever was editing: treat that like a claim.
        if (!joinedPeers && list.length && Date.now() - now < 8000) {
          joinedPeers = true;
          const prev = editingSid(list);
          if (prev && editingSid([...list, { sid, claimAt: now }]) === sid) {
            setTakingOver(true);
            if (waitRef.current) window.clearTimeout(waitRef.current.timer);
            waitRef.current = { from: prev, timer: window.setTimeout(() => void finishTakeOver(), HANDOVER_TIMEOUT_MS) };
          }
        }
        setPeers(list);
      },
      onMessage: (m: OpenMessage) => {
        if (m.type === "saved") handlersRef.current.onSaved();
        else if (m.type === "released" && m.to === sid) void finishTakeOver();
      },
    }, supabase);
    presRef.current = pres;
    return () => {
      pres.close();
      if (presRef.current === pres) presRef.current = null;
      if (waitRef.current) { window.clearTimeout(waitRef.current.timer); waitRef.current = null; }
    };
  }, [key, where, sid, supabase, finishTakeOver]);

  const all = key ? [...peers, { sid, claimAt }] : [];
  const editorSid = key ? editingSid(all) : sid;
  const editing = !key || editorSid === sid;
  const editor = editing ? null : peers.find((p) => p.sid === editorSid) ?? null;

  // React to the editing copy changing.
  useEffect(() => {
    if (!key || !editorSid) return;
    const prev = lastEditorRef.current;
    lastEditorRef.current = editorSid;
    if (prev === editorSid) return;
    if (prev === sid) {
      // Someone else took over: save, then let them know they can start.
      void (async () => {
        try { await handlersRef.current.onRelease(); } catch (e) { console.warn("hand over failed", e); }
        presRef.current?.send({ type: "released", to: editorSid });
      })();
    } else if (editorSid === sid) {
      if (prev && peersRef.current.some((p) => p.sid === prev)) {
        // The other copy is still open: wait for it to save and let go.
        setTakingOver(true);
        if (waitRef.current) window.clearTimeout(waitRef.current.timer);
        waitRef.current = { from: prev, timer: window.setTimeout(() => void finishTakeOver(), HANDOVER_TIMEOUT_MS) };
      } else {
        // The editing copy was closed: just pick up its last save.
        void finishTakeOver();
      }
    }
  }, [key, editorSid, sid, finishTakeOver]);

  const claim = useCallback(() => {
    const at = Date.now();
    setClaimAt(at);
    presRef.current?.update({ claimAt: at });
  }, []);

  const notifySaved = useCallback(() => {
    presRef.current?.send({ type: "saved" });
  }, []);

  return { peers, editor, editing, takingOver, claim, notifySaved };
}
