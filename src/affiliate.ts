// Affiliate programme in the app: keeps a creator's code from a link
// (?via=CODE) for 60 days until there's an account to attach it to, counts
// the click once, and talks to the `affiliates` edge function. Rules live in
// affiliateRules.ts (shared with the server). The page is AffiliatesPage.tsx.

import { supabase } from "./supabaseClient";
import { clickStillCounts, normalizeAffiliateCode } from "./affiliateRules";

const STORE_KEY = "rpgst_via";

/** Reads `?via=CODE`, keeps it with the time of the click, and removes it from the URL. */
export function captureAffiliateFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    const raw = url.searchParams.get("via");
    if (raw === null) return;
    const code = normalizeAffiliateCode(raw);
    if (code) {
      // The landing page already counted this click when it handed the code on.
      const counted = url.searchParams.get("via_c") === "1";
      localStorage.setItem(STORE_KEY, JSON.stringify({ code, at: Date.now() }));
      if (!counted) void countClick(code);
    }
    url.searchParams.delete("via");
    url.searchParams.delete("via_c");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  } catch { /* ignore */ }
}

async function countClick(code: string) {
  try { await supabase.functions.invoke("affiliates", { body: { action: "click", code } }); } catch { /* ignore */ }
}

export function pendingAffiliateCode(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { code?: string; at?: number };
    const code = normalizeAffiliateCode(v.code);
    if (!code || typeof v.at !== "number" || !clickStillCounts(v.at, now)) {
      localStorage.removeItem(STORE_KEY);
      return null;
    }
    return code;
  } catch {
    return null;
  }
}

export type AffiliateClaimResult = "ok" | "invalid" | "own_code" | "already_invited" | "already_pro" | "retry";

let inflight: Promise<AffiliateClaimResult | null> | null = null;
/** Attaches a stored creator code to the signed-in account (once). */
export function claimPendingAffiliate(): Promise<AffiliateClaimResult | null> {
  if (!inflight) inflight = doClaim().finally(() => { inflight = null; });
  return inflight;
}

async function doClaim(): Promise<AffiliateClaimResult | null> {
  const code = pendingAffiliateCode();
  if (!code) return null;
  try {
    const { data, error } = await supabase.functions.invoke("affiliates", { body: { action: "claim", code } });
    if (error || !data) return "retry";
    try { localStorage.removeItem(STORE_KEY); } catch { /* ignore */ }
    if (data.ok) return "ok";
    const r = String(data.reason ?? "invalid");
    return (["own_code", "already_invited", "already_pro"].includes(r) ? r : "invalid") as AffiliateClaimResult;
  } catch {
    return "retry";
  }
}

// ---- The creator's own page ----

export type AffiliateStatus = "pending" | "approved" | "rejected" | "paused";

export type AffiliateCommission = {
  id: number;
  customer: number;
  plan: "monthly" | "yearly" | null;
  sale: number;
  saleCurrency: string;
  commission: number;
  reversed: number;
  paid: number;
  currency: string;
  paidAt: string;
  availableAt: string;
};

export type AffiliatePayout = {
  id: number;
  amount_cents: number;
  currency: string;
  method: "stripe" | "manual";
  status: "sending" | "paid" | "failed";
  created_at: string;
};

export type AffiliateMe = {
  isAdmin: boolean;
  email: string;
  rules: { rateBps: number; months: number; holdDays: number; cookieDays: number; minPayout: number; currency: string };
  affiliate: null | {
    status: AffiliateStatus;
    code: string;
    name: string;
    channelUrl: string;
    otherLinks: string | null;
    platforms: string[];
    audience: string | null;
    country: string;
    pitch: string | null;
    payoutMethod: "stripe" | "manual";
    payoutEmail: string | null;
    createdAt: string;
    decidedAt: string | null;
    link: string;
    stripe?: { connected: boolean; ready: boolean; needsInfo: boolean };
    stats?: {
      clicks30: number;
      clicksByDay: Array<{ day: string; clicks: number }>;
      signups: number;
      customers: number;
      totals: { hold: number; due: number; paid: number; reversed: number; earned: number };
      currency: string;
      commissions: AffiliateCommission[];
      payouts: AffiliatePayout[];
    };
  };
};

export type AffiliateApplication = {
  code: string;
  name: string;
  channelUrl: string;
  otherLinks: string;
  platforms: string[];
  audience: string;
  country: string;
  pitch: string;
  agree: boolean;
};

export type AdminAffiliate = {
  userId: string;
  status: AffiliateStatus;
  code: string;
  name: string;
  channelUrl: string;
  otherLinks: string | null;
  platforms: string[];
  audience: string | null;
  country: string;
  pitch: string | null;
  rateBps: number;
  payoutMethod: "stripe" | "manual";
  payoutEmail: string | null;
  stripeReady: boolean;
  note: string | null;
  createdAt: string;
  signups: number;
  totals: { hold: number; due: number; paid: number; reversed: number; earned: number };
  dueNow: number;
};

/** Calls the `affiliates` function; throws on network / server errors. */
export async function affiliateCall<T = Record<string, unknown>>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("affiliates", { body: { action, ...body } });
  if (error || !data) throw error ?? new Error("affiliates: no response");
  return data as T;
}
