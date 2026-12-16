// Affiliate programme rules (pure, no imports). Shared by the app and the
// Supabase edge functions: supabase/functions/_shared/affiliateRules.ts must
// stay an exact copy of this file (src/__tests__/affiliate-rules.test.ts checks it).
//
// How it works (16 Dec 2026, James's call): creators apply, James approves.
// An approved creator shares rpgstorytoolkit.com/?via=CODE. Someone who
// signs up within 60 days of clicking it is theirs; that person gets the same
// 20% off their first Pro payment as an invited friend, and the creator earns
// 30% of every payment that person makes in their first 12 months as a paying
// customer. Each commission waits 30 days (refunds and chargebacks take it
// back), then is paid through Stripe Connect once £20 or more is due.
//
// Money: commissions are counted in the platform's own Stripe currency (GBP),
// worked out from what Stripe actually settled for the sale (the USD price
// converted at Stripe's rate), so payouts never need an exchange rate of ours.

/** Commission in basis points (3000 = 30%). Stored per affiliate. */
export const AFFILIATE_DEFAULT_RATE_BPS = 3000;
/** Months after the customer's first payment that still earn commission. */
export const AFFILIATE_COMMISSION_MONTHS = 12;
/** Days a commission waits before it can be paid (refund window). */
export const AFFILIATE_HOLD_DAYS = 30;
/** Days a click on an affiliate link counts towards a sign-up. */
export const AFFILIATE_COOKIE_DAYS = 60;
/** Smallest payout, in the payout currency's minor unit (pence). */
export const AFFILIATE_MIN_PAYOUT = 2000;
/** The platform's Stripe balance currency: transfers are made in it. */
export const AFFILIATE_PAYOUT_CURRENCY = "gbp";
/** What the creator's audience gets (same coupon as invited friends). */
export const AFFILIATE_AUDIENCE_PERCENT_OFF = 20;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Countries where Stripe can pay a creator from a UK platform (Connect
 * cross-border payouts: US, UK, EEA, Canada, Switzerland). Creators elsewhere
 * can still join; James pays them by hand.
 */
export const STRIPE_PAYOUT_COUNTRIES = [
  "US", "GB", "CA", "CH",
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
  "LV", "LI", "LT", "LU", "MT", "NL", "NO", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS",
];

export function stripePayoutsAvailable(country: string | null | undefined): boolean {
  return !!country && STRIPE_PAYOUT_COUNTRIES.includes(country.toUpperCase());
}

// Codes people might expect to be ours, or that read like official links.
const RESERVED = new Set([
  "admin", "affiliate", "affiliates", "api", "app", "billing", "help", "official", "pro",
  "rpgst", "rpgstorytoolkit", "staff", "stripe", "support", "team", "test", "evenrift",
  "free", "discount", "coupon", "promo", "producthunt",
]);

/** A creator's link code in canonical form (lowercase), or null if it can't be one. */
export function normalizeAffiliateCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (s.length < 3 || s.length > 24) return null;
  if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(s)) return null;
  if (s.includes("--")) return null;
  return s;
}

/** Why a wanted code can't be used, or null when it's fine (availability is checked on the server). */
export function affiliateCodeProblem(raw: string): "length" | "chars" | "reserved" | null {
  const s = raw.trim().toLowerCase();
  if (s.length < 3 || s.length > 24) return "length";
  if (!normalizeAffiliateCode(s)) return "chars";
  if (RESERVED.has(s)) return "reserved";
  return null;
}

/** A starting suggestion for a code, from the creator's name. */
export function suggestAffiliateCode(name: string): string {
  const s = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24)
    .replace(/-+$/g, "");
  return s.length >= 3 ? s : "";
}

/** The share link for a code (the landing page carries it on to the app). */
export function affiliateLink(code: string, path = "/"): string {
  const hashAt = path.indexOf("#");
  const base = hashAt >= 0 ? path.slice(0, hashAt) : path;
  const hash = hashAt >= 0 ? path.slice(hashAt) : "";
  return `https://rpgstorytoolkit.com${base}${base.includes("?") ? "&" : "?"}via=${code}${hash}`;
}

