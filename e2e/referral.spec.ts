import { test, expect, openApp } from "./fixtures";
import type { Page } from "@playwright/test";

// "Invite a game dev" (referrals): the invite link in the profile menu, an
// invite code arriving through ?ref= being attached to the account, and the
// friend's 20% off being offered in the plan picker.

const openInvite = async (page: Page) => {
  await page.getByTitle("Profile").click();
  await page.getByTestId("menu-invite").click();
  return page.getByTestId("referral-dialog");
};

test("signed-in: shows the invite link, copies it and the counts", async ({ page, sb, context }) => {
  sb.signInAsFree();
  sb.referral = { ...sb.referral, invited: 3, waiting: 1, earned: 2, freeUntil: "2028-03-01T00:00:00Z" };
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openApp(page);
  const dlg = await openInvite(page);
  await expect(dlg).toContainText("Give 20% off, get a year of Pro");
  await expect(dlg.getByTestId("referral-link")).toHaveValue("https://rpgstorytoolkit.com/?ref=ABCD2345");
  await expect(dlg.getByTestId("referral-stats")).toContainText("3");
  await expect(dlg.getByTestId("referral-stats")).toContainText("2");
  await expect(dlg).toContainText("Your Pro is free until March 1, 2028.");
  await dlg.getByTestId("referral-copy").click();
  await expect(dlg.getByTestId("referral-copy")).toContainText("Copied");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("https://rpgstorytoolkit.com/?ref=ABCD2345");
  await page.keyboard.press("Escape");
  await expect(dlg).toHaveCount(0);
});

test("guest: explains the offer and asks for an account first", async ({ page }) => {
  await openApp(page);
  const dlg = await openInvite(page);
  await expect(dlg).toContainText("Make a free account to get your invite link.");
  await expect(dlg.getByTestId("referral-link")).toHaveCount(0);
});

test("an invite link's code is attached to the account and the plan picker offers 20% off", async ({ page, sb }) => {
  sb.signInAsFree();
  const bodies: any[] = [];
  page.on("request", (r) => { if (r.url().includes("/functions/v1/create-checkout")) bodies.push(r.postDataJSON?.()); });
  await page.goto("/?ref=wxyz2345");
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => sb.referralClaims).toEqual(["WXYZ2345"]);
  expect(new URL(page.url()).searchParams.get("ref")).toBeNull();
  expect(await page.evaluate(() => localStorage.getItem("rpgst_ref"))).toBeNull();

  await page.getByTitle("Profile").click();
  await page.getByRole("menuitem", { name: "Upgrade to Pro" }).click();
  const invite = page.getByTestId("plan-invite");
  await expect(invite).toContainText("Use my invite: 20% off the first payment");
  await expect(invite.getByRole("checkbox")).toBeChecked();
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toEqual({ plan: "yearly", useInvite: true });
});

test("a guest keeps the invite code until they have an account", async ({ page, sb }) => {
  await page.goto("/?ref=WXYZ2345");
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(500);
  expect(sb.referralClaims).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("rpgst_ref"))).toBe("WXYZ2345");
});
