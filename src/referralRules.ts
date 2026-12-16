// Referral rules (pure, no imports). Shared by the app and the Supabase edge
// functions: supabase/functions/_shared/referralRules.ts must stay an exact
// copy of this file (src/__tests__/referral-rules.test.ts checks it).
//
// How referrals work: every signed-in account gets a code. A friend who signs
// up through the link gets 20% off their first Pro payment. Once the friend
// has really paid (a yearly plan, or three monthly payments), the person who
// invited them gets one year of Pro: as Stripe credit worth a year of their
// plan when they already pay, otherwise as a free year.

/** Percent off the invited friend's first Pro payment. */
export const REFERRAL_FRIEND_PERCENT_OFF = 20;
/** Stripe coupon id for the friend's discount (created on first use). */
export const REFERRAL_COUPON_ID = "rpgst-referral-20";
/** Free years one account can earn by inviting friends. */
export const REFERRAL_MAX_REWARDS = 10;
/** Monthly payments a friend makes before the referrer is rewarded. */
export const REFERRAL_MONTHLY_PAYMENTS_NEEDED = 3;
export const YEAR_MS = 365 * 24 * 60 * 60 * 1000;

// No 0/O, 1/I/L: codes get read aloud and typed from screenshots.
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const REFERRAL_CODE_LENGTH = 8;

/** A new random referral code. `rand` returns 0 ≤ x < 1. */
export function makeReferralCode(rand: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < REFERRAL_CODE_LENGTH; i++) {
    s += CODE_ALPHABET[Math.floor(rand() * CODE_ALPHABET.length) % CODE_ALPHABET.length];
  }
  return s;
}

/** The code in a canonical form, or null when it can't be a referral code. */
export function normalizeReferralCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toUpperCase();
  if (s.length !== REFERRAL_CODE_LENGTH) return null;
  for (const ch of s) if (!CODE_ALPHABET.includes(ch)) return null;
  return s;
}

export type BillingInterval = "month" | "year";

/**
 * Has the invited friend paid enough for the referrer to be rewarded?
 * `paidAmounts` are the amounts (cents) of the friend's paid invoices; free
 * invoices (100% coupons) don't count, so a free code can't farm rewards.
 */
export function referralQualifies(paidAmounts: number[], interval: BillingInterval | null): boolean {
  const paid = paidAmounts.filter((a) => a > 0).length;
  if (interval === "year") return paid >= 1;
  return paid >= REFERRAL_MONTHLY_PAYMENTS_NEEDED;
}

/** Stripe credit (cents) worth one year of the referrer's own plan. */
export function yearOfPlanCents(unitAmount: number, interval: BillingInterval): number {
  return interval === "year" ? unitAmount : unitAmount * 12;
}

/**
 * When a free year ends, adding one year to whatever Pro the person already
 * has: an earlier free year, or a paid period that runs out (cancelled plan).
 */
export function extendFreeUntil(nowMs: number, freeUntilMs: number | null, paidUntilMs: number | null): number {
  return Math.max(nowMs, freeUntilMs ?? 0, paidUntilMs ?? 0) + YEAR_MS;
}

/**
 * Stripe's `trial_end` for a new subscription from someone who still has free
 * Pro left, so their first charge waits until it ends. Null when there's none
 * worth delaying for (Stripe needs ≥ 48 h) or it's beyond Stripe's 730 days.
 */
export function checkoutTrialEnd(nowMs: number, freeUntilMs: number | null): number | null {
  if (!freeUntilMs) return null;
  const min = nowMs + 49 * 60 * 60 * 1000;
  const max = nowMs + 729 * 24 * 60 * 60 * 1000;
  if (freeUntilMs < min) return null;
  return Math.floor(Math.min(freeUntilMs, max) / 1000);
}

/** The share link for a code. */
export function referralLink(code: string): string {
  return `https://rpgstorytoolkit.com/?ref=${code}`;
}