/** Is a stored click still recent enough to count? */
export function clickStillCounts(clickedAtMs: number, nowMs: number): boolean {
  return nowMs - clickedAtMs >= 0 && nowMs - clickedAtMs <= AFFILIATE_COOKIE_DAYS * DAY_MS;
}

/** Commission (minor units) on a sale amount, rounded down to the penny. */
export function commissionFor(saleMinor: number, rateBps: number): number {
  if (!(saleMinor > 0) || !(rateBps > 0)) return 0;
  return Math.floor((saleMinor * Math.min(rateBps, 10000)) / 10000);
}

/**
 * The part of what Stripe settled (in the payout currency) that was the sale
 * itself, without tax: settled × (paid − tax) / paid.
 */
export function saleBaseFromSettled(settledMinor: number, amountPaid: number, tax: number): number {
  if (!(settledMinor > 0) || !(amountPaid > 0)) return 0;
  const net = Math.max(0, amountPaid - Math.max(0, tax || 0));
  return Math.round((settledMinor * net) / amountPaid);
}

/** Does a payment made at `paidMs` still earn commission? */
export function withinCommissionWindow(firstPaidMs: number | null, paidMs: number): boolean {
  if (firstPaidMs === null) return true;
  const end = new Date(firstPaidMs);
  end.setUTCMonth(end.getUTCMonth() + AFFILIATE_COMMISSION_MONTHS);
  return paidMs < end.getTime();
}

export function availableAt(paidMs: number): number {
  return paidMs + AFFILIATE_HOLD_DAYS * DAY_MS;
}

/** How much of a commission a refund or chargeback takes back. */
export function reversedAfterRefund(commission: number, chargeAmount: number, amountRefunded: number): number {
  if (!(chargeAmount > 0) || !(amountRefunded > 0)) return 0;
  if (amountRefunded >= chargeAmount) return commission;
  return Math.min(commission, Math.ceil((commission * amountRefunded) / chargeAmount));
}

export type CommissionRow = {
  id: number | string;
  commission_cents: number;
  reversed_cents: number;
  paid_cents: number;
  available_at: string;
};

export type CommissionState = "hold" | "due" | "paid" | "reversed";

/** One commission's state for the dashboard. */
export function commissionState(r: CommissionRow, nowMs: number): CommissionState {
  const net = r.commission_cents - r.reversed_cents;
  if (net <= 0 && r.paid_cents <= 0) return "reversed";
  if (r.paid_cents >= net) return "paid";
  return Date.parse(r.available_at) <= nowMs ? "due" : "hold";
}

/**
 * What a payout should send now: every commission past its hold, minus any
 * refunds on commissions that were already paid (those are owed back
 * straight away, hold or not). `ids` are the rows the payout settles.
 */
export function payoutDue(rows: CommissionRow[], nowMs: number): { amount: number; ids: Array<number | string> } {
  let amount = 0;
  const ids: Array<number | string> = [];
  for (const r of rows) {
    const owed = r.commission_cents - r.reversed_cents - r.paid_cents;
    if (owed === 0) continue;
    if (owed < 0 || Date.parse(r.available_at) <= nowMs) {
      amount += owed;
      ids.push(r.id);
    }
  }
  return { amount, ids };
}

export type AffiliateTotals = { hold: number; due: number; paid: number; reversed: number; earned: number };

/** Dashboard totals (minor units). `earned` = everything not taken back. */
export function affiliateTotals(rows: CommissionRow[], nowMs: number): AffiliateTotals {
  const t: AffiliateTotals = { hold: 0, due: 0, paid: 0, reversed: 0, earned: 0 };
  for (const r of rows) {
    const net = Math.max(0, r.commission_cents - r.reversed_cents);
    t.reversed += r.reversed_cents;
    t.earned += net;
    t.paid += r.paid_cents;
    const owed = net - r.paid_cents;
    if (owed > 0) {
      if (Date.parse(r.available_at) <= nowMs) t.due += owed;
      else t.hold += owed;
    } else if (owed < 0) {
      t.due += owed; // a refund on something already paid comes off the next payout
    }
  }
  return t;
}

/** Money in the payout currency, for people (e.g. "£12.40"). */
export function formatMoney(minor: number, currency: string, locale = "en"): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: currency.toUpperCase(), currencyDisplay: "narrowSymbol" }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency.toUpperCase()}`;
  }
}
