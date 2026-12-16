// "Invite a game dev" in the app: keeps the code from an invite link until
// there's an account to attach it to, and talks to the `referrals` edge
// function. Rules live in referralRules.ts (shared with the server).

import { supabase } from "./supabaseClient";
import { normalizeReferralCode } from "./referralRules";

const STORE_KEY = "rpgst_ref";

/** Reads `?ref=CODE` from the address, keeps it, and removes it from the URL. */
export function captureReferralFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get("ref");
    if (raw === null) return;
    const code = normalizeReferralCode(raw);
    if (code) localStorage.setItem(STORE_KEY, code);
    url.searchParams.delete("ref");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  } catch { /* ignore */ }
}

export function pendingReferralCode(): string | null {
  try { return normalizeReferralCode(localStorage.getItem(STORE_KEY)); } catch { return null; }
}

export function clearPendingReferral(): void {
  try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
}

export type ReferralStats = {
  code: string;
  link: string;
  invited: number;
  waiting: number;
  earned: number;
  max: number;
  freeUntil: string | null;
  creditCents: number;
  invitedBy: boolean;
};

export async function fetchReferralStats(): Promise<ReferralStats> {
  const { data, error } = await supabase.functions.invoke("referrals", { body: { action: "me" } });
  if (error || !data?.code) throw error ?? new Error("no referral code");
  return data as ReferralStats;
}

export type ClaimResult = "ok" | "invalid" | "own_code" | "already_invited" | "already_pro" | "retry";

/**
 * Attaches a stored invite code to the signed-in account (once). Anything but
 * a network/server failure clears the stored code, so it is tried only once.
 */
let inflight: Promise<ClaimResult | null> | null = null;
export function claimPendingReferral(): Promise<ClaimResult | null> {
  // StrictMode runs effects twice: share one request.
  if (!inflight) inflight = doClaim().finally(() => { inflight = null; });
  return inflight;
}

async function doClaim(): Promise<ClaimResult | null> {
  const code = pendingReferralCode();
  if (!code) return null;
  try {
    const { data, error } = await supabase.functions.invoke("referrals", { body: { action: "claim", code } });
    if (error || !data) return "retry";
    clearPendingReferral();
    if (data.ok) return "ok";
    const r = String(data.reason ?? "invalid");
    return (["own_code", "already_invited", "already_pro"].includes(r) ? r : "invalid") as ClaimResult;
  } catch {
    return "retry";
  }
}
