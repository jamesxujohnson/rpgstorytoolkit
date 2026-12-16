import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  checkoutTrialEnd,
  extendFreeUntil,
  makeReferralCode,
  normalizeReferralCode,
  referralLink,
  referralQualifies,
  yearOfPlanCents,
  REFERRAL_CODE_LENGTH,
  YEAR_MS,
} from "../referralRules";

describe("referral codes", () => {
  it("makes codes that read back as valid", () => {
    for (let i = 0; i < 200; i++) {
      const c = makeReferralCode();
      expect(c).toHaveLength(REFERRAL_CODE_LENGTH);
      expect(normalizeReferralCode(c)).toBe(c);
    }
  });
  it("never uses look-alike characters", () => {
    const c = makeReferralCode(() => 0.999999);
    expect(c).not.toMatch(/[01OIL]/);
  });
  it("normalises case and spaces, refuses junk", () => {
    expect(normalizeReferralCode(" abcd2345 ")).toBe("ABCD2345");
    expect(normalizeReferralCode("ABCD234")).toBeNull();
    expect(normalizeReferralCode("ABCD2340")).toBeNull(); // 0 isn't in the alphabet
    expect(normalizeReferralCode("<script>")).toBeNull();
    expect(normalizeReferralCode(null)).toBeNull();
  });
  it("links to the landing page", () => {
    expect(referralLink("ABCD2345")).toBe("https://rpgstorytoolkit.com/?ref=ABCD2345");
  });
});

describe("when the inviter is rewarded", () => {
  it("yearly: after the first real payment", () => {
    expect(referralQualifies([4000], "year")).toBe(true);
    expect(referralQualifies([], "year")).toBe(false);
  });
  it("monthly: after three real payments", () => {
    expect(referralQualifies([400, 500], "month")).toBe(false);
    expect(referralQualifies([400, 500, 500], "month")).toBe(true);
  });
  it("free invoices (100% codes) never count", () => {
    expect(referralQualifies([0], "year")).toBe(false);
    expect(referralQualifies([0, 0, 0, 0], "month")).toBe(false);
  });
  it("unknown plan is treated like monthly", () => {
    expect(referralQualifies([500, 500], null)).toBe(false);
    expect(referralQualifies([500, 500, 500], null)).toBe(true);
  });
});

describe("the reward", () => {
  it("credit is a year of the inviter's own plan", () => {
    expect(yearOfPlanCents(5000, "year")).toBe(5000);
    expect(yearOfPlanCents(500, "month")).toBe(6000);
  });
  it("a free year starts now when there's no Pro", () => {
    expect(extendFreeUntil(1000, null, null)).toBe(1000 + YEAR_MS);
  });
  it("free years stack", () => {
    const now = 1000;
    const first = extendFreeUntil(now, null, null);
    expect(extendFreeUntil(now, first, null)).toBe(now + 2 * YEAR_MS);
  });
  it("a cancelled plan's paid time is kept, the year comes after it", () => {
    expect(extendFreeUntil(1000, null, 50_000)).toBe(50_000 + YEAR_MS);
  });
  it("an expired free year doesn't push the start back", () => {
    expect(extendFreeUntil(1000, 10, null)).toBe(1000 + YEAR_MS);
  });
});

describe("checkout while a free year runs", () => {
  const day = 24 * 60 * 60 * 1000;
  it("starts charging when the free year ends", () => {
    expect(checkoutTrialEnd(0, 100 * day)).toBe(Math.floor((100 * day) / 1000));
  });
  it("no delay when there's under 2 days left or none", () => {
    expect(checkoutTrialEnd(0, day)).toBeNull();
    expect(checkoutTrialEnd(0, null)).toBeNull();
  });
  it("caps at Stripe's limit", () => {
    expect(checkoutTrialEnd(0, 3000 * day)).toBe(Math.floor((729 * day) / 1000));
  });
});

describe("server copy", () => {
  it("supabase/functions/_shared/referralRules.ts matches src/referralRules.ts", () => {
    const root = join(__dirname, "..", "..");
    const server = join(root, "supabase", "functions", "_shared", "referralRules.ts");
    if (!existsSync(server)) return; // the public mirror has no supabase/ folder
    expect(readFileSync(server, "utf8")).toBe(readFileSync(join(root, "src", "referralRules.ts"), "utf8"));
  });
});
