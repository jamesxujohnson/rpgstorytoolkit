import { test, expect, openApp } from "./fixtures";

// The "Live on Product Hunt" pill shows only in launch week and can be hidden for good.
test("the launch week pill shows on launch day and can be hidden", async ({ page }) => {
  await page.clock.install({ time: new Date("2027-01-05T09:00:00Z") });
  await openApp(page);
  const chip = page.getByTestId("ph-chip");
  await expect(chip).toBeVisible();
  await expect(chip).toContainText("Live on Product Hunt");
  await expect(chip).toHaveAttribute("title", /PRODUCTHUNT/);
  await chip.getByRole("button", { name: "Hide" }).click();
  await expect(chip).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Getting started").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("ph-chip")).toHaveCount(0);
});

test("the launch week pill is not there before the launch", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-20T09:00:00Z") });
  await openApp(page);
  await expect(page.getByTestId("ph-chip")).toHaveCount(0);
});
