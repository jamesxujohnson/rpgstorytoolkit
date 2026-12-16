import { test, expect, openApp } from "./fixtures";

// The creator affiliate programme: the public page, applying, the approved
// dashboard, and a creator link (?via=) being attached to a new account.

test("landing: explains the programme and the calculator follows the slider", async ({ page }) => {
  await page.goto("/affiliates");
  const p = page.getByTestId("affiliates-page");
  await expect(p).toContainText("Earn 30% for 12 months when game devs go Pro", { timeout: 30_000 });
  // $50 yearly × 30% = $15 a sale; 10 a month for a year = $1,800
  await page.getByTestId("aff-calc-slider").fill("10");
  await expect(page.getByTestId("aff-calc-year")).toHaveText("$1,800");
  await page.getByRole("button", { name: "Read the terms" }).click();
  const terms = page.getByTestId("aff-terms");
  await expect(terms).toContainText("Waiting period and refunds");
  await page.keyboard.press("Escape");
  await expect(terms).toHaveCount(0);
});

test("a signed-in creator applies and sees the pending card", async ({ page, sb }) => {
  sb.signInAsFree();
  await openApp(page); // signs in (the stored session carries over)
  await page.goto("/affiliates");
  await page.getByRole("button", { name: "Apply to join" }).first().click();
  const form = page.getByTestId("aff-apply");
  await expect(form).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("aff-name").fill("Pixel Forge");
  await page.getByTestId("aff-channel").fill("youtube.com/@pixelforge");
  await form.getByRole("button", { name: "YouTube" }).click();
  await page.getByTestId("aff-country").selectOption("IN");
  await expect(page.getByTestId("aff-payout-hint")).toContainText("PayPal or Wise");
  await page.getByTestId("aff-country").selectOption("GB");
  await expect(page.getByTestId("aff-payout-hint")).toContainText("Stripe can pay you");
  await page.getByTestId("aff-code").fill("taken-code");
  await expect(form).toContainText("That code is taken");
  await page.getByTestId("aff-code").fill("pixel-forge");
  await expect(form).toContainText("That one's free.");
  await page.getByTestId("aff-submit").click();
  await expect(form).toContainText("Please agree to the programme terms first.");
  await page.getByTestId("aff-agree").check();
  await page.getByTestId("aff-submit").click();
  await expect(page.getByTestId("aff-pending")).toContainText("Application received");
  await expect(page.getByTestId("aff-pending")).toContainText("https://rpgstorytoolkit.com/?via=pixel-forge");
  const apply = sb.affiliateCalls.find((c) => c.action === "apply")!;
  expect(apply).toMatchObject({ code: "pixel-forge", name: "Pixel Forge", country: "GB", platforms: ["youtube"], agree: true });
});

test("an approved creator gets a dashboard with their link, balance and commissions", async ({ page, sb, context }) => {
  sb.signInAsFree();
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const day = (d: number) => new Date(Date.now() + d * 86400000).toISOString();
  sb.affiliate = {
    status: "approved", code: "pixel-forge", name: "Pixel Forge", channelUrl: "https://youtube.com/@pixelforge", otherLinks: null,
    platforms: ["youtube"], audience: "10k-50k", country: "GB", pitch: null, payoutMethod: "stripe", payoutEmail: null,
    createdAt: "2026-12-01T10:00:00Z", decidedAt: "2026-12-02T10:00:00Z", link: "https://rpgstorytoolkit.com/?via=pixel-forge",
    stripe: { connected: false, ready: false, needsInfo: false },
    stats: {
      clicks30: 42, clicksByDay: [{ day: new Date().toISOString().slice(0, 10), clicks: 5 }], signups: 6, customers: 2,
      totals: { hold: 1200, due: 2400, paid: 0, reversed: 0, earned: 3600 }, currency: "gbp",
      commissions: [
        { id: 1, customer: 1, plan: "yearly", sale: 4000, saleCurrency: "gbp", commission: 1200, reversed: 0, paid: 0, currency: "gbp", paidAt: day(-40), availableAt: day(-10) },
        { id: 2, customer: 2, plan: "yearly", sale: 4000, saleCurrency: "gbp", commission: 1200, reversed: 0, paid: 0, currency: "gbp", paidAt: day(-5), availableAt: day(25) },
      ],
      payouts: [],
    },
  };
  await openApp(page);
  await page.goto("/affiliates");
  const dash = page.getByTestId("aff-dashboard");
  await expect(dash).toContainText("Hi, Pixel Forge", { timeout: 30_000 });
  await expect(dash.getByTestId("aff-link")).toHaveValue("https://rpgstorytoolkit.com/?via=pixel-forge");
  await dash.getByRole("button", { name: "Pricing" }).click();
  await expect(dash.getByTestId("aff-link")).toHaveValue("https://rpgstorytoolkit.com/?via=pixel-forge#pricing");
  await dash.getByTestId("aff-copy").click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://rpgstorytoolkit.com/?via=pixel-forge#pricing");
  await expect(dash.getByTestId("aff-stats")).toContainText("42");
  await expect(dash.getByTestId("aff-due")).toHaveText("£24.00");
  await expect(dash.getByTestId("aff-commissions")).toContainText("Ready to pay");
  await expect(dash.getByTestId("aff-commissions")).toContainText("On hold until");
  await expect(dash.getByTestId("aff-connect")).toContainText("Set up payouts with Stripe");
});

test("a creator link is attached to a new account and the plan picker offers 20% off", async ({ page, sb }) => {
  sb.signInAsFree();
  const bodies: unknown[] = [];
  page.on("request", (r) => { if (r.url().includes("/functions/v1/create-checkout")) bodies.push(r.postDataJSON?.()); });
  await page.goto("/?via=Pixel-Forge");
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => sb.affiliateClaims).toEqual(["pixel-forge"]);
  expect(sb.affiliateClicks).toEqual(["pixel-forge"]);
  expect(new URL(page.url()).searchParams.get("via")).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("rpgst_via"))).toBeNull();

  await page.getByTitle("Profile").click();
  await page.getByRole("menuitem", { name: "Upgrade to Pro" }).click();
  await expect(page.getByTestId("plan-invite").getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toEqual({ plan: "yearly", useInvite: true });
});

test("a click the landing page already counted isn't counted twice", async ({ page, sb }) => {
  await page.goto("/?via=pixel-forge&via_c=1");
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
  expect(sb.affiliateClicks).toEqual([]);
  // a guest keeps the code until there's an account
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem("rpgst_via"))) ?? "{}").code).toBe("pixel-forge");
  expect(sb.affiliateClaims).toEqual([]);
});
