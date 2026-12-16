import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  affiliateCodeProblem,
  affiliateLink,
  affiliateTotals,
  availableAt,
  clickStillCounts,
  commissionFor,
  commissionState,
  normalizeAffiliateCode,
  payoutDue,
  reversedAfterRefund,
  saleBaseFromSettled,
  stripePayoutsAvailable,
  suggestAffiliateCode,
  withinCommissionWindow,
  AFFILIATE_COOKIE_DAYS,
  AFFILIATE_DEFAULT_RATE_BPS,
  AFFILIATE_HOLD_DAYS,
  type CommissionRow,
} from "../affiliateRules";
import { AFF_TEXT } from "../affiliateText";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2027, 2, 1);
const iso = (ms: number) => new Date(ms).toISOString();

describe("affiliate codes", () => {
  it("normalises to lowercase and refuses junk", () => {
    expect(normalizeAffiliateCode(" Pixel-Forge ")).toBe("pixel-forge");
    expect(normalizeAffiliateCode("ab")).toBeNull();
    expect(normalizeAffiliateCode("a".repeat(25))).toBeNull();
    expect(normalizeAffiliateCode("-abc")).toBeNull();
    expect(normalizeAffiliateCode("abc-")).toBeNull();
    expect(normalizeAffiliateCode("ab--cd")).toBeNull();
    expect(normalizeAffiliateCode("ab cd")).toBeNull();
    expect(normalizeAffiliateCode(42)).toBeNull();
  });
  it("says why a code can't be used", () => {
    expect(affiliateCodeProblem("ab")).toBe("length");
    expect(affiliateCodeProblem("ab_cd")).toBe("chars");
    expect(affiliateCodeProblem("Support")).toBe("reserved");
    expect(affiliateCodeProblem("godot-gal")).toBeNull();
  });
  it("suggests a code from a name", () => {
    expect(suggestAffiliateCode("Pixel Forge!")).toBe("pixel-forge");
    expect(suggestAffiliateCode("Café Dev")).toBe("cafe-dev");
    expect(suggestAffiliateCode("游戏")).toBe("");
  });
  it("builds share links on the landing page", () => {
    expect(affiliateLink("pixel")).toBe("https://rpgstorytoolkit.com/?via=pixel");
    expect(affiliateLink("pixel", "/#pricing")).toBe("https://rpgstorytoolkit.com/?via=pixel#pricing");
    expect(affiliateLink("pixel", "/?a=1")).toBe("https://rpgstorytoolkit.com/?a=1&via=pixel");
  });
});

describe("attribution and commission", () => {
  it("counts a click for the link window only", () => {
    expect(clickStillCounts(NOW - AFFILIATE_COOKIE_DAYS * DAY, NOW)).toBe(true);
    expect(clickStillCounts(NOW - AFFILIATE_COOKIE_DAYS * DAY - 1, NOW)).toBe(false);
    expect(clickStillCounts(NOW + DAY, NOW)).toBe(false);
  });
  it("pays 30% rounded down, without tax", () => {
    expect(commissionFor(4000, AFFILIATE_DEFAULT_RATE_BPS)).toBe(1200);
    expect(commissionFor(333, 3000)).toBe(99);
    expect(commissionFor(0, 3000)).toBe(0);
    expect(commissionFor(1000, 20000)).toBe(1000);
    // £40 settled for a $60 invoice with $10 tax: the base is 5/6 of £40
    expect(saleBaseFromSettled(4000, 6000, 1000)).toBe(3333);
    expect(saleBaseFromSettled(4000, 0, 0)).toBe(0);
  });
  it("stops after 12 months from the first payment", () => {
    const first = Date.UTC(2026, 0, 31);
    expect(withinCommissionWindow(null, first)).toBe(true);
    expect(withinCommissionWindow(first, Date.UTC(2026, 11, 31))).toBe(true);
    expect(withinCommissionWindow(first, Date.UTC(2027, 0, 31))).toBe(false);
  });
  it("holds each commission for the refund window", () => {
    expect(availableAt(NOW)).toBe(NOW + AFFILIATE_HOLD_DAYS * DAY);
  });
  it("takes back refunds in proportion, all of it when fully refunded", () => {
    expect(reversedAfterRefund(1200, 4000, 4000)).toBe(1200);
    expect(reversedAfterRefund(1200, 4000, 1000)).toBe(300);
    expect(reversedAfterRefund(1200, 4000, 1)).toBe(1);
    expect(reversedAfterRefund(1200, 4000, 0)).toBe(0);
  });
  it("knows where Stripe can pay", () => {
    expect(stripePayoutsAvailable("gb")).toBe(true);
    expect(stripePayoutsAvailable("DE")).toBe(true);
    expect(stripePayoutsAvailable("IN")).toBe(false);
    expect(stripePayoutsAvailable(null)).toBe(false);
  });
});

describe("balances and payouts", () => {
  const row = (id: number, commission: number, opts: Partial<CommissionRow> = {}): CommissionRow => ({
    id, commission_cents: commission, reversed_cents: 0, paid_cents: 0, available_at: iso(NOW - DAY), ...opts,
  });
  const rows: CommissionRow[] = [
    row(1, 1200),                                          // due
    row(2, 1200, { available_at: iso(NOW + 10 * DAY) }),   // on hold
    row(3, 1200, { paid_cents: 1200 }),                    // paid
    row(4, 1200, { reversed_cents: 1200 }),                // refunded before payout
    row(5, 1200, { paid_cents: 1200, reversed_cents: 1200, available_at: iso(NOW + 5 * DAY) }), // refunded after payout
  ];
  it("labels each commission", () => {
    expect(rows.map((r) => commissionState(r, NOW))).toEqual(["due", "hold", "paid", "reversed", "paid"]);
  });
  it("pays what's past the hold and takes back refunds on paid ones at once", () => {
    const due = payoutDue(rows, NOW);
    expect(due.amount).toBe(0); // 1200 due minus 1200 owed back
    expect(due.ids).toEqual([1, 5]);
    expect(payoutDue(rows.slice(0, 3), NOW)).toEqual({ amount: 1200, ids: [1] });
  });
  it("adds up the dashboard", () => {
    expect(affiliateTotals(rows, NOW)).toEqual({ hold: 1200, due: 0, paid: 2400, reversed: 2400, earned: 3600 });
  });
});

describe("shared copy and strings", () => {
  it("supabase/functions/_shared/affiliateRules.ts matches src/affiliateRules.ts", () => {
    const root = join(__dirname, "..", "..");
    const a = readFileSync(join(root, "src", "affiliateRules.ts"), "utf8");
    const server = join(root, "supabase", "functions", "_shared", "affiliateRules.ts");
    if (!existsSync(server)) return; // the public mirror has no supabase/ folder
    expect(readFileSync(server, "utf8")).toBe(a);
  });
  it("has every affiliate string in all eight languages, with the same placeholders", () => {
    const en = AFF_TEXT.en;
    const vars = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(",");
    for (const lang of ["zh", "es", "de", "pt", "hi", "ar", "ja"]) {
      const d = AFF_TEXT[lang];
      expect(Object.keys(d).sort(), lang).toEqual(Object.keys(en).sort());
      for (const k of Object.keys(en)) expect(vars(d[k]), `${lang} ${k}`).toBe(vars(en[k]));
    }
  });
});
